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
- **Knows who is coming in.** For patients on today's schedule, *"Maya is running late"* is enough. The last name is not needed.
- **Leaves the work readable.** Tooth numbers, procedure codes, fees and visit dates stay as they are, so the AI can still do its job.

## How it did

<img src="art/results.svg" alt="Bar chart of the results in the table below." width="100%">

<!-- results -->
160 sentences written by a separate AI model that was not shown the code, and filled in three times each with invented patients. We opened them once the guard was finished. Three small fixes from a separate review came after that, and the numbers did not change. December 2026.

| | PHI Guard | Presidio, set up for this, same list | Presidio, as it comes |
|---|---|---|---|
| Full names hidden (627) | 100% | 100% | 70.5% |
| First or last name alone (516) | 97.7% | 64.7% | 69.4% |
| Phone numbers (216) | 100% | 99.5% | 98.6% |
| Birth dates (231) | 100% | 100% | 96.1% |
| Social Security numbers (33) | 100% | 100% | 100% |
| Member and chart numbers (243) | 100% | 100% | 51.9% |
| **Ordinary things hidden by mistake**, less is better (1062) | 0.2% | 1.6% | 49.8% |

PHI Guard had the patient list and a day sheet of 40 people with the patient on it. Without the day sheet, a name alone was hidden 60.1% of the time, which is behind Presidio. With no list at all, it hides no names.
<!-- /results -->

[Microsoft Presidio](https://github.com/microsoft/presidio) is a good, general tool, and it can find people nobody listed, which PHI Guard cannot. It was run two ways: as it comes, and set up for this job with the same patient list. The sentences, the invented people and the script are in [`bench/`](bench), so you can check us or prove us wrong.

## What it misses

Please read this part before you trust it.

- **Anyone who is not on your list.** A spouse, a neighbor, a patient you have not added yet.
- **A first or last name alone**, unless that person is on today's schedule or was already named in full in the chat.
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

Swapping details on your own computer and putting them back is not a new idea. [Presidio](https://github.com/microsoft/presidio), [veil](https://github.com/Mpawlowski5467/veil), [pii-hole](https://github.com/k3a/pii-hole) and others do versions of it, and are worth a look. What we wanted and did not find was one that starts from the office's own patient list, keeps up with it during the day, and leaves dental work readable.

## Help

Found something it misses? That is the most useful thing you can send. [How to report it](CONTRIBUTING.md), with invented people only. For anything that should not be public, see [security](SECURITY.md).

Apache-2.0. Everyone in the examples and tests is invented.

---

Want this for your whole office, connected to your practice software? That's what we're building at [Guident](https://guident.ai).
