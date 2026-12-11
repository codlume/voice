import Foundation
import Testing
@testable import VoiceHelperCore

private func said(_ text: String, at startMs: Double, wordMs: Double = 300) -> [TimedWord] {
    text.split(separator: " ").enumerated().map { index, word in
        let start = startMs + Double(index) * wordMs
        return TimedWord(text: String(word), startMs: start, endMs: start + wordMs - 50)
    }
}

@Suite struct FinalTranscriptTests {
    @Test func tokensJoinIntoWordsAtTheirLeadingSpace() {
        let words = FinalTranscript.words(
            tokens: [(" Zaż", 0, 100), ("ółć", 100, 200), (",", 200, 220), (" Ada", 400, 500), (" 42", 600, 700), (".", 700, 720)],
            offsetMs: 1000)
        #expect(words == [
            TimedWord(text: "Zażółć,", startMs: 1000, endMs: 1200),
            TimedWord(text: "Ada", startMs: 1400, endMs: 1500),
            TimedWord(text: "42.", startMs: 1600, endMs: 1700),
        ])
    }

    @Test func aBareSpaceTokenStartsTheNextWord() {
        let words = FinalTranscript.words(tokens: [(" fixed", 0, 200), (" ", 200, 240), ("4", 240, 300), ("2", 300, 360), (" bugs", 400, 600)],
                                          offsetMs: 0)
        #expect(words.map(\.text) == ["fixed", "42", "bugs"])
    }

    @Test func aSymbolAfterASpaceStartsAWord() {
        let spaced = FinalTranscript.words(tokens: [(" is", 0, 100), (" $", 200, 250), ("4", 250, 300), ("2", 300, 350), (",", 350, 360),
                                                    ("000", 360, 420), (".", 420, 430)], offsetMs: 0)
        #expect(spaced.map(\.text) == ["is", "$42,000."])
        let afterBareSpace = FinalTranscript.words(tokens: [(" is", 0, 100), (" ", 100, 110), ("$", 200, 250), ("42", 250, 300)], offsetMs: 0)
        #expect(afterBareSpace.map(\.text) == ["is", "$42"])
        #expect(afterBareSpace.last?.startMs == 200)
    }

    @Test func lateOrLongTokensDoNotBridgeTheSilenceAfterASentence() {
        // As Parakeet decodes a TTS meeting: the period comes 4 s after its word, a second one
        // later still, and a word token the model gave no duration ends at the next token.
        let tokens = [(" Friday", 0.0, 300.0), (".", 4000, 4080), (".", 5360, 5440), (" Per", 5440, 5700), ("fect", 5700, 9000),
                      (" Yes", 10_000, 10_300)]
        let words = FinalTranscript.words(tokens: tokens, offsetMs: 0)
        #expect(words.map(\.text) == ["Friday.", "Perfect", "Yes"])
        let segments = FinalTranscript.segments(mic: words, system: [], turns: nil).segments
        #expect(segments.map(\.text) == ["Friday.", "Perfect", "Yes"])
    }

    @Test func diarizedSystemVoicesNumberInTheOrderTheyFirstSpeak() {
        let system = said("Morning all", at: 1000) + said("Hi Ada", at: 2000) + said("Shall we start", at: 5000)
        let turns = [
            SpeakerTurn(speaker: "S7", startMs: 900, endMs: 1700),
            SpeakerTurn(speaker: "S2", startMs: 1900, endMs: 2700),
            SpeakerTurn(speaker: "S7", startMs: 4900, endMs: 6000),
        ]
        let segments = FinalTranscript.segments(mic: [], system: system, turns: turns).segments
        #expect(segments.map(\.text) == ["Morning all", "Hi Ada", "Shall we start"])
        #expect(segments.map(\.speaker) == [0, 1, 0])
        #expect(segments.allSatisfy { $0.source == .system })
    }

    @Test func eachDiarizedVoiceThatSpeaksIsSentWithItsSpeechTimeAndVoiceprint() {
        let system = said("Morning all", at: 1000) + said("Hi Ada", at: 2000) + said("Shall we start", at: 5000)
        let voiceprint = (0..<256).map { Float($0) / 256 }
        let diarization = Diarization(turns: [
            SpeakerTurn(speaker: "S7", startMs: 900, endMs: 1700),
            SpeakerTurn(speaker: "S2", startMs: 1900, endMs: 2700),
            SpeakerTurn(speaker: "S7", startMs: 4900, endMs: 6000),
            SpeakerTurn(speaker: "S9", startMs: 8000, endMs: 9000),
        ], voiceprints: ["S7": voiceprint, "S9": voiceprint.reversed()], voiceModel: "synthetic-diarizer@1")
        let transcript = FinalTranscript.segments(mic: [], system: system, turns: diarization.turns)
        #expect(transcript.numbers == ["S7": 0, "S2": 1], "S9 got no words, so it has no number")
        #expect(FinalTranscript.speakers(numbers: transcript.numbers, diarization: diarization) == [
            FinalSpeaker(speaker: 0, speechMs: 800 + 1100, embedding: voiceprint, voiceModel: "synthetic-diarizer@1"),
            FinalSpeaker(speaker: 1, speechMs: 800, embedding: nil, voiceModel: "synthetic-diarizer@1"),
        ])
    }

    @Test func aVoiceprintTheDesktopWouldRejectLeavesItsVoiceWithoutOne() {
        let system = said("Morning all", at: 1000) + said("Hi Ada", at: 2000)
        let diarization = Diarization(turns: [
            SpeakerTurn(speaker: "A", startMs: 900, endMs: 1700),
            SpeakerTurn(speaker: "B", startMs: 1900, endMs: 2700),
        ], voiceprints: ["A": [0.5, 0.5], "B": [Float](repeating: .nan, count: 256)], voiceModel: "synthetic-diarizer@1")
        let transcript = FinalTranscript.segments(mic: [], system: system, turns: diarization.turns)
        #expect(FinalTranscript.speakers(numbers: transcript.numbers, diarization: diarization).map(\.embedding) == [nil, nil])
    }

    @Test func aSpeakerChangeSplitsASegmentWithoutAPause() {
        let system = said("we ship friday", at: 0) + said("no monday", at: 900)
        let turns = [SpeakerTurn(speaker: "A", startMs: 0, endMs: 880), SpeakerTurn(speaker: "B", startMs: 880, endMs: 1600)]
        let segments = FinalTranscript.segments(mic: [], system: system, turns: turns).segments
        #expect(segments.map(\.text) == ["we ship friday", "no monday"])
        #expect(segments.map(\.speaker) == [0, 1])
    }

    @Test func aWordNoTurnCoversKeepsTheSpeakerBeforeIt() {
        let system = said("one two three", at: 0, wordMs: 1200)
        let turns = [SpeakerTurn(speaker: "A", startMs: 0, endMs: 1000), SpeakerTurn(speaker: "B", startMs: 9000, endMs: 10_000)]
        let segments = FinalTranscript.segments(mic: [], system: system, turns: turns).segments
        #expect(segments.map(\.text) == ["one two three"])
        #expect(segments.map(\.speaker) == [0])
    }

    @Test func withoutDiarizationSystemAudioHasNoSpeaker() {
        let segments = FinalTranscript.segments(mic: said("hello there", at: 0), system: said("hi", at: 2000), turns: nil).segments
        #expect(segments.map(\.source) == [.mic, .system])
        #expect(segments.map(\.speaker) == [nil, nil])
    }

    @Test func pausesAndLongRunsEndSegments() {
        let words = said("first part", at: 0) + said("after a pause", at: 2000)
        #expect(FinalTranscript.segments(mic: words, system: [], turns: nil).segments.map(\.text) == ["first part", "after a pause"])
        let long = (0..<100).map { TimedWord(text: $0 == 79 ? "end." : "word", startMs: Double($0) * 400, endMs: Double($0) * 400 + 350) }
        let split = FinalTranscript.segments(mic: long, system: [], turns: nil).segments
        #expect(split.count == 2)
        #expect(split[0].text.hasSuffix("end."))
    }
}

@Suite struct FinalChunkerTests {
    private func tone(seconds: Double) -> [Float] {
        (0..<Int(seconds * 16_000)).map { 0.3 * sin(Float($0) * 2 * .pi * 440 / 16_000) }
    }

    private func silence(seconds: Double) -> [Float] {
        [Float](repeating: 0, count: Int(seconds * 16_000))
    }

    @Test func aShortRestIsOneWindow() {
        let samples = tone(seconds: 50)
        #expect(MeetingChunker.finalCut(samples) == samples.count)
    }

    @Test func aFullWindowEndsInItsLastPause() {
        let samples = tone(seconds: 80) + silence(seconds: 1) + tone(seconds: 39) + silence(seconds: 1)
        let cut = MeetingChunker.finalCut(Array(samples.prefix(MeetingChunker.finalWindowSamples)))
        #expect((80 * 16_000..<81 * 16_000).contains(cut))
    }
}
