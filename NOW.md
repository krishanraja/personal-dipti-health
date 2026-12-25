---
repo: krishanraja/personal-dipti-health
product: Holistic
as_of: 2026-12-25
head: see git log
lifecycle: live
production_url: https://www.xrds.au
state_doc: README.md
history_log: docs/DECISIONS.md
truth_files: [docs/NORTH_STAR.md]
authority_order: [docs/NORTH_STAR.md, README.md]
steward: https://github.com/krishanraja/ai-harness/blob/main/docs/steward/RUNBOOK.md
---

# Holistic: where it is right now

## What it is

Holistic is Dipti's personal health companion. It is a phone app with a fuller desktop overview. Her private Google Sheet is the record: the app reads it and writes to it, and she can read it directly. It is built on the design system and mission of Beside (`krishanraja/personal-kimon`).

## Who it is for

Dipti, day to day. Krish signs in to help, and his entries are credited to him.

## Where it is right now (as of 2026-12-25)

<!-- north-star-state {"week_of":"2026-12-21","week_target":2,"current":1,"current_as_of":"2026-12-25","current_source":"Rows in her Sheet credited to Dipti, days counted, read 25 Dec 2026","urgency":4,"urgency_reason":"half the week's target on Friday, after a week at 0; North Star still a draft"} -->
**North Star number: U4, still behind (draft North Star, not set).** 1 of 2, short by 1, read on 25 December (week of 21 December, Monday to Friday). The reading counts days; the draft metric counts times, so Krish's confirmation should settle which. Rows Claude writes are credited "Claude (for Krish)" and do not count.

Lifecycle: live. Production serves the latest merge to `main`; `/api/version` gives the live commit, so no pull request is named here. The two matched when read on 22 December.

- On her phone and wide screens: five tabs, one job each (Today, Inside, Doctors, Results, Ellie), with trails joining them (D95 to D99). Record and My care are behind "My file".
- Before 25 December: Today with Talk to me and one card at a time, Doctors (next visit, clues, map), Record (with My care), and Ellie. The README lists what each does.
- Coming in by themselves: the weekly Drive pull and reports by email, both set up by Krish and each proven on a real file on 18 December.
- `npm test` 267 of 267 (25 December), now run on every pull request with the simulation. Screen checks and simulation results are with each change in `HANDOVER.md`.

## What changed recently

- 25 Dec 2026 (later still): every condition name says what it is too (D103).
- 25 Dec 2026 (PR #43, merged): every test name says what it is, on every screen (D102).
- 25 Dec 2026 (PR #42, merged): plain sentences on every tab, and Inside now moves smoothly from one thing to the next (D100, D101).
- 25 Dec 2026 (PR #41, merged): five tabs with one job each, and trails: evidence paths read from her record, with the missing piece named (D95 to D99). Two new scan reports were added to her results at Krish's request.
- 22 Dec 2026: the email script no longer opens 60 days of mail every 15 minutes (D94). A full mailbox could have used up Gmail's daily allowance and stopped the job. It now looks at the last 3 days, and at all 60 once a day. It is in the same script Krish has yet to paste.
- 22 Dec 2026: no report waits unseen behind newer mail (D93). The email fix of the same day (D92) looked only at the newest 20 conversations, so a longer backlog was never filed. The script now goes through every page. A backlog is read six files at a time over the next runs instead of waiting for Monday. It is in the same script Krish has yet to paste.
- 22 Dec 2026: a second report sent in the same email conversation is filed once, instead of being lost or filed twice (D92). It takes effect when Krish pastes the new script. Tests now run on every pull request, because a merge deploys the live app.
- 21 Dec 2026: documents brought back into line with the app. The README described the November screens, this file listed merged work as unmerged, and finished setup steps still sat on Krish's list.
- 18 Dec 2026 (PRs #34 and #35, merged): reports by email. She forwards a report to one address and it arrives in her record within about 15 minutes. Krish set it up and the first one was filed and read; a loose summary no longer discards the checked results (D91).
- 18 Dec 2026 (PR #33, merged): nothing to press on the opening screen (D90). The first real voice note went through end to end.
- 18 Dec 2026 (PR #32, merged): a recording is never lost; a failed transcription offers Try again with the same recording (D89).
- 18 Dec 2026 (PR #31, merged): a recent result speaks for its clue, so the Doctors list stops asking for a test that has come back (D88).
- 18 Dec 2026 (PR #30, merged): one thing at a time. Today shows a single card and says when the day is done; four tabs; Doctors opens on three things to take; desktop matches (D87).
- 18 Dec 2026 (PR #29, merged): new in her folder. A Today card for files the weekly pull read; one tap adds a report's results, or updates her list when a doctor changed a medicine (D86).
- 18 Dec 2026 (PRs #26 to #28, merged, set up by Krish): the weekly Drive pull. Each Monday new appointment transcripts and reports in her Drive folders become notes in her record that Ellie reads (D85).
- 18 Dec 2026 (PR #25, merged): the Map, inside the Clues tab. Start with how you feel, see which tablets and parts of her record run through the same clues, and why, in her Sheet's own words (D84).
- 18 Dec 2026 (PR #24, merged): Clues. A tab with the questions her doctors can test, her signs over two weeks, and the questions for her next appointment ready to copy (D83). Earlier on 17 Dec: My record, My care, Ask Ellie and Feedback moved onto the signal board (PR #23, D82).
- 17 Dec 2026 (live, PR #21): Talk to me. Today on a phone is a greeting, one big button to speak (or type), and one card at a time; What I heard sorts a spoken note into feelings, body, tablets and worries for her to confirm; one-tap questions feed clues her doctors can test; the signal-matrix look across the app; the December research pack loaded into her Sheet (D77 to D81). Mock r1 approved by Krish.
- 8 Dec 2026 (PR #19, merged): one answer, written once, and quick (D76). Research only when it adds something, 3 searches and 1 page at most, effort medium; a draft replaced by a later search is withdrawn from the phone; the answer streams into its final bubble and only the sections fade in; the reply is short paragraphs. After Krish found PR #18 slow and saw a draft answer swapped for a second one.

Older changes are in `docs/DECISIONS.md` (D1 to D75) and `HANDOVER.md`.

## What is next and what is waiting on Krish

- Next (2026-12-25): Dipti opens the new Today and taps the orb once. Proof: a row credited to Dipti that day in her Sheet, and a new dated reading here.
- Next (2026-12-21): Krish asks Dipti to open Today, tap Talk to me, speak one real note mixing English, Hindi and Marathi, and tap "Looks right, save it". Proof: rows credited to Dipti that day in her Sheet, and a new dated reading here. If the words come out wrong, she says so in settings, Feedback, and that note becomes the next fix.
- Krish: confirm or replace the draft in `docs/NORTH_STAR.md`. Until then the number is a proposal.
- Krish: paste `apps-script/Code.gs` into Apps Script and save, then Deploy, Manage deployments, edit, New version. This turns on the email fixes (D92 to D94) and clears the older step of 18 December, when the web app still served an older script. Proof: Settings in the app says the script is up to date.
- Krish: finish the open Drive step in `HANDOVER.md` (D85). It is a minute's work in Drive; whether it is done is unverified (2026-12-21).
- Krish: check in Drive that the Sheet is shared with Dipti as an editor. It was on this list from the first build and was never marked done. The optional re-import of the rebuilt workbook for one label fix is also still open.
- Hold: "Update my list" has not run on a real appointment transcript. Clears when the first one lands in her Transcripts folder; Krish or Dipti adds it after her next visit.
- Hold: Ellie's speed and research on real questions have not been read back since D76. Clears when Krish or Dipti asks three real questions and a session reads the `{ai, tools, searches, usage}` log lines.
- Hold: Ellie's illustrated face (D7) may not fit the approved board style (D82). Krish decides; it stays until then.
- North Star check (2026-12-22): recalibration proposed. The North Star is still a draft two months on, and its metric counts entries while the readings count days; Krish confirms it and picks one.

## Read next

- `docs/NORTH_STAR.md`: the draft North Star and its ladder.
- `README.md`: what the app does, how to set it up and run it.
- `docs/DECISIONS.md`: every decision, who made it and why, newest first.
- `docs/API.md`: the app and Sheet API contract.
- `HANDOVER.md`: the dated build log, with checks and open boxes.

## Do not trust

- Automated checks as proof of real AI answers: they use the emulator and a scripted model. Real use is noted by hand in `HANDOVER.md`.
- "Next" lines and "not merged" statuses in `docs/history/now-notes/`: all of that work has reached `main`.
- "Dashboard", "overview" and "Clues tab" in entries before 18 December: D87 replaced them with the wide Today and Doctors.
