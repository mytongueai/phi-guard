# How it works

<img src="../art/how.svg" alt="On your computer, PHI Guard stands between Claude Code and the AI service. The name leaves as a stand-in and comes back as the real name." width="100%">

`phi-guard claude` starts a small web server on 127.0.0.1, inside its own process, and opens Claude Code with that address as its AI service. When Claude Code exits, the server is gone. There is no background service, no global setting and no saved table.

## Going out

1. **Check the list and the schedule.** Look at each file's time and size. If they changed, read it again. A list can only add people during a chat. A half-written or missing file changes nothing. Rows with no usable name are counted and reported, not silently dropped.
2. **Find everything on the original text, in one pass.** List and text are first put in one plain form (small letters, no accents, no apostrophes, escapes read as the letters they stand for), so `NÚÑEZ`, `Núñez` and `N\u00fa\u00f1ez` are the same word. Then: listed names in full. First and last name in separate fields, matched within their own row. Relatives who share a last name ("Maria and Jose Quillfeather"). One name alone, for a patient on today's schedule or already named in this chat; if two patients share it, the one named last. Phone numbers, Social Security numbers, birth dates beside a birth word, member and chart numbers beside their word. Any value that was swapped before, wherever it turns up.
3. **Swap once.** No text is ever swapped twice, so everything can be put back exactly.
4. **Read again if something new was learned.** A patient can be named in full only at the end of a request and stand as "Maya" at the start.

## Coming back

Stand-ins are put back in the reply and in tool calls that run on your computer, so files are written with the real name. A stand-in that arrives in two streamed pieces is held until it is whole. Values going into a tool call are escaped the way JSON needs.

Web searches, page fetches and browser tools keep the stand-in. That is a different company, and it did not ask. Other tools get the real value, because opening the right chart needs the right name.

The same person, phone number or birth date written two ways gets one number with two endings (`[[date-1]]`, `[[date-1.2]]`), so the AI can still see that two records match.

## Choices we would defend

- **It never refuses a request.** A tool that blocks work gets switched off by Thursday. The cost is that a miss goes out, so the misses are written down below and measured in `bench/`.
- **A wrong swap is cheap, a miss is not.** The swap is undone on your screen, so when two readings of a name are possible, both are covered.
- **The table is in memory only.** Nothing to steal later. The price: after a restart, numbering starts again.
- **The optional record (`--record file`) holds counts by kind.** Never a value.
- **No dependencies.** You can read all of it before you trust it.

## What it misses

- A person who is not on the list.
- A first or last name alone, unless that patient is on today's schedule or was already named in full in the chat. A name that is also an everyday word (Will, Grace, Baker) is caught alone only for patients on today's schedule. In small letters it is caught only when the words around it speak of a person ("ask may to come at 3"). The price: if a patient named May is coming in, the month of May is hidden too. It comes back in the reply.
- A name with no space or mark in it, as in `TheoVantrell.pdf`, and names in scripts written without spaces.
- Two patients with exactly the same name share one stand-in.
- A listed name typed with a spelling mistake.
- Street addresses, email addresses, and anything inside a picture, a PDF or a Word file.
- A chart number shorter than six digits with no word beside it.
- A name with an apostrophe, put back inside quotes in a shell command, can break that command. Nothing leaks; the command fails.
- A detail inside an unbroken run of 200 or more letters and digits, which is taken for a picture.
- Tools that act for you on your computer get real values by design. If the AI writes a shell command that sends a file somewhere, the real file goes.
- Only what goes to the address Claude Code calls for its AI service is read. Other connections made by plugins or MCP servers are not. Cloud sessions and Remote Control send the chat another way, so the launcher refuses to open them.
- A request that cannot be read as JSON goes out unchanged and is counted on the receipt.
- A name alone in small letters ("maya called"), unless that patient is on today's schedule. An everyday word ("story", "cross") can still get through then.
- A toll-free number (800, 833, 844, 855, 866, 877, 888) that is not on your list. Those are nearly always a company, so they stay readable. A patient's toll-free number is hidden when it is on the list.

It also hides a little too much at times: an appointment date that is the same day as some patient's birth date is swapped too. It comes back exactly.

If one piece of text cannot be read at all, it is replaced by a short note saying so. It is never sent as it was.

## What has been tested

Claude Code on a Mac with an ordinary Anthropic login. The request and stream formats used by OpenAI-style tools and Codex are covered by tests against a stand-in service, not by a live session. Windows has not been tested.
