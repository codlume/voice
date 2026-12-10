import FluidAudio
import Foundation
import VoiceHelperCore

@MainActor
final class SpeakerDiarizer {
    private let directory: URL
    private let cache: ModelCache
    private let fetcher: ModelFetcher
    private let output: Output
    private var downloading: Task<Void, Never>?
    private var failure: String?

    init(modelsDir: URL, output: Output) {
        ModelHub.offlineMode = true
        directory = modelsDir
        cache = ModelCache(release: ModelManifest.diarizer, modelsDirectory: modelsDir)
        fetcher = ModelFetcher(configuration: ModelHub.session.configuration)
        self.output = output
    }

    // macOS 14's BNNS bug can crash the offline diarizer (FluidAudio #878) and take dictation
    // down with the helper.
    private static var supported: Bool {
        ProcessInfo.processInfo.operatingSystemVersion.majorVersion >= 15
    }

    var state: SpeakerModelsState {
        guard Self.supported else { return .unavailable }
        if downloading != nil { return .downloading }
        if failure != nil { return .failed }
        return modelFilesPresent ? .ready : .missing
    }

    func reportStatus() {
        let state = state
        output.emit(.meetingModelsStatus(state: state, message: state == .failed ? failure : nil))
    }

    func download() {
        guard state == .missing || state == .failed else { return reportStatus() }
        failure = nil
        let directory = directory
        let cache = cache
        let fetcher = fetcher
        let output = output
        downloading = Task { [weak self] in
            let failure = await Task.detached(priority: .utility) { () -> String? in
                do {
                    try await cache.prepare(download: true, fetcher: fetcher) { files in
                        output.log(.info, "speaker detection download: \(files.count) of \(ModelManifest.diarizer.files.count) files, \(files.reduce(0) { $0 + $1.size }) bytes")
                    }
                    _ = try await OfflineDiarizerModels.load(from: directory)
                    return nil
                } catch {
                    return Self.message(for: error)
                }
            }.value
            guard let self else { return }
            downloading = nil
            self.failure = failure
            if let message = failure { output.log(.error, "speaker detection download failed: \(message)") }
            reportStatus()
        }
        reportStatus()
    }

    func diarization(of url: URL) async throws -> Diarization? {
        guard Self.supported else {
            output.log(.info, "meeting speakers left as one voice: diarization needs macOS 15")
            return nil
        }
        guard downloading == nil, (try? cache.presence())?.missing.isEmpty == true else {
            output.log(.info, "meeting speakers left as one voice: speaker detection is not downloaded")
            return nil
        }
        let directory = directory
        let cache = cache
        let fetcher = fetcher
        do {
            let (result, voiceprints) = try await Task.detached(priority: .utility) {
                try await cache.prepare(download: false, fetcher: fetcher)
                var config = OfflineDiarizerConfig(exclusiveSegments: true)
                config.exposeChunkEmbeddings = true
                let manager = OfflineDiarizerManager(config: config)
                manager.initialize(models: try await OfflineDiarizerModels.load(from: directory))
                let result = try await manager.process(audioSource: PcmSampleSource(url: url), audioLoadingSeconds: 0)
                return (result, SpeakerUtilities.cleanEmbeddingsBySpeaker(result))
            }.value
            if failure != nil {
                failure = nil
                reportStatus()
            }
            return Diarization(
                turns: result.segments.map {
                    SpeakerTurn(speaker: $0.speakerId, startMs: Double($0.startTimeSeconds) * 1000, endMs: Double($0.endTimeSeconds) * 1000)
                },
                // The wire carries exactly 256 finite values; anything else leaves its voice without a voiceprint.
                voiceprints: voiceprints.filter { $0.value.count == 256 && $0.value.allSatisfy(\.isFinite) },
                voiceModel: "\(ModelManifest.diarizer.repository)@\(ModelManifest.diarizer.revision)")
        } catch let error as ModelCacheError {
            failure = Self.message(for: error)
            reportStatus()
            throw error
        }
    }

    private var modelFilesPresent: Bool {
        (try? cache.presence())?.isComplete == true
    }

    nonisolated private static func message(for error: Error) -> String {
        (error as? ModelCacheError)?.errorDescription ?? error.localizedDescription
    }
}

private struct PcmSampleSource: AudioSampleSource {
    let url: URL
    let sampleCount: Int

    init(url: URL) {
        self.url = url
        sampleCount = PcmFile.frames(at: url)
    }

    func copySamples(into destination: UnsafeMutablePointer<Float>, offset: Int, count: Int) throws {
        guard count > 0 else { return }
        let samples = try PcmFile.read(at: url, offset: max(0, offset), count: count)
        samples.withUnsafeBufferPointer { if let base = $0.baseAddress { destination.update(from: base, count: samples.count) } }
        if samples.count < count { (destination + samples.count).update(repeating: 0, count: count - samples.count) }
    }
}
