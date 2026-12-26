# Splitty

**Split group work fairly, and show who did it.**

Live site: **https://splitty-groups.netlify.app** (choose "Open a sample project" to look around without signing up)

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
  F --> G{A teammate checks it}
  G -- Sent back --> F
  G -- Confirmed --> H[Professor sees<br/>who did what]
```

1. **Create.** The leader adds the deadline and the assignment, by pasting it or from a PDF.
2. **Join.** Teammates scan a QR code. Nobody needs an account.
3. **Divide.** AI lists the tasks and gives each one an owner, using what people are good at and want to learn. Plain code adds up the hours, and asks AI to try again if anyone is more than 20% from the average.
4. **Agree.** The plan locks only when every member has accepted the same version.
5. **Prove.** The owner adds a link and says what they did. Someone else has to confirm it.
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

Green is confirmed, red is overdue, grey is waiting for a check, dashed isn't done, and dotted isn't agreed yet.

![Tasks as towers on a 3D grid, where taller means more hours](docs/images/city.jpg)

### Know who really contributed

Only hours confirmed by a teammate count. The table shows each person's confirmed hours, their proof quality, and how many tasks they checked for others. It is listed in group order and never ranked.

![Activity squares and the contribution table](docs/images/activity.jpg)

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

This is counting, not judging. It can't tell whether 500 words are good ones, and two friends can still agree to cheat, but their names and words are then on record. No AI is used, so it costs nothing.

### Adapt when plans change

- **Big task?** AI can split it into 2 to 4 subtasks for the same person. The total hours stay the same, so the plan stays fair.
- **More work turns up?** The leader adds tasks or subtasks at any time. After the lock, each one counts only when its owner agrees.
- **Someone never answers?** Before the lock, the leader can remove them, and their tasks go back to the list.
- **Not finished?** A teammate sends it back with a reason.

![The history tree, with a branch for each person](docs/images/history.jpg)

### Skip the typing

Upload a CV as a PDF or enter a GitHub username. AI suggests skills and a short introduction, and the student corrects them before joining.

## Where AI is used, and what it costs

AI drafts. People decide. AI never grades, rates or ranks anyone.

| Step | AI calls | What is sent |
| --- | --- | --- |
| List the tasks | 1 | The assignment |
| Divide them | 1, or 2 if the hours were uneven | Tasks and strengths answers |
| Read a CV or GitHub profile | 1 per person, optional | Its text, up to 8,000 characters |
| Split a task | 1 per task, optional | That task and the names of the others |

A group of four that uses everything once makes about seven calls for the whole project. Checking proof, adding up hours, contribution and history are plain code. Each project is limited to 30 planning calls and 36 profile reads, so a shared link can't run up the bill.

## Privacy

- Strengths answers go to the AI service (Google Gemini, through Runware when its key is set). The professor never sees them. Teammates see only the short reason on each task.
- A CV stays on the student's device. Only its text is sent to the AI, without email addresses, phone numbers and lines that look like a street address. The text isn't saved. The student's name isn't removed.
- For a Google Doc, only the number of words is saved, never the text. Private docs can't be opened, and count as an ordinary link.
- The professor link shows tasks, owners, hours, proof, ratings and history. It leaves out strengths answers, reasons and the notes on returned work.
- Links contain long random secrets. Anyone with a link can use it, so share it with care.

## Run it yourself

```bash
npm install
cp .env.example .env.local   # then add your Runware or Gemini key
npm run dev                  # http://localhost:3210
npm test
```

Without a key, everything works except the AI steps in the table above. The leader can add, assign and split tasks by hand.

## How it's built

Next.js, React and TypeScript, with plain CSS and SVG. Hosted on Netlify, which deploys every push to `main`.

- `lib/rules.ts`: the rules (balance, acceptances, thin proof, who sees what). Plain code, covered by `npm test`.
- `lib/ai.ts`: the four Gemini steps, their prompts, and the checks on every answer.
- `lib/service.ts`: every action, with its permission checks on the server.
- `lib/doc.ts`: counts the words in a shared Google Doc.
- `lib/read.ts`: turns a PDF or a public GitHub profile into text, in the browser.
- `lib/store.ts`: one JSON document per project. Netlify Blobs in production, `.data/` locally. A save fails if someone else saved first, then retries on the new version.
- `lib/layout.ts`: positions for the 2D map and the 3D towers.
- `docs/flow.drawio`: the full flow. Open it at https://app.diagrams.net.
