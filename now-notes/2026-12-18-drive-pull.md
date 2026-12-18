# 2026-12-18: the weekly Drive pull (D85)

Status: built on branch `claude/relaxed-davinci-y07i11`; not merged yet. Live only after Krish pastes the new Code.gs and manifest and sets the folder ids (README step 7).

- Every Monday about 7:00 India time, the Apps Script reads new or changed files in her Transcripts and Results folders, sends their text to `/api/digest`, and the app writes one note per file: "From your appointment" or "From a report".
- Only what the file backs is kept: numbers, medicine names, tests and dates must be in the file's text. Medicine changes and results stay in the note until confirmed; nothing in her lists changes.
- Ellie reads the last six such notes in full, so a doctor's words are in front of her when Dipti asks.
- Checks: `npm test` 208/208; `simulate` 32/32. Not yet run against the real files or the real model.
- Privacy: the Transcripts folder is shared as "anyone with the link"; folder ids are kept out of git.

Next: Krish runs the setup; then check the `_Drive` tab and the first notes. After that, a one-tap way to confirm a change or a result (needs a mock).

North Star check (2026-12-18): notes from the pull are by "Holistic (from Drive)" and do not count; the aim is better context for Ellie, which helps Dipti keep using it.
