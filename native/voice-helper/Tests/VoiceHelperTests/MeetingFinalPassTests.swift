import Foundation
import os
import Testing
import VoiceHelperCore
@testable import VoiceHelper

private struct Unavailable: Error {}

private func tone(_ seconds: Double, _ amplitude: Float, hz: Float = 440) -> [Float] {
    (0..<Int(seconds * 16_000)).map { amplitude * sin(Float($0) * 2 * .pi * hz / 16_000) }
}

private func silence(_ seconds: Double) -> [Float] { [Float](repeating: 0, count: Int(seconds * 16_000)) }

private func talk(_ seconds: Double, _ amplitude: Float = 0.3) -> [Float] {
    var state: UInt32 = 1
    return (0..<Int(seconds * 16_000)).map { n in
        state = state &* 1_664_525 &+ 1_013_904_223
        let syllable = max(0, sin(Float(n) * 2 * .pi * 3 / 16_000))
        return amplitude * syllable * (Float(state >> 8) / Float(1 << 23) - 1)
    }
}

private func throughTheSpeakers(_ played: [Float], lagMs: Double) -> [Float] {
    var state: UInt32 = 7
    let late = silence(lagMs / 1000) + played
    return played.indices.map { n in
        state = state &* 1_664_525 &+ 1_013_904_223
        return late[n] / 4 + (Float(state >> 8) / Float(1 << 23) - 1) * 0.001
    }
}

/// Builds `samples` and writes them off main. Every test in the process shares main, and a debug
/// build takes a while to synthesize seconds of audio.
private func write(_ samples: @autoclosure @Sendable () -> [Float], _ source: MeetingSource, in dir: URL) async throws {
    try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    let writer = try PcmWriter(url: source.file(in: dir))
    try writer.append(samples())
    try writer.close()
}

private func until(_ condition: () -> Bool) async throws {
    let deadline = ContinuousClock.now + .seconds(5)
    while !condition() {
        guard ContinuousClock.now < deadline else { throw ProtocolError("the condition never held") }
        try await Task.sleep(for: .milliseconds(5))
    }
}

private func soundWords(in samples: [Float]) -> [TimedWord] {
    let frames = stride(from: 0, to: samples.count, by: 1600).map { samples[$0..<min($0 + 1600, samples.count)].map(abs).max() ?? 0 }
    var words: [TimedWord] = []
    var start: Int?
    for (index, peak) in (frames + [0]).enumerated() {
        if peak > 0.01, start == nil { start = index }
        guard peak <= 0.01, let first = start else { continue }
        let loud = frames[first..<index].contains { $0 > 0.2 }
        words.append(TimedWord(text: loud ? "loud" : "soft", startMs: Double(first) * 100, endMs: Double(index) * 100))
        start = nil
    }
    return words
}

private let voiceprint = (0..<256).map { Float($0) / 256 }

/// The other side talking, and the mic hearing it through the speakers 80 ms late until 8.3 s,
/// then 300 ms late. Built once, on first use by `write`.
private let lagMove: (theirs: [Float], mic: [Float]) = {
    let theirs = talk(9) + silence(0.7) + talk(6)
    let moveAt = Int(8.3 * 16_000)
    return (theirs, Array(throughTheSpeakers(theirs, lagMs: 80).prefix(moveAt)) + throughTheSpeakers(theirs, lagMs: 300).dropFirst(moveAt))
}()

private func writeMeeting(in dir: URL, micHearsTheSpeakers: Bool = false, systemPause: Double = 0.9) async throws {
    let theirs = silence(3) + tone(2, 0.1) + silence(systemPause) + tone(1.5, 0.1) + silence(0.5)
    let echo = micHearsTheSpeakers ? theirs.map { $0 / 4 } : silence(8)
    try await write(zip(tone(2, 0.3, hz: 660) + silence(6), echo).map(+), .mic, in: dir)
    try await write(theirs, .system, in: dir)
}

@MainActor
@Suite(.serialized) struct MeetingFinalPassTests {
    let lines = EmittedLines()
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent("voice-final-\(UUID().uuidString)")

    private func pass(
        diarize: @escaping MeetingFinalPass.Diarize, dictating: @escaping () -> Bool = { false },
        fail: Bool = false, decoded: @escaping (Int) -> Void = { _ in }, log: ((String) -> Void)? = nil
    ) -> MeetingFinalPass {
        let output = lines.output()
        return MeetingFinalPass(output: output, decode: { samples, _ in
            decoded(samples.count)
            if fail { throw TranscribeError(reason: .asrUnavailable, message: "speech model is not downloaded") }
            let loud = (samples.map(abs).max() ?? 0) > 0.2
            let seconds = Double(samples.count) / 16
            return loud
                ? [TimedWord(text: "Hello", startMs: 0, endMs: seconds / 2), TimedWord(text: "everyone", startMs: seconds / 2, endMs: seconds)]
                : [TimedWord(text: "Hi", startMs: 0, endMs: 2000), TimedWord(text: "again", startMs: 3000, endMs: 4500)]
        }, diarize: diarize, newDetector: { nil }, isDictating: dictating, idle: .milliseconds(5), log: log)
    }

    private func finalized() async throws -> [[String: Any]] {
        let events = try await lines.wait(for: "meeting.finalized")
        return try #require(events.last?["segments"] as? [[String: Any]])
    }

    private func finalSpeakers() async throws -> [[String: Any]] {
        let events = try await lines.wait(for: "meeting.finalized")
        return try #require(events.last?["speakers"] as? [[String: Any]])
    }

    @Test func numbersTheVoicesTheDiarizerFindsInMeetingTime() async throws {
        defer { try? FileManager.default.removeItem(at: dir) }
        try await writeMeeting(in: dir)
        var diarized: [String] = []
        let run = pass(diarize: { url in
            diarized.append(url.lastPathComponent)
            return Diarization(turns: [SpeakerTurn(speaker: "S4", startMs: 3000, endMs: 5000), SpeakerTurn(speaker: "S1", startMs: 6000, endMs: 7500)],
                               voiceprints: ["S4": voiceprint], voiceModel: "synthetic-diarizer@1")
        })
        await run.run(id: "m1", dir: dir, baseMs: 60_000, language: .en)
        let segments = try await finalized()
        #expect(diarized == ["system.pcm"])
        #expect(segments.map { $0["source"] as? String } == ["mic", "system", "system"])
        #expect(segments.map { $0["text"] as? String } == ["Hello everyone", "Hi", "again"])
        #expect(segments.map { $0["speaker"] as? Int } == [nil, 0, 1])
        #expect(segments.map { Int($0["startMs"] as? Double ?? -1) } == [60_000, 63_000, 66_000])
        let speakers = try await finalSpeakers()
        #expect(speakers.map { $0["speaker"] as? Int } == [0, 1])
        #expect(speakers.map { $0["speechMs"] as? Double } == [2000, 1500])
        #expect(speakers.first?["embedding"] as? [Double] == voiceprint.map(Double.init))
        #expect(speakers.last?["embedding"] is NSNull, "no clean voiceprint for the second voice")
        #expect(speakers.allSatisfy { $0["voiceModel"] as? String == "synthetic-diarizer@1" })
    }

    @Test func aTestRunLogsEachVoiceprintForAVerifyRunToRead() async throws {
        defer { try? FileManager.default.removeItem(at: dir) }
        try await writeMeeting(in: dir)
        var logged: [String] = []
        let run = pass(diarize: { _ in
            Diarization(turns: [SpeakerTurn(speaker: "S4", startMs: 3000, endMs: 5000), SpeakerTurn(speaker: "S1", startMs: 6000, endMs: 7500)],
                        voiceprints: ["S4": voiceprint], voiceModel: "synthetic-diarizer@1")
        }, log: { logged.append($0) })
        await run.run(id: "m1", dir: dir, baseMs: 0, language: .en)
        _ = try await finalized()
        #expect(logged == ["meeting m1 speaker 0 spoke 2000 ms, voiceprint: \(voiceprint)", "meeting m1 speaker 1 spoke 1500 ms, voiceprint: none"])
    }

    @Test func theOtherSideHeardThroughTheSpeakersIsNotTranscribedAsTheUser() async throws {
        defer { try? FileManager.default.removeItem(at: dir) }
        try await writeMeeting(in: dir, micHearsTheSpeakers: true)
        let output = lines.output()
        await MeetingFinalPass(output: output, decode: { samples, _ in soundWords(in: samples) }, diarize: { _ in nil }, newDetector: { nil }, isDictating: { false })
            .run(id: "m1", dir: dir, baseMs: 0, language: .en)
        let mic = try await finalized().filter { $0["source"] as? String == "mic" }
        #expect(mic.map { $0["text"] as? String } == ["loud"], "only the user's voice is transcribed as theirs")
        #expect(mic.map { Int($0["endMs"] as? Double ?? -1) } == [2000])
    }

    private func micLines(newDetector: @escaping MeetingTranscription.NewDetector) async throws -> [String] {
        let output = lines.output()
        await MeetingFinalPass(output: output, decode: { samples, _ in soundWords(in: samples) }, diarize: { _ in nil },
                               newDetector: newDetector, isDictating: { false })
            .run(id: "m1", dir: dir, baseMs: 0, language: .en)
        return try await finalized().filter { $0["source"] as? String == "mic" }
            .map { "\($0["text"] as? String ?? "?")@\(Int($0["startMs"] as? Double ?? -1))" }
    }

    private nonisolated static let voiceThenKnock = tone(2, 0.3, hz: 660) + silence(2) + tone(0.3, 0.3, hz: 660) + silence(1.7)

    @Test func aSoundTheVoiceDetectorHearsNoVoiceInIsNotTranscribedAsTheUser() async throws {
        defer { try? FileManager.default.removeItem(at: dir) }
        try await write(Self.voiceThenKnock, .mic, in: dir)
        let mic = try await micLines(newDetector: { ScriptedDetector(voiced: [0..<32_000]) })
        #expect(mic == ["loud@0"])
    }

    @Test func withoutAVoiceDetectorEverySoundOnTheMicIsStillTranscribed() async throws {
        defer { try? FileManager.default.removeItem(at: dir) }
        try await write(Self.voiceThenKnock, .mic, in: dir)
        let mic = try await micLines(newDetector: { nil })
        #expect(mic == ["loud@0", "loud@4000"])
    }

    @Test func theVoiceDetectorHearsTheMicInOrderFromOneWindowToTheNext() async throws {
        defer { try? FileManager.default.removeItem(at: dir) }
        try await write(tone(2, 0.3, hz: 660) + silence(119) + tone(0.3, 0.3, hz: 660) + silence(1), .mic, in: dir)
        let detector = ScriptedDetector(voiced: [0..<32_000, 961_600..<966_400])
        let mic = try await micLines(newDetector: { detector })
        #expect(mic == ["loud@0"])
    }

    @Test func aDictationThatStartsWhileTheGateRunsHoldsTheDecode() async throws {
        defer { try? FileManager.default.removeItem(at: dir) }
        try await writeMeeting(in: dir, micHearsTheSpeakers: true)
        var dictating = false
        var looks = 0
        var decodes = 0
        var decodedWhileDictating = 0
        let output = lines.output()
        let finalPass = MeetingFinalPass(output: output, decode: { samples, _ in
            decodes += 1
            if dictating { decodedWhileDictating += 1 }
            return soundWords(in: samples)
        }, diarize: { _ in nil }, newDetector: { nil }, isDictating: {
            looks += 1
            if looks == 1 { dictating = true; return false }
            return dictating
        }, idle: .milliseconds(5))
        let run = Task { await finalPass.run(id: "m1", dir: dir, baseMs: 0, language: .en) }
        try await until { looks > 1 || decodes > 0 }
        dictating = false
        await run.value
        #expect(decodedWhileDictating == 0)
        #expect(try await finalized().map { $0["text"] as? String } == ["loud", "soft", "soft"])
    }

    @Test func withoutDiarizationTheSystemSideStaysOneVoice() async throws {
        defer { try? FileManager.default.removeItem(at: dir) }
        try await writeMeeting(in: dir)
        await pass(diarize: { _ in nil }).run(id: "m1", dir: dir, baseMs: 0, language: .en)
        let segments = try await finalized()
        #expect(segments.filter { $0["source"] as? String == "system" }.count == 2)
        #expect(segments.allSatisfy { $0["speaker"] is NSNull })
        #expect(try await finalSpeakers().isEmpty)
    }

    @Test func aDecodeThatFailsReportsTheFailureAndNoTranscript() async throws {
        defer { try? FileManager.default.removeItem(at: dir) }
        try await writeMeeting(in: dir)
        await pass(diarize: { _ in nil }, fail: true).run(id: "m1", dir: dir, baseMs: 0, language: .en)
        let failed = try await lines.wait(for: "meeting.finalizeFailed")
        #expect(failed.last?["reason"] as? String == "transcript")
        #expect(failed.last?["message"] as? String == "speech model is not downloaded")
        #expect(lines.snapshot().allSatisfy { $0["type"] as? String != "meeting.finalized" })
    }

    @Test func aDiarizerThatFailsStillDeliversTheFinalTranscriptAsOneVoice() async throws {
        defer { try? FileManager.default.removeItem(at: dir) }
        try await writeMeeting(in: dir)
        await pass(diarize: { _ in throw Unavailable() }).run(id: "m1", dir: dir, baseMs: 0, language: .en)
        let segments = try await finalized()
        #expect(segments.map { $0["text"] as? String } == ["Hello everyone", "Hi", "again"])
        #expect(segments.allSatisfy { $0["speaker"] is NSNull })
        #expect(try await finalSpeakers().isEmpty)
        #expect(lines.snapshot().allSatisfy { $0["type"] as? String != "meeting.finalizeFailed" })
    }

    @Test func eachRunOfSpeechIsDecodedOnItsOwnAndTheSilenceBetweenNeverReachesTheModel() async throws {
        defer { try? FileManager.default.removeItem(at: dir) }
        try await writeMeeting(in: dir, systemPause: 3)
        var decoded: [Int] = []
        await pass(diarize: { _ in nil }, decoded: { decoded.append($0) }).run(id: "m1", dir: dir, baseMs: 0, language: .en)
        _ = try await finalized()
        #expect(decoded == [2 * 16_000, 2 * 16_000, Int(1.5 * 16_000)],
                "the user's tone, then each system turn on its own, without the three seconds between them")
    }

    @Test func dictationHoldsEveryDecodeAndTheDiarizer() async throws {
        defer { try? FileManager.default.removeItem(at: dir) }
        try await writeMeeting(in: dir)
        var dictating = true
        var decodes = 0
        var diarizations = 0
        let run = Task {
            await pass(diarize: { _ in diarizations += 1; return nil }, dictating: { dictating }, decoded: { _ in decodes += 1 })
                .run(id: "m1", dir: dir, baseMs: 0, language: .en)
        }
        try await Task.sleep(for: .milliseconds(100))
        #expect(decodes == 0)
        dictating = false
        await run.value
        #expect(decodes == 2)
        #expect(diarizations == 1)
    }
}

@MainActor
@Suite(.serialized) struct MeetingPartialTests {
    @Test func theOtherSideHeardThroughTheSpeakersShowsNoPartialAsTheUser() async throws {
        let lines = EmittedLines()
        let output = lines.output()
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("voice-partial-\(UUID().uuidString)")
        defer { try? FileManager.default.removeItem(at: dir) }
        try await write(tone(3, 0.1), .system, in: dir)
        try await write(tone(3, 0.1).map { $0 / 4 }, .mic, in: dir)
        let job = MeetingTranscription(id: "m1", output: output, decode: { samples, _ in spokenWords("words", in: samples) },
                                       newDetector: { nil }, isDictating: { false }, idle: .milliseconds(5))
        defer { job.cancel() }
        job.update(dir: dir, baseMs: 0, fromMs: MeetingCursor(mic: 0, system: 0), language: .en)
        job.record([.mic, .system])
        let partial = try await lines.wait(for: "meeting.partial").first { $0["type"] as? String == "meeting.partial" }
        #expect(partial?["source"] as? String == "system")
        try await Task.sleep(for: .milliseconds(100))
        #expect(lines.snapshot().allSatisfy { $0["type"] as? String != "meeting.partial" || $0["source"] as? String == "system" })
    }

    @Test func unfinishedSpeechShowsAsAPartialThatTheSegmentClears() async throws {
        let lines = EmittedLines()
        let output = lines.output()
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("voice-partial-\(UUID().uuidString)")
        defer { try? FileManager.default.removeItem(at: dir) }
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let mic = try PcmWriter(url: dir.appendingPathComponent("mic.pcm"))
        try mic.append((0..<3 * 16_000).map { 0.3 * sin(Float($0) * 2 * .pi * 440 / 16_000) })
        let job = MeetingTranscription(id: "m1", output: output, decode: { samples, _ in spokenWords("words \(samples.count / 16_000)", in: samples) },
                                       newDetector: { nil }, isDictating: { false }, idle: .milliseconds(5))
        job.update(dir: dir, baseMs: 0, fromMs: MeetingCursor(mic: 0, system: 0), language: .en)
        job.record([.mic])
        let partial = try await lines.wait(for: "meeting.partial").first { $0["type"] as? String == "meeting.partial" }
        #expect(partial?["source"] as? String == "mic")
        #expect(partial?["text"] as? String == "words 3")
        #expect(lines.snapshot().allSatisfy { $0["type"] as? String != "meeting.segment" })

        try mic.append([Float](repeating: 0, count: 16_000))
        try mic.close()
        job.drain()
        _ = try await lines.wait(for: "meeting.drained")
        let events = lines.snapshot().compactMap { $0["type"] as? String }.filter { $0 != "log" }
        let partials = lines.snapshot().filter { $0["type"] as? String == "meeting.partial" }.compactMap { $0["text"] as? String }
        #expect(partials.last == "")
        #expect(events.firstIndex(of: "meeting.segment").map { $0 < events.lastIndex(of: "meeting.partial")! } == true)
        #expect(lines.snapshot().contains { $0["type"] as? String == "meeting.segment" && $0["source"] as? String == "mic" })
    }

    @Test func theUsersVoiceOverTheOtherSideShowsAsAPartialUpToTheNewestAudio() async throws {
        let lines = EmittedLines()
        let output = lines.output()
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("voice-partial-\(UUID().uuidString)")
        defer { try? FileManager.default.removeItem(at: dir) }
        try await write(talk(7), .system, in: dir)
        try await write(zip(throughTheSpeakers(talk(7), lagMs: 80), silence(1) + tone(6, 0.3, hz: 660)).map(+), .mic, in: dir)
        let job = MeetingTranscription(id: "m1", output: output, decode: { samples, _ in spokenWords("\(samples.count / 16) ms", in: samples) },
                                       newDetector: { nil }, isDictating: { false }, idle: .milliseconds(5))
        defer { job.cancel() }
        job.update(dir: dir, baseMs: 0, fromMs: MeetingCursor(mic: 0, system: 0), language: .en)
        job.record([.mic, .system])
        let mine = { lines.snapshot().filter { $0["type"] as? String == "meeting.partial" && $0["source"] as? String == "mic" } }
        try await until { !mine().isEmpty }
        #expect(mine().first?["text"] as? String == "6250 ms")
    }

    @Test func aLegOnNewFilesAfterTheAudioWasDeletedShowsItsUnfinishedSpeech() async throws {
        let lines = EmittedLines()
        let output = lines.output()
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("voice-partial-\(UUID().uuidString)")
        defer { try? FileManager.default.removeItem(at: dir) }
        let job = MeetingTranscription(id: "m1", output: output, decode: { samples, _ in spokenWords("words \(samples.count / 16_000)", in: samples) },
                                       newDetector: { nil }, isDictating: { false }, idle: .milliseconds(5))
        defer { job.cancel() }
        let partials = { lines.snapshot().filter { $0["type"] as? String == "meeting.partial" }.compactMap { $0["text"] as? String } }

        try await write(tone(10, 0.3), .mic, in: dir)
        job.update(dir: dir, baseMs: 0, fromMs: MeetingCursor(mic: 0, system: 0), language: .en)
        job.record([.mic])
        try await until { partials().contains("words 10") }
        try await write(silence(1), .mic, in: dir)
        job.drain()
        _ = try await lines.wait(for: "meeting.drained")

        try FileManager.default.removeItem(at: MeetingSource.mic.file(in: dir))
        try await write(tone(3, 0.3), .mic, in: dir)
        job.update(dir: dir, baseMs: 60_000, fromMs: MeetingCursor(mic: 60_000, system: 60_000), language: .en)
        job.record([.mic])
        try? await until { partials().contains("words 3") }
        #expect(partials().last == "words 3", "the new leg's speech shows while it is still being said")
    }
}

private final class PausingDetector: VoiceDetector, @unchecked Sendable {
    private let state = OSAllocatedUnfairLock(initialState: (armed: false, paused: false, released: false))
    var paused: Bool { state.withLock { $0.paused } }
    func arm() { state.withLock { $0.armed = true } }
    func release() { state.withLock { $0.released = true } }

    func hear(_ samples: [Float]) async -> (probabilities: [Float], next: any VoiceDetector)? {
        let holds = state.withLock { state in
            guard state.armed, !state.released else { return false }
            state.paused = true
            return true
        }
        while holds, !state.withLock({ $0.released }) { try? await Task.sleep(for: .milliseconds(2)) }
        return ([Float](repeating: 1, count: (samples.count + VoiceActivity.chunkSamples - 1) / VoiceActivity.chunkSamples), self)
    }
}

@MainActor
@Suite(.serialized) struct MeetingLiveGateTests {
    let lines = EmittedLines()
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent("voice-live-\(UUID().uuidString)")

    private func job(
        newDetector: @escaping MeetingTranscription.NewDetector = { nil }, isDictating: @escaping () -> Bool = { false },
        decoded: @escaping () throws -> Void = {}
    ) -> MeetingTranscription {
        let output = lines.output()
        let job = MeetingTranscription(id: "m1", output: output, decode: { samples, _ in
            try decoded()
            return spokenWords("words", in: samples)
        }, newDetector: newDetector, isDictating: isDictating, idle: .milliseconds(5), retry: .milliseconds(5))
        job.update(dir: dir, baseMs: 0, fromMs: MeetingCursor(mic: 0, system: 0), language: .en)
        return job
    }

    private func micEvents() -> [String] {
        lines.snapshot().filter { $0["source"] as? String == "mic" }.compactMap { $0["type"] as? String }
    }

    private func micSegments() -> [String] {
        lines.snapshot().filter { $0["type"] as? String == "meeting.segment" && $0["source"] as? String == "mic" }
            .map { "\(Int($0["startMs"] as? Double ?? -1))-\(Int($0["endMs"] as? Double ?? -1))" }
    }

    private nonisolated static let voiceThenKnock = tone(2, 0.3, hz: 660) + silence(2) + tone(0.3, 0.3, hz: 660) + silence(1.5)
    private let hearsTheVoice = ScriptedDetector(voiced: [0..<32_000])

    @Test func aSoundTheVoiceDetectorHearsNoVoiceInShowsAsNoSegment() async throws {
        defer { try? FileManager.default.removeItem(at: dir) }
        try await write(Self.voiceThenKnock, .mic, in: dir)
        let job = job(newDetector: { hearsTheVoice })
        defer { job.cancel() }
        job.drain()
        _ = try await lines.wait(for: "meeting.drained")
        #expect(micSegments() == ["0-2000"])
    }

    @Test func withoutAVoiceDetectorEverySoundOnTheMicStillShows() async throws {
        defer { try? FileManager.default.removeItem(at: dir) }
        try await write(Self.voiceThenKnock, .mic, in: dir)
        let job = job()
        defer { job.cancel() }
        job.drain()
        _ = try await lines.wait(for: "meeting.drained")
        #expect(micSegments() == ["0-2000", "4000-4300"])
    }

    @Test func aSoundTheVoiceDetectorHearsNoVoiceInShowsAsNoPartial() async throws {
        defer { try? FileManager.default.removeItem(at: dir) }
        try await write(silence(0.3) + tone(0.3, 0.3, hz: 660) + silence(0.5), .mic, in: dir)
        let hearsNoVoice = ScriptedDetector(voiced: [])
        let job = job(newDetector: { hearsNoVoice })
        defer { job.cancel() }
        job.record([.mic])
        try await until { hearsNoVoice.asked.withLock { $0 } > 0 || !micEvents().isEmpty }
        job.drain()
        _ = try await lines.wait(for: "meeting.drained")
        #expect(micEvents() == [])
    }

    @Test func aPartialLeavesTheVoiceDetectorWhereTheWindowStarts() async throws {
        defer { try? FileManager.default.removeItem(at: dir) }
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let mic = try PcmWriter(url: MeetingSource.mic.file(in: dir))
        try mic.append(tone(3, 0.3, hz: 660))
        let job = job(newDetector: { ScriptedDetector(voiced: [0..<48_000]) })
        defer { job.cancel() }
        job.record([.mic])
        _ = try await lines.wait(for: "meeting.partial")
        try mic.append(silence(2) + tone(0.3, 0.3, hz: 660) + silence(1.5))
        try mic.close()
        job.drain()
        _ = try await lines.wait(for: "meeting.drained")
        #expect(micSegments() == ["0-3000"])
    }

    @Test func aWindowDecodedAgainAfterAFailureIsHeardByTheSameVoiceDetector() async throws {
        defer { try? FileManager.default.removeItem(at: dir) }
        try await write(Self.voiceThenKnock, .mic, in: dir)
        var decodes = 0
        let job = job(newDetector: { hearsTheVoice }, decoded: {
            decodes += 1
            if decodes == 1 { throw TranscribeError(reason: .unknown, message: "the speech model stumbled") }
        })
        defer { job.cancel() }
        job.record([.mic])
        try await until { !micSegments().isEmpty }
        job.drain()
        _ = try await lines.wait(for: "meeting.drained")
        #expect(micSegments() == ["0-2000"])
        #expect(decodes == 2)
    }

    @Test func aLegOnNewFilesIsHeardByANewVoiceDetector() async throws {
        defer { try? FileManager.default.removeItem(at: dir) }
        try await write(Self.voiceThenKnock, .mic, in: dir)
        let job = job(newDetector: { hearsTheVoice })
        defer { job.cancel() }
        job.drain()
        _ = try await lines.wait(for: "meeting.drained")

        try FileManager.default.removeItem(at: MeetingSource.mic.file(in: dir))
        try await write(Self.voiceThenKnock, .mic, in: dir)
        job.update(dir: dir, baseMs: 60_000, fromMs: MeetingCursor(mic: 60_000, system: 60_000), language: .en)
        job.drain()
        try await until { lines.snapshot().filter { $0["type"] as? String == "meeting.drained" }.count == 2 }
        #expect(micSegments() == ["0-2000", "60000-62000"])
    }

    @Test(arguments: [0, 1600, 12_800])
    func theEchoShowsAsNeitherPartialNorSegmentWhileSystemAudioLagsTheMic(lagFrames: Int) async throws {
        defer { try? FileManager.default.removeItem(at: dir) }
        try await write(Array(tone(3, 0.1).dropLast(lagFrames)), .system, in: dir)
        try await write(tone(3, 0.1).map { $0 / 4 } + silence(1), .mic, in: dir)
        let job = job()
        defer { job.cancel() }
        job.record([.mic, .system])
        _ = try await lines.wait(for: "meeting.partial")
        try await Task.sleep(for: .milliseconds(300))
        #expect(micEvents().isEmpty)
    }

    @Test func anEchoWhoseLagJustMovedShowsAsNeitherPartialNorSegment() async throws {
        defer { try? FileManager.default.removeItem(at: dir) }
        let live = Int(9.9 * 16_000)
        try await write(Array(lagMove.theirs.prefix(live)), .system, in: dir)
        try await write(Array(lagMove.mic.prefix(live)), .mic, in: dir)
        var looks = 0
        let job = job(isDictating: {
            looks += 1
            return false
        })
        defer { job.cancel() }
        job.record([.mic, .system])
        try await until { lines.snapshot().contains { $0["type"] as? String == "meeting.segment" && $0["source"] as? String == "system" } }
        let seen = looks
        try await until { looks >= seen + 4 }

        try await write(Array(lagMove.theirs.dropFirst(live)), .system, in: dir)
        try await write(Array(lagMove.mic.dropFirst(live)), .mic, in: dir)
        job.drain()
        _ = try await lines.wait(for: "meeting.drained")
        #expect(micSegments() == [], "the user said nothing")
        #expect(micEvents() == [])
    }

    @Test func anEchoWhoseLagJustMovedWaitsForTheMicWhenSystemAudioIsAhead() async throws {
        defer { try? FileManager.default.removeItem(at: dir) }
        try await write(lagMove.theirs, .system, in: dir)
        try await write(Array(lagMove.mic.prefix(Int(9.9 * 16_000))), .mic, in: dir)
        var looks = 0
        let job = job(isDictating: {
            looks += 1
            return false
        })
        defer { job.cancel() }
        job.record([.mic, .system])
        try await until { lines.snapshot().contains { $0["type"] as? String == "meeting.segment" && $0["source"] as? String == "system" } }
        let seen = looks
        try await until { looks >= seen + 4 }
        #expect(micEvents() == [], "the user said nothing")
    }

    @Test func anEchoGatedBeforeTheLagMoveShowedWaitsWhenTheLegEndsMeanwhile() async throws {
        defer { try? FileManager.default.removeItem(at: dir) }
        let live = Int(9.9 * 16_000)
        try await write(Array(lagMove.theirs.prefix(live)), .system, in: dir)
        try await write(Array(lagMove.mic.prefix(live)), .mic, in: dir)
        let pause = PausingDetector()
        let job = job(newDetector: { pause })
        defer { job.cancel() }
        job.record([.mic, .system])
        try await until { lines.snapshot().contains { $0["type"] as? String == "meeting.segment" && $0["source"] as? String == "system" } }
        pause.arm()
        try await until { pause.paused }

        try await write(Array(lagMove.theirs.dropFirst(live)), .system, in: dir)
        try await write(Array(lagMove.mic.dropFirst(live)), .mic, in: dir)
        job.drain()
        pause.release()
        _ = try await lines.wait(for: "meeting.drained")
        #expect(micSegments() == [], "the user said nothing")
        #expect(micEvents() == [])
    }

    @Test func anAnswerRightAfterTheOtherSideShowsWithoutWaiting() async throws {
        defer { try? FileManager.default.removeItem(at: dir) }
        try await write(talk(2.8) + silence(1.6), .system, in: dir)
        try await write(zip(throughTheSpeakers(talk(2.8) + silence(1.6), lagMs: 80), silence(3) + tone(0.7, 0.3, hz: 660) + silence(0.7)).map(+), .mic, in: dir)
        var looks = 0
        let job = job(isDictating: {
            looks += 1
            return false
        })
        defer { job.cancel() }
        job.record([.mic, .system])
        try await until { lines.snapshot().contains { $0["type"] as? String == "meeting.segment" && $0["source"] as? String == "system" } }
        let seen = looks
        try await until { looks >= seen + 4 }
        #expect(micSegments() == ["3000-3700"])
    }

    @Test func aLegWithoutSystemAudioAfterOneWithItKeepsTranscribingTheMic() async throws {
        defer { try? FileManager.default.removeItem(at: dir) }
        try await write(silence(3), .system, in: dir)
        try await write(tone(4, 0.3) + silence(1), .mic, in: dir)
        let job = job()
        defer { job.cancel() }
        job.record([.mic])
        let segment = try await lines.wait(for: "meeting.segment").first { $0["type"] as? String == "meeting.segment" }
        #expect(segment?["source"] as? String == "mic")
    }

    @Test(arguments: ["window", "partial"])
    func aDictationThatStartsWhileTheGateRunsHoldsTheDecode(shown: String) async throws {
        defer { try? FileManager.default.removeItem(at: dir) }
        try await write(tone(3, 0.1), .system, in: dir)
        try await write(tone(3, 0.3, hz: 660) + (shown == "window" ? silence(1) : []), .mic, in: dir)
        var dictating = false
        var looks = 0
        var decodes = 0
        var decodedWhileDictating = 0
        let job = job(isDictating: {
            looks += 1
            if looks == 1 { dictating = true; return false }
            return dictating
        }, decoded: {
            decodes += 1
            if dictating { decodedWhileDictating += 1 }
        })
        defer { job.cancel() }
        if shown == "window" { job.drain() } else { job.record([.mic, .system]) }
        try await until { looks > 1 || decodes > 0 }
        dictating = false
        _ = try await lines.wait(for: shown == "window" ? "meeting.drained" : "meeting.partial")
        #expect(decodedWhileDictating == 0)
    }
}
