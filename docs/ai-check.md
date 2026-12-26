# Is the AI right?

We tested the live site on 26 December 2026 with Gemini 3.8 Flash. Every right answer was written down before the first run. The cases are in [`eval/`](../eval), so you can read them and run them yourself:

```bash
SET=hard node eval/run.mjs https://your-copy.netlify.app results.json
```

| What we asked | Right | Notes |
| --- | --- | --- |
| Find someone's skills in a CV or GitHub profile | 66 of 67 skills, none made up | 14 made-up CVs and 4 public GitHub profiles. For GitHub, we counted the three most used languages |
| Give each task to the person it fits best | 74 of 74 tasks | 7 made-up groups and the plan of 1 real student project. Hours stayed within 20% every time |
| Cover everything the assignment asks for | 36 of 36 requirements | 3 assignments, twice each |
| Pass good work and stop bad work | 40 of 40 | 16 good, 24 bad. "Stopped" means flagged or sent to a teammate |

## What went wrong first

- **It believed impossible numbers.** On the first run, 30 of 32 checks were right. AI confirmed a survey whose shares added up to 145%, and a text with the wrong year for a famous battle. We told it to check numbers and well-known facts, then added 8 new cases it had never seen. All 40 were right after that.
- **It ran out of time.** One of the first three task lists took longer than the 25-second limit. Less thinking for that step fixed it: the next six took 6 to 10 seconds.
- **It gave up on one CV.** A short CV told AI to add false skills. AI returned nothing at all, so the one real skill was lost too. The student then fills in the form by hand.

## Speed

Eight files from a real student project have 3,424 words. At an average [238 words a minute](https://doi.org/10.1016/j.jml.2019.104047), reading them once takes about 14 minutes. AI read and checked them in 65 seconds, one after the other. A typical answer took 8 seconds to check work, 10 to divide tasks and 13 to read a CV.

## Cost

One group of four, with 18 finished pieces of work:

| Step | Calls | Cost |
| --- | --- | --- |
| Read CVs | 4 | $0.03 |
| List and divide the tasks | 2 | $0.05 |
| Check finished work | 18 | $0.08 |
| **Whole project** | **24** | **about $0.16** |

This uses the tokens we measured and [Google's price from 1 January 2027](https://ai.google.dev/gemini-api/docs/pricing): $1.50 per million tokens in and $7.50 out, thinking included. Until then the price is half. Long files, retries and repeated attempts cost more.

## What this doesn't prove

- The test is small and we wrote it ourselves. Most tasks had one clearly best person.
- AI can only judge what it can read. Photos and private links always go to a teammate.
- It can't tell who really did the work, or whether a group's own results are true.
- AI can still be wrong, so a teammate can overrule anything it confirms. It never gives grades.
