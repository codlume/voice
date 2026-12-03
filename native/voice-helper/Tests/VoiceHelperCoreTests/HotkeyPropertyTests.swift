import Testing
@testable import VoiceHelperCore

private struct SplitMix64: RandomNumberGenerator {
    var state: UInt64

    mutating func next() -> UInt64 {
        state &+= 0x9E37_79B9_7F4A_7C15
        var z = state
        z = (z ^ (z >> 30)) &* 0xBF58_476D_1CE4_E5B9
        z = (z ^ (z >> 27)) &* 0x94D0_49BB_1331_11EB
        return z ^ (z >> 31)
    }
}

private struct Step: CustomStringConvertible {
    var event: KeyEvent
    var activity: HelperActivity

    var description: String {
        let repeatMark = event.isRepeat ? " repeat" : ""
        return "\(event.kind) keycode=\(event.keycode) flags=0x\(String(event.flags, radix: 16))\(repeatMark) "
            + "pointer=\(event.pointerPresses) activity=\(activity)"
    }
}

private let shiftKeycode: Int64 = 56
private let escapeKeycode: Int64 = 53
private let letterKeycode: Int64 = 0

private func randomSteps(hold: HotkeyKey, toggle: HotkeyKey, using rng: inout SplitMix64) -> [Step] {
    let modifierBits: [Int64: UInt64] = [
        hold.keycode: hold.releasedMask, toggle.keycode: toggle.releasedMask, shiftKeycode: 0x2_0000,
    ]
    let keycodes = [toggle.keycode, hold.keycode, shiftKeycode, escapeKeycode, letterKeycode]
    let activities: [HelperActivity] = [.idle, .capturing, .transforming]
    var down: Set<Int64> = []
    var pointerPresses: UInt32 = 0
    return (0..<Int.random(in: 1...40, using: &rng)).map { _ in
        if Int.random(in: 0..<8, using: &rng) == 0 { pointerPresses += 1 }
        let keycode = keycodes.randomElement(using: &rng)!
        let activity = activities.randomElement(using: &rng)!
        let wasDown = down.contains(keycode)
        let kind: KeyEvent.Kind
        if modifierBits[keycode] != nil {
            kind = .flagsChanged
            if wasDown { down.remove(keycode) } else { down.insert(keycode) }
        } else if wasDown, Bool.random(using: &rng) {
            kind = .keyUp
            down.remove(keycode)
        } else {
            kind = .keyDown
            down.insert(keycode)
        }
        let flags = down.reduce(UInt64(0)) { $0 | (modifierBits[$1] ?? 0) }
        let event = KeyEvent(kind: kind, keycode: keycode, flags: flags, isRepeat: kind == .keyDown && wasDown,
                             pointerPresses: pointerPresses)
        return Step(event: event, activity: activity)
    }
}

private func togglesMatchCleanTaps(_ steps: [Step], hold: HotkeyKey, toggle: HotkeyKey) -> Bool {
    var hotkeys = Hotkeys(key: hold, toggleKey: toggle, initialFlags: 0)
    var toggleDown = false
    var clean = false
    var pressPointerPresses: UInt32 = 0
    for step in steps {
        let event = step.event
        var cleanTap = false
        switch event.kind {
        case .flagsChanged where event.keycode == toggle.keycode:
            let isDown = event.flags & toggle.flagMask != 0
            if isDown, !toggleDown {
                clean = true
                pressPointerPresses = event.pointerPresses
            }
            if !isDown, toggleDown { cleanTap = clean && event.pointerPresses == pressPointerPresses }
            toggleDown = isDown
        case .flagsChanged, .keyDown:
            clean = false
        case .keyUp:
            break
        }
        let toggled = hotkeys.handle(event, activity: step.activity).emit == .hotkey(.toggle)
        if toggled != cleanTap { return false }
    }
    return true
}

private func shrink(_ steps: [Step], stillFails: ([Step]) -> Bool) -> [Step] {
    var steps = steps
    var index = 0
    while index < steps.count {
        var candidate = steps
        candidate.remove(at: index)
        if stillFails(candidate) { steps = candidate } else { index += 1 }
    }
    return steps
}

@Test(arguments: [
    (hold: HotkeyKey.fn, toggle: HotkeyKey.rightOption), (hold: .fn, toggle: .rightCommand),
    (hold: .rightOption, toggle: .rightCommand), (hold: .rightCommand, toggle: .rightOption),
    (hold: .rightOption, toggle: .fn), (hold: .rightCommand, toggle: .fn),
])
func toggleFiresExactlyOnACleanTapOfTheToggleKey(keys: (hold: HotkeyKey, toggle: HotkeyKey)) {
    var rng = SplitMix64(state: 0x5EED)
    for _ in 0..<2000 {
        let steps = randomSteps(hold: keys.hold, toggle: keys.toggle, using: &rng)
        let fails = { !togglesMatchCleanTaps($0, hold: keys.hold, toggle: keys.toggle) }
        guard fails(steps) else { continue }
        let minimal = shrink(steps, stillFails: fails)
        Issue.record("toggle disagrees with a clean tap after:\n\(minimal.map(\.description).joined(separator: "\n"))")
        return
    }
}
