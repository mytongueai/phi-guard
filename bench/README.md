# The comparison

`npm run bench` fills test sentences with invented patients and counts two things for each tool: how many planted details it hides completely, and how many ordinary things it hides by mistake. A detail counts as hidden only if every letter and digit of it is gone.

- **The sentences.** Both sets were written by separate AI models that were given the kinds of text to write (front desk notes, insurance calls, tables, code, emails) and were not shown the guard's code.
  - `cases/open-set.jsonl`: 160 sentences we looked at while building. Good for finding mistakes, not for bragging.
  - `cases/final-set.jsonl`: 160 sentences nobody opened until the guard was finished. The front page uses this one.
- **The people.** 3,000 invented patients. Names come from US Census name files, first and last drawn apart.
- **"This morning's list"** leaves out one patient in ten, as if they were added later in the day.
- **"Today's schedule"** is a day sheet of 40 patients with the ones in the text on it. It is the good case: for a patient who is not coming in today, read the row without the schedule.
- **Presidio** is run with its large English model, the one it uses when you do not pick. "Set up for this job" keeps only its detectors for people, phones and Social Security numbers, and gives it the patients' names, phones, IDs and birth dates through its own deny list. It has no notion of today's schedule, so it did not get one.

To run Presidio too: `node bench/run.mjs --presidio /path/to/python` with `presidio-analyzer` installed there.

## What this cannot tell you

These are sentences written for a test. Your office's notes will be messier, and the numbers will be lower. We build this tool, so we chose what to measure. Run it on sentences of your own.
