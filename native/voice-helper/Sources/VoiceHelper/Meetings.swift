import Foundation
import VoiceHelperCore

@MainActor
final class Meetings {
    private let output: Output
    private let devices: AudioInputDevices
    private let source: MeetingAudioSource
    private let hardware: MeetingHardware
    private let decode: MeetingTranscription.Decode
    private let newDetector: MeetingTranscription.NewDetector
    private let isDictating: () -> Bool
    private let isCapturingDictation: () -> Bool
    private let finalPass: MeetingFinalPass
    private var legs: [String: MeetingCapture] = [:]
    private var jobs: [String: MeetingTranscription] = [:]
    private var finals: [String: Task<Void, Never>] = [:]
    private var lastFinal: Task<Void, Never>?

    init(output: Output, devices: AudioInputDevices, source: MeetingAudioSource, decode: @escaping MeetingTranscription.Decode,
         newDetector: @escaping MeetingTranscription.NewDetector, finalPass: MeetingFinalPass, isDictating: @escaping () -> Bool,
         isCapturingDictation: @escaping () -> Bool, hardware: MeetingHardware = .mac) {
        self.output = output
        self.devices = devices
        self.source = source
        self.hardware = hardware
        self.decode = decode
        self.newDetector = newDetector
        self.finalPass = finalPass
        self.isDictating = isDictating
        self.isCapturingDictation = isCapturingDictation
    }

    func start(id: String, start: Int, dir: String, baseMs: Double, fromMs: MeetingCursor, language: DictationLanguage,
               microphone: Microphone?) {
        guard legs[id] == nil else { return output.log(.error, "meeting.start \(id) ignored: already recording") }
        let folder = URL(fileURLWithPath: dir)
        guard (try? folder.resourceValues(forKeys: [.isDirectoryKey]))?.isDirectory == true else {
            return output.emit(.meetingFailed(id: id, start: start, message: "the meeting folder is gone"))
        }
        let job = job(id: id, dir: folder, baseMs: baseMs, fromMs: fromMs, language: language)
        let leg = MeetingCapture(dir: folder, microphone: microphone, source: source, output: output, devices: devices,
                                 isCapturingDictation: isCapturingDictation, onFailed: { [weak self, output] message in
            self?.legs[id] = nil
            job.drain()
            output.emit(.meetingFailed(id: id, start: start, message: message))
        }, onLost: { [weak self, output] loss in
            self?.legs[id] = nil
            job.drain()
            output.emit(.meetingLost(id: id, start: start, source: loss.source, reason: loss.reason))
        }, hardware: hardware)
        do {
            let states = try leg.start()
            legs[id] = leg
            job.record(states.system == .active ? [.mic, .system] : [.mic])
            output.emit(.meetingStarted(id: id, start: start, atMs: baseMs + PcmFile.milliseconds(leg.startFrames), mic: states.mic,
                                        system: states.system))
        } catch {
            leg.stop()
            job.drain()
            output.emit(.meetingFailed(id: id, start: start, message: error.message))
        }
    }

    func stop(id: String) {
        legs.removeValue(forKey: id)?.stop()
        guard let job = jobs[id] else { return output.emit(.meetingDrained(id: id, failure: nil)) }
        job.drain()
    }

    func cancel(id: String) {
        legs.removeValue(forKey: id)?.stop()
        jobs.removeValue(forKey: id)?.cancel()
        finals.removeValue(forKey: id)?.cancel()
    }

    func transcribe(id: String, dir: String, baseMs: Double, fromMs: MeetingCursor, language: DictationLanguage) {
        let job = job(id: id, dir: URL(fileURLWithPath: dir), baseMs: baseMs, fromMs: fromMs, language: language)
        if legs[id] == nil { job.drain() }
    }

    func finalize(id: String, dir: String, baseMs: Double, language: DictationLanguage) {
        guard finals[id] == nil else { return }
        let previous = lastFinal
        let pass = finalPass
        let task = Task(priority: .medium) { [weak self] in
            await previous?.value
            guard !Task.isCancelled else { return }
            await pass.run(id: id, dir: URL(fileURLWithPath: dir), baseMs: baseMs, language: language)
            self?.finals[id] = nil
        }
        finals[id] = task
        lastFinal = task
    }

    func shutdown() {
        legs.values.forEach { $0.stop() }
        legs = [:]
        jobs.values.forEach { $0.cancel() }
        jobs = [:]
        finals.values.forEach { $0.cancel() }
        finals = [:]
    }

    private func job(id: String, dir: URL, baseMs: Double, fromMs: MeetingCursor, language: DictationLanguage) -> MeetingTranscription {
        let job = jobs[id] ?? MeetingTranscription(id: id, output: output, decode: decode, newDetector: newDetector, isDictating: isDictating)
        jobs[id] = job
        job.update(dir: dir, baseMs: baseMs, fromMs: fromMs, language: language)
        return job
    }
}

@MainActor
final class MeetingTranscription {
    typealias Decode = (_ samples: [Float], _ language: DictationLanguage) async throws -> [TimedWord]
    typealias NewDetector = () async -> (any VoiceDetector)?

    private let id: String
    private let output: Output
    private let decode: Decode
    private let newDetector: NewDetector
    private let isDictating: () -> Bool
    private let idle: Duration
    private let retry: Duration
    private var dir = URL(fileURLWithPath: "/")
    private var baseMs = 0.0
    private var language = DictationLanguage.auto
    private var cursor: [MeetingSource: Int] = [.mic: 0, .system: 0]
    private var detectors: [MeetingSource: any VoiceDetector] = [:]
    private var saidUnconfirmed = false
    private var recording: Set<MeetingSource> = []
    private var loop: Task<Void, Never>?
    private var partialEnd: [MeetingSource: Int] = [:]
    private var showing: Set<MeetingSource> = []

    init(id: String, output: Output, decode: @escaping Decode, newDetector: @escaping NewDetector, isDictating: @escaping () -> Bool,
         idle: Duration = .milliseconds(300), retry: Duration = .seconds(5)) {
        self.id = id
        self.output = output
        self.decode = decode
        self.newDetector = newDetector
        self.isDictating = isDictating
        self.idle = idle
        self.retry = retry
    }

    func update(dir: URL, baseMs: Double, fromMs: MeetingCursor, language: DictationLanguage) {
        if baseMs != self.baseMs || dir.path != self.dir.path {
            cursor = [.mic: 0, .system: 0]
            detectors = [:]
            partialEnd = [:]
        }
        self.dir = dir
        self.baseMs = baseMs
        self.language = language
        for source in [MeetingSource.mic, .system] {
            cursor[source] = max(cursor[source] ?? 0, PcmFile.frames(milliseconds: fromMs[source] - baseMs))
        }
    }

    func record(_ sources: Set<MeetingSource>) {
        recording = sources
        run()
    }

    func drain() {
        recording = []
        run()
    }

    func cancel() {
        loop?.cancel()
        loop = nil
    }

    private func run() {
        guard loop == nil else { return }
        loop = Task(priority: .medium) { [weak self] in
            await self?.work()
            self?.loop = nil
        }
    }

    private func work() async {
        while !Task.isCancelled {
            if isDictating() {
                try? await Task.sleep(for: idle)
                continue
            }
            do {
                // The scan suspends, so a drain can arrive during it. Only a scan that already read
                // the files as ended may report them drained.
                let ended = recording.isEmpty
                guard let window = try await nextWindow(ended: ended) else {
                    if !recording.isEmpty {
                        if let partial = await nextPartial(), !isDictating() {
                            await showPartial(partial)
                        } else {
                            try? await Task.sleep(for: idle)
                        }
                        continue
                    }
                    guard ended else { continue }
                    for source in showing { clearPartial(source) }
                    output.emit(.meetingDrained(id: id, failure: nil))
                    return
                }
                try Task.checkCancellation()
                if isDictating() { continue }
                try await transcribe(window)
            } catch is CancellationError {
                return
            } catch {
                let message = (error as? TranscribeError)?.message ?? "\(error)"
                guard !recording.isEmpty else {
                    output.emit(.meetingDrained(id: id, failure: message))
                    return
                }
                output.log(.error, "meeting transcription failed, retrying: \(message)")
                try? await Task.sleep(for: retry)
            }
        }
    }

    private struct Window {
        let source: MeetingSource
        let offset: Int
        let heard: HeardAudio
    }

    private struct Partial {
        let source: MeetingSource
        let samples: [Float]
    }

    private func nextWindow(ended: Bool) async throws -> Window? {
        let sources = [MeetingSource.mic, .system].sorted { (cursor[$0] ?? 0) < (cursor[$1] ?? 0) }
        for source in sources {
            let offset = cursor[source] ?? 0
            let end = end(of: source)
            let available = end - offset
            guard available > 0, let cut = (try? await source.liveWindow(in: dir, offset: offset, available: available, ended: ended)) ?? nil
            else { continue }
            let settle = settleBound(of: source, end: end)
            let heard = try await listen(to: source, offset: offset, count: cut)
            guard try await settled(heard, offset: offset, before: settle) == heard.samples.count else { continue }
            return Window(source: source, offset: offset, heard: heard)
        }
        return nil
    }

    private func transcribe(_ window: Window) async throws {
        if let speech = window.heard.speech {
            let startMs = meetingMs(window.offset)
            let words = try await decode(window.heard.samples, language).map { $0.shifted(by: startMs) }
            try Task.checkCancellation()
            if !words.isEmpty {
                output.emit(.meetingSegment(id: id, source: window.source, startMs: meetingMs(window.offset + speech.lowerBound),
                                            endMs: meetingMs(window.offset + speech.upperBound), text: Self.text(words)))
            }
        }
        cursor[window.source] = window.offset + window.heard.samples.count
        detectors[window.source] = window.heard.detector
        clearPartial(window.source)
    }

    private func listen(to source: MeetingSource, offset: Int, count: Int) async throws -> HeardAudio {
        var detector = detectors[source]
        if detector == nil { detector = await newDetector() }
        let heard = try await source.listen(in: dir, offset: offset, count: count, detector: detector)
        if source == .mic, heard.detector == nil, !saidUnconfirmed {
            saidUnconfirmed = true
            output.log(.error, "meeting \(id): no voice detector, so every sound on the mic is transcribed")
        }
        return heard
    }

    private func settleBound(of source: MeetingSource, end: Int) -> Int? {
        source == .mic && recording.contains(.system) ? end : nil
    }

    private func settled(_ heard: HeardAudio, offset: Int, before bound: Int?) async throws -> Int {
        guard let bound, heard.speech != nil else { return heard.samples.count }
        return try await EchoGate.settled(heard.samples, offset: offset, heardEnd: bound,
                                    mic: MeetingSource.mic.file(in: dir), system: MeetingSource.system.file(in: dir))
    }

    private func nextPartial() async -> Partial? {
        for source in [MeetingSource.mic, .system] {
            let offset = cursor[source] ?? 0
            let end = end(of: source)
            guard end - max(offset, partialEnd[source] ?? 0) >= Self.partialSamples else { continue }
            let count = min(end - offset, MeetingChunker.windowSamples)
            partialEnd[source] = offset + count
            let settle = settleBound(of: source, end: end)
            guard let heard = try? await listen(to: source, offset: offset, count: count), let speech = heard.speech,
                  let upTo = try? await settled(heard, offset: offset, before: settle), speech.lowerBound < upTo
            else { continue }
            return Partial(source: source, samples: Array(heard.samples.prefix(upTo)))
        }
        return nil
    }

    private func end(of source: MeetingSource) -> Int {
        let frames = PcmFile.frames(at: source.file(in: dir))
        guard source == .mic, recording.contains(.system) else { return frames }
        return min(frames, PcmFile.frames(at: MeetingSource.system.file(in: dir)))
    }

    private static let partialSamples = PcmFile.sampleRate

    private func showPartial(_ partial: Partial) async {
        guard let words = try? await decode(partial.samples, language), !Task.isCancelled, !words.isEmpty else { return }
        let text = Self.text(words)
        showing.insert(partial.source)
        output.emit(.meetingPartial(id: id, source: partial.source, text: text))
    }

    private func clearPartial(_ source: MeetingSource) {
        guard showing.remove(source) != nil else { return }
        output.emit(.meetingPartial(id: id, source: source, text: ""))
    }

    private func meetingMs(_ frames: Int) -> Double {
        baseMs + PcmFile.milliseconds(frames)
    }

    private static func text(_ words: [TimedWord]) -> String {
        words.map(\.text).joined(separator: " ")
    }
}

@MainActor
final class MeetingFinalPass {
    typealias DecodeWords = (_ samples: [Float], _ language: DictationLanguage) async throws -> [TimedWord]
    typealias Diarize = (_ url: URL) async throws -> Diarization?

    private let output: Output
    private let decode: DecodeWords
    private let diarize: Diarize
    private let newDetector: MeetingTranscription.NewDetector
    private let isDictating: () -> Bool
    private let idle: Duration
    private let log: ((String) -> Void)?

    /// `log` is for test mode only: it receives each speaker's voiceprint, which the desktop does
    /// not keep, so a verify run can read it.
    init(output: Output, decode: @escaping DecodeWords, diarize: @escaping Diarize, newDetector: @escaping MeetingTranscription.NewDetector,
         isDictating: @escaping () -> Bool, idle: Duration = .milliseconds(300), log: ((String) -> Void)? = nil) {
        self.output = output
        self.decode = decode
        self.diarize = diarize
        self.newDetector = newDetector
        self.isDictating = isDictating
        self.idle = idle
        self.log = log
    }

    func run(id: String, dir: URL, baseMs: Double, language: DictationLanguage) async {
        do {
            let mic = try await words(of: .mic, id: id, in: dir, baseMs: baseMs, language: language)
            let system = try await words(of: .system, id: id, in: dir, baseMs: baseMs, language: language)
            var diarization: Diarization?
            if !system.isEmpty {
                try await dictationDone()
                do {
                    diarization = try await diarize(MeetingSource.system.file(in: dir))?.shifted(by: baseMs)
                } catch {
                    try Task.checkCancellation()
                    output.log(.error, "meeting \(id) final pass: speakers left as one voice: \(error.localizedDescription)")
                }
            }
            try Task.checkCancellation()
            let transcript = FinalTranscript.segments(mic: mic, system: system, turns: diarization?.turns)
            let speakers = diarization.map { FinalTranscript.speakers(numbers: transcript.numbers, diarization: $0) } ?? []
            output.emit(.meetingFinalized(id: id, segments: transcript.segments, speakers: speakers))
            for speaker in speakers {
                log?("meeting \(id) speaker \(speaker.speaker) spoke \(String(format: "%.0f", speaker.speechMs)) ms, voiceprint: \(speaker.embedding.map { "\($0)" } ?? "none")")
            }
        } catch is CancellationError {
            return
        } catch {
            output.emit(.meetingFinalizeFailed(id: id, reason: .transcript, message: (error as? TranscribeError)?.message ?? "\(error)"))
        }
    }

    private func words(of source: MeetingSource, id: String, in dir: URL, baseMs: Double, language: DictationLanguage) async throws -> [TimedWord] {
        let url = source.file(in: dir)
        let total = PcmFile.frames(at: url)
        var offset = 0
        var words: [TimedWord] = []
        var detector: (any VoiceDetector)?
        var saidUnconfirmed = false
        while offset < total {
            try await dictationDone()
            guard let count = try await source.finalWindow(in: dir, offset: offset) else { break }
            if detector == nil { detector = await newDetector() }
            let heard = try await source.listen(in: dir, offset: offset, count: count, detector: detector)
            detector = heard.detector
            if source == .mic, detector == nil, !saidUnconfirmed {
                saidUnconfirmed = true
                output.log(.error, "meeting \(id) final pass: no voice detector, so every sound on the mic is transcribed")
            }
            for run in heard.runs {
                try await dictationDone()
                let startMs = baseMs + PcmFile.milliseconds(offset + run.lowerBound)
                words += try await decode(Array(heard.samples[run]), language).map { $0.shifted(by: startMs) }
            }
            offset += count
        }
        return words
    }

    private func dictationDone() async throws {
        while isDictating() {
            try await Task.sleep(for: idle)
        }
        try Task.checkCancellation()
    }
}
