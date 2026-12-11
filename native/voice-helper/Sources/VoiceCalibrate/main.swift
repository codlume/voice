import FluidAudio
import Foundation

func log(_ line: String) {
    FileHandle.standardError.write(Data((line + "\n").utf8))
}

func usage(_ problem: String? = nil) -> Never {
    if let problem { log("voice-calibrate: \(problem)") }
    log("usage: voice-calibrate [--cache <dir>] [--series ES2002,IS1000] [--fetch-only]")
    exit(2)
}

let started = ContinuousClock.now
var cache = Cache(root: FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appending(path: "voice-calibrate"))
var series = allSeries
var fetchOnly = false
var arguments = CommandLine.arguments.dropFirst().makeIterator()
while let argument = arguments.next() {
    switch argument {
    case "--cache":
        guard let path = arguments.next() else { usage("--cache needs a directory") }
        cache = Cache(root: URL(fileURLWithPath: (path as NSString).expandingTildeInPath))
    case "--series":
        guard let list = arguments.next() else { usage("--series needs a list") }
        series = list.split(separator: ",").map(String.init)
        if let unknown = series.first(where: { !allSeries.contains($0) }) { usage("unknown series \(unknown)") }
    case "--fetch-only":
        fetchOnly = true
    default:
        usage("unknown argument \(argument)")
    }
}

let selected = meetings(in: series)
var failed: [String] = []

var reference: [String: [Turn]] = [:]
do {
    for split in rttmSplits {
        try fetch(rttmSource(split), to: cache.rttm(split), startsWith: "SPEAKER")
        reference.merge(parseRttm(try String(contentsOf: cache.rttm(split), encoding: .utf8))) { $0 + $1 }
    }
} catch {
    log("reference labels: \(error)")
    exit(1)
}
for meeting in selected {
    guard reference[meeting.id] != nil else {
        log("\(meeting.id) failed: no reference turns")
        failed.append(meeting.id)
        continue
    }
    do {
        if !FileManager.default.fileExists(atPath: cache.audio(meeting).path) { log("\(meeting.id) downloading") }
        try fetch(audioSource(meeting), to: cache.audio(meeting), startsWith: "RIFF")
    } catch {
        log("\(meeting.id) failed: \(error)")
        failed.append(meeting.id)
    }
}
if fetchOnly { exit(failed.isEmpty ? 0 : 1) }

// Voice refuses the offline diarizer below macOS 15 (FluidAudio #878).
guard ProcessInfo.processInfo.operatingSystemVersion.majorVersion >= 15 else {
    log("voice-calibrate: diarization needs macOS 15, as in Voice")
    exit(1)
}

var conditions: [Condition: ConditionEvidence] = [:]
let ready = selected.filter { !failed.contains($0.id) }
let needsDiarizer = ready.contains { meeting in
    Condition.allCases.contains { !FileManager.default.fileExists(atPath: cache.diarization(meeting, $0).path) }
}
try? FileManager.default.removeItem(at: cache.tmp)
var models: OfflineDiarizerModels?
if needsDiarizer {
    do {
        models = try await OfflineDiarizerModels.load(from: cache.models)
    } catch {
        log("diarizer models: \(error)")
        exit(1)
    }
}
let encoder = JSONEncoder()
encoder.outputFormatting = .sortedKeys
for meeting in ready {
    var plain: [Int16]?
    for condition in Condition.allCases {
        let destination = cache.diarization(meeting, condition)
        if FileManager.default.fileExists(atPath: destination.path) {
            conditions[condition, default: ConditionEvidence()].cached += 1
            log("\(meeting.id) \(condition.rawValue) cached")
            continue
        }
        do {
            if plain == nil { plain = try Data(contentsOf: cache.audio(meeting)).withUnsafeBytes(monoSamples) }
            var samples = plain!
            var encodedBytes: Int?
            if condition == .opus { (samples, encodedBytes) = try opusRoundTrip(samples, scratch: cache.tmp.appending(path: meeting.id)) }
            let audioSeconds = Double(samples.count) / Double(sampleRate)
            let clock = ContinuousClock.now
            let output = try await diarize(samples, models: models!)
            let wall = (ContinuousClock.now - clock) / .seconds(1)
            let diarization = Diarization(turns: output.turns, voiceprints: output.voiceprints, audioSeconds: audioSeconds, encodedBytes: encodedBytes)
            try FileManager.default.createDirectory(at: destination.deletingLastPathComponent(), withIntermediateDirectories: true)
            try encoder.encode(diarization).write(to: destination, options: .atomic)
            conditions[condition, default: ConditionEvidence()].diarized += 1
            conditions[condition, default: ConditionEvidence()].diarizedAudioSeconds += audioSeconds
            conditions[condition, default: ConditionEvidence()].diarizationSeconds += wall
            log(String(format: "%@ %@ %.1f s audio %.1f s wall", meeting.id, condition.rawValue, audioSeconds, wall))
        } catch {
            log("\(meeting.id) \(condition.rawValue) failed: \(error)")
            failed.append("\(meeting.id).\(condition.rawValue)")
        }
    }
}

var trialsByCondition: [Condition: [Trial]] = [:]
for condition in Condition.allCases {
    var voiceprints: [Voiceprint] = []
    for meeting in ready where !failed.contains("\(meeting.id).\(condition.rawValue)") {
        do {
            let diarization = try JSONDecoder().decode(Diarization.self, from: Data(contentsOf: cache.diarization(meeting, condition)))
            let mapping = map(diarization, reference: reference[meeting.id] ?? [], meeting: meeting)
            voiceprints += mapping.voiceprints
            conditions[condition, default: ConditionEvidence()].audioSeconds += diarization.audioSeconds
            conditions[condition, default: ConditionEvidence()].encodedBytes += diarization.encodedBytes ?? 0
            conditions[condition, default: ConditionEvidence()].kept += mapping.voiceprints.count
            conditions[condition, default: ConditionEvidence()].keptUnderLongSpeech += mapping.voiceprints.filter { $0.cleanSeconds < longSpeechSeconds }.count
            conditions[condition, default: ConditionEvidence()].drops.merge(mapping.drops, uniquingKeysWith: +)
        } catch {
            log("\(meeting.id) \(condition.rawValue) unreadable: \(error)")
            failed.append("\(meeting.id).\(condition.rawValue)")
        }
    }
    trialsByCondition[condition] = trials(voiceprints)
}

print(table(trialsByCondition))
print()
print(evidence(conditions, overallSeconds: (ContinuousClock.now - started) / .seconds(1), failed: failed))
exit(failed.isEmpty ? 0 : 1)
