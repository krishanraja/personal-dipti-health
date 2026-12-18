# 2026-12-18: a result speaks for its clue (D88)

Status: built on branch `claude/relaxed-davinci-y07i11`; not merged yet.

- When a clue's own test comes back (sodium, cortisol, ferritin, CK, HbA1c) in the last two months, the Doctors list shows the result instead of asking for the test, and the clue shows "Your latest".
- A clue whose latest result is in the lab's range goes after the others; it stays on the list.
- With her real record: sodium 141 on 12 Dec (in range) moves the salt clue out of the three things to take; the steroid clue shows cortisol 4.04 on 12 Dec, below range.
- Checks: `npm test` 225/225; `simulate` 32/32; `noscroll --core` at four sizes clean.

Next: Krish looks, then merge.

North Star check (2026-12-18): no change to what she enters; it keeps the Doctors list honest so what she takes to a visit is current.
