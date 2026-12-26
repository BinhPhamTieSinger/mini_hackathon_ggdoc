# Is the AI right?

We tested the live site on 26 December 2026 with Gemini 3.8 Flash. Every right answer was written down before the first run. The cases are in [`eval/`](../eval), so you can read them and run them yourself:

```bash
SET=hard node eval/run.mjs https://your-copy.netlify.app results.json
```

| What we asked | Right | Notes |
| --- | --- | --- |
| Find someone's skills in a CV or GitHub profile | 66 of 67 skills, none made up | 14 made-up CVs and 4 public GitHub profiles. For GitHub, we counted the three most used languages |
| Give each task to the person it fits best | 74 of 74 tasks | 7 made-up groups and the plan of 1 real student project. Hours stayed within 20% every time |
| Go from four CVs to a finished plan in one go | 20 of 22 tasks | 2 made-up groups. AI read the CVs, listed the tasks and divided them, and the hours stayed fair |
| Cover everything the assignment asks for | 47 of 47 requirements | 3 assignments, twice each, and the 2 groups above |
| Pass good work and stop bad work | 40 of 40 | 16 good, 24 bad. "Stopped" means flagged or sent to a teammate |

## How you can see that it's right

**Skills.** AI has to quote the exact words behind every skill. The page underlines them in the student's own text, and plain code checks that they are really there. If they aren't, the skill is dropped.

![A CV with the words behind each skill underlined](images/evidence.jpg)

**Tasks.** AI also quotes the owner's words behind each task, and code checks those too. In the dividing test, all 74 tasks came with real words from the right person. This is one line for each person from a real run, with made-up CVs:

| In the CV | Skill | Task |
| --- | --- | --- |
| Ran a 120-person survey | Survey research | Design and Distribute Campus Confusion Survey |
| Edited 6 short films | Video editing | Edit Video Tour Footage |
| Built a second-hand book shop site with React | React | Develop Website Structure and Setup |
| Translated 30 news articles | Translation | Translate Campus Guide to Vietnamese |

The assignment decides what has to be done. Skills only decide where one task ends and the next begins, and who gets it.

A quote proves that the words are in the text. It doesn't prove that the CV is true, or that AI understood the words correctly, so the student can turn off any skill.

## What went wrong first

- **It believed impossible numbers.** On the first run, 30 of 32 checks were right. AI confirmed a survey whose shares added up to 145%, and a text with the wrong year for a famous battle. We told it to check numbers and well-known facts, then added 8 new cases it had never seen. All 40 were right after that.
- **It ran out of time.** One of the first three task lists took longer than the 25-second limit. Less thinking for that step fixed it: the next six took 6 to 10 seconds.
- **It made the hours uneven.** When AI first started using skills to shape the tasks, one of two groups got an unfair plan: one person had 10.5 hours when the average was about 8. We told it to keep the hours that suit each member about equal. Both groups were fair after that.
- **Two tasks went to someone else than we expected.** The student who made posters got "Design Website Assets and Layout", where we expected the web developer. The chemistry student got one hour of booklet work, which kept the hours fair. We count both as wrong.
- **Our own scoring was wrong once.** It marked "Integrate guide content, charts, and video into website" as wrong because the web developer isn't the video person. A task that names two parts now counts as right when its owner fits one of them. We changed this after seeing the first run, then ran it again.
- **It gave up on one CV.** A short CV told AI to add false skills. AI returned nothing at all, so the one real skill was lost too. The student then fills in the form by hand.

## Speed

Eight files from a real student project have 3,424 words. At an average [238 words a minute](https://doi.org/10.1016/j.jml.2019.104047), reading them once takes about 14 minutes. AI read and checked them in 65 seconds, one after the other. A typical answer took 8 seconds to check work, 5 to divide tasks and 14 to read a CV.

## Cost

One group of four, with 18 finished pieces of work:

| Step | Calls | Cost |
| --- | --- | --- |
| Read CVs | 4 | $0.03 |
| List and divide the tasks | 2 | $0.05 |
| Check finished work | 18 | $0.08 |
| **Whole project** | **24** | **about $0.16** |

This uses the tokens we measured and [Google's price from 1 January 2027](https://ai.google.dev/gemini-api/docs/pricing): $1.50 per million tokens in and $7.50 out, thinking included. Until then the price is half. After AI started quoting its evidence, we measured again: reading, listing and dividing cost less than $0.01 a call on average, so the total stays within this. Long files, retries and repeated attempts cost more.

## What this doesn't prove

- The test is small and we wrote it ourselves. Most tasks had one clearly best person.
- AI can only judge what it can read. Photos and private links always go to a teammate.
- It can't tell who really did the work, or whether a group's own results are true.
- AI can still be wrong, so a teammate can overrule anything it confirms. It never gives grades.
