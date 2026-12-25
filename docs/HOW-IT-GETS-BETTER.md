# How it gets better

Most privacy filters look at a word and guess whether it is a person. We start from the other end: a dental office already knows its patients. So look them up first, and guess only about what is left.

## The rule

**Look up first. Look twice second. Later steps may only add.**

1. **Look up.** Your patient list, and who is coming in today. *Works today.*
2. **Match shapes.** Phone numbers, labeled birth dates, labeled ID numbers. *Works today.*
3. **Look twice.** A small AI model on your own computer reads what is left and answers one question: is there a person here we do not know? It can add a stand-in. It can never remove one. *Tested, not in this release.*

## Why both, and not just the model

We ran an open model (Qwen3 8B) next to the list on the 160 sentences of the final set, on a Mac with an M4 chip and 24 GB of memory. One patient in ten was new that day and not on the list. There was no schedule in this test.

| | List alone | Model alone | List, then model |
|---|---|---|---|
| Full names, person on the list (186) | 100% | 93.0% | 100% |
| One name alone, person on the list (150) | 60.7% | 84.7% | 98.0% |
| Full names, person not on the list (23) | 0% | 87.0% | 87.0% |
| Ordinary things hidden by mistake (354) | 0.3% | 1.4% | 1.7% |

The list did not miss anyone it knew. The model caught most strangers. Neither does the other's job. The third row is only 23 names, so read it as a direction, not a score.

The catch is time: the model took about 2.4 seconds for a typical text. A much smaller one (Qwen3 0.6B) took 0.2 seconds, but hid 9% of ordinary things by mistake.

**The model ships when it passes all three, on sentences it has never seen:** at least 90% of 200 or more full names that are not on the list, at most 2% of ordinary things hidden by mistake, and under one second added to a typical message. Neither model passes yet.

## Fresh, on four clocks

| When | What gets fresher | State |
|---|---|---|
| Before every message | The list and the schedule are checked, and read again if they changed | Works today |
| Before every message | Ask the practice software "who changed since last time?" and add them, with no file to export | Next |
| When the model finds somebody | That name goes in today's list on your computer, so the next time it is a lookup, not a guess | With the model |
| Once a day | The shared rule book: new ways ID numbers are written, words that are not names | Planned |

Two things keep it fast. A chat sends its whole history again with every message, so the model reads **only text it has not seen**. And when you open a folder, it can be **read ahead in the background**, so the first question does not wait.

## Two books that never mix

| Your office's book | The shared rule book |
|---|---|
| Patients, phone numbers, chart numbers, names the model found today | Label words, ID shapes, everyday words, insurer and product names |
| Stays on your computer. Never uploaded, not even as counts | Downloaded, never uploaded |
| Names the model found are forgotten at the end of the day unless they are on your list | Signed, and it is data, never code |
| | A release that makes any kind of detail worse on the open test does not go out |
| | If an update fails or the internet is down, yesterday's book is used |

## What we will not build

- A second look in the cloud. If the check itself sends the note away, there is nothing left to protect.
- A model that can take a stand-in off. One bad guess would undo an exact match.
- Learning from your chats on our side. There is no our side.
