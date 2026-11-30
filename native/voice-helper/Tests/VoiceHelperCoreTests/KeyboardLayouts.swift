import Carbon.HIToolbox
import Foundation
import Testing

@MainActor
func layoutData(id: String) throws -> Data {
    let filter = [kTISPropertyInputSourceID as String: id] as CFDictionary
    let sources = TISCreateInputSourceList(filter, true).takeRetainedValue() as! [TISInputSource]
    let source = try #require(sources.first, "installed layout \(id)")
    let raw = try #require(TISGetInputSourceProperty(source, kTISPropertyUnicodeKeyLayoutData))
    return Unmanaged<CFData>.fromOpaque(raw).takeUnretainedValue() as Data
}
