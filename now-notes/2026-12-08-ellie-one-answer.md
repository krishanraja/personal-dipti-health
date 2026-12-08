# 2026-12-08 (later): one answer, written once, and quick (D76)

Status: built on branch `claude/app-advice-proactivity-3r732m` after PR #18 went live; not merged yet. Checked with the scripted model only.

- Krish (8 Dec, after PR #18): the chat "now takes far too long"; "terrible formatting" (one long block, three questions run together); "a second answer that then loads which is better formatted ... a terrible user experience seeing two different sets of information arrive differently"; and a duplicate loading screen.
- Cause, from the code: research on every question at effort high (up to 6 searches and 4 page reads, with code-execution sifting). The model could write an answer, search again and write another. The phone streamed the first in a plain bubble, then swapped in the last in the full layout; the status flipped from "Typing" back to "Searching the web" in between.
- Fix: research only when it adds something, at most 3 searches and 1 page, all before writing, plain web tools, effort medium. A draft replaced by a later search is withdrawn from the phone. The answer streams straight into its final bubble; only the sections under it fade in. The reply is one or two short paragraphs, at most 70 words, with questions and steps in their own sections.
- Opening screen: on a signed-in reload with a 4 s Sheet it shows once. The second one Krish saw is most likely the quiet update reload after the deploy (once per new version).
- Checks: `npm test` 179/179 (new `test/ask-stream.test.js`: a draft is withdrawn, an answer written straight through has no reset, no "Typing" between searches); `simulate` 32/32; on the phone at 390x844 the reply keeps the same words, size and bubble from the first word to the finished answer; `noscroll --core` 1125 screens at 11 sizes clean.
- Not verified: real model timing and cost.

Next: Krish to see it, then merge. Straight after: three real questions, time to first words and to the full answer, and the log line.

North Star check (2026-12-08): a quick, single, readable answer is what makes Dipti come back to Ellie instead of a general chatbot; chats she starts count. Not measured this session.
