import { describe, expect, it } from "vite-plus/test";

import { RELEASES_URL } from "../release.ts";
import { downloadLink } from "./download.ts";

describe("downloadLink", () => {
  it("points at the DMG and describes it when the feed has a release", () => {
    const dmgUrl =
      "https://downloads.voice.codlume.com/releases/0.2.0/mac-arm64/Voice-0.2.0-arm64.dmg";

    expect(downloadLink({ version: "0.2.0", dmgUrl, size: 180_251_104 })).toEqual({
      href: dmgUrl,
      meta: "Version 0.2.0 · Apple Silicon · 180 MB",
    });
  });

  it("falls back to the releases page when the feed is unavailable", () => {
    expect(downloadLink(null)).toEqual({ href: RELEASES_URL, meta: "For macOS on Apple Silicon" });
  });
});
