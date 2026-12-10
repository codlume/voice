import Testing
@testable import VoiceCalibrate

private func le<T: FixedWidthInteger>(_ value: T) -> [UInt8] {
    withUnsafeBytes(of: value.littleEndian) { Array($0) }
}

private func chunk(_ id: String, _ body: [UInt8]) -> [UInt8] {
    Array(id.utf8) + le(UInt32(body.count)) + body + (body.count % 2 == 1 ? [0] : [])
}

private func riff(_ chunks: [[UInt8]]) -> [UInt8] {
    let body = Array("WAVE".utf8) + chunks.flatMap { $0 }
    return Array("RIFF".utf8) + le(UInt32(body.count)) + body
}

private func samples(_ wav: [UInt8]) throws -> [Int16] {
    try wav.withUnsafeBytes { try monoSamples(wav: $0) }
}

private func fmt(code: UInt16, channels: UInt16, extensible: Bool = false) -> [UInt8] {
    var body = le(code) + le(channels) + le(UInt32(16_000)) + le(UInt32(16_000 * 2 * UInt32(channels))) + le(UInt16(2 * channels)) + le(UInt16(16))
    if extensible {
        body += le(UInt16(22)) + le(UInt16(16)) + le(UInt32(4)) + le(UInt16(1)) + [0x00, 0x00, 0x00, 0x00, 0x10, 0x00, 0x80, 0x00, 0x00, 0xAA, 0x00, 0x38, 0x9B, 0x71]
    }
    return chunk("fmt ", body)
}

private func pcm(_ samples: [Int16]) -> [UInt8] {
    samples.flatMap { le($0) }
}

@Test func wavReadsDataChunkBySizeBeforeTrailingChunk() throws {
    let wav = riff([fmt(code: 1, channels: 1), chunk("data", pcm([1, -2, 32767, -32768])), chunk("LIST", Array("INFOabc".utf8))])
    #expect(try samples(wav) == [1, -2, 32767, -32768])
}

@Test func wavDownmixesStereoByAveraging() throws {
    let wav = riff([fmt(code: 1, channels: 2), chunk("data", pcm([100, 200, -100, -300, 32767, 32767]))])
    #expect(try samples(wav) == [150, -200, 32767])
}

@Test func wavReadsExtensibleFormatAfterOtherChunks() throws {
    let wav = riff([fmt(code: 0xFFFE, channels: 1, extensible: true), chunk("FLLR", [0, 0, 0]), chunk("data", pcm([7, -7]))])
    #expect(try samples(wav) == [7, -7])
}

@Test func wavRejectsWhatItCannotRead() {
    #expect(throws: WavError.notRiffWave) { try samples(Array("<html>503</html>".utf8)) }
    #expect(throws: WavError.missingChunk("data")) { try samples(riff([fmt(code: 1, channels: 1)])) }
    #expect(throws: WavError.unsupportedFormat(code: 3, channels: 1, sampleRate: 16_000, bitsPerSample: 16)) {
        try samples(riff([fmt(code: 3, channels: 1), chunk("data", pcm([0]))]))
    }
}

@Test func writtenWavReadsBack() throws {
    let original: [Int16] = [0, 1, -1, 12345, -32768, 32767]
    let wav = wavFile(mono: original)
    #expect(wav.count == 44 + original.count * 2)
    #expect(try samples(wav) == original)
}

@Test func rttmGroupsTurnsByMeeting() {
    let text = """
    SPEAKER ES2002a 1 50.42 0.57 <NA> <NA> FEE005 <NA> <NA>
    SPEAKER ES2002a 1 51.00 2.5 <NA> <NA> MEE006 <NA> <NA>
    SPEAKER IS1000c 1 3.0 1.25 <NA> <NA> MIO012 <NA> <NA>
    """
    let turns = parseRttm(text)
    #expect(turns.keys.sorted() == ["ES2002a", "IS1000c"])
    #expect(turns["ES2002a"]?.map(\.speaker) == ["FEE005", "MEE006"])
    #expect(turns["ES2002a"]?.first?.start == 50.42)
    #expect(abs((turns["ES2002a"]?.first?.end ?? 0) - 50.99) < 1e-9)
    #expect(turns["IS1000c"] == [Turn(speaker: "MIO012", start: 3, end: 4.25)])
}
