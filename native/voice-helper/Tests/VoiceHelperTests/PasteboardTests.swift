import AppKit
import Foundation
import Testing
import VoiceHelperCore
@testable import VoiceHelper

// AppKit also brings in Carbon's `Pasteboard`.
private typealias Pasteboard = VoiceHelper.Pasteboard

@MainActor
private final class ScratchClipboard {
    let board = NSPasteboard.withUniqueName()
    private(set) var pasteboard: Pasteboard!
    var onCopyPosted: () -> Void = {}
    var onCopyDeadline: () -> Void = {}
    private var closed = false

    init() {
        pasteboard = Pasteboard(
            output: Output(fd: open("/dev/null", O_WRONLY)), board: board,
            postCopy: { [unowned self] in onCopyPosted() },
            pressStamp: { [unowned self] in
                let reached = onCopyDeadline
                onCopyDeadline = {}
                reached()
                return PressStamp(counts: [])
            })
    }

    var text: String? { board.string(forType: .string) }

    func holds(_ text: String) {
        guard !closed else { return }
        board.clearContents()
        board.setString(text, forType: .string)
    }

    func paste(_ text: String, keepOnClipboard: Bool = false) -> Int {
        pasteboard.write(text: text, html: nil, saved: keepOnClipboard ? nil : pasteboard.save())
    }

    func close() {
        closed = true
        board.releaseGlobally()
    }
}

private func scalars(_ text: String?) -> [Unicode.Scalar]? { text.map { Array($0.unicodeScalars) } }

@Suite @MainActor struct PasteboardTests {
    @Test func aHelperExitingRightAfterAPasteLeavesTheTranscriptUntilItsRestoreIsDue() async {
        let clipboard = ScratchClipboard()
        defer { clipboard.close() }
        clipboard.holds("user")
        let pasted = DispatchTime.now()
        _ = clipboard.paste("transcript")

        let atExit = await withCheckedContinuation { exited in
            clipboard.pasteboard.settle { exited.resume(returning: clipboard.text) }
            #expect(clipboard.text == "transcript", "a slow target has not read the paste yet")
        }

        #expect(atExit == "user")
        #expect(elapsed(since: pasted) >= Pasteboard.pasteRestoreDelay)
    }

    @Test func aHelperExitingWithNothingPendingLeavesAtOnce() {
        let clipboard = ScratchClipboard()
        defer { clipboard.close() }
        clipboard.holds("user")
        _ = clipboard.paste("kept transcript", keepOnClipboard: true)

        var exited = false
        clipboard.pasteboard.settle { exited = true }

        #expect(exited)
        #expect(clipboard.text == "kept transcript")
    }

    @Test func aCopyAnsweredAfterItsDeadlineIsRestoredBeforeTheHelperExits() async {
        let clipboard = ScratchClipboard()
        defer { clipboard.close() }
        clipboard.holds("user")

        let atExit = await withCheckedContinuation { exited in
            clipboard.onCopyDeadline = {
                DispatchQueue.main.async {
                    clipboard.holds("selection")
                    clipboard.pasteboard.settle { exited.resume(returning: clipboard.text) }
                }
            }
            Task { await clipboard.pasteboard.copyFromFocusedApp() }
        }

        #expect(atExit == "user")
    }

    @Test func aHelperExitingWithACopyUnansweredStaysForItsLateAnswer() async {
        let clipboard = ScratchClipboard()
        defer { clipboard.close() }
        clipboard.holds("user")
        clipboard.onCopyDeadline = {
            DispatchQueue.main.async { clipboard.holds("selection") }
        }

        var posted = DispatchTime.now()
        let atExit = await withCheckedContinuation { exited in
            clipboard.onCopyPosted = {
                posted = .now()
                DispatchQueue.main.async {
                    clipboard.pasteboard.settle { exited.resume(returning: clipboard.text) }
                }
            }
            Task { await clipboard.pasteboard.copyFromFocusedApp() }
        }

        #expect(elapsed(since: posted) >= CopyWait.lateCheck, "the helper left while the target could still answer the copy")
        #expect(atExit == "user")
    }

    @Test func aCopyIsNotPostedOnceTheHelperIsExiting() async {
        let clipboard = ScratchClipboard()
        defer { clipboard.close() }
        clipboard.holds("user")
        var posted = false
        clipboard.onCopyPosted = { posted = true }
        clipboard.pasteboard.settle {}

        let outcome = await clipboard.pasteboard.copyFromFocusedApp()
        #expect(outcome == .nothing)
        #expect(posted == false)
    }

    @Test func aCopyIsNotPostedOnceTheTargetIsNoLongerInFront() async {
        let clipboard = ScratchClipboard()
        defer { clipboard.close() }
        clipboard.holds("user")
        var posted = false
        clipboard.onCopyPosted = {
            posted = true
            clipboard.holds("another app's selection")
        }

        let outcome = await clipboard.pasteboard.copyFromFocusedApp(unless: { true })
        #expect(outcome == .notPosted)
        #expect(posted == false)
        #expect(clipboard.text == "user")
    }

    @Test func aPasteRestoreThatFiresDuringACopyWaitIsNotReadAsTheSelection() async {
        let clipboard = ScratchClipboard()
        defer { clipboard.close() }
        clipboard.holds("user")
        let write = clipboard.paste("transcript")
        clipboard.onCopyPosted = {
            DispatchQueue.main.async { clipboard.pasteboard.restore(write: write) }
        }

        let outcome = await clipboard.pasteboard.copyFromFocusedApp()
        #expect(outcome == .nothing)
        #expect(clipboard.text == "user")
    }

    @Test func aPasteWrittenDuringACopyWaitIsNotReadAsTheSelection() async {
        let clipboard = ScratchClipboard()
        defer { clipboard.close() }
        clipboard.holds("user")
        clipboard.onCopyPosted = {
            DispatchQueue.main.async { _ = clipboard.paste("transcript") }
        }

        let outcome = await clipboard.pasteboard.copyFromFocusedApp()
        #expect(outcome == .nothing)
    }

    @Test func aKeptTranscriptOutlivesEveryPasteThatRestoresIt() {
        let clipboard = ScratchClipboard()
        defer { clipboard.close() }
        clipboard.holds("user")
        _ = clipboard.paste("kept transcript", keepOnClipboard: true)

        for rewrite in ["first rewrite", "second rewrite"] {
            clipboard.pasteboard.restore(write: clipboard.paste(rewrite))
        }

        #expect(clipboard.text == "kept transcript")
        #expect(clipboard.board.types?.contains(NSPasteboard.PasteboardType(concealedPasteboardType)) == true)
    }

    // Swift String == is canonical equivalence, so only scalars show decomposed text stays decomposed.
    @Test func aPasteAndItsRestoreCarryNonASCIITextWithItsExactCodePoints() {
        let composed = "Zażółć gęślą jaźń · Grüße · ¿Mañana? · Привет".precomposedStringWithCanonicalMapping
        let decomposed = composed.decomposedStringWithCanonicalMapping
        #expect(Array(decomposed.unicodeScalars) != Array(composed.unicodeScalars))
        for (user, transcript) in [(composed, decomposed), (decomposed, composed)] {
            let clipboard = ScratchClipboard()
            defer { clipboard.close() }
            clipboard.holds(user)

            let write = clipboard.paste(transcript)
            #expect(scalars(clipboard.text) == scalars(transcript))

            clipboard.pasteboard.restore(write: write)
            #expect(scalars(clipboard.text) == scalars(user))
        }
    }

    @Test func aKeptNonASCIITranscriptComesBackWithItsExactCodePoints() {
        let decomposed = "Zażółć gęślą jaźń · Grüße · ¿Mañana? · Привет".decomposedStringWithCanonicalMapping
        let clipboard = ScratchClipboard()
        defer { clipboard.close() }
        clipboard.holds("user")
        _ = clipboard.paste(decomposed, keepOnClipboard: true)

        clipboard.pasteboard.restore(write: clipboard.paste("rewrite"))

        #expect(scalars(clipboard.text) == scalars(decomposed))
    }

    @Test func aFormattedNonASCIIPasteReadsBackWithItsExactCodePointsAsPlainAndRichText() throws {
        let composed = "Zażółć gęślą jaźń · Grüße · ¿Mañana? · Привет".precomposedStringWithCanonicalMapping
        for transcript in [composed, composed.decomposedStringWithCanonicalMapping] {
            let clipboard = ScratchClipboard()
            defer { clipboard.close() }
            clipboard.holds("user")

            _ = clipboard.pasteboard.write(
                text: transcript, html: "<b>\(transcript)</b>", saved: clipboard.pasteboard.save())

            #expect(scalars(clipboard.text) == scalars(transcript))
            let html = try #require(clipboard.board.data(forType: .html))
            let rich = try #require(NSAttributedString(html: html, documentAttributes: nil))
            #expect(scalars(rich.string) == scalars(transcript))
        }
    }

    @Test func theCopyKeystrokeIsPostedFromTheMainThread() async {
        let clipboard = ScratchClipboard()
        defer { clipboard.close() }
        clipboard.holds("user")
        var postedOnMain: Bool?
        clipboard.onCopyPosted = {
            postedOnMain = Thread.isMainThread
            clipboard.holds("selection")
        }

        let outcome = await clipboard.pasteboard.copyFromFocusedApp()
        #expect(outcome == .text("selection"))
        #expect(postedOnMain == true)
        #expect(clipboard.text == "user")
    }

    @Test func theSelectionReadersWaitsAreIsolatedToTheMainActor() {
        let clipboard = ScratchClipboard()
        defer { clipboard.close() }
        let output = Output(fd: open("/dev/null", O_WRONLY))
        let reader = SelectionReader(
            output: output, insertion: Insertion(output: output, forcePaste: false, pasteboard: clipboard.pasteboard),
            pasteboard: clipboard.pasteboard, heldShortcutKey: .init(initialState: nil), log: nil)

        let keysReleased: @isolated(any) () async throws -> Bool = reader.keysReleased
        let settledFocus: @isolated(any) (InsertTarget) async throws -> TargetFocus<FocusElement>? = reader.settledFocus(of:)

        #expect(keysReleased.isolation === MainActor.shared)
        #expect(settledFocus.isolation === MainActor.shared)
    }
}
