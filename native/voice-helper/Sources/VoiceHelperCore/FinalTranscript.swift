import Foundation

/// A word the speech model placed in time, in meeting ms.
public struct TimedWord: Equatable, Sendable {
    public let text: String
    public let startMs: Double
    public let endMs: Double

    public init(text: String, startMs: Double, endMs: Double) {
        self.text = text
        self.startMs = startMs
        self.endMs = endMs
    }

    public func shifted(by ms: Double) -> TimedWord {
        TimedWord(text: text, startMs: startMs + ms, endMs: endMs + ms)
    }
}

/// A stretch of system audio the diarizer gave to one voice, in meeting ms. `speaker` is the
/// diarizer's own cluster name, which means nothing outside one run.
public struct SpeakerTurn: Equatable, Sendable {
    public let speaker: String
    public let startMs: Double
    public let endMs: Double

    public init(speaker: String, startMs: Double, endMs: Double) {
        self.speaker = speaker
        self.startMs = startMs
        self.endMs = endMs
    }
}

/// One run of the diarizer over system audio. `voiceprints` holds a voice's embedding under its
/// turns' cluster name, only for voices with enough clean speech to trust. `voiceModel` names the
/// model that made them: voiceprints from different models must never be compared.
public struct Diarization: Sendable {
    public let turns: [SpeakerTurn]
    public let voiceprints: [String: [Float]]
    public let voiceModel: String

    public init(turns: [SpeakerTurn], voiceprints: [String: [Float]], voiceModel: String) {
        self.turns = turns
        self.voiceprints = voiceprints
        self.voiceModel = voiceModel
    }

    public func shifted(by ms: Double) -> Diarization {
        Diarization(turns: turns.map { SpeakerTurn(speaker: $0.speaker, startMs: $0.startMs + ms, endMs: $0.endMs + ms) },
                    voiceprints: voiceprints, voiceModel: voiceModel)
    }
}

/// A numbered system voice of the final transcript: how long the diarizer heard it, and its
/// voiceprint, nil when there was too little consistent clean speech to trust one.
public struct FinalSpeaker: Equatable, Sendable {
    public let speaker: Int
    public let speechMs: Double
    public let embedding: [Float]?
    public let voiceModel: String

    public init(speaker: Int, speechMs: Double, embedding: [Float]?, voiceModel: String) {
        self.speaker = speaker
        self.speechMs = speechMs
        self.embedding = embedding
        self.voiceModel = voiceModel
    }
}

/// A segment of the final transcript. `speaker` numbers the voices on system audio 0, 1, … in
/// the order they first speak; nil on the mic, and on system audio nobody could tell apart.
public struct FinalSegment: Equatable, Sendable {
    public let source: MeetingSource
    public let startMs: Double
    public let endMs: Double
    public let text: String
    public let speaker: Int?

    public init(source: MeetingSource, startMs: Double, endMs: Double, text: String, speaker: Int?) {
        self.source = source
        self.startMs = startMs
        self.endMs = endMs
        self.text = text
        self.speaker = speaker
    }
}

public enum FinalTranscript {
    static let pauseMs = 800.0
    static let longMs = 30_000.0
    static let nearMs = 1000.0

    /// The longest a token is taken to sound. A token the model gave no duration otherwise ends
    /// where the next token starts, across any silence between them.
    static let tokenMs = 500.0

    private static let closing = Set(".,!?;:…)]}%\"'”’»")

    /// Words from the speech model's tokens. A word starts at a token that begins with a space,
    /// or after a token that is only a space, as before a number. Punctuation joins its word but
    /// not its time: the model often emits a period well into the silence after the sentence.
    /// Times are ms from the start of the decoded audio plus `offsetMs`.
    public static func words(tokens: [(text: String, startMs: Double, endMs: Double)], offsetMs: Double) -> [TimedWord] {
        var words: [TimedWord] = []
        var boundary = true
        for token in tokens where !token.text.isEmpty {
            let piece = token.text.trimmingCharacters(in: .whitespaces)
            let startMs = offsetMs + token.startMs
            let endMs = offsetMs + min(token.endMs, token.startMs + tokenMs)
            if piece.isEmpty {
                boundary = true
                continue
            }
            let opens = (boundary || token.text.hasPrefix(" ")) && !piece.allSatisfy { Self.closing.contains($0) }
            let punctuation = !piece.contains { $0.isLetter || $0.isNumber } && !opens
            if let last = words.last, punctuation {
                // A second period emitted for the same sentence end is dropped.
                if !last.text.hasSuffix(piece) { words[words.count - 1] = TimedWord(text: last.text + piece, startMs: last.startMs, endMs: last.endMs) }
            } else if let last = words.last, !boundary, !token.text.hasPrefix(" ") {
                words[words.count - 1] = TimedWord(text: last.text + piece, startMs: last.startMs, endMs: max(last.endMs, endMs))
            } else {
                words.append(TimedWord(text: piece, startMs: startMs, endMs: endMs))
            }
            boundary = false
        }
        return words
    }

    /// `turns` is nil when there was no diarization, which leaves every system speaker nil.
    /// `numbers` maps each cluster that got words to its speaker number.
    public static func segments(mic: [TimedWord], system: [TimedWord], turns: [SpeakerTurn]?)
        -> (segments: [FinalSegment], numbers: [String: Int]) {
        let systemRuns = group(system, speakers: turns.map { assign(system, to: $0) })
        var numbers: [String: Int] = [:]
        let named = systemRuns.map { run in
            var number: Int?
            if let speaker = run.speaker {
                number = numbers[speaker] ?? numbers.count
                numbers[speaker] = number
            }
            return FinalSegment(source: .system, startMs: run.startMs, endMs: run.endMs, text: run.text, speaker: number)
        }
        let mine = group(mic, speakers: nil).map { FinalSegment(source: .mic, startMs: $0.startMs, endMs: $0.endMs, text: $0.text, speaker: nil) }
        return ((named + mine).sorted { $0.startMs < $1.startMs }, numbers)
    }

    /// The numbered voices of a diarized transcript in number order. A cluster that got no words
    /// has no number and is left out. The desktop drops the whole transcript over a voiceprint
    /// that is not 256 finite values, so any other leaves its voice without one.
    public static func speakers(numbers: [String: Int], diarization: Diarization) -> [FinalSpeaker] {
        numbers.map { cluster, number in
            let speechMs = diarization.turns.filter { $0.speaker == cluster }.reduce(0) { $0 + $1.endMs - $1.startMs }
            let voiceprint = diarization.voiceprints[cluster].flatMap { $0.count == 256 && $0.allSatisfy(\.isFinite) ? $0 : nil }
            return FinalSpeaker(speaker: number, speechMs: speechMs, embedding: voiceprint, voiceModel: diarization.voiceModel)
        }.sorted { $0.speaker < $1.speaker }
    }

    private struct Run {
        let startMs: Double
        let endMs: Double
        let text: String
        let speaker: String?
    }

    private static func group(_ words: [TimedWord], speakers: [String?]?) -> [Run] {
        var runs: [Run] = []
        var current: [TimedWord] = []
        var speaker: String?
        func close() {
            guard let first = current.first, let last = current.last else { return }
            runs.append(Run(startMs: first.startMs, endMs: last.endMs, text: current.map(\.text).joined(separator: " "), speaker: speaker))
            current = []
        }
        for (index, word) in words.enumerated() {
            let next = speakers?[index] ?? nil
            if let first = current.first, let last = current.last {
                let length = last.endMs - first.startMs
                let sentenceEnd = last.text.last.map { ".?!".contains($0) } ?? false
                if word.startMs - last.endMs >= pauseMs || next != speaker || length >= 2 * longMs || (length >= longMs && sentenceEnd) {
                    close()
                }
            }
            speaker = next
            current.append(word)
        }
        close()
        return runs
    }

    private static func assign(_ words: [TimedWord], to turns: [SpeakerTurn]) -> [String?] {
        var previous: String?
        return words.map { word in
            let overlapping = turns.map { turn in (turn, min(word.endMs, turn.endMs) - max(word.startMs, turn.startMs)) }
            let best = overlapping.filter { $0.1 > 0 }.max { $0.1 < $1.1 }?.0
            let near = turns.map { turn in (turn, max(turn.startMs - word.endMs, word.startMs - turn.endMs)) }
                .filter { $0.1 <= nearMs }.min { $0.1 < $1.1 }?.0
            let speaker = (best ?? near)?.speaker ?? previous
            previous = speaker
            return speaker
        }
    }
}
