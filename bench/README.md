# The comparison

`npm run bench` fills test sentences with invented patients and counts two things for each tool: how many planted details it hides completely, and how many ordinary things it hides by mistake. A detail counts as hidden only if every letter and digit of it is gone.

- **The sentences.** The sets were written by separate AI models that were given the kinds of text to write (front desk notes, insurance calls, tables, code, emails) and were not shown the guard's code.
  - `cases/open-set.jsonl`: 160 sentences we looked at while building. Good for finding mistakes, not for bragging.
  - `cases/final-set.jsonl`: 160 sentences nobody opened until version 0.1.0 was finished. Its misses showed us that everyday names like May and Grace got through, so it no longer counts as unseen.
  - `cases/fresh-set.jsonl`: 160 new sentences nobody opened until that was fixed. It leans harder on names standing alone. The front page used this one for version 0.2.0.
  - `cases/december-set.jsonl`: 541 new sentences. The code was frozen before anybody opened them. The front page uses this one.
- **The people.** 3,000 invented patients. Names come from US Census name files, first and last drawn apart.
- **"This morning's list"** leaves out one patient in ten, as if they were added later in the day.
- **"Today's schedule"** is a day sheet of 40 patients with the ones in the text on it. It is the good case: for a patient who is not coming in today, read the row without the schedule.
- **The other tools** are OpenAI Privacy Filter 0.1.0, OpenMed 4.2.0 with the large model its guide uses, and Presidio 2.2.366 with its large English model. All three are free and run on your own computer. Each is counted three ways, the same for all of them. "As it comes" is everything it finds with its own settings. "Same list" keeps only its finds of people, phones and Social Security numbers, and adds every patient's names, phones, IDs and birth dates, looked up word for word. "Same list and schedule" also adds every first and last name on the day sheet. `others.py` does the adding.

**The helper** is counted with and without the list. Add `--helper ~/.phi-guard/helper` to the command.

To run them too, install `opf`, `openmed[hf]` or `presidio-analyzer` with `en_core_web_lg` in a Python of its own, then:

```
node bench/run.mjs --write
python bench/others.py openai bench/out/cases.jsonl bench/out/people.json bench/out/openai.jsonl
node bench/run.mjs --others bench/out/openai.jsonl
```

## What this cannot tell you

These are sentences written for a test. Your office's notes will be messier, and the numbers will be lower. We build this tool, so we chose what to measure. Run it on sentences of your own.
