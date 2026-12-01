export const privacy = {
  "privacy.retentionMemory": "Until I quit Voice",
  "privacy.retentionDay": "24 hours",
  "privacy.retentionMonth": "30 days",
  "privacy.retentionForever": "Forever",
  "privacy.olderLossTitle": "Keep history for {period}?",
  "privacy.olderLossDescription": {
    one: "{count} older transcript is deleted from your history. This cannot be undone.",
    other: "{count} older transcripts are deleted from your history. This cannot be undone.",
  },
  "privacy.olderLossConfirm": "Delete older",
  "privacy.savedLossTitle": "Keep history only until you quit Voice?",
  "privacy.savedLossDescription": {
    one: "{count} saved transcript is deleted from this Mac now. Home shows them until you quit Voice. This cannot be undone.",
    other:
      "{count} saved transcripts are deleted from this Mac now. Home shows them until you quit Voice. This cannot be undone.",
  },
  "privacy.savedLossConfirm": "Delete from this Mac",
  "privacy.diagnosticsSection": "Diagnostics",
  "privacy.diagnosticsTitle": "Share crash reports",
  "privacy.diagnosticsDetail":
    "Sends crashes, dictation timings, and app events, such as a helper restart or a failed cleanup. Never sends your words, audio, clipboard, or the app you dictate into. Turning this on takes effect the next time Voice opens. Turning it off stops sending right away.",
  "privacy.meetingsSection": "Meetings",
  "privacy.keepMeetingsTitle": "Keep meetings",
  "privacy.readingMeetings": "Reading your meetings…",
  "privacy.meetingSettingsButton": "Meeting settings…",
  "privacy.insightsSection": "Insights",
  "privacy.clearInsightsTitle": "Clear insights",
  "privacy.clearInsightsDetail":
    "Deletes your word counts, pace, fixes, streaks, and app usage from this Mac. Your dictionary and snippets stay.",
  "privacy.clearButton": "Clear…",
  "privacy.clearInsightsConfirmTitle": "Clear insights?",
  "privacy.clearInsightsConfirmDescription":
    "Your words, pace, fixes, streaks, and app usage start again from zero. This cannot be undone.",
  "privacy.clearConfirm": "Clear",
  "privacy.clearInsightsFailed": "Could not clear insights.",
  "privacy.historySection": "History",
  "privacy.keepHistoryTitle": "Keep history",
  "privacy.keepHistoryDetail":
    "Your transcripts on Home. Saved history stays on this Mac. Audio is never saved.",
  "privacy.changeRetentionFailed": "Could not change where your history is kept.",
  "privacy.clearHistoryTitle": "Clear history",
  "privacy.clearHistoryDetail":
    "Deletes every transcript in your history, in memory and on this Mac.",
  "privacy.clearHistoryConfirmTitle": "Clear history?",
  "privacy.clearHistoryConfirmDescription":
    "Every transcript in your history is deleted. This cannot be undone.",
  "privacy.clearHistoryFailed": "Could not clear history.",
} as const;
