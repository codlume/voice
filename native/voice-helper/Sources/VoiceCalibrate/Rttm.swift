/// Reference turns per meeting id from `SPEAKER <meeting> <channel> <start> <duration> <NA> <NA> <speaker> ...` lines.
func parseRttm(_ text: String) -> [String: [Turn]] {
    var turns: [String: [Turn]] = [:]
    for line in text.split(whereSeparator: \.isNewline) {
        let fields = line.split(whereSeparator: \.isWhitespace)
        guard fields.count >= 8, fields[0] == "SPEAKER", let start = Double(fields[3]), let duration = Double(fields[4]) else { continue }
        turns[String(fields[1]), default: []].append(Turn(speaker: String(fields[7]), start: start, end: start + duration))
    }
    return turns
}
