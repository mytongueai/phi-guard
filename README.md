# PHI Guard: keeps the patients on your list out of your AI chats

<p align="center"><img src="art/hero.svg" alt="PHI Guard, the night guard for your AI chats. You type a note about an invented patient; the AI sees stand-ins for the name, birth date, phone and member number, and the tooth and procedure code unchanged." width="100%"></p>

You type *Maya Brightwell*. The AI gets `[[Patient-1]]`. The answer comes back to your screen with Maya's name in it.

It runs on your own computer, between Claude Code and the AI service. Nothing goes to us. There is no account and no server of ours.

| I run the front desk | I look after the computers |
|---|---|
| Start with the **[office manager guide](docs/OFFICE-MANAGERS.md)**. Plain words, five minutes, nothing to install. | See it work in 30 seconds, below. Then read **[how it works](docs/HOW-IT-WORKS.md)**. The guard is about 1,800 lines and has no dependencies, so you can read all of it. |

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

## Add the helper

The list covers your patients. The helper covers the people nobody listed: the spouse on the phone, the patient added five minutes ago.

```
phi-guard helper add
```

It is a small, free AI model that runs on your computer. Getting it is about 200 MB, once. After that it reads each new message in a few thousandths of a second, and what it reads never leaves the computer. It can only add hiding. It can never uncover somebody on your list. The people it finds become `[[Person-1]]`, so you can tell them from your patients. `--no-helper` leaves it out.

## The list is the point

<img src="art/live-list.svg" alt="At 8:59 Theo Larkspur is not on the list and the name is readable. At 9:00 the list is saved with Theo on it. The very next message shows a stand-in instead of the name." width="100%">

Most privacy filters look at a word and guess whether it is a person. A dental office already knows its patients, so PHI Guard looks them up.

- **Checked before every message.** Save a new list and the next message uses it. No restart.
- **Knows who is coming in.** For patients on today's schedule, *"Maya is running late"* is enough. That holds even for names that are also everyday words, like May or Grace.
- **Leaves the work readable.** Tooth numbers, procedure codes, fees and visit dates stay as they are, so the AI can still do its job.

## How it did

<img src="art/results.svg" alt="Bar chart of the results in the table below." width="100%">

<!-- results -->
541 sentences written by separate AI models that were not shown the code, filled in three times each with invented patients. The code was frozen before anybody opened them, and the part that finds and hides was not changed afterwards. December 2026, version 0.3.0.

**Everybody gets the same patient list and the same schedule.** The other three do not read either one by themselves, so we handed them the names and numbers.

| | PHI Guard | PHI Guard + helper | OpenAI Privacy Filter | OpenMed | Presidio |
|---|---|---|---|---|---|
| Full names hidden (867) | 100% | 100% | 100% | 100% | 100% |
| First or last name alone (3,120) | 99.7% | 99.8% | 100% | 100% | 100% |
| Phone numbers (660) | 100% | 100% | 100% | 100% | 100% |
| Birth dates (576) | 100% | 100% | 100% | 100% | 100% |
| Social Security numbers (123) | 100% | 100% | 100% | 100% | 100% |
| Member and chart numbers (1,008) | 100% | 100% | 100% | 100% | 100% |
| **Ordinary things hidden by mistake**, less is better (9,924) | 0.5% | 2% | 3.2% | 2.1% | 3.7% |

**Nobody gets a list.** Every patient is a stranger. PHI Guard needs the helper for this: without a list or the helper it hides no names.

| | PHI Guard + helper | OpenAI Privacy Filter | OpenMed | Presidio |
|---|---|---|---|---|
| Full names hidden (867) | 97.5% | 85.4% | 97.8% | 83.3% |
| First or last name alone (3,120) | 94.3% | 60% | 91.9% | 76.9% |
| Phone numbers (660) | 99.7% | 93.2% | 86.8% | 96.8% |
| Birth dates (576) | 99.7% | 96.4% | 100% | 96.7% |
| Social Security numbers (123) | 100% | 99.2% | 100% | 100% |
| Member and chart numbers (1,008) | 98.9% | 66% | 60.1% | 74.6% |
| **Ordinary things hidden by mistake**, less is better (9,924) | 1.7% | 11.7% | 19.4% | 37.4% |

The schedule matters. For a patient who is not coming in today, PHI Guard hides a first or last name alone 96% of the time, or 98.5% with the helper.
<!-- /results -->

[OpenAI Privacy Filter](https://github.com/openai/privacy-filter), [OpenMed](https://github.com/maziyarpanahi/openmed) and [Presidio](https://github.com/data-privacy-stack/presidio) are good, general tools, and we picked them because they are widely used and free. The sentences, the invented people, the settings and the script are in [`bench/`](bench), so you can check us or prove us wrong.

## What it misses

Please read this part before you trust it.

- **Anyone who is not on your list**, unless you add the helper. The helper finds most of them, not all: 97.5% of 867 full names in our test.
- **A first or last name alone that is also an everyday word**, like Grace, Baker or Story, unless that person is on today's schedule or was already named in full in the chat. Even then it can get through when it is typed in small letters. The guard goes by the words around it: "text will about his crown" is hidden, "the story is" may not be a patient named Story.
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

**Look up first. Look twice second. Later steps may only add.** The list is step one. The helper is step two. Next is asking the practice software who changed since the last message, so there is no file to export. [The numbers and the plan are here](docs/HOW-IT-GETS-BETTER.md).

## Not the only one

Swapping details on your own computer and putting them back is not a new idea. [Presidio](https://github.com/data-privacy-stack/presidio), [veil](https://github.com/Mpawlowski5467/veil), [pii-hole](https://github.com/k3a/pii-hole) and others do versions of it, and are worth a look. What we wanted and did not find was one that starts from the office's own patient list, keeps up with it during the day, and leaves dental work readable.

## Help

Found something it misses? That is the most useful thing you can send. [How to report it](CONTRIBUTING.md), with invented people only. For anything that should not be public, see [security](SECURITY.md).

Apache-2.0. Everyone in the examples and tests is invented.

---

Want this for your whole office, connected to your practice software? That's what we're building at [Guident](https://guident.ai).
