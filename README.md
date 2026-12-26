# Splitty

Fair group projects. Paste the assignment, say what you're good at, and get a plan with equal hours that everyone agrees to and the professor can see.

## Run it

```bash
npm install
cp .env.example .env.local   # then add your Runware or Gemini key
npm run dev                  # http://localhost:3210
```

Without a key, everything still works except the two AI buttons: the leader can add and assign tasks by hand.

## How it works

- `lib/rules.ts`: the rules (20% balance, acceptances, proof, who sees what). Plain code, covered by `npm test`.
- `lib/ai.ts`: the two Gemini steps, their prompts, and the checks on every answer.
- `lib/store.ts`: one JSON document per project. Netlify Blobs in production, `.data/` locally. A save fails if someone else saved first, then retries on the new version.
- `docs/flow.drawio`: the full flow. Open it at https://app.diagrams.net.

## Privacy

- Strengths answers go to the AI service (Google Gemini, through Runware when its key is set) and to nobody else. Teammates see only the short reason on each task.
- The professor link shows tasks, owners, hours, proof and dates. It leaves out strengths answers and reasons.
- Links contain long random secrets. Anyone with a link can use it, so share it with care.
