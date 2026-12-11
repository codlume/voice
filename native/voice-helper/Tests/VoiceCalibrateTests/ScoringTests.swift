import Testing
@testable import VoiceCalibrate

@Test func eerIsZeroForSeparatedScores() {
    let eer = Scores(targets: [0.9, 0.8], impostors: [0.2, 0.1]).eer
    #expect(eer?.rate == 0)
    #expect(eer?.cutoff == 0.8)
}

@Test func eerOfMixedScores() {
    let eer = Scores(targets: [0.9, 0.8, 0.7, 0.4], impostors: [0.6, 0.5, 0.3, 0.2]).eer
    #expect(eer?.rate == 0.25)
    #expect(eer?.cutoff == 0.6)
}

@Test func eerIsOneForReversedScores() {
    let eer = Scores(targets: [0.2, 0.1], impostors: [0.9, 0.8]).eer
    #expect(eer?.rate == 1)
    #expect(eer?.cutoff == 0.8)
}

@Test func eerNeedsBothSides() {
    #expect(Scores(targets: [0.5], impostors: []).eer == nil)
    #expect(Scores(targets: [], impostors: [0.5]).eer == nil)
}

@Test func cutoffAcceptsExactlyTheAllowedImpostors() {
    let impostors = (0..<200).map { Float($0) / 200 }
    let scores = Scores(targets: [], impostors: impostors.reversed())
    for (rate, allowed, nextHighest) in [(0.01, 2, Float(197) / 200), (0.05, 10, Float(189) / 200)] {
        let cutoff = scores.cutoff(atFalseAccept: rate)!
        #expect(cutoff == nextHighest.nextUp)
        #expect(impostors.filter { $0 >= cutoff }.count == allowed)
        #expect(impostors.filter { $0 >= cutoff.nextDown }.count == allowed + 1)
    }
}

@Test func cutoffAboveTiedImpostorsAcceptsFewer() {
    let impostors: [Float] = [0.9, 0.8, 0.8, 0.8] + Array(repeating: 0.1, count: 96)
    let scores = Scores(targets: [0.95, 0.85, 0.8, 0.5], impostors: impostors)
    #expect(scores.cutoff(atFalseAccept: 0.01) == Float(0.8).nextUp)
    #expect(scores.missRate(at: Float(0.8).nextUp) == 0.5)
    #expect(scores.cutoff(atFalseAccept: 0.05) == Float(0.1).nextUp)
    #expect(scores.missRate(at: Float(0.1).nextUp) == 0)
}

@Test func cutoffWithoutImpostorsOrLimit() {
    #expect(Scores(targets: [0.5], impostors: []).cutoff(atFalseAccept: 0.01) == nil)
    let all = Scores(targets: [0.5], impostors: [0.3, 0.2])
    #expect(all.cutoff(atFalseAccept: 1) == -.infinity)
    #expect(all.missRate(at: -.infinity) == 0)
    #expect(Scores(targets: [], impostors: [0.3]).missRate(at: 0) == nil)
}

@Test func trialsPairEnrolmentsWithLaterSessions() {
    func print(_ series: String, _ session: Character, _ speaker: String, _ clean: Double, _ embedding: [Float]) -> Voiceprint {
        Voiceprint(meeting: Meeting(series: series, session: session), cluster: "S1", speaker: speaker, purity: 1, cleanSeconds: clean, embedding: embedding)
    }
    let all = trials([
        print("X", "a", "p", 40, [1, 0]),
        print("X", "c", "p", 35, [3, 0]),
        print("X", "d", "q", 10, [1, 1]),
        print("Y", "a", "r", 50, [0, 2]),
        print("Y", "c", "r", 31, [0, 1]),
    ])

    #expect(all.count == 6)
    let targets = all.filter(\.isTarget)
    #expect(targets.map(\.score) == [1, 1])
    #expect(targets.allSatisfy { $0.sameSeries })
    #expect(targets.map(\.minCleanSeconds).sorted() == [31, 35])
    let impostors = all.filter { !$0.isTarget }
    #expect(impostors.count == 4)
    #expect(impostors.filter(\.sameSeries).map(\.minCleanSeconds) == [10])
    #expect(impostors.filter(\.sameSeries).allSatisfy { abs($0.score - 0.70710677) < 1e-6 })
    #expect(all.filter { $0.minCleanSeconds >= 30 }.count == 4)
}
