import FluidAudio
import Foundation

let configTag = "fluidaudio-0.18.6-exclusive-clean-embeddings"

func diarize(_ samples: [Int16], models: OfflineDiarizerModels) async throws -> (turns: [Turn], voiceprints: [String: [Float]]) {
    var config = OfflineDiarizerConfig(exclusiveSegments: true)
    config.exposeChunkEmbeddings = true
    let manager = OfflineDiarizerManager(config: config)
    manager.initialize(models: models)
    let audio = ArrayAudioSampleSource(samples: samples.map { Float($0) / 32768 })
    let result = try await manager.process(audioSource: audio, audioLoadingSeconds: 0)
    let turns = result.segments.map { Turn(speaker: $0.speakerId, start: Double($0.startTimeSeconds), end: Double($0.endTimeSeconds)) }
    return (turns, SpeakerUtilities.cleanEmbeddingsBySpeaker(result))
}

struct OpusError: Error, CustomStringConvertible {
    let step: String
    var description: String { "afconvert failed to \(step)" }
}

func opusRoundTrip(_ samples: [Int16], scratch: URL) throws -> (samples: [Int16], encodedBytes: Int) {
    let files = FileManager.default
    try files.createDirectory(at: scratch.deletingLastPathComponent(), withIntermediateDirectories: true)
    let source = scratch.appendingPathExtension("wav")
    let encoded = scratch.appendingPathExtension("caf")
    let decoded = scratch.appendingPathExtension("opus.wav")
    defer { for url in [source, encoded, decoded] { try? files.removeItem(at: url) } }

    try Data(wavFile(mono: samples)).write(to: source)
    guard try run("/usr/bin/afconvert", ["-f", "caff", "-d", "opus", "-b", "24000", source.path, encoded.path]) == 0 else {
        throw OpusError(step: "encode")
    }
    guard try run("/usr/bin/afconvert", ["-f", "WAVE", "-d", "LEI16@16000", encoded.path, decoded.path]) == 0 else {
        throw OpusError(step: "decode")
    }
    let encodedBytes = try files.attributesOfItem(atPath: encoded.path)[.size] as? Int ?? 0
    return (try Data(contentsOf: decoded).withUnsafeBytes(monoSamples), encodedBytes)
}
