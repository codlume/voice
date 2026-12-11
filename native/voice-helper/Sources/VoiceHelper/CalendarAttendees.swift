import EventKit
import Foundation
import VoiceHelperCore

struct CalendarEvent: Equatable, Decodable {
    let startedAt: Double
    let endedAt: Double
    let allDay: Bool
    let cancelled: Bool
    let attendees: [CalendarParticipant]
}

struct CalendarParticipant: Equatable, Decodable {
    let name: String?
    let email: String?
    let isCurrentUser: Bool
    let declined: Bool
    let isRoomOrResource: Bool
}

enum CalendarSource: Equatable, Sendable {
    case eventKit
    case fixture(String)
    case disabled

    static func resolve(environment: [String: String]) -> CalendarSource {
        guard environment["VOICE_HELPER_TEST"] == "1" else { return .eventKit }
        if let path = environment["VOICE_HELPER_TEST_CALENDAR"], !path.isEmpty { return .fixture(path) }
        return .disabled
    }

    /// Test mode never touches EventKit: a fixture file stands in for full access, and no file for
    /// a calendar Voice never asked about.
    var permission: CalendarPermission {
        switch self {
        case .eventKit: EventKitCalendar.permission()
        case .fixture(let path): FileManager.default.fileExists(atPath: path) ? .granted : .notDetermined
        case .disabled: .notDetermined
        }
    }

    /// Shows the macOS prompt when Voice has never asked, then calls `done`. Test mode only calls `done`.
    func requestAccess(then done: @escaping @Sendable () -> Void) {
        guard self == .eventKit else { return done() }
        EventKitCalendar.requestAccess(then: done)
    }
}

enum MeetingAttendees {
    static let startToleranceMs = 10 * 60_000.0

    static func pick(from events: [CalendarEvent], startedAt: Double, endedAt: Double) -> [CalendarAttendee] {
        let candidates = events.compactMap { event -> (event: CalendarEvent, guests: [CalendarAttendee])? in
            guard !event.allDay, !event.cancelled,
                  event.startedAt <= startedAt + startToleranceMs, event.endedAt >= startedAt - startToleranceMs else { return nil }
            let guests = event.attendees.compactMap(attendee)
            return guests.isEmpty ? nil : (event, guests)
        }
        let overlap = { (event: CalendarEvent) in max(0, min(event.endedAt, endedAt) - max(event.startedAt, startedAt)) }
        let distance = { (event: CalendarEvent) in abs(event.startedAt - startedAt) }
        let winner = candidates.min { a, b in
            overlap(a.event) != overlap(b.event) ? overlap(a.event) > overlap(b.event) : distance(a.event) < distance(b.event)
        }
        return winner?.guests ?? []
    }

    private static func attendee(_ participant: CalendarParticipant) -> CalendarAttendee? {
        guard !participant.isCurrentUser, !participant.declined, !participant.isRoomOrResource else { return nil }
        let email = participant.email.flatMap(nonBlank)
        guard let name = participant.name.flatMap(nonBlank) ?? email else { return nil }
        return CalendarAttendee(name: name, email: email)
    }

    private static func nonBlank(_ text: String) -> String? {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        return trimmed.isEmpty ? nil : trimmed
    }
}

final class CalendarReader {
    typealias Events = @Sendable (_ from: Double, _ to: Double) -> [CalendarEvent]?

    private let output: Output
    private let events: Events
    private let reads = DispatchQueue(label: "voice.calendar", qos: .userInitiated)

    init(output: Output, events: @escaping Events) {
        self.output = output
        self.events = events
    }

    convenience init(output: Output, source: CalendarSource) {
        switch source {
        case .eventKit:
            self.init(output: output, events: EventKitCalendar.events)
        case .fixture(let path):
            self.init(output: output, events: { _, _ in Self.fixtureEvents(at: path, output: output) })
        case .disabled:
            self.init(output: output, events: { _, _ in nil })
        }
    }

    func attendees(id: String, startedAt: Double, endedAt: Double) {
        reads.async { [output, events] in
            let found = events(startedAt - MeetingAttendees.startToleranceMs, startedAt + MeetingAttendees.startToleranceMs)
            let attendees = found.map { MeetingAttendees.pick(from: $0, startedAt: startedAt, endedAt: endedAt) }
            output.emit(.calendarAttendees(id: id, attendees: attendees))
        }
    }

    private struct Fixture: Decodable {
        let events: [CalendarEvent]
    }

    private static func fixtureEvents(at path: String, output: Output) -> [CalendarEvent]? {
        guard let data = FileManager.default.contents(atPath: path) else { return nil }
        do {
            return try JSONDecoder().decode(Fixture.self, from: data).events
        } catch {
            output.log(.error, "calendar fixture does not parse")
            return nil
        }
    }
}

private enum EventKitCalendar {
    static func permission() -> CalendarPermission {
        switch EKEventStore.authorizationStatus(for: .event) {
        case .fullAccess: .granted
        case .notDetermined: .notDetermined
        case .restricted: .unavailable
        default: .denied
        }
    }

    static func requestAccess(then done: @escaping @Sendable () -> Void) {
        let store = EKEventStore()
        // The store has to outlive the request, so the answer holds on to it.
        store.requestFullAccessToEvents { _, _ in withExtendedLifetime(store) { done() } }
    }

    @Sendable static func events(from: Double, to: Double) -> [CalendarEvent]? {
        guard EKEventStore.authorizationStatus(for: .event) == .fullAccess else { return nil }
        let store = EKEventStore()
        let predicate = store.predicateForEvents(withStart: Date(timeIntervalSince1970: from / 1000),
                                                 end: Date(timeIntervalSince1970: to / 1000), calendars: nil)
        return store.events(matching: predicate).map { event in
            CalendarEvent(startedAt: event.startDate.timeIntervalSince1970 * 1000, endedAt: event.endDate.timeIntervalSince1970 * 1000,
                          allDay: event.isAllDay, cancelled: event.status == .canceled,
                          attendees: (event.attendees ?? []).map { participant in
                              CalendarParticipant(name: participant.name, email: email(of: participant),
                                                  isCurrentUser: participant.isCurrentUser, declined: participant.participantStatus == .declined,
                                                  isRoomOrResource: [.room, .resource].contains(participant.participantType))
                          })
        }
    }

    /// EventKit declares `url` non-optional, yet some invitees have none and the Swift accessor
    /// then traps. Key-value coding returns nil instead.
    private static func email(of participant: EKParticipant) -> String? {
        guard let url = participant.value(forKey: "URL") as? URL, url.scheme?.lowercased() == "mailto" else { return nil }
        return (url as NSURL).resourceSpecifier?.removingPercentEncoding
    }
}
