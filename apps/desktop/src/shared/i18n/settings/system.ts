export const system = {
  "system.startup": "Startup",
  "system.openAtLogin": "Open at login",
  "system.openAtLoginDetail":
    "Start Voice when you log in to your Mac, so dictation is ready right away.",
  "system.openAtLoginNeedsApproval":
    "macOS needs your approval. Turn this on to open Login Items in System Settings, then allow Voice.",
  "system.openAtLoginUnavailable": "Development builds can't open at login.",
  "system.openAtLoginFailed": "Could not change open at login.",
  "system.audio": "Audio",
  "system.lowerAudio": "Lower audio while dictating",
  "system.lowerAudioDetail":
    "Turns down supported output devices while recording, then restores their volume.",
  "system.reduceVolumeBy": "Reduce volume by",
  "system.reduceVolumeByDetail": "100% mutes. Outputs without a volume control are muted.",
  "system.percentReadout": "{percent}%",
  "system.percentValueText": "{percent} percent",
  "system.appearance": "Appearance",
  "system.theme": "Theme",
  "system.themeDetail": "Match your Mac, or pick light or dark.",
  "system.themeSystem": "System",
  "system.themeLight": "Light",
  "system.themeDark": "Dark",
  "system.showInDock": "Show in Dock",
  "system.showInDockDetail":
    "When off, Voice stays out of the Dock and Cmd-Tab. Open it from the menu bar.",
  "system.alwaysShowPill": "Show Flow Bar at all times",
  "system.alwaysShowPillDetail": "When off, the Flow Bar appears only while you dictate.",
  "system.motion": "Motion",
  "system.pageAnimations": "Page animations",
  "system.pageAnimationsDetail": "Set how fast pages and the sidebar move.",
  "system.millisecondsReadout": "{ms} ms",
  "system.pageAnimationDuration": "Page animation duration",
  "system.millisecondsValueText": { one: "{ms} millisecond", other: "{ms} milliseconds" },
  "system.reducedMotionHint":
    "Reduce motion is on in your system settings, so pages change without animation.",
  "system.replayPageAnimationPreview": "Replay page animation preview",
} as const;
