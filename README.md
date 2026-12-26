# Splitty

**Split group work fairly, and show who did it.**

Live site: **https://splitty-groups.netlify.app** (choose "Open a sample project" to look around without signing up, and switch between the four members to see what each one can do)

Pitch slides: [Splitty_pitch.pdf](docs/Splitty_pitch.pdf)

![A project drawn as a tree: the project in the middle, one branch per person, and their tasks with proof at the ends](docs/images/map.jpg)

## The problem

Every semester, student groups lose time to the same argument. Nobody knows how to divide the work. One person ends up doing most of it. And at the end, the professor sees one report with four names on it.

A chatbot can suggest a to-do list, but it can't get four people to agree to it, check that the work was done, or prove it to anyone else. Splitty does those three things.

## How it works

```mermaid
flowchart LR
  A[Paste the assignment] --> B[Everyone joins and<br/>says what they're good at]
  B --> C[AI lists the tasks<br/>and divides them]
  C --> D{Hours within 20%?}
  D -- No --> C
  D -- Yes --> E[Everyone accepts,<br/>the plan locks]
  E --> F[Owner adds proof]
  F --> G{A teammate<br/>or AI checks it}
  G -- Sent back --> F
  G -- Confirmed --> H[Professor sees<br/>who did what]
```

1. **Create.** The leader adds the deadline and the assignment, by pasting it or from a PDF.
2. **Join.** Teammates scan a QR code. Nobody needs an account.
3. **Divide.** AI lists the tasks and gives each one an owner, using what people are good at and want to learn. Plain code adds up the hours, and asks AI to try again if anyone is more than 20% from the average.
4. **Agree.** Everyone sees the plan on one map. It locks only when every member has accepted the same version.
5. **Work.** Everyone sees their next task first. The owner uploads a file or photo, or adds a link. AI confirms work it can read and that covers the task. A teammate checks the rest.
6. **Professor.** The professor opens a read-only link and sees who did what, and what needs a second look. No login needed.

## Core features

### See the whole project

| Where | What it shows |
| --- | --- |
| **Agree** | One map: the project in the middle, a branch per person with their hours, and their tasks at the ends. Zoom in or out with the buttons or a trackpad pinch, and click a task to see why it went to that person |
| **Work**, Your work | Your next task first, with the ones after it right below, then what others need from you. When you hand one in, the following one moves up |
| **Work**, Contributions | Who did what, in confirmed hours, and a small square per person per day like on GitHub |
| **Work**, History | A Git-style tree of every proof added, sent back and confirmed |

Each person has one color everywhere. Dense lines mean confirmed, light lines mean waiting for a check, and plain means not done yet. A red outline is overdue, a red corner was handed in late, and yellow with a dotted edge isn't agreed yet.

### Know who really contributed

The professor's page has two parts. **Who did what** has one row per student, and **History** shows when it happened. Any task opens from either one.

![One row per student: confirmed hours out of agreed hours, and flags that open the work behind them](docs/images/people.jpg)

- **Agreed hours** are what someone first signed up for. Passing a task on doesn't lower them.
- **Confirmed hours** were checked by a teammate or AI. Hours with thin proof or an AI flag are listed as flagged next to the total, so they can't look like solid work.
- **Flags** open the tasks behind them, and each task shows the proof next to what was asked.

| Flag | When it appears |
| --- | --- |
| Overdue | The due date passed and nothing was handed in |
| Late | The *first* proof came after the due date. Being sent back later never makes someone late |
| Thin proof | The proof is very short for the hours of the task |
| AI check | AI found a clear gap between the work and the task |
| Needs review | AI couldn't open the file or link. It disappears once a teammate confirms the work |

Late, thin and AI flags stay after the work is confirmed. The owner can hand in thin or AI-flagged work again. There are no grades, scores or rankings, and students are always listed in group order.

![Day by day: a small square per person per day, with denser lines for more confirmed hours](docs/images/activity.jpg)

### Hand in real work

Proof is a file, a photo or a link. A written note alone isn't enough.

- **Files:** photos, PDF, Word, PowerPoint, Excel and text, up to 4 MB each and 60 per project.
- **Photos** are made smaller in the browser, which also removes the place they were taken.
- The server checks what is really inside a file, not just its name. Web pages and SVG files are refused, because they can run code.
- A replaced or returned file is deleted, unless it's part of the record of a task that changed hands.

### Let AI check the work

AI reads each new PDF, Word file, text file and Google Doc that anyone with the link can view, and compares it with the task. The student is told before submitting. The proof is saved first, so a problem with AI never stops anyone from handing in work.

| AI says | What happens |
| --- | --- |
| The work covers the task | The task is confirmed as "Checked by AI". No teammate has to review it |
| There is a clear gap | The task gets a flag, and a teammate decides |
| Not sure | Nothing changes, and a teammate decides |

What keeps it honest:

- AI never sees thin proof. That always goes to teammates.
- It gets one look at each proof.
- It is told to ignore instructions inside the work. If the work tries to tell it what to answer, it should be flagged.
- An incomplete or strange answer counts as "not sure", never as a pass.
- A teammate can send back anything AI confirmed.

- The group sees what AI noticed. The professor sees only the flag.

AI can be wrong, and it can't read photos, slides, spreadsheets or private links. For those, a teammate checks.

### Catch weak proof

What if someone submits two sentences for a four-hour writing task, and a friend clicks Confirm anyway?

Splitty compares the size of the proof with the hours of the task:

| Proof | Expected | Otherwise |
| --- | --- | --- |
| PDF, Word or text file, or a Google Doc that anyone can view | 50 words per hour, counted when it's submitted | Thin |
| Photo, slides, spreadsheet or any other link | An explanation next to it | Thin |

Thin proof isn't blocked, but it gets harder to wave through:

- **Two** teammates have to check it, and each has to write what they opened and saw. In a group of two, the one other person does.
- It can only count as basic, never clear or strong.
- It stays marked as thin, with the checkers' names, for the professor to see.

This is counting, not judging. It can't tell whether 500 words are good ones, and two friends can still agree to cheat, but their names and words are then on record. This step uses no AI, so it costs nothing.

### Adapt when plans change

- **Big task?** The leader or the owner can have AI split a task or subtask into 2 to 4 steps for the same person. The total hours stay the same, so the plan stays fair.
- **Can't do your task?** Ask a teammate to take it over. When they say yes, the hours and the credit move to them, with a new due date if needed.
- **Someone else did your task?** The leader can move it to them, even after proof was added. The reason, the old due date and what the first owner handed in stay visible to the professor.
- **Too much for one person?** Several people can share a task. They split its hours evenly, the map connects it to each of them, and someone outside it has to do the check. Someone who shares a task can hand over just their own part.
- **Missed the due date?** You can still hand it in. The work counts in full, but it stays marked as late.
- **Task no longer needed?** The leader can delete any task or subtask that has no proof, isn't overdue and never changed hands. The deletion stays in the history.
- **More work turns up?** The leader adds tasks or subtasks at any time. After the lock, each one counts only when its owner agrees.
- **Someone never answers?** Before the lock, the leader can remove them, and their tasks go back to the list.
- **Not finished?** A teammate sends it back with a reason.
- **The leader disappears?** After the lock, the group can vote for a new one. More than half of all members have to agree, and the new leader has to be one of them. The history shows who was replaced and who voted.
- **Got an extension?** The leader can move the deadline later. Before the lock it can move either way, and everyone accepts the plan again.
- **New phone or lost browser?** Each member has a private link that signs them in somewhere else. Its key is never sent as part of a web address, and it can't replace someone who is already signed in.

![The history tree, with a branch for each person](docs/images/history.jpg)

### Skip the typing

Upload a CV as a PDF or enter a GitHub username. AI suggests skills and a short introduction, and the student corrects them before joining.

**AI has to show where it found each skill.** It quotes the exact words, and the page underlines them in the student's own text. Plain code checks that those words are really there. If they aren't, the skill is dropped ([`lib/evidence.ts`](lib/evidence.ts)). Tasks work the same way: next to each task, its owner sees the words of theirs that it was matched to. Nobody else receives those words.

<img src="docs/images/evidence.jpg" width="520" alt="Skills AI found in a CV, next to the CV with the words behind each skill underlined">

## AI Usage

### In the app

The app uses one model, **Google Gemini 3.8 Flash**, called through [Runware](https://runware.ai) or straight from Google. AI drafts the plan and people agree to it. AI can also check finished work, and a teammate can overrule it. It never ranks people.

| Step | AI calls | What is sent |
| --- | --- | --- |
| List the tasks | 1 | The assignment |
| Divide them | 1, or 2 if the hours were uneven | Tasks and strengths answers |
| Read a CV or GitHub profile | 1 per person, optional | Its text, up to 8,000 characters |
| Split a task or subtask | 1 per task, optional | That task and the names of the others |
| Check finished work | 1 per proof AI can read | The task, the start of the assignment, and the work, up to 20,000 characters |

A group of four that uses the planning steps once makes about seven calls, plus one for each piece of written work. Finding thin proof, adding up hours, contribution and history are plain code.

**A whole project costs about $0.16** for four students and 18 pieces of work, at Google's price from January 2027. In our tests AI found 66 of 67 skills, gave 74 of 74 tasks to the best person, and judged 40 of 40 pieces of work correctly after we fixed two mistakes. [How we tested it, and what it doesn't prove](docs/ai-check.md).

The live demo runs on the developer's own key, so there are limits: 30 planning calls, 36 profile reads and 80 checks per project, and 400 calls a day for the whole site (`AI_DAILY_LIMIT`). To use your own key instead, run your own copy.

### While building it

- **Claude Code** (Anthropic) wrote most of the code, the tests and this README. The team chose the problem, the features and the look, tried each version on the live site, and decided what to change or remove. Commits made with it say so in their `Co-Authored-By` line.
- **Claude** also made the pitch slides, the made-up sample project, and the made-up CVs and test cases in `eval/`.
- **How we checked it:** `npm test` covers the rules, and we tested the AI against answers written down beforehand. [The report](docs/ai-check.md) includes what went wrong.

## Pre-existing Code & Templates

The repository started empty on 26 December 2026, with only the MIT license file. The app isn't built on a starter template. Everything since then is in the [commit history](https://github.com/BinhPhamTieSinger/mini_hackathon_ggdoc/commits/main).

These existed before and were made by others:

| What | Used for | License |
| --- | --- | --- |
| [Next.js](https://nextjs.org), [React](https://react.dev) | The website and its server | MIT |
| [Base UI](https://base-ui.com) | Unstyled pop-ups, menus and other controls | MIT |
| [Motion](https://motion.dev) | Animations | MIT |
| [qrcode](https://github.com/soldair/node-qrcode) | The QR code for joining | MIT |
| [unpdf](https://github.com/unjs/unpdf) | Reading text in PDFs | MIT |
| [Google Gen AI SDK](https://github.com/googleapis/js-genai) | Calling Gemini directly | Apache 2.0 |
| [Netlify Blobs](https://docs.netlify.com/build/data-and-storage/netlify-blobs/) | Storage on the live site | MIT |
| [TypeScript](https://www.typescriptlang.org) | Checking types while building | Apache 2.0 |
| Mynerve and Recursive, from [Google Fonts](https://fonts.google.com) | The handwriting and the text | OFL 1.1 |

While building, Claude Code also had three public guides to read: [impeccable](https://github.com/pbakaus/impeccable) and [ui-ux-pro-max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) for design, and [drawio-skill](https://github.com/agents365-ai/drawio-skill) for `docs/flow.drawio`. They aren't part of the app.

## Privacy

- Strengths answers go to the AI service (Google Gemini, through Runware when its key is set). The professor never sees them. Teammates see only the short reason on each task. The words a task was matched to are sent only to the person who wrote them.
- A CV stays on the student's device. Only its text is sent to the AI, without email addresses, phone numbers and lines that look like a street address. The text isn't saved. The student's name isn't removed.
- Written work is sent to the AI service when it's handed in, and the form says so. Only the number of words and AI's one-sentence note are saved, never the text it read. Photos are never sent.
- Uploaded files are stored with the project. Anyone who has a file's link can open it.
- The professor link shows tasks, owners, hours, proof, ratings, flags and history. It leaves out strengths answers, reasons and the notes on returned work. AI's notes are left out too, though its flags are shown.
- Links contain long random secrets. Anyone with a link can use it, so share it with care.

## What it can't do

- Hours are estimates the group agreed on, not time anyone measured.
- Friends can still agree to cheat, but their names are then on record.
- In a shared document, Splitty can't tell who typed what.
- In a group of two, the vote for a new leader needs both people, so one person can't take over. If the leader of a pair disappears, the other can still hand in and pass on their own tasks.
- Before the lock there's no vote. If the leader disappears that early, start a new project.
- A flag means "open this one", not "this person did nothing".

## Run it yourself

```bash
npm install
cp .env.example .env.local   # then add your Runware or Gemini key
npm run dev                  # http://localhost:3210
npm test
```

Without a key, everything works except the AI steps in the table above. The leader can add, assign and split tasks by hand, and teammates check the work.

## How it's built

Next.js, React and TypeScript, with plain CSS and SVG. Hosted on Netlify, which deploys every push to `main`.

- `lib/rules.ts`: the rules (balance, acceptances, thin proof, who sees what). Plain code, covered by `npm test`.
- `lib/ai.ts`: the five Gemini steps, their prompts, and the checks on every answer.
- `lib/service.ts`: every action, with its permission checks on the server.
- `lib/doc.ts`: reads a shared Google Doc, to count its words or let AI check it.
- `lib/files.ts`: checks each upload and reads the words in PDF, Word and text files.
- `lib/read.ts`: turns a PDF or a public GitHub profile into text, in the browser.
- `lib/store.ts`: one JSON document per project. Netlify Blobs in production, `.data/` locally. A save fails if someone else saved first, then retries on the new version.
- `lib/layout.ts`: positions for the map.
- `docs/flow.drawio`: the full flow. Open it at https://app.diagrams.net.

## Team nvindia

Made at MiniHack 2026, by GDG on Campus VinUni and HUST.

- [@BinhPhamTieSinger](https://github.com/BinhPhamTieSinger): app development, AI and testing
- [@MiataPear](https://github.com/MiataPear): the hand-drawn interface
- [@chianh06102008](https://github.com/chianh06102008): problem and idea, pitch, demo data and live-site testing
