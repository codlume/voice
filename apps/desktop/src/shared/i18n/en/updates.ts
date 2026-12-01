export const updates = {
  updatesIdle: "Updates are checked automatically",
  updatesChecking: "Checking for updates…",
  updatesCurrent: "Voice is up to date",
  updatesAvailable: "Version {version} is available",
  updatesDownloading: "Downloading {version} · {percent}%",
  updatesReady: "Version {version} is ready to install",
  updatesInstalling: "Installing {version}…",
  updatesDownload: "Download {version}",
  updatesRestartToInstall: "Restart to install {version}",
  updatesCheck: "Check for updates",
  updatesFinishDictation: "Finish dictation before restarting",
  updatesRestart: "Restart",
  updatesCopyAndRestart: "Copy transcript and restart",
  updatesRestartTitle: "Restart Voice to install the update?",
  updatesRestartDescription: "Voice will close and reopen with the downloaded version.",
  updatesRestartHistorySaved:
    "Voice will close and reopen with the downloaded version. Your history is saved on this Mac, so your transcripts will still be there.",
  updatesRestartHistoryInMemory:
    "Your history is kept only until Voice closes. Copy your last transcript to the clipboard before restarting. This replaces the current clipboard contents.",
  updatesRestartHistoryUnsaved:
    "Your history could not be saved on this Mac. Copy your last transcript to the clipboard before restarting. This replaces the current clipboard contents.",
  updatesActionFailed: "The update action failed. Try again.",
  updatesFailed: "Update failed",
  updatesWhatsChanged: "What's changed",
  updatesEarlierReleases: "And earlier releases",
  updatesViewOnGitHub: "View release on GitHub",
} as const;
