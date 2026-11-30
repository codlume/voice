import Carbon.HIToolbox
import Foundation

/// Chromium only exposes the unmodified layer.
public enum OptionLayer {
    private static let optionModifierState = UInt32((optionKey >> 8) & 0xFF)
    private static let typingKeycodes: Range<CGKeyCode> = 0..<51

    public static func characters(in layout: Data) -> [CGKeyCode: String] {
        layout.withUnsafeBytes { bytes -> [CGKeyCode: String] in
            guard let base = bytes.baseAddress?.assumingMemoryBound(to: UCKeyboardLayout.self) else { return [:] }
            var result: [CGKeyCode: String] = [:]
            for code in typingKeycodes {
                var deadKeys: UInt32 = 0
                var chars = [UniChar](repeating: 0, count: 4)
                var length = 0
                let status = UCKeyTranslate(
                    base, code, UInt16(kUCKeyActionDown), optionModifierState, UInt32(LMGetKbdType()),
                    OptionBits(kUCKeyTranslateNoDeadKeysMask), &deadKeys, chars.count, &length, &chars)
                guard status == noErr else { continue }
                let string = String(utf16CodeUnits: chars, count: length)
                guard string.count == 1, let character = string.first, !character.isWhitespace,
                    !character.unicodeScalars.contains(where: { $0.properties.generalCategory == .control })
                else { continue }
                result[code] = string
            }
            return result
        }
    }
}
