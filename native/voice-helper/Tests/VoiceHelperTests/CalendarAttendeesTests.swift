import Foundation
import Testing
import VoiceHelperCore
import os
@testable import VoiceHelper

private let minute = 60_000.0
private let meetingStart = 1_793_520_000_000.0
private let meetingEnd = meetingStart + 30 * minute

private func guest(_ name: String?, _ email: String?, me: Bool = false, declined: Bool = false, room: Bool = false) -> CalendarParticipant {
    CalendarParticipant(name: name, email: email, isCurrentUser: me, declined: declined, isRoomOrResource: room)
}

private let ada = guest("Ada Example", "ada@example.com")
private let grace = guest("Grace Example", "grace@example.com")
private let lin = guest("Lin Example", "lin@example.com")
private let omar = guest("Omar Example", "omar@example.com")

private let una = guest("Una Example", "una@example.com", me: true)

private func event(_ from: Double, _ to: Double, allDay: Bool = false, cancelled: Bool = false,
                   _ attendees: [CalendarParticipant] = [ada, grace]) -> CalendarEvent {
    CalendarEvent(startedAt: meetingStart + from * minute, endedAt: meetingStart + to * minute, allDay: allDay, cancelled: cancelled,
                  attendees: attendees)
}

private func pick(_ events: [CalendarEvent]) -> [CalendarAttendee] {
    MeetingAttendees.pick(from: events, startedAt: meetingStart, endedAt: meetingEnd)
}

private let adaAndGrace = [CalendarAttendee(name: "Ada Example", email: "ada@example.com"),
                           CalendarAttendee(name: "Grace Example", email: "grace@example.com")]
private let linAndOmar = [CalendarAttendee(name: "Lin Example", email: "lin@example.com"),
                          CalendarAttendee(name: "Omar Example", email: "omar@example.com")]

struct MeetingAttendeesSelectionTests {
    @Test(arguments: [(-40.0, -10.0), (10, 40), (-5, 25), (-120, 120)])
    func anEventTouchingTenMinutesEitherSideOfTheStartIsPicked(from: Double, to: Double) {
        #expect(pick([event(from, to)]) == adaAndGrace)
    }

    @Test(arguments: [(-41.0, -11.0), (11, 41)])
    func anEventFurtherThanTenMinutesFromTheStartIsNot(from: Double, to: Double) {
        #expect(pick([event(from, to)]) == [])
    }

    @Test func anEventWithNobodyButTheUserIsSkipped() {
        #expect(pick([event(0, 30, [])]) == [])
        #expect(pick([event(0, 30, [una])]) == [])
        #expect(pick([event(0, 30, [una]), event(-5, 5, [lin, omar])]) == linAndOmar)
    }

    @Test func aOneGuestEventQualifiesWhetherOrNotItListsTheUser() {
        let onlyAda = [CalendarAttendee(name: "Ada Example", email: "ada@example.com")]
        #expect(pick([event(0, 30, [ada])]) == onlyAda)
        #expect(pick([event(0, 30, [una, ada])]) == onlyAda)
        #expect(pick([event(0, 30, [ada]), event(-5, 5, [lin, omar])]) == onlyAda)
    }

    @Test func aRecordingThatEndsBeforeItStartsPicksTheNearestStart() {
        let events = [event(-8, 30, [ada, grace]), event(-2, 30, [lin, omar])]
        #expect(MeetingAttendees.pick(from: events, startedAt: meetingStart, endedAt: meetingStart - minute) == linAndOmar)
    }

    @Test func anAllDayEventIsSkipped() {
        #expect(pick([event(-600, 840, allDay: true)]) == [])
        #expect(pick([event(-600, 840, allDay: true), event(-5, 1, [lin, omar])]) == linAndOmar)
    }

    @Test func aCancelledEventIsSkipped() {
        #expect(pick([event(0, 30, cancelled: true)]) == [])
        #expect(pick([event(0, 30, cancelled: true), event(-5, 1, [lin, omar])]) == linAndOmar)
    }

    @Test func anEventWithOnlyTheUserAndSomeoneWhoDeclinedNeverWins() {
        let nobodyComing = event(0, 30, [una, guest("Grace Example", "grace@example.com", declined: true)])
        #expect(pick([nobodyComing]) == [])
        #expect(pick([nobodyComing, event(-5, 1, [lin, omar])]) == linAndOmar)
    }

    @Test func anEventWithOnlyTheUserAndARoomNeverWins() {
        let roomBooking = event(0, 30, [una, guest("Room Example 4", "room4@example.com", room: true)])
        #expect(pick([roomBooking]) == [])
        #expect(pick([roomBooking, event(-5, 1, [lin, omar])]) == linAndOmar)
    }

    @Test func theLargerOverlapWithTheRecordingWinsOverTheNearerStart() {
        let startsWithTheMeetingButEndsSoon = event(0, 5, [ada, grace])
        let startsEarlierAndCoversIt = event(-9, 30, [lin, omar])
        #expect(pick([startsWithTheMeetingButEndsSoon, startsEarlierAndCoversIt]) == linAndOmar)
    }

    @Test func onEqualOverlapTheStartNearestTheMeetingsWins() {
        #expect(pick([event(-8, 10, [ada, grace]), event(-2, 10, [lin, omar])]) == linAndOmar)
        #expect(pick([event(-9, -1, [ada, grace]), event(-5, -1, [lin, omar])]) == linAndOmar)
        #expect(pick([event(5, 30, [ada, grace]), event(-3, 25, [lin, omar])]) == linAndOmar)
    }

    @Test func onAFullTieTheFirstEventWins() {
        #expect(pick([event(-5, 25, [lin, omar]), event(-5, 25, [ada, grace])]) == linAndOmar)
    }

    @Test func noCandidateMeansNoAttendees() {
        #expect(pick([]) == [])
    }
}

struct MeetingAttendeesFilterTests {
    @Test func theUserAndThoseWhoDeclinedAreLeftOut() {
        let attendees = pick([event(0, 30, [una, ada, guest("Grace Example", "grace@example.com", declined: true)])])
        #expect(attendees == [CalendarAttendee(name: "Ada Example", email: "ada@example.com")])
    }

    @Test func aBlankOrMissingNameFallsBackToTheEmail() {
        let attendees = pick([event(0, 30, [guest(nil, "lin@example.com"), guest("", "omar@example.com"), guest("  \n", "ada@example.com")])])
        #expect(attendees == [CalendarAttendee(name: "lin@example.com", email: "lin@example.com"),
                              CalendarAttendee(name: "omar@example.com", email: "omar@example.com"),
                              CalendarAttendee(name: "ada@example.com", email: "ada@example.com")])
    }

    @Test func aGuestWithNeitherNameNorEmailIsDropped() {
        #expect(pick([event(0, 30, [guest(nil, nil), guest("   ", nil), ada])]) == [CalendarAttendee(name: "Ada Example", email: "ada@example.com")])
    }

    @Test func aNameIsTrimmedAndAMissingEmailStaysMissing() {
        #expect(pick([event(0, 30, [guest("  Grace Example ", nil), ada])])
            == [CalendarAttendee(name: "Grace Example", email: nil), CalendarAttendee(name: "Ada Example", email: "ada@example.com")])
    }

    @Test func roomsAndResourcesAreLeftOut() {
        let attendees = pick([event(0, 30, [una, guest("Room Example 4", "room4@example.com", room: true), ada,
                                            guest("Projector Example", nil, room: true)])])
        #expect(attendees == [CalendarAttendee(name: "Ada Example", email: "ada@example.com")])
    }
}

struct CalendarSourceTests {
    @Test func productionReadsTheCalendarAndTestModeNeverDoes() {
        #expect(CalendarSource.resolve(environment: [:]) == .eventKit)
        #expect(CalendarSource.resolve(environment: ["VOICE_HELPER_TEST_CALENDAR": "/tmp/calendar.json"]) == .eventKit)
        #expect(CalendarSource.resolve(environment: ["VOICE_HELPER_TEST": "1"]) == .disabled)
        #expect(CalendarSource.resolve(environment: ["VOICE_HELPER_TEST": "1", "VOICE_HELPER_TEST_CALENDAR": ""]) == .disabled)
        #expect(CalendarSource.resolve(environment: ["VOICE_HELPER_TEST": "1", "VOICE_HELPER_TEST_CALENDAR": "/tmp/calendar.json"])
            == .fixture("/tmp/calendar.json"))
    }
}

private func attendees(in events: [[String: Any]]) throws -> [CalendarAttendee]? {
    let answers = events.filter { $0["type"] as? String == "calendar.attendees" }
    try #require(answers.count == 1)
    #expect(answers[0]["id"] as? String == "m1")
    guard let list = answers[0]["attendees"] as? [[String: Any]] else {
        #expect(answers[0]["attendees"] is NSNull)
        return nil
    }
    return try list.map { CalendarAttendee(name: try #require($0["name"] as? String), email: $0["email"] as? String) }
}

private func permission(in events: [[String: Any]]) -> [String?] {
    events.filter { $0["type"] as? String == "calendar.permission" }.map { $0["state"] as? String }
}

struct CalendarReaderTests {
    private func fixture(_ contents: String?) throws -> String {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("calendar-\(UUID().uuidString)")
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let path = dir.appendingPathComponent("calendar.json").path
        if let contents { try contents.write(toFile: path, atomically: true, encoding: .utf8) }
        return path
    }

    @Test func aFixtureStandsInForAGrantedCalendar() async throws {
        let json = """
        {"events":[{"startedAt":\(meetingStart - 2 * minute),"endedAt":\(meetingStart + 28 * minute),"allDay":false,"cancelled":false,"attendees":[\
        {"name":"Una Example","email":"una@example.com","isCurrentUser":true,"declined":false,"isRoomOrResource":false},\
        {"name":"Ada Example","email":"ada@example.com","isCurrentUser":false,"declined":false,"isRoomOrResource":false},\
        {"name":"Grace Example","email":"grace@example.com","isCurrentUser":false,"declined":false,"isRoomOrResource":false},\
        {"name":"Room Example 4","email":"room4@example.com","isCurrentUser":false,"declined":false,"isRoomOrResource":true},\
        {"name":"Lin Example","email":"lin@example.com","isCurrentUser":false,"declined":true,"isRoomOrResource":false}]},\
        {"startedAt":\(meetingStart - minute),"endedAt":\(meetingStart + 29 * minute),"allDay":false,"cancelled":true,"attendees":[\
        {"name":"Una Example","email":"una@example.com","isCurrentUser":true,"declined":false,"isRoomOrResource":false},\
        {"name":"Omar Example","email":"omar@example.com","isCurrentUser":false,"declined":false,"isRoomOrResource":false}]}]}
        """
        let lines = EmittedLines()
        let reader = CalendarReader(output: lines.output(), source: .fixture(try fixture(json)))

        reader.check()
        reader.attendees(id: "m1", startedAt: meetingStart, endedAt: meetingEnd)

        let events = try await lines.wait(for: "calendar.attendees")
        #expect(permission(in: events) == ["granted"])
        #expect(try attendees(in: events) == adaAndGrace)
    }

    @Test func aFixtureWithNoMatchingEventAnswersAnEmptyList() async throws {
        let lines = EmittedLines()
        let reader = CalendarReader(output: lines.output(), source: .fixture(try fixture(#"{"events":[]}"#)))

        reader.attendees(id: "m1", startedAt: meetingStart, endedAt: meetingEnd)

        #expect(try attendees(in: try await lines.wait(for: "calendar.attendees")) == [])
    }

    @Test func aMissingFixtureIsNoAccess() async throws {
        let lines = EmittedLines()
        let reader = CalendarReader(output: lines.output(), source: .fixture(try fixture(nil)))

        reader.check()
        reader.attendees(id: "m1", startedAt: meetingStart, endedAt: meetingEnd)

        let events = try await lines.wait(for: "calendar.attendees")
        #expect(permission(in: events) == ["notDetermined"])
        #expect(try attendees(in: events) == nil)
    }

    @Test func aMalformedFixtureIsNoAccessAndLogsWithoutItsContents() async throws {
        let lines = EmittedLines()
        let reader = CalendarReader(output: lines.output(), source: .fixture(try fixture(#"{"events":[{"name":"Ada Example"}]}"#)))

        reader.attendees(id: "m1", startedAt: meetingStart, endedAt: meetingEnd)

        let events = try await lines.wait(for: "calendar.attendees")
        #expect(try attendees(in: events) == nil)
        let logs = events.filter { $0["type"] as? String == "log" }.compactMap { $0["message"] as? String }
        #expect(logs.count == 1)
        #expect(!logs.contains { $0.contains("Ada") })
    }

    @Test func withoutAFixtureTestModeIsNoAccess() async throws {
        let lines = EmittedLines()
        let reader = CalendarReader(output: lines.output(), source: .disabled)

        reader.check()
        reader.attendees(id: "m1", startedAt: meetingStart, endedAt: meetingEnd)

        let events = try await lines.wait(for: "calendar.attendees")
        #expect(permission(in: events) == ["notDetermined"])
        #expect(try attendees(in: events) == nil)
    }

    @Test func askingReturnsBeforeTheCalendarHasAnswered() async throws {
        let lines = EmittedLines()
        let callerReturned = DispatchSemaphore(value: 0)
        let readFinishedAfterTheCaller = OSAllocatedUnfairLock(initialState: false)
        let reader = CalendarReader(output: lines.output(), permission: { .granted }, events: { _, _ in
            let returned = callerReturned.wait(timeout: .now() + .seconds(2)) == .success
            readFinishedAfterTheCaller.withLock { $0 = returned }
            return []
        })

        reader.attendees(id: "m1", startedAt: meetingStart, endedAt: meetingEnd)
        callerReturned.signal()

        #expect(try attendees(in: try await lines.wait(for: "calendar.attendees")) == [])
        #expect(readFinishedAfterTheCaller.withLock { $0 })
    }
}
