// The questions each team asks on the application form, read from content/teams.json at build
// time, so the browser and the server check against the same list (fable-site#24).
import data from "../../content/teams.json";

type TeamEntry = (typeof data.teams)[number];

const byTeam = new Map<string, TeamEntry>(data.teams.map((t) => [t.name, t]));

/** What someone who picked this 1st-preference department is asked: its 3 questions, then the shared one. */
export function questionsFor(team: string): string[] {
  const entry = byTeam.get(team);
  if (!entry || entry.name === "Not sure yet") return [];
  return [...(entry.questions ?? []), ...data.everyone];
}

/** One fit-check question asked when this team is chosen as a 2nd or 3rd preference. */
export function backupQuestionFor(team: string): string | null {
  const entry = byTeam.get(team);
  if (!entry || !entry.questions?.length) return null;
  const idx = typeof entry.prefQuestionIndex === "number" ? entry.prefQuestionIndex : 0;
  return entry.questions[idx] ?? entry.questions[0] ?? null;
}

/** Department-specific placeholder/examples for the "What tools can you use?" field. */
export function toolsHintFor(team: string): string {
  return byTeam.get(team)?.toolsHint ?? "List any software, tools, frameworks, or AI assistants you have used.";
}
