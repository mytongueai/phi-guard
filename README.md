# PHI Guard: keeps the patients on your list out of your AI chats

<p align="center"><img src="art/hero.svg" alt="PHI Guard, the night guard for your AI chats. You type a note about an invented patient; the AI sees stand-ins for the name, birth date, phone and member number, and the tooth and procedure code unchanged." width="100%"></p>

You type *Maya Brightwell*. The AI gets `[[Patient-1]]`. The answer comes back to your screen with Maya's name in it.

It runs on your own computer, between Claude Code and the AI service. Nothing goes to us. There is no account and no server of ours.

| I run the front desk | I look after the computers |
|---|---|
| Start with the **[office manager guide](docs/OFFICE-MANAGERS.md)**. Plain words, five minutes, nothing to install. | See it work in 30 seconds, below. Then read **[how it works](docs/HOW-IT-WORKS.md)**. The whole thing is about 1,700 lines and has no dependencies, so you can read all of it. |

## See it work

You need [Node.js](https://nodejs.org) 18 or newer. This plays an invented note and sends nothing:

```
npx github:mytongueai/phi-guard demo
```

No Node? Download [`try-it.html`](try-it.html) and double-click it. It is the same guard, running inside your browser, and it works with the Wi-Fi off.

## Use it

```
phi-guard claude --list patients.csv --today today.csv
```

`patients.csv` is an export from your practice software with first and last names. `today.csv` is today's schedule, and it is optional. Claude Code opens the way it always does. When you close it, you get a receipt:

```
PHI Guard receipt
  14 requests went through the guard
  stayed on this computer: 3 names, 2 phone numbers, 1 birth date
  patient list: 4812 people, updated 2 times while you worked
```

Want to see what would leave before anything does? `phi-guard check note.txt` prints a file the way the AI would see it, and sends nothing.

## The list is the point

<img src="art/live-list.svg" alt="At 8:59 Theo Larkspur is not on the list and the name is readable. At 9:00 the list is saved with Theo on it. The very next message shows a stand-in instead of the name." width="100%">

Most privacy filters look at a word and guess whether it is a person. A dental office already knows its patients, so PHI Guard looks them up.

- **Checked before every message.** Save a new list and the next message uses it. No restart.
- **Knows who is coming in.** For patients on today's schedule, *"Maya is running late"* is enough. That holds even for names that are also everyday words, like May or Grace.
- **Leaves the work readable.** Tooth numbers, procedure codes, fees and visit dates stay as they are, so the AI can still do its job.

## How it did

<img src="art/results.svg" alt="Bar chart of the results in the table below." width="100%">

<!-- results -->
160 sentences written by a separate AI model that was not shown the code, filled in three times each with invented patients. Nobody opened them until the guard was finished. Six fixes from a separate review came after that, and the numbers did not change. December 2026, version 0.2.0. Later versions are not in this table yet.

**Everybody gets the same patient list and the same schedule.** The other three do not read either one by themselves, so we handed them the names and numbers.

| | PHI Guard | OpenAI Privacy Filter | OpenMed | Presidio |
|---|---|---|---|---|
| Full names hidden (168) | 100% | 100% | 100% | 100% |
| First or last name alone (531) | 99.6% | 97.2% | 99.8% | 96.8% |
| Phone numbers (66) | 100% | 100% | 100% | 100% |
| Birth dates (96) | 100% | 100% | 100% | 100% |
| Social Security numbers (18) | 100% | 100% | 100% | 100% |
| Member and chart numbers (102) | 100% | 100% | 100% | 100% |
| **Ordinary things hidden by mistake**, less is better (1557) | 2.2% | 6.4% | 4% | 5.3% |

**Nobody gets a list.** This is where the others are better. They can find a stranger. PHI Guard without a list hides no names.

| | PHI Guard | OpenAI Privacy Filter | OpenMed | Presidio |
|---|---|---|---|---|
| Full names hidden (168) | 0% | 78% | 99.4% | 75% |
| First or last name alone (531) | 0% | 71.2% | 95.5% | 66.5% |
| Phone numbers (66) | 72.7% | 90.9% | 81.8% | 98.5% |
| Birth dates (96) | 59.4% | 91.7% | 100% | 97.9% |
| Social Security numbers (18) | 100% | 100% | 100% | 100% |
| Member and chart numbers (102) | 64.7% | 75.5% | 74.5% | 61.8% |
| **Ordinary things hidden by mistake**, less is better (1557) | 1.5% | 12.2% | 20.7% | 41.2% |

The schedule matters. For a patient who is not coming in today, PHI Guard hides a first or last name alone 28.4% of the time, and all three of the others do better.
<!-- /results -->

[OpenAI Privacy Filter](https://github.com/openai/privacy-filter), [OpenMed](https://github.com/maziyarpanahi/openmed) and [Presidio](https://github.com/data-privacy-stack/presidio) are good, general tools, and we picked them because they are widely used and free. The sentences, the invented people, the settings and the script are in [`bench/`](bench), so you can check us or prove us wrong.

## What it misses

Please read this part before you trust it.

- **Anyone who is not on your list.** A spouse, a neighbor, a patient you have not added yet.
- **A first or last name alone**, unless that person is on today's schedule or was already named in full in the chat. Even then, a name that is also an everyday word can get through when it is typed in small letters. The guard goes by the words around it: "text will about his crown" is hidden, "the story is" may not be a patient named Story.
- **Street addresses and email addresses.**
- **Anything inside a picture, an X-ray, a PDF or a Word file.**
- **A listed name with a typo in it.**

The full list is in [how it works](docs/HOW-IT-WORKS.md#what-it-misses).

It lowers what an AI company receives. It does not make an AI tool approved for patient information, and it does not replace a signed agreement with that company.

## How it works

<img src="art/how.svg" alt="On your computer, PHI Guard stands between Claude Code and the AI service. The name leaves as a stand-in and comes back as the real name." width="100%">

One small program on your computer reads each message on its way out, swaps what it knows, and swaps it back on the way in. The table that connects stand-ins to people is kept in memory only and is gone when you close the chat.

It works with **Claude Code** on a **Mac**, with an ordinary Anthropic login. Windows has not been tested. It does not work inside the ChatGPT or Claude websites.

## Where it is going

**Look up first. Look twice second. Later steps may only add.** The list is step one and it works today. Next is a small AI model on your own computer that reads only what is left and asks one question: is there a person here we do not know? We have tested that on a laptop, and [the numbers and the plan are here](docs/HOW-IT-GETS-BETTER.md).

## Not the only one

Swapping details on your own computer and putting them back is not a new idea. [Presidio](https://github.com/data-privacy-stack/presidio), [veil](https://github.com/Mpawlowski5467/veil), [pii-hole](https://github.com/k3a/pii-hole) and others do versions of it, and are worth a look. What we wanted and did not find was one that starts from the office's own patient list, keeps up with it during the day, and leaves dental work readable.

## Help

Found something it misses? That is the most useful thing you can send. [How to report it](CONTRIBUTING.md), with invented people only. For anything that should not be public, see [security](SECURITY.md).

Apache-2.0. Everyone in the examples and tests is invented.

---

Want this for your whole office, connected to your practice software? That's what we're building at [Guident](https://guident.ai).
