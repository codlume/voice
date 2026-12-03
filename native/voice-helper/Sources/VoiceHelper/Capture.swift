import AVFoundation
import AudioToolbox
import Foundation
import VoiceHelperCore
import os

struct CaptureSession {
    let id: String
    let language: DictationLanguage
    let target: InsertTarget
    let startedAt: DispatchTime
    let relayMs: Double?
    let input = CaptureInput()
}

final class Recording {
    let session: CaptureSession
    var samples: [Float] = []
    var speech = SpeechSpan()
    var pauses = PauseDetector(sampleRate: asrSampleRate)
    var pauseDecode: PauseDecode?
    var stream: StreamingTranscription?
    var transcription: Task<Void, Never>?
    var releaseRelayMs: Double?
    /// Main stopped waiting: capture is free for the next session, but this transcript is still emitted.
    var detached = false

    init(session: CaptureSession) {
        self.session = session
    }
}

enum CaptureState {
    case idle
    case starting(CaptureSession)
    case recording(Recording)
    case transcribing(Recording)
    case testing(id: String, started: Bool)
}

struct CaptureError: Error {
    let reason: CaptureFailure
    let message: String
}

let asrSampleRate = 16_000.0
private let chunkFrames = 1600
private let silenceFloor = 1e-4 as Float

final class Capture {
    private let output: Output
    private let transcriber: any Transcribing
    private let devices: AudioInputDevices
    private var microphone: Microphone?
    private let outputLowering: OutputLowering
    private var state: CaptureState = .idle {
        didSet {
            let active: Bool
            switch state {
            // Transcribing counts so Escape reaches main and can discard the text.
            case .starting, .recording, .transcribing: active = true
            case .idle, .testing: active = false
            }
            activeFlag.withLock { $0 = active }
        }
    }
    private let activeFlag = OSAllocatedUnfairLock(initialState: false)
    private var mic: MicSource?
    private var file: FileSource?
    /// TCC answers `authorizationStatus` over XPC at ~30 ms a call, so a press reads this and
    /// the idle warmup refreshes it off main. Revoking microphone access quits the app unless
    /// the user picks "Later".
    private var microphoneAuthorized = false
    private let authorizationStatus: @Sendable () -> AVAuthorizationStatus
    private var lastTarget = SelectionShelf<InsertTarget>()
    private(set) var source: CaptureSource
    /// Test mode only: the next final transcription waits this long first, so a run can act while it processes.
    var testAsrDelayMs: Double?
    var testAudioPath: String? {
        get {
            if case .fixture(let path) = source { return path }
            return nil
        }
        set {
            guard case .idle = state else {
                output.log(.error, "test.audioFile ignored: capture is busy")
                return
            }
            disposeMic()
            source = newValue.map(CaptureSource.fixture) ?? .disabled
        }
    }
    private let maxSamples: Int

    init(
        output: Output, transcriber: any Transcribing, devices: AudioInputDevices, outputLowering: OutputLowering,
        maxSamples: Int = 600 * 16_000,
        source: CaptureSource,
        authorizationStatus: @escaping @Sendable () -> AVAuthorizationStatus = { AVCaptureDevice.authorizationStatus(for: .audio) }
    ) {
        self.devices = devices
        self.maxSamples = maxSamples
        self.source = source
        self.output = output
        self.transcriber = transcriber
        self.authorizationStatus = authorizationStatus
        self.outputLowering = outputLowering
    }

    var isActive: Bool { activeFlag.withLock { $0 } }

    var isDictating: Bool {
        switch state {
        case .starting, .recording, .transcribing: true
        case .idle, .testing: false
        }
    }

    var isCapturingDictation: Bool {
        switch state {
        case .starting, .recording: true
        case .idle, .testing, .transcribing: false
        }
    }

    @discardableResult
    func start(id: String, language: DictationLanguage, target: InsertTarget, receivedAt: DispatchTime, hotkeyUptimeMs: Double? = nil,
               outputVolumeScale: Float?, microphone: Microphone?) -> Bool {
        if case .testing(let testId, _) = state {
            file?.stop()
            file = nil
            state = .idle
            output.emit(.microphoneTestEnded(id: testId))
        }
        guard case .idle = state else {
            output.emit(.captureFailed(id: id, reason: .busy, message: "capture is busy with another session"))
            return false
        }
        lastTarget.clear()
        adopt(microphone)
        let relayMs = relayMs(from: hotkeyUptimeMs, to: receivedAt)
        let session = CaptureSession(id: id, language: language, target: target,
                                     startedAt: relayMs.map { receivedAt - .nanoseconds(Int($0 * 1e6)) } ?? receivedAt, relayMs: relayMs)
        let sink: (AudioChunk) -> Void = { [weak self] chunk in self?.ingest(chunk.samples, for: session) }
        do {
            switch source {
            case .disabled:
                throw CaptureError(reason: .device, message: "capture disabled in test mode; select a test audio fixture")
            case .fixture(let path):
                let file = try FileSource(path: path, sink: sink) { [weak self] in
                    self?.output.log(.info, "test.audioFile ended")
                }
                state = .starting(session)
                self.file = file
                setOutputLowering(outputVolumeScale)
                file.start()
                return true
            case .microphone:
                break
            }
            guard microphoneAuthorized || refreshMicrophoneAuthorization() else {
                throw CaptureError(reason: .permission, message: "microphone access is not granted")
            }
            let mic = try self.mic ?? makeMic()
            self.mic = mic
            state = .starting(session)
            setOutputLowering(outputVolumeScale)
            try mic.start(sink: sink)
            return true
        } catch let error as CaptureError {
            fail(session, reason: error.reason, message: error.message)
        } catch {
            fail(session, reason: .unknown, message: "\(error)")
        }
        return false
    }

    func stop(id: String, receivedAt: DispatchTime, hotkeyUptimeMs: Double? = nil) {
        guard case .recording(let recording) = state, recording.session.id == id else {
            output.log(.error, "capture.stop \(id) ignored: no such active session")
            return
        }
        recording.releaseRelayMs = relayMs(from: hotkeyUptimeMs, to: receivedAt)
        transcribe(recording)
    }

    private func relayMs(from hotkeyUptimeMs: Double?, to receivedAt: DispatchTime) -> Double? {
        guard let hotkeyUptimeMs, hotkeyUptimeMs >= 0, hotkeyUptimeMs <= receivedAt.uptimeMs else { return nil }
        return receivedAt.uptimeMs - hotkeyUptimeMs
    }

    private func endRecording(_ recording: Recording, reason: CaptureStopReason) {
        output.emit(.captureStopped(id: recording.session.id, reason: reason))
        transcribe(recording)
    }

    private func transcribe(_ recording: Recording) {
        file?.stop()
        file = nil
        mic?.finish()
        if let dropped = mic?.droppedFrames, dropped > 0 {
            output.log(.error, "capture dropped \(dropped) frames while the main thread was stalled")
        }
        drain(recording.session, closing: true)
        let session = recording.session
        let samples = recording.samples
        state = .transcribing(recording)
        defer { stopSourceAfterTranscriptionStarts() }
        let audioMs = Double(samples.count) / asrSampleRate * 1000
        let speechMs = recording.speech.milliseconds(sampleRate: asrSampleRate)
        if samples.count < chunkFrames || rms(samples) < silenceFloor {
            recording.stream?.cancel()
            recording.pauseDecode?.cancel()
            finish(recording, with: .transcript(Transcript(id: session.id, text: "", audioMs: audioMs, asrMs: 0, speechMs: speechMs,
                                                         relayMs: recording.releaseRelayMs, target: session.target.takeTranscriptTarget())))
            return
        }
        let pauseDecode = recording.pauseDecode.flatMap { $0.stale ? nil : $0 }
        if pauseDecode == nil { recording.pauseDecode?.cancel() }
        let delayMs = testAsrDelayMs
        testAsrDelayMs = nil
        recording.transcription = Task { @MainActor in
            do {
                if let delayMs { try await Task.sleep(for: .milliseconds(delayMs)) }
                let result = try await transcriber.transcribe(samples, language: session.language, stream: recording.stream, pauseDecode: pauseDecode)
                let text = result.text.trimmingCharacters(in: .whitespacesAndNewlines)
                finish(recording, with: .transcript(Transcript(id: session.id, text: text, audioMs: audioMs, asrMs: result.asrMs, speechMs: speechMs,
                                                             relayMs: recording.releaseRelayMs, target: session.target.takeTranscriptTarget())))
            } catch let error as TranscribeError {
                finish(recording, with: .transcriptFailed(id: session.id, reason: error.reason, message: error.message))
            } catch {
                finish(recording, with: .transcriptFailed(id: session.id, reason: .unknown, message: "\(error)"))
            }
        }
    }

    func cancel(id: String) {
        if let finished = lastTarget.take(id: id) { return finished.cancel() }
        switch state {
        case .starting(let session) where session.id == id:
            _ = session.input.drain(closing: true)
            session.target.cancel()
            stopSource()
            state = .idle
            output.emit(.captureCancelled(id: id))
        case .recording(let recording) where recording.session.id == id:
            _ = recording.session.input.drain(closing: true)
            recording.session.target.cancel()
            stopSource()
            recording.stream?.cancel()
            recording.pauseDecode?.cancel()
            state = .idle
            output.emit(.captureCancelled(id: id))
        case .transcribing(let recording) where recording.session.id == id:
            recording.session.target.cancel()
            recording.stream?.cancel()
            recording.pauseDecode?.cancel()
            recording.transcription?.cancel()
            state = .idle
            output.emit(.captureCancelled(id: id))
        default:
            output.log(.error, "capture.cancel \(id) ignored: no such active session")
        }
        prepareIdleMic()
    }

    /// Frees capture for the next session without losing a transcript still in flight. Leaves the
    /// stream and decodes running, since cancelling them would discard the text.
    func detach(id: String) {
        if let finished = lastTarget.take(id: id) { return finished.cancel() }
        switch state {
        case .transcribing(let recording) where recording.session.id == id:
            recording.session.target.cancel()
            recording.detached = true
            state = .idle
            prepareIdleMic()
        case .starting(let session) where session.id == id:
            cancel(id: id)
        case .recording(let recording) where recording.session.id == id:
            cancel(id: id)
        default:
            output.log(.error, "capture.detach \(id) ignored: no such active session")
        }
    }

    func shutdown() {
        lastTarget.clear()
        stopSource()
        disposeMic()
        switch state {
        case .recording(let recording), .transcribing(let recording):
            _ = recording.session.input.drain(closing: true)
            recording.session.target.cancel()
            recording.stream?.cancel()
            recording.pauseDecode?.cancel()
            recording.transcription?.cancel()
        case .starting(let session):
            _ = session.input.drain(closing: true)
            session.target.cancel()
        case .idle, .testing:
            break
        }
        state = .idle
    }

    func takeLastTarget(id: String) -> InsertTarget? {
        lastTarget.take(id: id)
    }

    func startTest(id: String, microphone: Microphone?) {
        if case .testing(let current, _) = state { stopTest(id: current) }
        guard case .idle = state else {
            output.log(.info, "microphone.test.start \(id) refused: capture is busy with a session")
            output.emit(.microphoneTestFailed(id: id, reason: .busy))
            return
        }
        adopt(microphone)
        beginTest(id: id)
    }

    func stopTest(id: String) {
        guard case .testing(let current, _) = state, current == id else {
            output.log(.info, "microphone.test.stop \(id) ignored: no such test")
            return
        }
        stopSource()
        state = .idle
        output.emit(.microphoneTestEnded(id: id))
        prepareIdleMic()
    }

    func configure(microphone: Microphone?) {
        switch state {
        case .idle:
            adopt(microphone)
            prepareIdleMic()
        case .testing(let id, _):
            self.microphone = microphone
            if let mic, mic.preference?.uid != microphone?.uid { restartTest(id: id) }
        case .starting, .recording, .transcribing:
            self.microphone = microphone
        }
    }

    private func adopt(_ microphone: Microphone?) {
        self.microphone = microphone
        if mic?.preference?.uid != microphone?.uid { disposeMic() }
    }

    func devicesChanged() {
        if let mic {
            let resolved = try? devices.resolve(mic.preference)
            if resolved?.id != mic.device.id || resolved?.microphone.uid != mic.device.microphone.uid {
                micInvalidated(mic)
            }
        }
        prepareIdleMic()
    }

    func prepareIdleMic() {
        guard case .idle = state, source == .microphone else { return }
        let probe = authorizationStatus
        DispatchQueue.global(qos: .utility).async {
            let authorized = probe() == .authorized
            DispatchQueue.main.async { [weak self] in
                guard let self else { return }
                microphoneAuthorized = authorized
                guard authorized, case .idle = state, source == .microphone else { return }
                do throws(CaptureError) {
                    adopt(microphone)
                    if let mic { mic.prepare() } else { mic = try makeMic() }
                } catch {
                    output.log(.error, "microphone warmup failed: \(error.message)")
                }
            }
        }
    }

    private func beginTest(id: String) {
        outputLowering.end()
        let sink: (AudioChunk) -> Void = { [weak self] chunk in
            let level = perceptualLevel(rms: rms(chunk.samples))
            DispatchQueue.main.async { self?.meter(level, for: id) }
        }
        do {
            switch source {
            case .disabled:
                throw CaptureError(reason: .device, message: "microphone test disabled in test mode; select a test audio fixture")
            case .fixture(let path):
                let file = try FileSource(path: path, sink: sink) { [weak self] in self?.stopTest(id: id) }
                state = .testing(id: id, started: false)
                self.file = file
                file.start()
                return
            case .microphone:
                break
            }
            guard microphoneAuthorized || refreshMicrophoneAuthorization() else {
                throw CaptureError(reason: .permission, message: "Allow microphone access for Voice, then test again.")
            }
            let mic = try self.mic ?? makeMic()
            self.mic = mic
            state = .testing(id: id, started: false)
            try mic.start(sink: sink)
        } catch let error as CaptureError {
            failTest(id: id, error)
        } catch {
            failTest(id: id, CaptureError(reason: .unknown, message: "\(error)"))
        }
    }

    private func restartTest(id: String) {
        stopSource()
        disposeMic()
        state = .idle
        beginTest(id: id)
    }

    private func meter(_ level: Double, for id: String) {
        guard case .testing(let current, let started) = state, current == id else { return }
        if !started {
            state = .testing(id: id, started: true)
            output.emit(.microphoneTestStarted(id: id))
        }
        output.emit(.microphoneTestLevel(id: id, level: level))
    }

    private func failTest(id: String, _ error: CaptureError) {
        disposeMic()
        stopSource()
        state = .idle
        output.log(.error, "microphone test \(id) failed (\(error.reason.rawValue)): \(error.message)")
        output.emit(.microphoneTestFailed(id: id, reason: error.reason))
        prepareIdleMic()
    }

    private func ingest(_ chunk: [Float], for session: CaptureSession) {
        guard session.input.enqueue(chunk) else { return }
        output.emit(.captureLevel(id: session.id, level: perceptualLevel(rms: rms(chunk))))
        DispatchQueue.main.async { self.drain(session) }
    }

    private func drain(_ session: CaptureSession, closing: Bool = false) {
        for chunk in session.input.drain(closing: closing) {
            MainActor.assumeIsolated { append(chunk, for: session) }
        }
        if !closing, case .recording(let recording) = state, recording.session.id == session.id,
            recording.samples.count >= maxSamples
        {
            endRecording(recording, reason: .maxDuration)
        }
    }

    @MainActor private func append(_ chunk: [Float], for session: CaptureSession) {
        switch state {
        case .starting(let current) where current.id == session.id:
            let recording = Recording(session: current)
            recording.samples = chunk
            state = .recording(recording)
            output.emit(.captureStarted(id: current.id, startMs: current.startedAt.millisecondsToNow(), relayMs: current.relayMs,
                                        asrState: transcriber.sessionState))
            let level = rms(chunk)
            recording.speech.add(frames: chunk.count, rms: level)
            _ = recording.pauses.add(frames: chunk.count, rms: level)
        case .recording(let recording) where recording.session.id == session.id:
            recording.samples.append(contentsOf: chunk)
            let level = rms(chunk)
            recording.speech.add(frames: chunk.count, rms: level)
            let paused = recording.pauses.add(frames: chunk.count, rms: level)
            if recording.pauses.speechSinceLastPause { recording.pauseDecode?.stale = true }
            if let stream = recording.stream {
                stream.enqueue(chunk)
            } else if recording.samples.count >= StreamingTranscription.minimumSamples,
                let stream = transcriber.beginStreaming(language: session.language)
            {
                recording.stream = stream
                stream.enqueue(recording.samples)
                recording.pauseDecode?.cancel()
                recording.pauseDecode = nil
            } else if paused, recording.pauseDecode?.finished != false {
                recording.pauseDecode = transcriber.decodeAhead(recording.samples, language: session.language)
            }
        default:
            break
        }
    }

    private func refreshMicrophoneAuthorization() -> Bool {
        microphoneAuthorized = authorizationStatus() == .authorized
        return microphoneAuthorized
    }

    private func makeMic() throws(CaptureError) -> MicSource {
        try MicSource(device: devices.resolve(microphone), preference: microphone) { [weak self] changed in self?.micInvalidated(changed) }
    }

    private func disposeMic() {
        mic?.dispose()
        mic = nil
    }

    // The engine stops delivering audio on a configuration change.
    private func micInvalidated(_ changed: MicSource) {
        guard changed === mic else { return }
        switch state {
        case .starting(let session):
            fail(session, reason: .device, message: "audio device configuration changed")
        case .recording(let recording):
            endRecording(recording, reason: .deviceChanged)
            disposeMic()
        case .testing(let id, _):
            restartTest(id: id)
        case .idle, .transcribing:
            disposeMic()
            prepareIdleMic()
        }
    }

    private func fail(_ session: CaptureSession, reason: CaptureFailure, message: String) {
        _ = session.input.drain(closing: true)
        session.target.cancel()
        disposeMic()
        stopSource()
        state = .idle
        output.emit(.captureFailed(id: session.id, reason: reason, message: message))
        prepareIdleMic()
    }

    private func finish(_ recording: Recording, with event: HelperEvent) {
        if recording.detached { return output.emit(event) }
        guard case .transcribing(let current) = state, current === recording else { return }
        let session = recording.session
        if case .transcript(let transcript) = event, !transcript.text.isEmpty {
            lastTarget.put(id: session.id, session.target)
        } else {
            session.target.cancel()
        }
        output.emit(event)
        state = .idle
        prepareIdleMic()
    }

    private func setOutputLowering(_ scale: Float?) {
        if let scale { outputLowering.begin(scale: scale) } else { outputLowering.end() }
    }

    private func stopSourceAfterTranscriptionStarts() {
        DispatchQueue.main.async { [weak self] in
            guard let self else { return }
            switch state {
            case .idle, .transcribing: stopSource()
            case .starting, .recording, .testing: break
            }
        }
    }

    private func stopSource() {
        file?.stop()
        file = nil
        mic?.stop()
        outputLowering.end()
    }
}

final class MicSource {
    // AVFAudio can run a device-change listener on an engine after its release, so engines are reused, never released.
    private static let idleEngines = OSAllocatedUnfairLock(uncheckedState: [AVAudioEngine]())

    let engine: AVAudioEngine
    private let pipeline: MicPipeline
    private let sinkNode: AVAudioSinkNode
    private var sink: ((AudioChunk) -> Void)?
    private var pump: DispatchSourceTimer?
    private var pumpSettled = false
    private var observer: NSObjectProtocol?
    let device: AudioInputDevices.Device
    let preference: Microphone?

    init(device: AudioInputDevices.Device, preference: Microphone?, onConfigurationChange: @escaping (MicSource) -> Void) throws(CaptureError) {
        let engine = Self.idleEngines.withLockUnchecked { $0.popLast() } ?? AVAudioEngine()
        let pipeline: MicPipeline
        do throws(CaptureError) {
            pipeline = try Self.route(engine.inputNode, to: device)
        } catch {
            Self.idleEngines.withLockUnchecked { $0.append(engine) }
            throw error
        }
        self.engine = engine
        self.device = device
        self.preference = preference
        self.pipeline = pipeline
        sinkNode = AVAudioSinkNode { timestamp, frames, list in
            pipeline.receive(list, frames: Int(frames), hostTime: timestamp.pointee.hostTimeOrNow)
            return noErr
        }
        engine.attach(sinkNode)
        engine.connect(engine.inputNode, to: sinkNode, format: pipeline.hardware)
        observer = NotificationCenter.default.addObserver(
            forName: .AVAudioEngineConfigurationChange, object: engine, queue: nil
        ) { [weak self] _ in
            DispatchQueue.main.async { [weak self] in
                guard let self, !self.configurationIsUsable() else { return }
                onConfigurationChange(self)
            }
        }
        engine.prepare()
    }

    deinit {
        dispose()
        Self.idleEngines.withLockUnchecked { [engine] in $0.append(engine) }
    }

    private static func route(_ input: AVAudioInputNode, to device: AudioInputDevices.Device) throws(CaptureError) -> MicPipeline {
        guard let audioUnit = input.audioUnit else {
            throw CaptureError(reason: .device, message: "Could not open the selected microphone. Choose another in Settings.")
        }
        var deviceID = device.id
        let status = AudioUnitSetProperty(audioUnit, kAudioOutputUnitProperty_CurrentDevice, kAudioUnitScope_Global, 0,
                                          &deviceID, UInt32(MemoryLayout.size(ofValue: deviceID)))
        guard status == noErr else {
            throw CaptureError(reason: .device, message: "Could not use \(device.microphone.name). Choose another microphone in Settings.")
        }
        try checkRoute(audioUnit, expected: device.id)
        // After the device switch, outputFormat can still describe the previous device. Connecting
        // with a rate the new device doesn't run at raises an NSException, which aborts the helper.
        return try MicPipeline(hardware: input.inputFormat(forBus: 0))
    }

    private func configurationIsUsable() -> Bool {
        let input = engine.inputNode
        guard let audioUnit = input.audioUnit,
            input.outputFormat(forBus: 0).isEqual(pipeline.hardware)
        else { return false }
        do {
            try Self.checkRoute(audioUnit, expected: device.id)
        } catch {
            return false
        }
        return sink == nil || engine.isRunning
    }

    private static func checkRoute(_ audioUnit: AudioUnit, expected: AudioDeviceID) throws(CaptureError) {
        var actual = AudioDeviceID(kAudioObjectUnknown)
        var size = UInt32(MemoryLayout.size(ofValue: actual))
        let status = AudioUnitGetProperty(audioUnit, kAudioOutputUnitProperty_CurrentDevice, kAudioUnitScope_Global, 0, &actual, &size)
        guard status == noErr, actual == expected else {
            throw CaptureError(reason: .device, message: "The selected microphone changed. Choose a microphone in Settings and try again.")
        }
    }

    func prepare() {
        engine.prepare()
    }

    func start(sink deliver: @escaping (AudioChunk) -> Void) throws(CaptureError) {
        guard let audioUnit = engine.inputNode.audioUnit else {
            throw CaptureError(reason: .device, message: "The selected microphone is unavailable. Choose another in Settings.")
        }
        try Self.checkRoute(audioUnit, expected: device.id)
        pipeline.start()
        sink = deliver
        startPump()
        if engine.isRunning { return }
        do {
            try engine.start()
        } catch {
            stopPump()
            sink = nil
            pipeline.discard()
            throw CaptureError(reason: .unknown, message: "audio engine failed to start: \(error.localizedDescription)")
        }
    }

    var droppedFrames: Int { pipeline.droppedFrames }

    func finish() {
        stopPump()
        let tail = pipeline.finish()
        let deliver = sink
        sink = nil
        if let tail { deliver?(tail) }
    }

    func stop() {
        stopPump()
        sink = nil
        pipeline.discard()
        engine.stop()
    }

    func dispose() {
        stop()
        if let observer { NotificationCenter.default.removeObserver(observer) }
        observer = nil
        if sinkNode.engine != nil { engine.detach(sinkNode) }
    }

    private func startPump() {
        stopPump()
        let pump = DispatchSource.makeTimerSource(queue: .main)
        pumpSettled = false
        pump.schedule(deadline: .now(), repeating: 0.005, leeway: .milliseconds(1))
        pump.setEventHandler { [weak self] in self?.tick() }
        self.pump = pump
        pump.resume()
    }

    private func stopPump() {
        pump?.cancel()
        pump = nil
    }

    private func tick() {
        guard let chunk = pipeline.pull() else { return }
        if !pumpSettled {
            pumpSettled = true
            pump?.schedule(deadline: .now() + 0.1, repeating: 0.1, leeway: .milliseconds(10))
        }
        sink?(chunk)
    }
}

final class FileSource {
    private static let interval = 0.1
    private let samples: [Float]
    private let framesPerTick: Int
    private let sink: (AudioChunk) -> Void
    private let onEnd: () -> Void
    private var offset = 0
    private var startedAt = DispatchTime.now()
    private var timer: DispatchSourceTimer?

    init(path: String, speed: Double = 1, sink: @escaping (AudioChunk) -> Void, onEnd: @escaping () -> Void) throws {
        do {
            samples = try readAudioFile(at: path)
        } catch {
            throw CaptureError(reason: .unknown, message: "cannot read test audio file: \(error.localizedDescription)")
        }
        framesPerTick = Int(Double(chunkFrames) * speed)
        self.sink = sink
        self.onEnd = onEnd
    }

    func start(at time: DispatchTime = .now()) {
        startedAt = time
        let timer = DispatchSource.makeTimerSource(queue: .main)
        timer.schedule(deadline: .now(), repeating: Self.interval)
        timer.setEventHandler { [weak self] in self?.tick() }
        self.timer = timer
        timer.resume()
    }

    func stop() {
        timer?.cancel()
        timer = nil
    }

    private func tick() {
        guard offset < samples.count else {
            stop()
            onEnd()
            return
        }
        // A busy main thread merges missed fires into one. Like the mic's buffer after a stall,
        // that fire hands over every chunk due by now, so the audio arrives late but never slower.
        let elapsed = Double(Int64(DispatchTime.now().uptimeNanoseconds) - Int64(startedAt.uptimeNanoseconds)) / 1e9
        let due = min(samples.count, (max(0, Int(elapsed / Self.interval)) + 1) * framesPerTick)
        repeat {
            let end = min(offset + framesPerTick, samples.count)
            let capturedAt = startedAt + .nanoseconds(Int(Double(offset) / asrSampleRate * 1e9))
            sink(AudioChunk(samples: Array(samples[offset..<end]), capturedAt: capturedAt))
            offset = end
        } while offset < due && timer != nil
    }
}

private func readAudioFile(at path: String) throws -> [Float] {
    let file = try AVAudioFile(forReading: URL(fileURLWithPath: path))
    guard let targetFormat, let converter = AVAudioConverter(from: file.processingFormat, to: targetFormat),
        let buffer = AVAudioPCMBuffer(pcmFormat: file.processingFormat, frameCapacity: AVAudioFrameCount(file.length))
    else {
        throw CaptureError(reason: .unknown, message: "unsupported audio format")
    }
    try file.read(into: buffer)
    return resample(buffer, with: converter, to: targetFormat, endOfStream: true) ?? []
}
