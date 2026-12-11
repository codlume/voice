let sampleRate = 16_000

enum WavError: Error, Equatable {
    case notRiffWave
    case missingChunk(String)
    case unsupportedFormat(code: Int, channels: Int, sampleRate: Int, bitsPerSample: Int)
}

func monoSamples(wav bytes: UnsafeRawBufferPointer) throws -> [Int16] {
    func uint16(_ offset: Int) -> Int { Int(UInt16(littleEndian: bytes.loadUnaligned(fromByteOffset: offset, as: UInt16.self))) }
    func uint32(_ offset: Int) -> Int { Int(UInt32(littleEndian: bytes.loadUnaligned(fromByteOffset: offset, as: UInt32.self))) }
    func tag(_ offset: Int) -> String { String(decoding: bytes[offset..<offset + 4], as: UTF8.self) }

    guard bytes.count >= 12, tag(0) == "RIFF", tag(8) == "WAVE" else { throw WavError.notRiffWave }
    var format: (code: Int, channels: Int, sampleRate: Int, bits: Int)?
    var data: Range<Int>?
    var offset = 12
    while offset + 8 <= bytes.count, format == nil || data == nil {
        let size = uint32(offset + 4)
        let body = offset + 8
        switch tag(offset) {
        case "fmt " where size >= 16 && body + size <= bytes.count:
            var code = uint16(body)
            if code == 0xFFFE, size >= 26 { code = uint16(body + 24) }
            format = (code, uint16(body + 2), uint32(body + 4), uint16(body + 14))
        case "data":
            data = body..<min(body + size, bytes.count)
        default:
            break
        }
        offset = body + size + size % 2
    }
    guard let format else { throw WavError.missingChunk("fmt ") }
    guard let data else { throw WavError.missingChunk("data") }
    guard format.code == 1, format.bits == 16, format.sampleRate == sampleRate, format.channels > 0 else {
        throw WavError.unsupportedFormat(code: format.code, channels: format.channels, sampleRate: format.sampleRate, bitsPerSample: format.bits)
    }

    let channels = format.channels
    let frames = data.count / (2 * channels)
    return [Int16](unsafeUninitializedCapacity: frames) { samples, count in
        for frame in 0..<frames {
            var sum = 0
            for channel in 0..<channels {
                sum += Int(Int16(littleEndian: bytes.loadUnaligned(fromByteOffset: data.lowerBound + (frame * channels + channel) * 2, as: Int16.self)))
            }
            samples[frame] = Int16(sum / channels)
        }
        count = frames
    }
}

func wavFile(mono samples: [Int16]) -> [UInt8] {
    var bytes: [UInt8] = []
    func append<T: FixedWidthInteger>(_ value: T) { withUnsafeBytes(of: value.littleEndian) { bytes.append(contentsOf: $0) } }
    let dataSize = samples.count * 2
    bytes += Array("RIFF".utf8)
    append(UInt32(36 + dataSize))
    bytes += Array("WAVEfmt ".utf8)
    append(UInt32(16))
    append(UInt16(1))
    append(UInt16(1))
    append(UInt32(sampleRate))
    append(UInt32(sampleRate * 2))
    append(UInt16(2))
    append(UInt16(16))
    bytes += Array("data".utf8)
    append(UInt32(dataSize))
    bytes.reserveCapacity(bytes.count + dataSize)
    samples.withUnsafeBytes { bytes.append(contentsOf: $0) }
    return bytes
}
