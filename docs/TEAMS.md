# Teams (recruitment)

This file is for the board: the teams applicants can choose on `/join`, what the site tells them about each team, the board's original notes, and how preferences and questions work.

## Where it lives

| What | File |
|---|---|
| Team names (1st-choice `DEPARTMENTS`, 2nd/3rd-choice `TEAMS`) | `src/lib/submissions.ts` |
| The same list in the CMS (Applications filter & preference badges) | `fable-cms/src/lib/applications.ts` |
| Descriptions, `toolsHint`, `questions`, `prefQuestionIndex`, and `everyone` | `content/teams.json` |
| Helpers reading `content/teams.json` (`questionsFor`, `backupQuestionFor`, `toolsHintFor`) | `src/lib/team-questions.ts` |
| The board's full wording and notes | this file |

The names must be identical across `teams.json`, `submissions.ts`, and `fable-cms/src/lib/applications.ts`, in the same order. A unit test (`tests/content.test.ts`) fails if `teams.json` and `TEAMS` drift apart. Renaming a team means updating all three, plus `content.ts`, `people-stage.tsx`, `people-backdrops.tsx`, and member rows in the CMS if board members carry that team as their role.

## How applicants see it

- **When recruitment is open:**
  - **1st preference (compulsory):** button pills for the 6 core departments (`"Not sure yet"` is **not** available as a 1st preference). Picking one slides in its description, requirements, tailored tools prompt, and **3 department-specific questions**.
  - **2nd preference (compulsory):** dropdown of the remaining teams + `"Not sure yet"`. Shows a tailored tools prompt + **1 fit question** for that team.
  - **3rd preference (optional):** dropdown of the remaining teams + `"Not sure yet"` (or None). If picked, shows a tailored tools prompt + **1 fit question** for that team.
  - **Optional links (Part 01):** four separate optional URL fields — Resume link, GitHub, LinkedIn, and Portfolio / website.
  - **Other club experience (Part 03):** required Yes/No toggle; choosing `Yes` reveals and requires club name(s), role, projects/events participated in, and learnings.

To change any text, edit `content/teams.json`, then commit. The site rebuilds on push, so this is a code change, not a CMS publish.

## The teams

### Web Development
**On the site:** builds and runs the club's websites and apps.

**Board's notes (original):**
- Should be able to build and manage deployed websites/applications for the club.
- Should be able to plan and realize applications from the club's ideas.
- Maintain the club's GitHub repositories.
- No coding NECESSARY, but should be knowledgeable about tech stacks and the connections between them.
- Design software like Figma, or just being good at UI design, would be nice (artwork for the sites/apps).

### Agentic AI
**On the site:** builds AI systems that act on their own, and the automation around them.

**Board's direction (Haise-727):** uses AI well, with good previous work. Needs to build automated AI systems, plus reliability checks and workflows.

### Cloud DevOps & Security (formerly Projects / Technical)
**On the site:** runs the club's cloud infrastructure, CI/CD pipelines, deployments, and security.

Renamed from **Projects** (and earlier **Technical**) in December 2026. The site maps any member whose role still says `"Technical"` or `"Projects"` to `"Cloud DevOps & Security"` (`src/lib/content.ts`, `toMember`) until CMS rows are updated.

### Operations
**On the site:** plans and runs events, schedules and the logistics behind them.

### Finance
**On the site:** sponsors, budgets and the money side of events.

### Creative & Communications
**On the site:** design, posters, videos and the club's look online.

## Application questions

Updated December 2026:

1. **1st preference (`team`):** `tools` (department-tailored examples) + **3** department-specific questions + **1** shared `everyone` question.
2. **2nd preference (`team_2`, compulsory):** `team_2_tools` + **1** department fit question (`prefQuestionIndex` in `content/teams.json`).
3. **3rd preference (`team_3`, optional):** `team_3_tools` + **1** department fit question (`prefQuestionIndex` in `content/teams.json`).
4. **General & other clubs:** `why` (why they want to join) + required `other_club` Yes/No (plus club(s), role, projects/events, and learnings when `Yes`).
5. **Short task:** `content/club.json` → `recruitment.taskPrompt`.

**Changing a question:** edit `content/teams.json` and push. Each saved application stores the question wording alongside the answer (`answers`, `team_2_answer`, `team_3_answer`), so editing is safe mid-intake. Answers must be 15–1,200 characters.

**Where the board reads them:** the CMS Applications screen (filterable by team and preference rank: any / 1st / 2nd / 3rd), the new-application email, and the CSV export.

## Recruitment timeline (2026-27 intake)
Set in `content/club.json` → `recruitment.timeline`; `/join` shows it as "Key dates".

| When | What |
|---|---|
| 1–4 Dec | Applications |
| 5–6 Dec | Online interviews |
| 7 Dec | Results announced |
| 10 Dec | First event (may move later if the schedule is too tight) |
