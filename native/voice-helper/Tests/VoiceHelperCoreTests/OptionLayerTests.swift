import CoreGraphics
import Testing
@testable import VoiceHelperCore

@MainActor
@Test func polishProgrammerOptionATypesAOgonek() throws {
    let characters = OptionLayer.characters(in: try layoutData(id: "com.apple.keylayout.PolishPro"))
    #expect(characters[0] == "ą")
    #expect(characters[8] == "ć")
    #expect(characters[14] == "ę")
}

@MainActor
@Test func usOptionATypesARing() throws {
    #expect(OptionLayer.characters(in: try layoutData(id: "com.apple.keylayout.US"))[0] == "å")
}

@MainActor
@Test func spanishIsoLeavesOutKeysThatTypeASpace() throws {
    let characters = OptionLayer.characters(in: try layoutData(id: "com.apple.keylayout.Spanish-ISO"))
    #expect(characters[0] == "å")
    for keycode: CGKeyCode in [32, 34, 37, 45, 49] {
        #expect(characters[keycode] == nil)
    }
}
