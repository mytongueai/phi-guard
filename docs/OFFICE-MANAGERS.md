# For office managers

No computer words needed. Five minutes.

## What it is

You know the sheet you turn face down when a patient walks up to the desk? PHI Guard does that for an AI chat.

You type a note with a patient's name in it. Before the note leaves your computer, the name becomes a label like `[[Patient-1]]`. The AI works with the label. When the answer comes back, your screen shows the real name again.

It knows who your patients are because you give it the list. The list stays on your computer.

## Try it now, nothing to install

1. Download [`try-it.html`](../try-it.html) from this page. On GitHub, open it and press the download button at the top right.
2. Double-click the file. It opens in your browser.
3. Type on the left. The right side shows what the AI would receive.
4. Turn off your Wi-Fi and type some more. It still works, because nothing is being sent.
5. Type the name of someone who is not on the list. See how it stays readable? That is what it misses.

Use made-up people. It is a demonstration, not a place for your real list.

## What it covers, and what it does not

| It covers | It does not cover |
|---|---|
| First and last names on your list, however they are typed: capitals, accents, "Last, First" | Anyone who is not on your list: a spouse, a neighbor, a new patient you have not added. An add-on called the helper finds most of them |
| A first or last name alone. For patients on today's schedule, even May or Grace (with a capital) | May, Grace, Baker and other everyday words, for patients who are not coming in today, until you have typed the full name once |
| Phone numbers and Social Security numbers | Street addresses and email addresses |
| Birth dates: any on your list, others when "DOB" or "born" is next to them | A story that gives someone away without a name |
| Member and chart numbers: any on your list, others when the word is next to them | X-rays, photos, PDFs, Word files |

## Can my office use it today?

Honestly: only if someone at your office already uses **Claude Code**, an AI tool that runs in a plain text window. PHI Guard does not work inside the ChatGPT or Claude websites. If you use those, the try-it page and the questions below are the useful part for now.

If someone does use Claude Code, setup is about ten minutes for whoever looks after your computers:

1. Export your patient list to a spreadsheet file (CSV) with a column for last name and one for first name. Phone, birth date, chart number and member ID columns help too.
2. Save it on that computer only. Treat it like the patient list it is.
3. In the morning, export today's schedule the same way and call it `today.csv`. This one is optional, and it helps a lot: it is what covers "Grace is running late".
4. They start the chat with `phi-guard claude --list patients.csv --today today.csv`.
5. They type `phi-guard helper add` once. That gets a small AI model that stays on the computer and looks for people who are not on your list.
6. When you add a patient, export the list again over the old file. The very next message uses the new one. No restart.
7. When the chat closes, it prints a receipt: how many names, numbers and dates stayed on the computer.

It has been tested on Mac. It has not been tested on Windows yet.

## Five questions to ask any company selling you an AI tool

Bring these to the next demo. Good companies will like you for it.

1. **Will you sign a business associate agreement, and does it cover the AI company behind you?**
2. **What exactly leaves our computers? Can you show me one real message, the way you receive it?**
3. **What does your privacy filter miss?** Everyone's misses something. "Nothing" is the wrong answer.
4. **How does it learn about a patient we added this morning?**
5. **If we stop using you, what do you still have, and for how long?**

## One thing this does not change

PHI Guard lowers what an AI company receives. It does not make an AI tool approved for patient information, and it does not replace a signed agreement with that company. Whoever handles privacy at your office still decides what may be used.
