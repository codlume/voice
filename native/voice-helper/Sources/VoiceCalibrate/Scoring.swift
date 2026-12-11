import Foundation

func cosine(_ a: [Float], _ b: [Float]) -> Float {
    var dot = 0.0, aa = 0.0, bb = 0.0
    for (x, y) in zip(a, b) {
        dot += Double(x) * Double(y)
        aa += Double(x) * Double(x)
        bb += Double(y) * Double(y)
    }
    guard aa > 0, bb > 0 else { return 0 }
    return Float(dot / (aa * bb).squareRoot())
}

func trials(_ voiceprints: [Voiceprint]) -> [Trial] {
    let enrolments = voiceprints.filter { $0.meeting.session == "a" }
    let tests = voiceprints.filter { $0.meeting.session == "c" || $0.meeting.session == "d" }
    return enrolments.flatMap { enrolment in
        tests.map { test in
            Trial(
                score: cosine(enrolment.embedding, test.embedding),
                isTarget: enrolment.speaker == test.speaker,
                sameSeries: enrolment.meeting.series == test.meeting.series,
                minCleanSeconds: min(enrolment.cleanSeconds, test.cleanSeconds)
            )
        }
    }
}

struct Scores {
    let targets: [Float]
    let impostors: [Float]

    init(targets: [Float], impostors: [Float]) {
        self.targets = targets.sorted()
        self.impostors = impostors.sorted()
    }

    func falseAcceptRate(at cutoff: Float) -> Double? {
        guard !impostors.isEmpty else { return nil }
        return Double(impostors.count - Self.countBelow(cutoff, in: impostors)) / Double(impostors.count)
    }

    func missRate(at cutoff: Float) -> Double? {
        guard !targets.isEmpty else { return nil }
        return Double(Self.countBelow(cutoff, in: targets)) / Double(targets.count)
    }

    var eer: (rate: Double, cutoff: Float)? {
        guard !targets.isEmpty, !impostors.isEmpty else { return nil }
        var best: (gap: Double, rate: Double, cutoff: Float)?
        for cutoff in Set(targets + impostors).sorted() {
            guard let falseAccept = falseAcceptRate(at: cutoff), let miss = missRate(at: cutoff) else { continue }
            let gap = abs(falseAccept - miss)
            if best == nil || gap < best!.gap { best = (gap, (falseAccept + miss) / 2, cutoff) }
        }
        return best.map { ($0.rate, $0.cutoff) }
    }

    func cutoff(atFalseAccept rate: Double) -> Float? {
        guard !impostors.isEmpty else { return nil }
        let allowed = Int((rate * Double(impostors.count) + 1e-9).rounded(.down))
        guard allowed < impostors.count else { return -.infinity }
        return impostors[impostors.count - 1 - allowed].nextUp
    }

    private static func countBelow(_ cutoff: Float, in sorted: [Float]) -> Int {
        var low = 0, high = sorted.count
        while low < high {
            let middle = (low + high) / 2
            if sorted[middle] < cutoff { low = middle + 1 } else { high = middle }
        }
        return low
    }
}
