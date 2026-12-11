import Testing
@testable import VoiceCalibrate

private let meeting = Meeting(series: "ES2002", session: "a")

private func turn(_ speaker: String, _ start: Double, _ end: Double) -> Turn {
    Turn(speaker: speaker, start: start, end: end)
}

@Test func mappingFindsDominantSpeakerAndCleanTime() {
    let reference = [turn("A", 0, 8), turn("B", 6, 7), turn("B", 8, 10)]
    let diarization = Diarization(
        turns: [turn("S1", 0, 4), turn("S1", 4, 12)],
        voiceprints: ["S1": [1, 2]],
        audioSeconds: 12,
        encodedBytes: nil
    )

    let mapping = map(diarization, reference: reference, meeting: meeting)

    #expect(mapping.drops.isEmpty)
    #expect(mapping.voiceprints.count == 1)
    let print = mapping.voiceprints.first
    #expect(print?.cluster == "S1")
    #expect(print?.speaker == "A")
    #expect(print?.purity == 0.8)
    #expect(print?.cleanSeconds == 7)
    #expect(print?.embedding == [1, 2])
    #expect(print?.meeting == meeting)
}

@Test func mappingDropsImpureSilentAndVoiceprintlessClusters() {
    let reference = [
        turn("A", 0, 8), turn("B", 8, 10),
        turn("C", 20, 27.9), turn("D", 27.9, 30),
        turn("E", 80, 90),
    ]
    let diarization = Diarization(
        turns: [
            turn("S1", 0, 10),
            turn("S2", 20, 30),
            turn("S3", 60, 70),
            turn("S4", 80, 90),
        ],
        voiceprints: ["S1": [1], "S2": [1], "S3": [1]],
        audioSeconds: 90,
        encodedBytes: nil
    )

    let mapping = map(diarization, reference: reference, meeting: meeting)

    #expect(mapping.voiceprints.map(\.cluster) == ["S1"])
    #expect(mapping.voiceprints.first?.purity == 0.8)
    #expect(mapping.drops == [.impure: 1, .noReferenceSpeech: 1, .noVoiceprint: 1])
}
