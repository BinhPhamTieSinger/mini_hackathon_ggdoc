# Splitty

Fair group projects. Paste the assignment, say what you're good at, and get a plan with equal hours that everyone agrees to and the professor can see.

## Run it

```bash
npm install
cp .env.example .env.local   # then add your Runware or Gemini key
npm run dev                  # http://localhost:3210
```

Without a key, everything still works except listing tasks, dividing them and reading a CV or GitHub profile. The leader can add and assign tasks by hand.

## How it works

- `lib/rules.ts`: the rules (20% balance, acceptances, proof, who sees what). Plain code, covered by `npm test`.
- `lib/ai.ts`: the three Gemini steps (list tasks, divide them, read a profile), their prompts, and the checks on every answer.
- `lib/read.ts`: turns a PDF or a public GitHub profile into text, in the browser.
- `lib/layout.ts`: positions for the 2D map and the 3D towers. The views are plain SVG, in `components/TaskMap.tsx`, `City.tsx`, `Timeline.tsx` and `History.tsx`.
- `lib/store.ts`: one JSON document per project. Netlify Blobs in production, `.data/` locally. A save fails if someone else saved first, then retries on the new version.
- `docs/flow.drawio`: the full flow. Open it at https://app.diagrams.net.

## Changing a locked plan

Once everyone accepts, agreed tasks can't be edited or deleted. The leader can still add tasks and subtasks, and each one counts only after its owner agrees.

A teammate, never the owner, confirms a task and rates its proof as basic, clear or strong. Strong needs both a link and an explanation. AI never rates anyone.

## Privacy

- Strengths answers go to the AI service (Google Gemini, through Runware when its key is set) and to nobody else. Teammates see only the short reason on each task.
- A CV stays on the student's device. Only its text is sent to the AI, without email addresses or phone numbers, and it isn't saved.
- The professor link shows tasks, owners, hours, proof, ratings and history. It leaves out strengths answers, reasons and the notes on returned work.
- Links contain long random secrets. Anyone with a link can use it, so share it with care.
