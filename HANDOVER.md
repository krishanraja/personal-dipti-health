# HANDOVER: for the next AI taking over

Start with `NOW.md` (state and the one next step), then `README.md`. This file is the dated build log, newest first: each section was true on its date. An open box in an older section is history unless `NOW.md` repeats it.

## 2026-12-25 (last): condition names explained (D103)

- [x] Same file, `public/js/test-names.js`, as a general glossary (public repository: never list her conditions). `npm test` 267/267, `simulate` 32/32, `noscroll` clean at the seven core sizes and four phones at text scale 1.3. Shown on Inside, in Doctors, in Ellie's pictures and on the My care link cards; My care's own lists already had a sentence each. Ellie is told to do the same.

## 2026-12-25 (later still): test names explained (D102)

- [x] `public/js/test-names.js` explains every test in the record, used in Results, Inside, Doctors, Ellie's pictures, new reports, photos, My file and the desktop view. Ellie is told to do the same. `npm test` 266/266, `simulate` 32/32, `noscroll` clean at the seven core sizes and four phones at text scale 1.3.

## 2026-12-25 (later): plain words and smooth travel on Inside (D100, D101)

- [x] Wording rewritten on Today, Inside, Doctors, Results and in Ellie's instructions, with a test that keeps rejected lines out. `npm test` 263/263, `simulate` 32/32. `noscroll` is clean at the seven core sizes and four phones at text scale 1.3.
- [x] The same plain wording is in the trail and effect rows of her Sheet; the old wording is in its Changelog tab.
- [x] My file, My care, the questions list and the check-in summary were read too, and their vague or clever labels changed (for example "To tidy up" is now "Details to check").

## 2026-12-25: five tabs and trails (D95 to D99)

- [x] Today, Inside, Doctors, Results and Ellie, one job each; the Map is gone. `npm test` 261/261, `simulate` 32/32, `noscroll --self-test` passes, and `noscroll` clean at the seven core sizes and four phones at text scale 1.3.
- [x] Trails run against her real record on a private local copy, never committed. That run found the faults in D99.
- [x] Krish looked and said "Yes merge it all. Add all trails and effects" (25 Dec). The 8 trails and 20 effects go into her Sheet once this is live. Inside also joins a test when an approved effect names one.
- [ ] **Krish:** the start date of one tablet is unclear in the record; ask Dipti.

## 2026-12-22 (later still): a short look every run (D94)

- [x] Code.gs `2026-12-22.3`: `pullMail` looks at the last 3 days on each run and at all 60 once a day, so a full mailbox cannot use up Gmail's daily allowance. The emulator can run on a set clock and then honours `newer_than`. `npm test` 240/240, `simulate` 32/32.
- [ ] **Krish:** the same one paste, with the current file. It covers D92 to D94.

## 2026-12-22 (later): every page of conversations (D93)

- [x] Code.gs `2026-12-22.2`: `pullMail` goes through every page of the search. D92 had stopped at the newest 20 conversations. Files the Drive pull leaves waiting are read by the next mail runs (`DRIVE_MORE`). The emulator's Gmail search now honours start and limit. `npm test` 236/236, `simulate` 32/32.
- [ ] **Krish:** the paste below, once, with the current file. It covers both.

## 2026-12-22: every report in a conversation (D92)

- [x] Code.gs `2026-12-22`: `pullMail` keeps email ids, so a second report in the same conversation is filed once. `npm test` 231/231, `simulate` 32/32. Both now run on every pull request (`ci.yml`).
- [ ] **Krish:** paste Code.gs, save, then Deploy, Manage deployments, edit, New version. Settings says the script needs updating until this is done.

## 2026-12-19: reports by email (D91)

- [x] Code.gs `2026-12-19`: `pullMail`, `setupMailPull`, `stopMailPull`; manifest adds `gmail.modify`. `npm test` 228/228.
- [x] **Krish:** set up (18 Dec). `MAIL_FROM` holds his work and personal addresses.
- [x] Krish set it up and forwarded one report (18 Dec): filed and read; What's New now tells her. The digest fell back to plain: fixed so a loose summary no longer discards the checked results.

## 2026-12-18 (later): nothing to press while it opens (D90)

- [x] The opening screen's "Show my saved copy" button is gone; a very slow Sheet opens the saved copy by itself at 12 s. `npm test` 227/227; `noscroll --core` at 412x700 clean.

## 2026-12-18 (later): a recording is never lost (D89)

- [x] Failed transcription keeps the recording with Try again / Type instead; transcription maxDuration 60; Devanagari counts; toasts above layers. `npm test` 227/227.
- [x] Krish's real voice note (18 Dec, one Marathi phrase) went through: Devanagari transcript, read as tooth pain, saved. The first failure was Devanagari treated as noise.
- [ ] A long note mixing English, Hindi and Marathi.
- [ ] Krish: Apps Script Deploy › Manage deployments › edit › New version, so settings stops saying the script needs updating (the pasted 2026-12-18 code runs from the editor and the weekly trigger, but the web app still serves 2026-12-06).

## 2026-12-18 (later): a result speaks for its clue (D88)

- [x] `latestFor` and `CLUE_RESULT` in `clues-model.js`; the Doctors list and one clue show the latest result; an in-range clue sorts after the others.
- [x] `npm test` 225/225; `simulate` 32/32; `noscroll --core` at 412x700, 390x844, 320x640x1.3 and 844x390 clean (the clue screen's owner chip and a lone map column fixed on the way).

## 2026-12-18 (later): one thing at a time (D87)

- [x] Today: one card from `now-model.js`, "Not now", the done state; Talk to me fills the screen. Tabs: Today, Doctors, Record, Ellie. Doctors home "For your next visit" (`visit.js`); clue list and map behind it; My care via Record; Add and Note for a doctor in settings. Wide Today beside the next visit.
- [x] Fixed from Krish's phone: "Talkto me", "Breathlessnes / s", the gaps under the map and the Today deck; cortisol no longer "Improving".
- [x] `npm test` 224/224; `noscroll --core` 1022 screens at 11 sizes clean after one settings fix (rechecked at the large-text sizes), and 412x700 (Krish's phone in Chrome) clean.
- [x] A clue whose test has come back says so (D88).

## 2026-12-18 (later): new in her folder (D86)

- [x] Today card and one-file-at-a-time review: report results with "Looks right, add them", medicine changes with "Update my list" / "Not yet", anything else "Got it" (`public/js/folder.js`, `folder-model.js`). Her choices are `drive-done` notes.
- [x] `npm test` 218/218; `noscroll --core` 1089 screens at 11 sizes clean, with a folder walk (writes answered locally so every size starts the same; `findIn` now turns up to 16 pages, as the Today deck can hold ten cards).
- [ ] Not verified on her phone; no appointment transcript has arrived yet to try "Update my list" on real words.

## 2026-12-18 (later): the weekly Drive pull (D85)

- [x] Code.gs `2026-12-18`: `_Drive` tab, `pullDrive`, `setupDrivePull`, `stopDrivePull`; manifest adds the Drive service and scopes. `lib/digest.js` and `api/digest.js` write one note per file. Record history and Ellie's context read the `drive` notes.
- [x] `npm test` 208/208; `simulate` 32/32.
- [x] **Krish:** pasted the manifest (with V8, PR #27) and Code.gs, set the folder ids, ran `pullDrive()` and the setup (18 Dec).
- [ ] **Krish:** the Transcripts folder is shared as "anyone with the link"; Results and the parent folder are private. Worth setting Transcripts to restricted.
- [x] Krish set it up (18 Dec): the first `pullDrive()` read the three files in Results (a lab report with 40 results, a scan report, and scan images with no written findings), all by the real model, and wrote three notes. Fixed after: doubled full stops in list lines, and Ellie now sees every result a report held, not the first twelve.
- [x] The 12 Dec report's 40 results added to TestResults (18 Dec, "Claude (for Krish)", Krish: "Merge and add results"). Later reports are confirmed in the app (D86).

## 2026-12-18 (later): the Map (D84)

- [x] Map inside the Clues tab: start with how you feel (or a tablet), one focus as a dot matrix of clues, a row told in a sheet (`public/js/map.js`, `public/js/map-model.js`). What's New `2026-12-18` gains "Your map".
- [x] `npm test` 199/199; `simulate` 32/32; `noscroll --core` 1140 screens at 11 sizes clean, with a Map walk (feelings, one feeling, a row, the next row, tablets, one tablet).
- [ ] Not built yet: weekly Drive pull of transcripts and results, Ellie reading the decoder rows, live words while she speaks, a real voice note through the live model.

## 2026-12-18: Clues (D83)

- [x] Clues tab: list, one clue, questions for the next appointment (`public/js/clues.js`, `cluesList` in `clues-model.js`). Phone nav: Today, Clues, Record, Care, Ellie; Feedback in settings. What's New `2026-12-18`.
- [x] `npm test` 190/190; `simulate` 32/32; `noscroll --core` 1091 screens at 11 sizes clean, Clues included (list, one clue, appointment; Feedback reached through settings).
- [ ] Real signs only arrive once she answers one-tap questions or speaks a note; nothing to see in the strips until then.

## 2026-12-17 (later): the other screens on the board (D82)

- [x] My record, My care, Ask Ellie and Feedback on the board's primitives, CSS only (`public/signal.css`). `npm test` 189/189; `noscroll --core` 980 screens at 11 sizes clean.
- [ ] Ellie's illustrated face kept (D7); ask Krish whether it stays under the board's no-cartoon-faces rule.

## 2026-12-17: Talk to me, clues and the signal board (live, PR #21, D77 to D81)

- [x] Research pack loaded into her Sheet (Evidence, Sources, Changelog), additive (D81).
- [x] Mock r1 approved by Krish; kept outside the repo (real record facts).
- [x] Today on a phone: greeting, Talk to me, the one-card deck (`public/js/home.js`, D77).
- [x] Talk to me and What I heard (`public/js/talk.js`, `lib/hear.js`, `api/hear.js`, D78); recorder pause and a five-minute limit (`public/js/recorder.js`).
- [x] Clues engine (`public/js/clues-model.js`, D79); invented clue rows in `scripts/fixture.mjs`; scripted model answers `WHAT_I_HEARD`.
- [x] Built first on mock r1; Krish rejected the look (text overlapping, type and font system off). Rebuilt on mock r2 from the board's own primitives (`bd-*` in `public/signal.css`), headings in Hanken Grotesk, Instrument Serif dropped (D80). What's New note `2026-12-17`.
- [x] `npm test` 189/189; `simulate` 32/32; `noscroll --core` 1046 screens at 11 sizes clean (updated for the new Today: deck pages, the picture card, typed Talk to me and every page of What I heard). On a short screen Talk to me folds into one wide bar.
- [ ] Not seen with the real model, a real microphone or Hindi and Marathi speech. First after merge: Krish speaks one note in mixed Hindi and English and reads What I heard.
- [ ] Not built yet (superseded 18 Dec: Clues D83 and Map D84 are built): weekly Drive pull of transcripts and results, Ellie reading the decoder rows, live words while she speaks.

## 2026-12-08 (later): one answer, written once, and quick (merged, PR #19, D76)

- [x] Research only when it adds something; at most 3 searches and 1 page read, all before any writing; plain web tools; effort medium (`lib/ai.js`, `api/ask.js`).
- [x] A draft written before another search is withdrawn (`reset` event); the status no longer flips back to "Typing" between searches. `test/ask-stream.test.js` drives the real endpoint with a scripted model.
- [x] The answer streams into its final bubble and only the sections fade in (`public/js/chat.js`, `public/app.css`); the reply is one or two short paragraphs, at most 70 words, with no lists in it.
- [x] Opening screen checked on a signed-in reload with a 4 s Sheet: it shows once. A second one after a deploy is the quiet update reload (`public/js/update.js`), once per new version.
- [ ] Not seen with the real model. After merge: time to first words and to the full answer for three real questions, and the `{ai, tools, searches, usage}` log line (the Vercel MCP log tool answered 403 this session; the REST runtime-logs stream works for live logs).
- [x] `noscroll --core` 1125 screens at 11 sizes clean; `npm test` 179/179; `simulate` 32/32.

## 2026-12-08: Ellie researches, goes deeper, gets ahead (live, PR #18, D72 to D75; D73's budget replaced by D76)

- [x] Open web minus a blocklist; research on every health question (6 searches, 4 page reads, effort high); newest web tools with fallbacks (`lib/ai.js`, `api/ask.js`).
- [x] New answer fields `detail`, `helps`, `worthKnowing`; "More detail" panel (fuller picture, what helps, watch for); "Also worth knowing" in the bubble; "Anything new I should know?" opener; sites shown under Sources (`public/js/chat.js`, `public/app.css`).
- [x] `api/ask.js` maxDuration 300 s; the phone waits 310 s.
- [x] What's New note `2026-12-08`.
- [x] Tests: `test/web.test.js`, more in `test/speaker.test.js`. The scripted model returns the new fields; `noscroll` asks "What about my tooth?" (never a repeat) and opens More detail and Sources at every size. `noscroll --core` 1125 screens at 11 sizes clean; `npm test` 175/175; `simulate` 32/32.
- [x] Source links are 44px rows with the page's site beside the title (they were 38px on a 320px phone; the audit had never opened Sources before).
- [ ] Not seen with the real model. First thing after merge: ask Ellie three real questions (tooth, tummy, "Anything new I should know?") and read the answers, timings and the `{ai, tools, searches, sources}` log line in Vercel.
- [ ] Cost per chat after this change not measured.

## 2026-12-07: opening, redesign, What's New, Code.gs cache (PRs #11, #12)

- [x] Calm opening until the record is fresh; the read starts with the session check (`app.js`, `index.html`).
- [x] Today and My record on phones redesigned from an approved mock (`today.js`, `record.js`, `glyphs.js`, end of `calm.css`); + in the top bar.
- [x] What's New drawer, once on Dipti's phone (`whatsnew.js`). Next note: add an entry at the top of `NEWS` with a new date id.
- [x] Code.gs 2026-12-06: cached whole-record read, dropped by writes, typed edits and `setup()`. Pasted and deployed by Krish (7 Dec).
- [x] `noscroll --core` 1010 screens clean; `npm test` 163/163.
- [ ] Opening time after the cache not measured; ask Krish how it feels.

## 2026-12-06: loading outage and large text (PRs #8, #9)

- [x] Outage fixed: data-built expressions in `public/js/picture-model.js` are escaped (`rx()`), each picture part fails alone, and the picture can never stop the app loading. Live since PR #8.
- [x] Large system text: nothing spills, overlaps, is cut or sits under the bar. Main changes in `public/calm.css` (end of file), `today.js`, `console.js`, `record.js`, `conditions.js`, `feedback.js`.
- [x] `scripts/noscroll.mjs --core` covers 11 sizes (the seven, plus phones at 1.3x text): 891 screens clean. `--self-test` 12 rules. Use `--only=412x915x1.3` to reproduce one of Krish's screenshots.
- [ ] Not seen on Krish's own phone yet; the text scale is emulated.
- [x] The calm reskin (D64–D71) is merged too (PR #5), so the 4 Dec "merge" box below is done.

## 2026-12-04: calm reskin and the picture (D64–D71)

- [x] `public/js/picture-model.js` (the ranked picture, wording rules) and `test/picture-model.test.js`; `lib/think.js`, `api/think.js` (Think it through) and `test/think.test.js`; `public/js/picture.js` (tiles, sheet, `fitDeck`); `public/calm.css` (loaded last: palette, tiles, deck, floors); Today and the overview reworked; `pager.js` reads "3 to 5 of 12".
- [x] `scripts/noscroll.mjs --core` clean at the seven sizes (514 screens); `--self-test` passes; software-qa `floor:scan --gate` 0 fail.
- [x] Approved by Krish from rendered screens (4 Dec).
- [x] Merged to `main` (PR #5).
- [ ] Not seen on her real record, and Think it through only ran against the scripted model: watch the first real write-ups.
- [ ] Possible next: the same hug-the-content treatment for the overview's other cards ("This week", "Questions, by doctor"), offered to Krish, not asked for yet.

## 2026-12-03: check-up (D57–D63)

- [x] `public/js/progress-model.js` + `progress.js` (My progress), `patterns-model.js` (run of bad days), `due-model.js` (what is due), `stepState` in `pause-model.js`; Still right changes in `facts-model.js`. Tests for each; `scripts/noscroll.mjs` opens My progress, the due list and checks the run card.
- [x] Code.gs `2026-12-03`: `share` action (MailApp, to `SHARE_TO` only, note after the send), `dueLines_` (a copy of the due rules) in the evening reminder, the app's read drops "still right" ticks from the Changelog and keeps 300 rows, and a slim Feedback read. `api/status.js` needs `share`.
- [ ] **Krish:** paste `apps-script/Code.gs` (version `2026-12-03`), run `setup()`, then Deploy › Manage deployments › edit › Version: New version › Deploy. Until then the app works as before, "Let Krish know" says "not set up yet", and the due list and My progress see only the last 100 Changelog rows.
- [ ] **Krish:** Project Settings › Script properties › add `SHARE_TO` = your address. `REMINDER_TO` is her address and is never used for this.
- [ ] Not seen on her real record in a browser; checked on the invented fixture only.

## 2026-11-10: "Not now" (D56)

- [x] `public/js/pause-model.js` (`pauseOf`, `pauseNote`, `resumeNote`, `untilFor`, `pauseLine`); tests in `test/pause-model.test.js`.
- [x] Today: "Not now" beside "Done it"; the focus skips a set-aside step; the set-aside row reads "Set aside until …". Priority sheet: "Not now" or "Bring it back". Overview, My care and history respect it. `api/ask.js` tells Ellie not to push a set-aside step.
- [x] The sheet pages on short screens; choices are kept across page turns (state in the closure, taps delegated). `scripts/noscroll.mjs` now opens the priority sheet (its old `.prio.lead` selector matched nothing) and the "Not now" sheet: 10 sizes, 767 screens clean.
- [ ] Real-model check: how Ellie phrases things once a step is set aside.

## 2026-11-09: branches

- [x] The repo deletes a branch when its pull request merges (on since 9 Nov). Merge into `main` by pull request (see `AGENTS.md`); `main` should be the only branch left.

## 2026-11-09: text takes the room it needs (D55)

- [x] `public/js/record.js`: `.rec-home` is a `.fit` box; `ctx.fit` after render. Rules at the end of `public/ds.css` (phones, portrait): rows `minmax(min-content, 1fr)`, tile subtitles and care summaries up to two lines.
- [x] `scripts/noscroll.mjs` checks 358×644 (a phone with larger text or zoom), also in `--quick`. 9 phone sizes: 620 screens clean (fixture).
- [ ] Not checked on her real record in the browser; her summaries are longer than the fixture's, so some will end in "…" after two lines.

## 2026-11-08 (later): daily check-in reminder (D54)

- [x] `dailyReminder`, `setupReminder`, `stopReminder` in Code.gs; emulator has `MailApp` and `ScriptApp`; test in `test/sheet.test.js`.
- [x] `?checkin=1` in `public/app.js` opens the check-in after the record loads, then clears the address.
- [x] Merged to `claude/magical-mayer-ojpf7z`.
- [x] Krish (8 Nov): pasted Code.gs 2026-11-08b, ran `setup()`, published; set `REMINDER_TO`, ran `setupReminder()` as the Sheet's owner.
- [ ] First reminder due 9 Nov about 19:00 India time: confirm a `reminder-2026-11-09` row in `_Ops` (none on 8 Nov; setup came after 19:00).
- [x] `main` is the default branch and Vercel's production branch (switched 8 Nov).
- [ ] Watch: does she check in on reminder days? Each email sent is a `reminder-YYYY-MM-DD` row in `_Ops`.

## 2026-11-08: input audit (D46–D53)

- [x] Dates and times read back as typed: `cellText` in Code.gs; `cleanCell`/`cleanCanon` in `lib/sheet.js` for an older Code.gs. The emulator (`scripts/gas-emulator.mjs`) now makes dates on the Sheet clock (Asia/Kolkata) and turns "14:30" into a time, so a script that forgets the time zone fails `test/sheet.test.js`.
- [x] New medicines and priorities get CheckedAt on add (Code.gs); `facts-model.js` falls back to UpdatedAt, so this works before the paste.
- [x] `public/js/insights-model.js`: `afterCheckin` (result screen in `today.js`), `todayTrend` (Today's check-in line), `areaCheckins` (first story item in My care for teeth, gut, hormones).
- [x] Check-in notes in `historyEvents` (`record-model.js`) and in the bank's `said` (`knowledge-bank.js`).
- [ ] Krish: paste Code.gs 2026-11-08, run `setup()`, publish a new version.
- [x] Her real Sheet read (read-only, shared with the Drive connector on 8 Nov): findings and fixes D50–D53. Sheet time zone is America/Los_Angeles; the emulator matches it.
- [x] `factFlow` in `today.js` advances at once and queues writes; `console.js` saves lock after one tap and offer "One not on this list: started or stopped"; `medsMentioned` (insights-model) drives "Update my list" after a check-in; `newQuestions` (record-model) stops Ellie re-adding questions.
- [ ] Not run: `scripts/noscroll.mjs` on her real record (it needs her record loaded locally; this session only read it through the Sheets connector). Ran on the invented fixture.
- [ ] Real-model check: none of this changes Ellie's prompt, but `bankText` now carries her check-in notes; watch the first replies.
- [ ] Only two check-ins in her Sheet so far: the new trend lines need a few more before they say much. Worth asking Krish whether a gentle evening check-in reminder is wanted.
- [x] Fixed 9 Nov: care area pages on landscape phones (568×320 flagged "too tall") now sit side by side, title and next step left, the story list right (end of `public/ds.css`). `noscroll --only=568x320,844x390`: 157 screens clean.
- [ ] The wide overview (`dashboard.js`) does not show the new trend line yet.

## 2026-10-24 (night): calm by default (D38–D43)

- [x] `public/js/care-model.js` (areas, tags, Today's line), tested in `test/conditions-model.test.js`.
- [x] My care screens in `public/js/conditions.js`: areas, then an area, then a condition; wide is areas | area | condition.
- [x] Today (`public/js/today.js`), overview (`public/js/dashboard.js`) and Record (`public/js/record.js`) rewritten around one step and words, not counts.
- [x] Tokens and components at the end of `public/ds.css` ("Calm (v4)").
- [ ] Watch how Dipti uses it for a week: which area she opens, whether she uses "Done it", and her feedback chips.

## 2026-10-24 (evening): input console, long notes, doctor notes

- [x] Buttons v3 in `public/ds.css` (D32).
- [x] Console `public/js/console.js`, opened from `#addBtn` (phones) and `#addTop` (wide). Flows reuse `flow`, `head`, `startCheckin`, `logSymptom`, `tablets` from `today.js` and `addAppointment` from `record.js`.
- [x] Long notes: `journal` action, `_Journal` tab, `GET ?action=journal&jid=` (D34).
- [x] Doctor notes: `public/js/brief.js` (`noteParts`, `noteText`), `api/note.js`, `lib/note.js` (D35).
- [x] Sheet version: `ping` returns `{version, actions}`; `api/status.js`; 409 for an outdated script (D37).
- [x] `scripts/noscroll.mjs` walks the console; `.jbox` is exempt from the scroll rule.
- [ ] Krish: paste the new Code.gs, run `setup()` (adds `_Journal`), publish a new version, then open settings and check it says "up to date".
- [ ] Real-model check of `api/note.js` wording: the scripted model always falls back to the draft.

## 2026-10-24: map on phones, Sheet integrity, Feedback

- [x] Conditions map rewritten as two columns (`mapSvg`, `linkSheet` in `public/js/conditions.js`; styles at the end of `public/ds.css`).
- [x] Idempotent, locked writes: `opId` from `public/app.js` `save()` through `api/write.js` and `lib/sheet.js` to `doPost` in Code.gs (`_Ops`, `findOp`, `recordOp`). 422 for refused writes. Tests: `test/sheet.test.js`; simulation covers a replay and a refusal.
- [x] Chat storage: `chat` action writes `_Chats` plus a short Notes row; `GET ?action=answer&rid=` serves `/api/answer`. Older Code.gs still works through fallbacks in `api/ask.js` and `api/answer.js`.
- [x] Read-aloud removed from `public/js/chat.js` and `public/app.js`.
- [x] Feedback tab: `public/js/feedback.js`, `feedback` action, `Feedback` tab.
- [x] `scripts/noscroll.mjs` walks the link sheet and Feedback (chip, words, sent).
- [ ] Krish: paste the new Code.gs, run `setup()` (creates Feedback, `_Chats`, `_Ops`), publish a new version.
- [x] xrds.au: Vercel DNS on, live at www.xrds.au.
- [x] Renamed Steady to Holistic (D29).

## 2026-10-23 (evening): fact checker

- [x] `public/js/facts-model.js` (what is due, in what order, and the writes for each answer). Tests: `test/facts-model.test.js`.
- [x] Code.gs: Appointments tab, `CheckedAt` columns, `appointment` and `check` actions. Tests: `test/sheet.test.js`.
- [x] Today and overview cards, the check flow (`factFlow` in `public/js/today.js`), and the Appointments list and Add form in Record.
- [x] Ellie's proposals: `updates[]` in the chat answer, filtered by `lib/updates.js` (tests: `test/updates.test.js`), shown as confirm cards in `public/js/chat.js`. The simulation covers chat, then confirm, then the Sheet, then not asked again.
- [ ] Real-model behaviour for `updates` is unverified: the scripted model was used. Watch the first week's Changelog.
- [ ] xrds.au DNS (see `NOW.md`).

## 2026-10-23 (later): Conditions tab and no-scroll

### Done and verified (locally)

- [x] Conditions tab (`public/js/conditions.js`, `conditions-model.js`, tests in `test/conditions-model.test.js`). Links come only from interaction rows in the Evidence tab; labels and plain text come from the new `Plain`/`AskPlain`/`AlsoCalled` columns.
- [x] Pager (`public/js/pager.js`) used by Record lists, Conditions, the overview, panels and sheets. `autoPages()` turns any `[data-pages]` block into pages; wire clicks by delegation.
- [x] Code.gs finds columns by header; `setup()` adds missing ones (`test/sheet.test.js`).
- [x] `scripts/noscroll.mjs`: 12 sizes, both logins, real seed. Run it after any screen change.

### Not verified (needs Krish)

- [ ] The live Sheet has the new columns and plain text (re-import + `setup()` + new deployment version).

### Next

- Fact checker (Krish's decisions: a few checks a day; new Appointments tab; Ellie proposes, Dipti confirms; build without a mock).


## 2026-10-23: first build

### Done and verified (locally)

- [x] Krish confirmed the name "Steady" and the persona "Dr Ellie". New friendly icon and favicon (D11).

- [x] Scaffolded from `krishanraja/kimon` (Beside). Kimon-only parts were removed: `me.html`, the Dad tab, and the cardiology corpus.
- [x] Auth.
  - `DIPTI_CODE` opens as `dipti` and `ACCESS_CODE` opens as `family`.
  - Dipti's writes are always credited to "Dipti".
  - Tests: `test/auth.test.js`.
- [x] Apps Script (`apps-script/Code.gs`).
  - The `TABS` list is the single schema. `setup()` creates tabs and the secret, and the secret lives in Script Properties.
  - Time zone is Asia/Kolkata.
  - New tabs: Priorities, Clinicians, Evidence and Sources. New actions: `priority` and `clinician`.
  - New check-in: tooth, abdomen and fatigue (0–10), plus sleep, bowels and mood.
- [x] Triage (`public/js/triage.js`).
  - Covers steroid sick-day signs, dental infection, liver and gut, collapse and medicine reactions.
  - Negations such as "no fever" are not counted as hits.
  - Calm by default.
  - Tests: `test/triage.test.js`.
- [x] Doctor persona and prompt (`api/ask.js`).
  - Proportion rules, the repeat-question note (`repeatAsk`), the research pack from the Sheet, and both medicine lists.
  - Speaker context is either Dipti ("you") or family ("Dipti").
- [x] General dental evidence (`knowledge/dental-evidence.md`).
  - 30 references, checked by fetching each one.
  - Written generically: no patient specifics, because the repo is public.
- [x] Screens.
  - `public/js/today.js` for the phone.
  - `public/js/dashboard.js` for the desktop at 1024 px and wider.
  - `public/js/record.js`.
  - `public/js/chat.js` with `avatar.js` (Dr Ellie).
  - `public/js/brief.js` for per-doctor summaries.
- [x] Seed: `scripts/build_seed.py` turns her record JSON plus the research pack into `Dipti-canon.xlsx`.
  - Inputs and output are kept in the session scratchpad, not the repo.
  - Row counts were checked against the sources: 23 conditions, 14 current and 14 stopped medicines, 64 results, 92 evidence rows, 70 sources, 19 questions and 12 gaps.
- [x] Tests: `npm test` 62/62. `node scripts/simulate.mjs` 27/27, which runs Dipti and Krish end to end through the real Code.gs in the emulator.
- [x] PII gate: a grep of the tree finds no surname, clinician names, medicine brands or real lab values.

### Not verified (needs Krish)

- [ ] Live Sheet, Apps Script deploy, Vercel deploy and real Claude answers. See the steps in `README.md`.
- [ ] Real voice transcription, which needs `OPENAI_API_KEY`.

### Disputed or open

- Two conflicts in her dental records (scan date versus upload date, and whether a root canal was done) are recorded as gaps G11 and G12 in her Sheet, not here.

### Secrets map (where they live, never their values)

| Secret | Where it lives |
|---|---|
| Sheet secret | Apps Script Script Properties `APP_SECRET`, and Vercel `SHEET_API_SECRET` |
| Session signing key | Vercel `SESSION_SECRET` |
| Passcodes | Vercel `DIPTI_CODE` and `ACCESS_CODE` |
| Voice | Vercel `OPENAI_API_KEY` |
| AI | Vercel AI Gateway through OIDC (no key), or optionally `ANTHROPIC_API_KEY` |

### Next steps

1. Krish deploys (see `NOW.md`).
2. After the first week of real use, measure the North Star: rows in the Sheet with By = Dipti.
3. If the real AI drifts from the proportion rules, add cases to `test/speaker.test.js` and tighten `systemPrompt()`.
