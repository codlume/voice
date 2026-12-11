import Foundation

/// The AMI scenario series whose a, c and d sessions all exist and share the same four speakers.
let allSeries: [String] = (2002...2016).map { "ES\($0)" }
    + (1000...1009).filter { $0 != 1002 && $0 != 1005 }.map { "IS\($0)" }
    + (3003...3012).map { "TS\($0)" }

let rttmSplits = ["train", "dev", "test"]

func meetings(in series: [String]) -> [Meeting] {
    series.flatMap { series in ["a", "c", "d"].map { Meeting(series: series, session: $0) } }
}

func audioSource(_ meeting: Meeting) -> URL {
    URL(string: "https://groups.inf.ed.ac.uk/ami/AMICorpusMirror/amicorpus/\(meeting.id)/audio/\(meeting.id).Mix-Headset.wav")!
}

func rttmSource(_ split: String) -> URL {
    URL(string: "https://raw.githubusercontent.com/BUTSpeechFIT/AMI-diarization-setup/2509d8933721023fab4def2618aabd5c28eb82e9/only_words/rttms/\(split).rttm")!
}

struct Cache {
    let root: URL

    var models: URL { root.appending(path: "models") }
    var tmp: URL { root.appending(path: "tmp") }

    func audio(_ meeting: Meeting) -> URL { root.appending(path: "ami/audio/\(meeting.id).Mix-Headset.wav") }
    func rttm(_ split: String) -> URL { root.appending(path: "ami/rttm/\(split).rttm") }
    func diarization(_ meeting: Meeting, _ condition: Condition) -> URL {
        root.appending(path: "diarization/\(configTag)/\(meeting.id).\(condition.rawValue).json")
    }
}

struct FetchError: Error, CustomStringConvertible {
    let source: URL
    var description: String { "could not download \(source.absoluteString)" }
}

/// The AMI mirror answers 503 when asked for several files at once, so callers fetch one file at a time.
func fetch(_ source: URL, to destination: URL, startsWith prefix: String) throws {
    let files = FileManager.default
    guard !files.fileExists(atPath: destination.path) else { return }
    try files.createDirectory(at: destination.deletingLastPathComponent(), withIntermediateDirectories: true)
    let part = destination.appendingPathExtension("part")
    let attempts = 8
    let resumingAttempts = 4
    for attempt in 0..<attempts {
        if attempt > 0 {
            let backoffSeconds = min(120, 5 * pow(2, Double(attempt - 1)))
            Thread.sleep(forTimeInterval: backoffSeconds)
        }
        if attempt >= resumingAttempts { try? files.removeItem(at: part) }
        let status = try run("/usr/bin/curl", ["--fail", "--silent", "--show-error", "--location", "--continue-at", "-", "--output", part.path, source.absoluteString])
        guard status == 0 else { continue }
        let head = try FileHandle(forReadingFrom: part).read(upToCount: prefix.utf8.count)
        guard head == Data(prefix.utf8) else {
            try? files.removeItem(at: part)
            continue
        }
        if files.fileExists(atPath: destination.path) {
            try? files.removeItem(at: part)
        } else {
            try files.moveItem(at: part, to: destination)
        }
        return
    }
    throw FetchError(source: source)
}

@discardableResult
func run(_ executable: String, _ arguments: [String]) throws -> Int32 {
    let process = Process()
    process.executableURL = URL(fileURLWithPath: executable)
    process.arguments = arguments
    try process.run()
    process.waitUntilExit()
    return process.terminationStatus
}
