# Splitty

**Split group work fairly, and show who did it.**

Live site: **https://splitty-groups.netlify.app** (choose "Open a sample project" to look around without signing up, and switch between the four members to see what each one can do)

![A project as a map: the project in the middle, one branch per person, and each task coloured by its state](docs/images/map.jpg)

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
4. **Agree.** The plan locks only when every member has accepted the same version.
5. **Prove.** The owner adds a link and says what they did. A teammate confirms it, or AI does when the work is text it can read.
6. **Show.** The professor opens a read-only link. No login needed.

## Core features

### See the whole project

| View | What it shows |
| --- | --- |
| **Map** | Project, people, tasks and subtasks as a mind map in 2D, or as towers in 3D |
| **Timeline** | A Gantt chart with subtasks and today's date |
| **Activity** | One square per person per day, like GitHub contributions, plus a contribution table |
| **History** | A Git-style tree of every proof added, sent back and confirmed |
| **List** | Every task by person, with its proof |

Green is confirmed, yellow was handed in late, red is overdue, grey is waiting for a check, dashed isn't done, and dotted isn't agreed yet.

![Tasks as towers on a 3D grid, where taller means more hours](docs/images/city.jpg)

### Know who really contributed

Only confirmed hours count, whether a teammate or AI checked the work. The table shows each person's confirmed hours, their proof quality, and how many tasks they checked for others. It is listed in group order and never ranked.

![Activity squares and the contribution table](docs/images/activity.jpg)

### Let AI check the work

When the proof is written text, or a Google Doc that anyone with the link can view, anyone in the group can press **Check with AI**. AI compares the work with the task and does one of three things:

| AI says | What happens |
| --- | --- |
| The work covers the task | The task is confirmed as "Checked by AI". No teammate has to review it |
| Something is missing | It goes back to the owner with a list of what to fix |
| Not sure | Nothing changes, and a teammate decides |

What keeps it honest:

- AI never sees thin proof. That always goes to teammates.
- It gets one look at each proof, so nobody can keep asking until it says yes.
- It is told to ignore instructions inside the work. If the work tries to tell it what to answer, the result should be "not sure".
- An incomplete or strange answer counts as "not sure", never as a pass.
- A teammate can send back anything AI confirmed.

AI can be wrong, and it can't open images, designs or private files. For those, a teammate checks.

### Catch weak proof

What if someone submits two sentences for a four-hour writing task, and a friend clicks Confirm anyway?

Splitty compares the size of the proof with the hours of the task:

| Proof | Expected | Otherwise |
| --- | --- | --- |
| Written note | 15 words per hour | Thin |
| Google Doc that anyone with the link can view | 50 words per hour, counted when it's submitted | Thin |
| Any other link | An explanation next to it | Thin |

Thin proof isn't blocked, but it gets harder to wave through:

- The owner is warned before submitting.
- **Two** teammates have to check it, and each has to write what they opened and saw. In a group of two, the one other person does.
- It can only count as basic, never clear or strong.
- It stays marked as thin, with the checkers' names, for the professor to see.

This is counting, not judging. It can't tell whether 500 words are good ones, and two friends can still agree to cheat, but their names and words are then on record. This step uses no AI, so it costs nothing.

### Adapt when plans change

- **Big task?** The leader or the owner can have AI split a task or subtask into 2 to 4 steps for the same person. The total hours stay the same, so the plan stays fair.
- **Can't do your task?** Ask a teammate to take it over. When they say yes, the hours and the credit move to them, with a new due date if needed.
- **Too much for one person?** Several people can share a task. They split its hours evenly, and someone outside it has to do the check.
- **Missed the due date?** You can still hand it in. The work counts in full, but it stays yellow and is marked as late.
- **Task no longer needed?** The leader can delete any task or subtask that has no proof yet. The deletion stays in the history. Work that was handed in can't be deleted.
- **More work turns up?** The leader adds tasks or subtasks at any time. After the lock, each one counts only when its owner agrees.
- **Someone never answers?** Before the lock, the leader can remove them, and their tasks go back to the list.
- **Not finished?** A teammate sends it back with a reason.

![The history tree, with a branch for each person](docs/images/history.jpg)

### Skip the typing

Upload a CV as a PDF or enter a GitHub username. AI suggests skills and a short introduction, and the student corrects them before joining.

## Where AI is used, and what it costs

AI drafts the plan and people agree to it. AI can also check finished work, and a teammate can overrule it. It never ranks people.

| Step | AI calls | What is sent |
| --- | --- | --- |
| List the tasks | 1 | The assignment |
| Divide them | 1, or 2 if the hours were uneven | Tasks and strengths answers |
| Read a CV or GitHub profile | 1 per person, optional | Its text, up to 8,000 characters |
| Split a task or subtask | 1 per task, optional | That task and the names of the others |
| Check finished work | 1 per proof, optional | The task, the start of the assignment, and the work, up to 12,000 characters |

A group of four that uses the planning steps once makes about seven calls, plus one for each piece of work it asks AI to check. Finding thin proof, adding up hours, contribution and history are plain code.

The live demo runs on the developer's own key, so there are limits: 30 planning calls, 36 profile reads and 20 checks per project, and 400 calls a day for the whole site (`AI_DAILY_LIMIT`). To use your own key instead, run your own copy.

## Privacy

- Strengths answers go to the AI service (Google Gemini, through Runware when its key is set). The professor never sees them. Teammates see only the short reason on each task.
- A CV stays on the student's device. Only its text is sent to the AI, without email addresses, phone numbers and lines that look like a street address. The text isn't saved. The student's name isn't removed.
- Work is sent to the AI service only when someone presses "Check with AI". For a Google Doc, only the number of words and AI's one-sentence summary are saved, never the text. Private docs can't be opened, and count as an ordinary link.
- The professor link shows tasks, owners, hours, proof, ratings, AI's summaries and history. It leaves out strengths answers, reasons and the notes on returned work.
- Links contain long random secrets. Anyone with a link can use it, so share it with care.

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
- `lib/read.ts`: turns a PDF or a public GitHub profile into text, in the browser.
- `lib/store.ts`: one JSON document per project. Netlify Blobs in production, `.data/` locally. A save fails if someone else saved first, then retries on the new version.
- `lib/layout.ts`: positions for the 2D map and the 3D towers.
- `docs/flow.drawio`: the full flow. Open it at https://app.diagrams.net.
