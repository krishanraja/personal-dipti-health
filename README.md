# Holistic

Dipti's personal health companion. It runs on her phone and in a fuller desktop overview. Her private Google Sheet is the record: the app reads it and writes to it, and she can open the Sheet herself at any time.

It is built on the design system, architecture and mission of Beside (`krishanraja/personal-kimon`), adapted for Dipti's conditions and priorities.

**What it is here to achieve:** Dipti knows where each of her health priorities stands and what to do next, from her own record, and adds to it herself every week. That is the draft in [docs/NORTH_STAR.md](docs/NORTH_STAR.md); Krish has not confirmed it yet. The latest reading and the one next step are in [NOW.md](NOW.md). Live at https://www.xrds.au.

The tabs are Today, Inside, Doctors, Results and Ellie, one job each. Record is behind "My file" at the top of the screen.

## What it does

- **Today.** One thing to do: tap the orb and say how today is (or type, or tap a check-in). Around it is a ring of her last 14 days, the headline says what they add up to, and one line points at what may matter next. A run of bad days or a new file in her folder takes that line's place. The small things her record needs are in To do. On screens 1024 px and wider her three things for the doctor sit beside it.
- **Inside.** Trails: an ordered path from one thing in her record to the next, drawn as living ink. Each piece is checked against her latest record: it fits, does not fit, is quiet, or is missing, and the missing one is named. A result that comes back the other way cools the trail. Any single thing can be followed to see what it may touch.
- **Results.** Every test on its own normal range, furthest out first. A tap tells its story and names the trails it speaks to. The line on top is the test that would tell most.
- **Talk to me.** She speaks for up to five minutes. What I heard sorts it into feelings, body, tablets and worries; nothing is saved until she taps "Looks right, save it". If the words do not come back, the recording is kept and can be sent again.
- **Doctors.** Up to three things to take to her next visit, each a picture, and "Show my doctor" turns them into one page to hand over or copy. Behind it: every clue, with who owns it and what would settle it.
- **New in your folder.** Reports and appointment transcripts from her Drive folders, or forwarded by email, are read and shown one file at a time. One tap adds a report's results or updates her list after a doctor's change.
- **Record.** Priorities, medicines, results, questions, things to clear up, doctors and history. Each section links to its tab in the Sheet.
- **My care** (from Record). Her conditions grouped into a few areas of the body, each with the person who looks after it and where it stands. What is being looked into now comes first; everything else is known and looked after. Open an area to see each condition in plain words, and open a condition for what it is and what it is linked to in her record (the research pack's map, medicines first).
- **Ask Ellie.** A chat with a young English GP who knows her whole record and the research pack in her Sheet. Replies are streamed. She can use voice or a photo.
- **Still right? (the fact checker).** Her medicines, symptoms and appointments change often, so the app keeps asking, gently. At most three quick checks a day come up on Today: "Are you still taking X?", "Did you see Dr Y yesterday?", "How is your tooth pain now?". A medicine her list and her prescription disagree on comes first, as a real choice between the two ("Yes, 20 mg" or "What the prescription says"). A new medicine with no other name or purpose gets one follow-up for both. One tap answers; a change asks for the new dose or date on a second screen. A confirmed fact rests for 30 days; oldest checks come first. Each answer is written to her Sheet and its Changelog straight away. In chat, when she mentions a change ("I stopped X", "the dentist moved me to Friday"), Ellie shows a confirm card, and nothing is written until she taps Yes.
- **My progress.** Her tooth, tummy and tiredness scores over time (one small chart each, 0 to 10) and her mood as a strip of days, with every medicine change as a numbered marker on the same days, and a table of each change with the week before and the week after. Side by side only: it never says a medicine caused a change. From Record. It answers two of her feedback requests, and Feedback says so.
- **A run of bad days.** When her last three check-ins in a row were very low in mood, or one pain stayed at 8 or more three times running, or she has twice said her tiredness is worse, Today shows one calm card: the pattern in her own numbers and one thing to do today. "Let Krish know" emails him the pattern, and only when she taps it (Ruling, Krish, 2026-12-03); "Okay" hides it until a new run starts.
- **What is due.** Worked out from her record, never typed twice: a test a step says to repeat ("check X in 1 month", due from the day the step was written), a result she was told about over two weeks ago with none in her results, and a visit that was cancelled with nothing booked since. Each clears itself when a result or booking is added, or when she taps "Not needed". On Today, and (at most two lines, names and dates only) in the evening reminder email.
- **Appointments.** In Record: what is coming up and what is done, with an Add button. The next one shows on Today, and summaries for a doctor list that doctor's next appointment and when the medicine list was last confirmed.
- **Add to my record.** One round + (or "+ Add" on a computer) opens everything she can add: write or talk it through (as long as she likes, typed, spoken or dictated), how she feels today, a symptom, a medicine change, a test result (photo or typed), an appointment, a question for a doctor, and tablets taken.
- **Feedback** (in settings). One tap on how it feels to use (confusing, missing, not right, too much to read, hard to tap or see, or I like this), then an optional note, typed or spoken. Each one is a row in the Sheet's Feedback tab, with the screen she came from.
- **A note for a doctor** (from Record or settings). Pick a doctor and get a short, warm note in her own words: what it is about, the steroid if she takes one, and at most two questions. One tap copies it to paste into WhatsApp or an email.

### How it behaves

- **Nothing scrolls, on any device.** Every screen fits the window. Long lists turn pages (arrows, swipe, or the arrow keys) instead of scrolling, and each list re-packs itself when the window changes size. The one exception is the chat thread with Dr Ellie. `scripts/noscroll.mjs` checks every screen at 18 sizes, from a 320 px phone to a 1920 px desktop, in portrait and landscape; `--core` checks the seven main sizes, and the phone ones again with large text.
- **One order on every screen.** What it is, then where it stands, then one action, then the detail behind a tap.
- **Calm and proportionate.** Every log and reply gives one "how much to worry" level and one next step. It never lists rare possibilities. A repeat question within a day is answered by pointing back to the plan. Lists of "possible causes" in the research pack are for the doctor's reasoning and are never shown on screen.
- **Never under-calls a real red flag.**
  - Deterministic rules run before any AI. They cover steroid sick-day signs, dental infection, liver and gut warning signs, collapse, and medicine reactions.
  - The AI can raise urgency but never lower it.
  - Emergency numbers are given for India (112, 108) and the UK (999, 111).
- **Never changes medicines.** Where her list and her prescription differ, the app asks her to confirm with the prescriber.

## Who sees what

| Code (Vercel env) | Opens as | Writes are credited to |
|---|---|---|
| `DIPTI_CODE` | Dipti | Always "Dipti" |
| `ACCESS_CODE` | Family helping out (Krish). The device asks who is using it | That person's name |

## Architecture

```
phone / laptop ──► Vercel (public/ static app + api/ functions)
                     │   /api/canon, /api/write ──► Apps Script web app ──► Dipti's Google Sheet (the record)
                     │   /api/ask, hear, think, digest, note, photo ──► Claude via Vercel AI Gateway (ask adds research pack + knowledge/)
                     │   /api/transcribe        ──► OpenAI speech-to-text (OPENAI_API_KEY)
```

- **The Sheet** holds everything personal: profile, priorities, conditions, medicines, results, check-ins, questions, gaps, doctors, notes, the change log, and the research pack (`Evidence` and `Sources` tabs). The tab schema is defined in `apps-script/Code.gs`; `data/schema.json` is generated from it.
- **`knowledge/`** holds general, non-personal evidence only. At present that is `dental-evidence.md`, with 30 graded references.

## Set it up (one time, Krish)

Done and live. Use these steps to rebuild it, or to redo one part.

1. **Make the Sheet.**
   1. Upload `Dipti-canon.xlsx` to your Google Drive. It is built from her record by `scripts/build_seed.py` and is kept outside this repo.
   2. Open it with Google Sheets, then choose File › Save as Google Sheets.
2. **Add the API.**
   1. In the Sheet, open Extensions › Apps Script.
   2. Paste `apps-script/Code.gs` and save.
   3. Run `setup()` once and approve the permissions. The execution log prints the secret. `setup()` is safe to run again at any time: it adds any missing tab or column (at the end of the tab) and never touches existing rows.
   4. Choose Deploy › New deployment › Web app, with Execute as: Me and Who has access: Anyone. Copy the `/exec` URL.
3. **Create the Vercel project** from this GitHub repo. No build step is needed.
4. **Set the environment variables** in Vercel:

   | Variable | What it is |
   |---|---|
   | `SHEET_API_URL` | The Apps Script `/exec` URL |
   | `SHEET_API_SECRET` | The secret `setup()` printed |
   | `SESSION_SECRET` | At least 32 random characters |
   | `DIPTI_CODE` | Dipti's passcode |
   | `ACCESS_CODE` | The family passcode (Krish) |
   | `PEOPLE` | Optional, e.g. `[{"name":"Dipti","patient":true},{"name":"Krish"}]` |
   | `OPENAI_API_KEY` | Voice to text |
   | `ANTHROPIC_API_KEY` | Optional. Without it the app uses the Vercel AI Gateway through the deployment's OIDC token, or `AI_GATEWAY_API_KEY` when set |
   | `ANTHROPIC_MODEL`, `AI_GATEWAY_MODEL` | Optional. Override the default model on either route |

5. **Share the Sheet** with Dipti as an editor.
6. **"Let Krish know" (optional).** In Apps Script, Project Settings › Script properties, add `SHARE_TO` = the address that should get her "Let Krish know" emails. Without it the button says it is not set up yet and nothing is sent. It is never sent to `REMINDER_TO` (her own address).

7. **Daily check-in reminder (D54, optional).** Script properties: `REMINDER_TO` = her address, and optionally `REMINDER_HOUR` (default 19, India time). Run `setupReminder()` once and approve. `stopReminder()` turns it off.
8. **Weekly Drive pull (D85).** Each Monday about 7:00 India time, new or changed files in her Transcripts and Results folders are read and each becomes one note in her record ("From your appointment" or "From a report"), which Ellie also reads. Nothing in her medicine list or results is changed by it.
   1. In Apps Script, Project Settings › tick "Show appsscript.json manifest file in editor", then paste `apps-script/appsscript.json` over it (it adds the Drive service and the permissions the pull needs).
   2. Project Settings › Script properties: add `TRANSCRIPTS_FOLDER` and `RESULTS_FOLDER`, each the id at the end of the folder's Drive address. Never put these ids in the code: this repo is public.
   3. Run `pullDrive()` once and approve the new permissions (Drive, Docs, calling the app). It reads what is there now. The `_Drive` tab lists each file read and whether it worked.
   4. Run `setupDrivePull()` to turn the weekly run on. `stopDrivePull()` turns it off.

9. **Reports by email (D91).** She forwards a report to a + address of the inbox the script runs as; every 15 minutes it is filed into her Results folder and read (step 8). Each run looks at the last 3 days of mail, and once a day at the last 60, to stay inside Gmail's daily allowance (D94).
   1. Paste `apps-script/appsscript.json` and `apps-script/Code.gs` (Gmail permission added), then run `setup()`.
   2. Script properties: `MAIL_TO` = the address she forwards to; `REMINDER_TO` (her address) is trusted already; add `SHARE_TO` or `MAIL_FROM` (comma separated) for anyone else who may forward. Mail from anyone else is labelled "Holistic/ignored" and left alone. Never put these addresses in the code: this repo is public.
   3. Run `pullMail()` once and approve the Gmail permission, then `setupMailPull()`. `stopMailPull()` turns it off. Filed threads get the label "Holistic/filed" so people can see them; the script itself remembers each email by its id in the `MAIL_DONE` property, and keeps `DRIVE_MORE` for files still waiting to be read. It creates both. Nothing is deleted or archived. The 15-minute run uses the saved code, so for this step pasting and saving is enough.

**After a Code.gs update:** paste the new `apps-script/Code.gs`, run `setup()` (it adds any new columns), then Deploy › Manage deployments › edit › Version: New version › Deploy. The `/exec` URL stays the same. The app finds columns by their header text, so columns can be moved in the Sheet without breaking anything; do not rename a header.

## Develop

```
npm install
npm test                                     # unit tests
node scripts/simulate.mjs                    # Dipti + Krish end to end against the real Code.gs (emulated)
MOCK_SHEET=1 MOCK_AI=1 node scripts/dev-server.mjs   # http://localhost:3000, codes "dipti-local" / "local"
node scripts/noscroll.mjs http://localhost:3000 [shots dir] [--quick]   # proves nothing scrolls or is cut off, at 18 sizes (--core for the main ones)
node scripts/schema.mjs                      # regenerate data/schema.json after changing TABS in Code.gs
python3 -I scripts/build_seed.py <record.json> <kb dir> <out dir>   # rebuild the seed workbook (data stays outside the repo)
```

## This repo is public: never commit personal data

- Her record, the research pack, the seed workbook, PDFs and transcripts never go into git.
- Tests and fixtures use invented names and values only.
- `.gitignore` blocks the obvious file types.
- Before pushing, grep for her surname, her doctors' names, her medicine brands and her lab values.
