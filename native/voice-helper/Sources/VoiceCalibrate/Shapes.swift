struct Meeting: Hashable {
    let series: String
    let session: Character

    var id: String { series + String(session) }
}

enum Condition: String, CaseIterable, Codable {
    case plain, opus
}

struct Turn: Codable, Equatable {
    let speaker: String
    let start: Double
    let end: Double
}

struct Diarization: Codable {
    let turns: [Turn]
    let voiceprints: [String: [Float]]
    let audioSeconds: Double
    let encodedBytes: Int?
}

struct Voiceprint {
    let meeting: Meeting
    let cluster: String
    let speaker: String
    let purity: Double
    let cleanSeconds: Double
    let embedding: [Float]
}

struct Trial: Equatable {
    let score: Float
    let isTarget: Bool
    let sameSeries: Bool
    let minCleanSeconds: Double
}
