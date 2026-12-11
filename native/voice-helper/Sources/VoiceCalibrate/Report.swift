import Foundation

let longSpeechSeconds = 30.0

func table(_ trials: [Condition: [Trial]]) -> String {
    var lines = [
        "| Condition | Speech | Impostors | Targets | Impostor trials | EER % | Cutoff at EER | Cutoff at 1% FA | Miss % at 1% FA | Cutoff at 5% FA | Miss % at 5% FA |",
        "| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]
    for condition in Condition.allCases {
        for long in [true, false] {
            let bucket = (trials[condition] ?? []).filter { ($0.minCleanSeconds >= longSpeechSeconds) == long }
            for sameSeriesOnly in [false, true] {
                let scores = Scores(
                    targets: bucket.filter(\.isTarget).map(\.score),
                    impostors: bucket.filter { !$0.isTarget && (!sameSeriesOnly || $0.sameSeries) }.map(\.score)
                )
                let eer = scores.eer
                let strict = scores.cutoff(atFalseAccept: 0.01)
                let loose = scores.cutoff(atFalseAccept: 0.05)
                let cells = [
                    condition.rawValue,
                    long ? ">= 30 s" : "< 30 s",
                    sameSeriesOnly ? "same series" : "all",
                    "\(scores.targets.count)",
                    "\(scores.impostors.count)",
                    percent(eer?.rate),
                    cutoff(eer?.cutoff),
                    cutoff(strict),
                    percent(strict.flatMap(scores.missRate)),
                    cutoff(loose),
                    percent(loose.flatMap(scores.missRate)),
                ]
                lines.append("| " + cells.joined(separator: " | ") + " |")
            }
        }
    }
    return lines.joined(separator: "\n")
}

private func percent(_ rate: Double?) -> String {
    rate.map { String(format: "%.1f", $0 * 100) } ?? "-"
}

private func cutoff(_ value: Float?) -> String {
    value.map { String(format: "%.3f", $0) } ?? "-"
}

struct ConditionEvidence {
    var diarized = 0
    var cached = 0
    var diarizedAudioSeconds = 0.0
    var diarizationSeconds = 0.0
    var audioSeconds = 0.0
    var encodedBytes = 0
    var kept = 0
    var keptUnderLongSpeech = 0
    var drops: [DropReason: Int] = [:]
}

func evidence(_ conditions: [Condition: ConditionEvidence], overallSeconds: Double, failed: [String]) -> String {
    func each(_ describe: (ConditionEvidence) -> String) -> String {
        Condition.allCases.map { "\($0.rawValue) \(describe(conditions[$0] ?? ConditionEvidence()))" }.joined(separator: ", ")
    }
    let opus = conditions[.opus] ?? ConditionEvidence()
    let bitrate = opus.audioSeconds > 0 ? String(format: "%.1f kb/s", Double(opus.encodedBytes) * 8 / opus.audioSeconds / 1000) : "-"
    return [
        "- Meetings diarized this run: \(each { "\($0.diarized)" }). Read from cache: \(each { "\($0.cached)" }).",
        "- Audio scored: \(each { String(format: "%.2f h", $0.audioSeconds / 3600) }).",
        "- Diarization wall time this run: \(each { String(format: "%.0f s (%.0f audio s per wall s)", $0.diarizationSeconds, $0.diarizationSeconds > 0 ? $0.diarizedAudioSeconds / $0.diarizationSeconds : 0) }). Overall wall time: \(String(format: "%.0f s", overallSeconds)).",
        "- Clusters kept: \(each { "\($0.kept)" }). Dropped: \(each { evidence in DropReason.allCases.map { "\(evidence.drops[$0, default: 0]) \($0.rawValue)" }.joined(separator: " / ") }).",
        "- Kept clusters under 30 s clean speech: \(each { "\($0.keptUnderLongSpeech)" }).",
        "- Mean Opus bitrate produced: \(bitrate).",
        "- Failed meetings: \(failed.isEmpty ? "0" : "\(failed.count) (\(failed.joined(separator: ", ")))").",
        "",
        "AMI Meeting Corpus, University of Edinburgh / AMI Consortium, https://groups.inf.ed.ac.uk/ami/corpus/, CC BY 4.0. Audio re-encoded for evaluation.",
    ].joined(separator: "\n")
}
