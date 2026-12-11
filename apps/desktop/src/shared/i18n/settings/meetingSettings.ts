export const meetingSettings = {
  "meetingSettings.title": "Meeting settings",
  "meetingSettings.close": "Close meeting settings",
  "meetingSettings.saveFailed": "Could not save the meeting settings.",
  "meetingSettings.maxLengthTitle": "Maximum length",
  "meetingSettings.maxLengthDetail":
    "Recording stops at this length. You get a warning 5 minutes before.",
  "meetingSettings.silencePromptTitle": "Ask after 10 minutes of silence",
  "meetingSettings.silencePromptDetail":
    "Checks whether the meeting is over when nobody has spoken for 10 minutes.",
  "meetingSettings.openSummaryTitle": "Open summary when ready",
  "meetingSettings.openSummaryDetail": "Shows the meeting here as soon as its summary is written.",
  "meetingSettings.retentionTitle": "Keep meetings",
  "meetingSettings.autoFoldersTitle": "Automatic folders",
  "meetingSettings.autoFoldersDetail":
    "Adds a meeting to every automatic folder whose word is in its title.",
  "meetingSettings.speakerNamesTitle": "Speaker names",
  "meetingSettings.nameFromCalendarTitle": "Name speakers from my calendar",
  "meetingSettings.nameFromCalendarDetail":
    "When you stop a meeting, Voice reads the guest list of the calendar event you were in and uses it to name speakers. Turning this off stops reading your calendar.",
  "meetingSettings.calendarNeedsAccess":
    "Voice needs access to your calendars to read the guest list.",
  "meetingSettings.calendarAllow": "Allow access",
  "meetingSettings.calendarGranted": "Voice reads the guests of the event you record.",
  "meetingSettings.calendarDenied":
    "Calendar access is off for Voice. Turn it on in System Settings.",
  "meetingSettings.calendarOpenSettings": "Open System Settings",
  "meetingSettings.calendarUnavailable":
    "Your organization or Screen Time manages calendar access on this Mac.",
  "meetingSettings.calendarAccessFailed": "Could not ask for calendar access.",
  "meetingSettings.peopleDetail":
    "Rename the people Voice knows, or forget their voice or delete them.",
  "meetingSettings.peopleManage": "Manage people",
  "meetingSettings.recognizeVoicesTitle": "Recognize voices",
  "meetingSettings.recognizeVoicesDetail":
    "Remembers the voices of people you name, so later meetings can name them. Voiceprints stay on this Mac, and turning this off forgets them.",
  "meetingSettings.shortenTitle": "Keep meetings for {period}?",
  "meetingSettings.shortenDescription": {
    one: "{count} older meeting is deleted with its transcript, summaries and your thoughts. This cannot be undone.",
    other:
      "{count} older meetings are deleted with their transcripts, summaries and your thoughts. This cannot be undone.",
  },
  "meetingSettings.shortenConfirm": "Delete older",
} as const;
