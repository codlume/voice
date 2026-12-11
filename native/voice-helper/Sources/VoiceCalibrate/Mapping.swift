let minimumPurity = 0.80

enum DropReason: String, CaseIterable {
    case noVoiceprint = "no voiceprint"
    case noReferenceSpeech = "no reference speech"
    case impure = "purity < 0.80"
}

struct Mapping {
    var voiceprints: [Voiceprint] = []
    var drops: [DropReason: Int] = [:]
}

func map(_ diarization: Diarization, reference: [Turn], meeting: Meeting) -> Mapping {
    var mapping = Mapping()
    let clusters = Set(diarization.turns.map(\.speaker)).union(diarization.voiceprints.keys).sorted()
    for cluster in clusters {
        guard let embedding = diarization.voiceprints[cluster] else {
            mapping.drops[.noVoiceprint, default: 0] += 1
            continue
        }
        let overlap = Overlap(inside: diarization.turns.filter { $0.speaker == cluster }, reference: reference)
        guard overlap.speechSeconds > 0, let dominant = overlap.secondsBySpeaker.max(by: { ($0.value, $1.key) < ($1.value, $0.key) }) else {
            mapping.drops[.noReferenceSpeech, default: 0] += 1
            continue
        }
        let purity = dominant.value / overlap.speechSeconds
        guard purity >= minimumPurity else {
            mapping.drops[.impure, default: 0] += 1
            continue
        }
        mapping.voiceprints.append(Voiceprint(
            meeting: meeting,
            cluster: cluster,
            speaker: dominant.key,
            purity: purity,
            cleanSeconds: overlap.soloSecondsBySpeaker[dominant.key, default: 0],
            embedding: embedding
        ))
    }
    return mapping
}

private struct Overlap {
    var secondsBySpeaker: [String: Double] = [:]
    var soloSecondsBySpeaker: [String: Double] = [:]
    var speechSeconds = 0.0

    init(inside: [Turn], reference: [Turn]) {
        var edges: [(time: Double, speaker: String?, delta: Int)] = []
        for turn in inside where turn.end > turn.start {
            edges += [(turn.start, nil, 1), (turn.end, nil, -1)]
        }
        for turn in reference where turn.end > turn.start {
            edges += [(turn.start, turn.speaker, 1), (turn.end, turn.speaker, -1)]
        }
        edges.sort { $0.time < $1.time }

        var insideDepth = 0
        var active: [String: Int] = [:]
        var previous = edges.first?.time ?? 0
        for edge in edges {
            let span = edge.time - previous
            if span > 0, insideDepth > 0, !active.isEmpty {
                speechSeconds += span
                for speaker in active.keys { secondsBySpeaker[speaker, default: 0] += span }
                if active.count == 1, let speaker = active.keys.first { soloSecondsBySpeaker[speaker, default: 0] += span }
            }
            previous = edge.time
            if let speaker = edge.speaker {
                let depth = active[speaker, default: 0] + edge.delta
                active[speaker] = depth > 0 ? depth : nil
            } else {
                insideDepth += edge.delta
            }
        }
    }
}
