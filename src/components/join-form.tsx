"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Check, Copy, Mail } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Hud } from "@/components/hud";
import type { Team } from "@/lib/content";
import { ANSWER_MAX, ApplicationInput, DEPARTMENTS, TEAMS, YEARS, fieldErrors } from "@/lib/submissions";
import { backupQuestionFor, questionsFor, toolsHintFor } from "@/lib/team-questions";
import { cn } from "@/lib/utils";

type Errors = Record<string, string>;

type DraftState = {
  name: string;
  reg_no: string;
  email: string;
  phone: string;
  department: string;
  year: string;
  resume_url: string;
  github_url: string;
  linkedin_url: string;
  portfolio_url: string;
  team: string;
  tools: string;
  teamAnswers: Record<string, string>;
  team_2: string;
  team_2_tools: string;
  team_2_a: string;
  team_3: string;
  team_3_tools: string;
  team_3_a: string;
  why: string;
  other_club: "" | "yes" | "no";
  other_club_name: string;
  other_club_role: string;
  other_club_work: string;
  other_club_learnings: string;
  task: string;
};

const EMPTY_DRAFT: DraftState = {
  name: "",
  reg_no: "",
  email: "",
  phone: "",
  department: "",
  year: "",
  resume_url: "",
  github_url: "",
  linkedin_url: "",
  portfolio_url: "",
  team: "",
  tools: "",
  teamAnswers: {},
  team_2: "",
  team_2_tools: "",
  team_2_a: "",
  team_3: "",
  team_3_tools: "",
  team_3_a: "",
  why: "",
  other_club: "",
  other_club_name: "",
  other_club_role: "",
  other_club_work: "",
  other_club_learnings: "",
  task: "",
};

// External localStorage-backed store so SSR hydration stays clean and draft state syncs automatically.
const draftListeners = new Set<() => void>();
const draftCache = new Map<string, { raw: string | null; value: DraftState }>();

function readDraft(key: string): DraftState {
  if (typeof window === "undefined") return EMPTY_DRAFT;
  try {
    const raw = window.localStorage.getItem(key);
    const cached = draftCache.get(key);
    if (cached && cached.raw === raw) return cached.value;
    if (!raw) {
      draftCache.set(key, { raw: null, value: EMPTY_DRAFT });
      return EMPTY_DRAFT;
    }
    const parsed = JSON.parse(raw) as Partial<DraftState>;
    const value: DraftState = {
      ...EMPTY_DRAFT,
      ...parsed,
      teamAnswers: parsed.teamAnswers && typeof parsed.teamAnswers === "object" ? parsed.teamAnswers : {},
      other_club: parsed.other_club === "yes" || parsed.other_club === "no" ? parsed.other_club : "",
    };
    draftCache.set(key, { raw, value });
    return value;
  } catch {
    return EMPTY_DRAFT;
  }
}

function writeDraft(key: string, next: DraftState) {
  if (typeof window === "undefined") return;
  try {
    const raw = JSON.stringify(next);
    window.localStorage.setItem(key, raw);
    draftCache.set(key, { raw, value: next });
  } catch {
    /* ignore quota/private-mode storage errors */
  }
  for (const fn of draftListeners) fn();
}

function removeDraft(key: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
  draftCache.set(key, { raw: null, value: EMPTY_DRAFT });
  for (const fn of draftListeners) fn();
}

function subscribeDraft(cb: () => void) {
  draftListeners.add(cb);
  const onStorage = () => cb();
  window.addEventListener("storage", onStorage);
  return () => {
    draftListeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

function hasAnyDraft(d: DraftState): boolean {
  if (Object.values(d.teamAnswers).some((v) => v.length > 0)) return true;
  return Object.entries(d).some(([k, v]) => k !== "teamAnswers" && typeof v === "string" && v.length > 0);
}

function Err({ errors, k }: { errors: Errors; k: string }) {
  return errors[k] ? (
    <p id={`e-${k}`} className="mt-1.5 text-sm text-destructive">
      {errors[k]}
    </p>
  ) : null;
}

/** What the picked team does and looks for, under the team buttons. */
export function TeamDetail({ team, id, plain }: { team: Team; id?: string; plain?: boolean }) {
  return (
    <div id={id} className={plain ? undefined : "border-l-2 border-clay bg-paper-raised p-5"}>
      {!plain && <p className="font-display text-2xl leading-tight">{team.name}</p>}
      <p className={cn("mt-2 max-w-[62ch] font-serif leading-relaxed text-ink-soft", plain ? "text-base" : "text-lg")}>{team.about}</p>
      {team.lookingFor.length > 0 && (
        <div className="mt-4">
          <Hud className="text-ink-faint">What we look for</Hud>
          <ul className="mt-2 grid gap-1.5 text-sm">
            {team.lookingFor.map((x) => (
              <li key={x} className="flex gap-2.5">
                <span aria-hidden className="mt-[0.45rem] size-1.5 shrink-0 bg-clay-deep" />
                {x}
              </li>
            ))}
          </ul>
        </div>
      )}
      {team.niceToHave.length > 0 && (
        <div className="mt-4">
          <Hud className="text-ink-faint">Nice to have</Hud>
          <ul className="mt-2 grid gap-1.5 text-sm text-ink-soft">
            {team.niceToHave.map((x) => (
              <li key={x} className="flex gap-2.5">
                <span aria-hidden className="mt-[0.45rem] size-1.5 shrink-0 border border-ink/50" />
                {x}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** One numbered part of the form. */
function Part({ n, title, children }: { n: string; title: string; children: ReactNode }) {
  return (
    <fieldset className="grid gap-6 border-t border-ink pt-6">
      <legend className="float-left flex w-full items-baseline gap-3">
        <span className="hud text-clay-deep">{n}</span>
        <span className="font-display text-2xl leading-none">{title}</span>
      </legend>
      {children}
    </fieldset>
  );
}

function toolsQuestionFor(team: string): string {
  return team === "Not sure yet" ? "What tools, software, or languages can you use?" : `What tools can you use for ${team}?`;
}

function PrefFollowUp({
  rankLabel,
  team,
  toolsName,
  toolsValue,
  onToolsChange,
  answerName,
  answerValue,
  onAnswerChange,
  question,
  errors,
  area,
  field,
}: {
  rankLabel: string;
  team: string;
  toolsName: string;
  toolsValue: string;
  onToolsChange: (v: string) => void;
  answerName: string;
  answerValue: string;
  onAnswerChange: (v: string) => void;
  question: string | null;
  errors: Errors;
  area: string;
  field: (k: string) => { "aria-invalid"?: true; "aria-describedby"?: string };
}) {
  const isNotSure = team === "Not sure yet";
  return (
    <div className="grid gap-6 border-l-2 border-ink/25 pl-5">
      <label className="block">
        <span className="flex items-baseline justify-between gap-3">
          <span className="hud text-clay-deep">{isNotSure ? `${rankLabel} · tools` : `${rankLabel} · ${team} · tools`}</span>
          <span className="hud text-ink-faint tabular-nums">{toolsValue.length} / 600</span>
        </span>
        <span className="mt-1.5 block max-w-[62ch] font-serif text-lg leading-snug">{toolsQuestionFor(team)}</span>
        <span className="mt-1 block max-w-[62ch] text-sm text-ink-faint">{toolsHintFor(team)}</span>
        <textarea
          name={toolsName}
          rows={2}
          maxLength={600}
          value={toolsValue}
          onChange={(e) => onToolsChange(e.currentTarget.value)}
          className={area}
          {...field(toolsName)}
        />
        <Err errors={errors} k={toolsName} />
      </label>

      {question && (
        <label className="block">
          <span className="flex items-baseline justify-between gap-3">
            <span className="hud text-clay-deep">{isNotSure ? `${rankLabel} · fit question` : `${rankLabel} · ${team} · fit question`}</span>
            <span className="hud text-ink-faint tabular-nums">{answerValue.length} / {ANSWER_MAX}</span>
          </span>
          <span className="mt-1.5 block max-w-[62ch] font-serif text-lg leading-snug">{question}</span>
          <textarea
            name={answerName}
            rows={3}
            maxLength={ANSWER_MAX}
            value={answerValue}
            onChange={(e) => onAnswerChange(e.currentTarget.value)}
            className={area}
            {...field(answerName)}
          />
          <Err errors={errors} k={answerName} />
        </label>
      )}
    </div>
  );
}

/**
 * The application form. It checks the answers with the same rules the server
 * uses (src/lib/submissions.ts), so the two can never disagree, then posts to
 * /api/applications. If saving fails, the answers can still be emailed.
 */
export function JoinForm({
  contactEmail,
  taskPrompt,
  teams,
  intake = "current",
  nextSteps,
}: {
  contactEmail: string;
  taskPrompt: string;
  taskIsPlaceholder?: boolean;
  teams: Team[];
  intake?: string;
  /** e.g. "online interviews 5–6 Dec, results 7 Dec", from the recruitment timeline */
  nextSteps?: string;
}) {
  const draftKey = `fable-join-draft-${intake}`;
  const draft = useSyncExternalStore(subscribeDraft, () => readDraft(draftKey), () => EMPTY_DRAFT);
  const form = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [done, setDone] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [website, setWebsite] = useState("");
  const status = useRef<HTMLDivElement>(null);

  const setField = <K extends keyof DraftState>(key: K, val: DraftState[K]) => {
    writeDraft(draftKey, { ...draft, [key]: val });
  };

  const picked = teams.find((t) => t.name === draft.team);
  const questions = draft.team ? questionsFor(draft.team) : [];
  const ownCount = picked?.questions.length ?? 0;
  const team2Question = draft.team_2 ? backupQuestionFor(draft.team_2) : null;
  const team3Question = draft.team_3 ? backupQuestionFor(draft.team_3) : null;

  const team2Options = TEAMS.filter((t) => t !== draft.team);
  const team3Options = TEAMS.filter((t) => t !== draft.team && t !== draft.team_2);

  // The confirmation is much shorter than the form it replaces: bring it into view, or people are left looking at the footer.
  useEffect(() => {
    if (!done || !status.current) return;
    status.current.scrollIntoView({ behavior: "smooth", block: "center" });
    status.current.focus({ preventScroll: true });
  }, [done]);

  const focusFirstError = () =>
    requestAnimationFrame(() => form.current?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus());

  const handleFirstTeamChange = (nextTeam: string) => {
    const next: DraftState = { ...draft, team: nextTeam };
    if (next.team_2 === nextTeam) {
      next.team_2 = "";
      next.team_2_tools = "";
      next.team_2_a = "";
    }
    if (next.team_3 === nextTeam) {
      next.team_3 = "";
      next.team_3_tools = "";
      next.team_3_a = "";
    }
    writeDraft(draftKey, next);
  };

  const handleSecondTeamChange = (nextTeam2: string) => {
    const next: DraftState = { ...draft, team_2: nextTeam2 };
    if (next.team_3 === nextTeam2) {
      next.team_3 = "";
      next.team_3_tools = "";
      next.team_3_a = "";
    }
    writeDraft(draftKey, next);
  };

  async function onSubmit(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const f = new FormData(ev.currentTarget);
    const trimmed = (s: string) => s.trim();
    const qList = questionsFor(draft.team);
    const payload = {
      name: trimmed(draft.name),
      reg_no: trimmed(draft.reg_no),
      email: trimmed(draft.email),
      phone: trimmed(draft.phone),
      department: trimmed(draft.department),
      year: draft.year,
      resume_url: trimmed(draft.resume_url),
      github_url: trimmed(draft.github_url),
      linkedin_url: trimmed(draft.linkedin_url),
      portfolio_url: trimmed(draft.portfolio_url),
      team: draft.team,
      tools: trimmed(draft.tools),
      answers: qList.map((q) => trimmed(draft.teamAnswers[q] ?? "")),
      team_2: draft.team_2,
      team_2_tools: trimmed(draft.team_2_tools),
      team_2_a: trimmed(draft.team_2_a),
      team_3: draft.team_3,
      team_3_tools: trimmed(draft.team_3_tools),
      team_3_a: trimmed(draft.team_3_a),
      why: trimmed(draft.why),
      other_club: draft.other_club === "yes" ? true : draft.other_club === "no" ? false : undefined,
      other_club_name: trimmed(draft.other_club_name),
      other_club_role: trimmed(draft.other_club_role),
      other_club_work: trimmed(draft.other_club_work),
      other_club_learnings: trimmed(draft.other_club_learnings),
      task: trimmed(draft.task),
      consent: f.get("consent") === "on",
      website: website.trim(),
    };
    const check = ApplicationInput.safeParse(payload);
    if (!check.success) {
      setErrors(fieldErrors(check.error));
      focusFirstError();
      return;
    }
    setErrors({});
    const valid = check.data;
    const summary = [
      `Name: ${valid.name}`,
      `Registration number: ${valid.reg_no}`,
      `VIT email: ${valid.email}`,
      `Phone / WhatsApp: ${valid.phone}`,
      `Department: ${valid.department}`,
      `Year: ${valid.year}`,
      valid.resume_url ? `Resume: ${valid.resume_url}` : null,
      valid.github_url ? `GitHub: ${valid.github_url}` : null,
      valid.linkedin_url ? `LinkedIn: ${valid.linkedin_url}` : null,
      valid.portfolio_url ? `Portfolio: ${valid.portfolio_url}` : null,
      `1st preference: ${valid.team}`,
      `2nd preference: ${valid.team_2}`,
      valid.team_3 ? `3rd preference: ${valid.team_3}` : null,
      "",
      `Tools (${valid.team}):\n${valid.tools}`,
      "",
      ...qList.flatMap((q, i) => [`${q}\n${valid.answers[i]}`, ""]),
      `Tools (${valid.team_2 === "Not sure yet" ? "2nd preference" : valid.team_2}):\n${valid.team_2_tools}`,
      team2Question ? `${team2Question}\n${valid.team_2_a}` : null,
      "",
      valid.team_3 ? `Tools (${valid.team_3 === "Not sure yet" ? "3rd preference" : valid.team_3}):\n${valid.team_3_tools}` : null,
      valid.team_3 && team3Question ? `${team3Question}\n${valid.team_3_a}` : null,
      "",
      `Why I want to join:\n${valid.why}`,
      "",
      valid.other_club
        ? [
            `Other clubs: Yes`,
            `Club(s): ${valid.other_club_name}`,
            `Role: ${valid.other_club_role}`,
            `Projects / events:\n${valid.other_club_work}`,
            `What I learnt:\n${valid.other_club_learnings}`,
          ].join("\n")
        : "Other clubs: No",
      "",
      `Short task: ${taskPrompt}\n${valid.task}`,
    ]
      .filter((x) => x !== null)
      .join("\n")
      .replace(/\n{3,}/g, "\n\n");

    setProblem(null);
    setSending(true);
    let ok = false;
    try {
      const res = await fetch("/api/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { ok: boolean; message?: string; errors?: Errors };
      ok = data.ok;
      if (!ok && data.errors && Object.keys(data.errors).length) {
        // the server found something the browser did not: show it on the fields, keep the form
        setSending(false);
        setErrors(data.errors);
        setProblem(data.message ?? null);
        focusFirstError();
        return;
      }
      if (!ok) setProblem(data.message ?? "We could not save your application.");
    } catch {
      setProblem("We could not reach the server.");
    }
    setSending(false);
    setSent(ok);
    if (ok) removeDraft(draftKey);
    setDone(summary); // kept so people can still email it if saving failed
  }

  if (done) {
    const mail = `mailto:${contactEmail}?subject=${encodeURIComponent("Application: The Fable Club")}&body=${encodeURIComponent(done)}`;
    return (
      <div ref={status} role="status" tabIndex={-1} className="scroll-mt-24 border border-ink bg-paper-raised p-6 outline-none md:p-10">
        <span className="grid size-12 place-items-center bg-clay text-ink">
          <Check className="size-6" aria-hidden />
        </span>
        <h2 className="mt-5 font-display text-4xl leading-tight">{sent ? "Your application is in." : "Your application is ready."}</h2>
        <p className="mt-3 max-w-[52ch] font-serif text-lg text-ink-soft">
          {sent
            ? `The core board reads every application and will email you${nextSteps ? ` (${nextSteps})` : ""}. The next step after that is a short chat.`
            : `${problem ?? "We could not save it."} You can email it to the club instead.`}
        </p>
        <pre className="mt-6 max-h-64 overflow-auto whitespace-pre-wrap border border-ink/20 bg-paper p-4 text-sm leading-relaxed">
          {done}
        </pre>
        <div className="mt-6 flex flex-wrap gap-3">
          {!sent && (
            <a
              href={mail}
              className="inline-flex h-12 items-center gap-2 bg-ink px-6 font-medium text-paper transition-colors duration-500 ease-flow hover:bg-clay-deep"
            >
              <Mail className="size-4" aria-hidden />
              Email it to {contactEmail}
            </a>
          )}
          <button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(done);
                setCopied(true);
                setTimeout(() => setCopied(false), 1800);
              } catch {
                /* clipboard unavailable: the text above can be selected */
              }
            }}
            className="inline-flex h-12 items-center gap-2 border border-ink px-6 font-medium transition-colors duration-500 ease-flow hover:bg-ink hover:text-paper"
          >
            <Copy className="size-4" aria-hidden />
            {copied ? "Copied" : "Copy answers"}
          </button>
          {!sent && (
            <button
              onClick={() => setDone(null)}
              className="h-12 px-4 font-medium underline underline-offset-4 transition-colors duration-500 ease-flow hover:text-clay-deep"
            >
              Edit answers
            </button>
          )}
        </div>
      </div>
    );
  }

  const field = (k: string) => ({
    "aria-invalid": errors[k] ? (true as const) : undefined,
    "aria-describedby": errors[k] ? `e-${k}` : undefined,
  });
  const input =
    "mt-1.5 h-12 w-full border border-ink/40 bg-paper px-3 text-base outline-none transition-colors duration-500 ease-flow focus:border-ink focus:ring-2 focus:ring-clay/40 aria-[invalid=true]:border-destructive";
  const area = cn(input, "h-auto py-3 leading-relaxed");

  return (
    <form ref={form} onSubmit={onSubmit} noValidate className="grid gap-12">
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Website
          <input name="website" value={website} onChange={(e) => setWebsite(e.currentTarget.value)} tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      {hasAnyDraft(draft) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border border-ink/25 bg-paper-raised px-4 py-2.5 text-sm text-ink-soft">
          <span>Your draft is saved on this device.</span>
          <button
            type="button"
            onClick={() => {
              removeDraft(draftKey);
              setErrors({});
            }}
            className="underline underline-offset-4 transition-colors duration-500 ease-flow hover:text-clay-deep"
          >
            Clear draft
          </button>
        </div>
      )}

      <Part n="01" title="About you">
        <div className="grid gap-6 md:grid-cols-2">
          <label className="block">
            <span className="hud text-ink-faint">Full name</span>
            <input name="name" autoComplete="name" value={draft.name} onChange={(e) => setField("name", e.currentTarget.value)} className={input} {...field("name")} />
            <Err errors={errors} k="name" />
          </label>
          <label className="block">
            <span className="hud text-ink-faint">VIT registration number</span>
            <input
              name="reg_no"
              autoComplete="off"
              placeholder="25ABC1234"
              value={draft.reg_no}
              onChange={(e) => setField("reg_no", e.currentTarget.value)}
              className={cn(input, "uppercase")}
              {...field("reg_no")}
            />
            <Err errors={errors} k="reg_no" />
          </label>
          <label className="block">
            <span className="hud text-ink-faint">VIT email</span>
            <input
              name="email"
              type="email"
              autoComplete="email"
              placeholder="name@vitstudent.ac.in"
              value={draft.email}
              onChange={(e) => setField("email", e.currentTarget.value)}
              className={input}
              {...field("email")}
            />
            <Err errors={errors} k="email" />
          </label>
          <label className="block">
            <span className="hud text-ink-faint">Phone / WhatsApp</span>
            <input
              name="phone"
              type="tel"
              autoComplete="tel"
              placeholder="+91"
              value={draft.phone}
              onChange={(e) => setField("phone", e.currentTarget.value)}
              className={input}
              {...field("phone")}
            />
            <Err errors={errors} k="phone" />
          </label>
          <label className="block">
            <span className="hud text-ink-faint">Department / programme</span>
            <input
              name="department"
              value={draft.department}
              onChange={(e) => setField("department", e.currentTarget.value)}
              className={input}
              {...field("department")}
            />
            <Err errors={errors} k="department" />
          </label>
          <label className="block">
            <span className="hud text-ink-faint">Year</span>
            <select name="year" value={draft.year} onChange={(e) => setField("year", e.currentTarget.value)} className={input} {...field("year")}>
              <option value="" disabled>
                Choose
              </option>
              {YEARS.map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
            <Err errors={errors} k="year" />
          </label>
        </div>

        <div className="border-t border-ink/15 pt-5">
          <p className="hud text-ink-faint">Links & resume (all optional)</p>
          <div className="mt-4 grid gap-6 md:grid-cols-2">
            <label className="block">
              <span className="hud text-ink-faint">Resume link</span>
              <input
                name="resume_url"
                type="url"
                placeholder="https://drive.google.com/..."
                value={draft.resume_url}
                onChange={(e) => setField("resume_url", e.currentTarget.value)}
                className={input}
                {...field("resume_url")}
              />
              <span className="mt-1 block text-xs text-ink-faint">Google Drive, Notion, or PDF link — set sharing to &ldquo;Anyone with the link can view&rdquo;.</span>
              <Err errors={errors} k="resume_url" />
            </label>
            <label className="block">
              <span className="hud text-ink-faint">GitHub</span>
              <input
                name="github_url"
                type="url"
                placeholder="https://github.com/username"
                value={draft.github_url}
                onChange={(e) => setField("github_url", e.currentTarget.value)}
                className={input}
                {...field("github_url")}
              />
              <Err errors={errors} k="github_url" />
            </label>
            <label className="block">
              <span className="hud text-ink-faint">LinkedIn</span>
              <input
                name="linkedin_url"
                type="url"
                placeholder="https://linkedin.com/in/username"
                value={draft.linkedin_url}
                onChange={(e) => setField("linkedin_url", e.currentTarget.value)}
                className={input}
                {...field("linkedin_url")}
              />
              <Err errors={errors} k="linkedin_url" />
            </label>
            <label className="block">
              <span className="hud text-ink-faint">Portfolio / website / other link</span>
              <input
                name="portfolio_url"
                type="url"
                placeholder="https://..."
                value={draft.portfolio_url}
                onChange={(e) => setField("portfolio_url", e.currentTarget.value)}
                className={input}
                {...field("portfolio_url")}
              />
              <Err errors={errors} k="portfolio_url" />
            </label>
          </div>
        </div>
      </Part>

      <Part n="02" title="Your preferences & team questions">
        <div role="radiogroup" aria-labelledby="team-label" aria-describedby={errors.team ? "e-team" : undefined}>
          <span id="team-label" className="hud text-ink-faint">
            1st preference (compulsory)
          </span>
          <div className="mt-3 flex flex-wrap gap-2">
            {DEPARTMENTS.map((t) => (
              <label
                key={t}
                className="cursor-pointer border border-ink/40 px-4 py-2.5 text-sm transition-colors duration-500 ease-flow hover:border-ink has-[:checked]:border-ink has-[:checked]:bg-ink has-[:checked]:text-paper has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-clay"
              >
                <input
                  type="radio"
                  name="team"
                  value={t}
                  checked={draft.team === t}
                  className="sr-only"
                  onChange={() => handleFirstTeamChange(t)}
                  aria-controls="team-detail"
                  {...field("team")}
                />
                {t}
              </label>
            ))}
          </div>
          <Err errors={errors} k="team" />
          <p className="mt-3 text-sm text-ink-faint">Pick your first preference to see what it does, what it looks for, and its questions.</p>
          <div aria-live="polite">
            <AnimatePresence mode="wait" initial={false}>
              {picked && (
                <motion.div
                  key={picked.name}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.35, ease: [0.65, 0, 0.35, 1] }}
                  className="mt-4"
                >
                  <TeamDetail team={picked} id="team-detail" />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* 1st preference tools + questions */}
        {questions.length > 0 ? (
          <div className="grid gap-6">
            <label className="block">
              <span className="flex items-baseline justify-between gap-3">
                <span className="hud text-clay-deep">{draft.team} · tools</span>
                <span className="hud text-ink-faint tabular-nums">{draft.tools.length} / 600</span>
              </span>
              <span className="mt-1.5 block max-w-[62ch] font-serif text-lg leading-snug">
                What tools, software, or languages can you use for {draft.team}?
              </span>
              <span className="mt-1 block max-w-[62ch] text-sm text-ink-faint">{toolsHintFor(draft.team)}</span>
              <textarea
                name="tools"
                rows={3}
                maxLength={600}
                value={draft.tools}
                onChange={(e) => setField("tools", e.currentTarget.value)}
                className={area}
                {...field("tools")}
              />
              <Err errors={errors} k="tools" />
            </label>

            {questions.map((q, i) => {
              const val = draft.teamAnswers[q] ?? "";
              const isOwn = i < ownCount;
              return (
                <motion.label
                  key={q}
                  layout="position"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.35, ease: [0.65, 0, 0.35, 1] }}
                  className="block"
                >
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="hud text-clay-deep">{isOwn ? `${draft.team} · question ${i + 1}` : "Everyone answers this"}</span>
                    <span className="hud text-ink-faint tabular-nums">{val.length} / {ANSWER_MAX}</span>
                  </span>
                  <span className="mt-1.5 block max-w-[62ch] font-serif text-lg leading-snug">{q}</span>
                  <textarea
                    name={`a${i}`}
                    rows={4}
                    maxLength={ANSWER_MAX}
                    value={val}
                    onChange={(e) => setField("teamAnswers", { ...draft.teamAnswers, [q]: e.currentTarget.value })}
                    className={area}
                    {...field(`a${i}`)}
                  />
                  <Err errors={errors} k={`a${i}`} />
                </motion.label>
              );
            })}
            <Err errors={errors} k="answers" />
          </div>
        ) : (
          <p className="border border-dashed border-ink/30 p-5 text-sm text-ink-faint">
            Pick your 1st preference above and its questions appear here: three for that department, tools you can use, and one we ask everyone.
          </p>
        )}

        {/* 2nd & 3rd preferences */}
        <div className="grid gap-6 border-t border-ink/15 pt-6">
          <div className="grid gap-6 md:grid-cols-2">
            <label className="block">
              <span className="hud text-ink-faint">2nd preference (compulsory)</span>
              <select
                name="team_2"
                value={draft.team_2}
                onChange={(e) => handleSecondTeamChange(e.currentTarget.value)}
                className={input}
                {...field("team_2")}
              >
                <option value="" disabled>
                  Choose a second preference
                </option>
                {team2Options.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <Err errors={errors} k="team_2" />
            </label>

            <label className="block">
              <span className="hud text-ink-faint">3rd preference (optional)</span>
              <select
                name="team_3"
                value={draft.team_3}
                onChange={(e) => setField("team_3", e.currentTarget.value)}
                className={input}
                {...field("team_3")}
              >
                <option value="">None (no 3rd preference)</option>
                {team3Options.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <Err errors={errors} k="team_3" />
            </label>
          </div>

          {draft.team_2 && (
            <PrefFollowUp
              rankLabel="2nd preference"
              team={draft.team_2}
              toolsName="team_2_tools"
              toolsValue={draft.team_2_tools}
              onToolsChange={(v) => setField("team_2_tools", v)}
              answerName="team_2_a"
              answerValue={draft.team_2_a}
              onAnswerChange={(v) => setField("team_2_a", v)}
              question={team2Question}
              errors={errors}
              area={area}
              field={field}
            />
          )}

          {draft.team_3 && (
            <PrefFollowUp
              rankLabel="3rd preference"
              team={draft.team_3}
              toolsName="team_3_tools"
              toolsValue={draft.team_3_tools}
              onToolsChange={(v) => setField("team_3_tools", v)}
              answerName="team_3_a"
              answerValue={draft.team_3_a}
              onAnswerChange={(v) => setField("team_3_a", v)}
              question={team3Question}
              errors={errors}
              area={area}
              field={field}
            />
          )}
        </div>
      </Part>

      <Part n="03" title="You and the club">
        <label className="block">
          <span className="flex items-baseline justify-between gap-3">
            <span className="hud text-ink-faint">Why do you want to join?</span>
            <span className="hud text-ink-faint tabular-nums">{draft.why.length} / 2000</span>
          </span>
          <span className="mt-1.5 block max-w-[62ch] text-sm text-ink-soft">
            Members are expected to show up and take on work. Tell us why you want in and what you want to contribute.
          </span>
          <textarea
            name="why"
            rows={4}
            maxLength={2000}
            value={draft.why}
            onChange={(e) => setField("why", e.currentTarget.value)}
            className={area}
            {...field("why")}
          />
          <Err errors={errors} k="why" />
        </label>

        <div role="radiogroup" aria-labelledby="other-club-label" aria-describedby={errors.other_club ? "e-other_club" : undefined} className="border-t border-ink/15 pt-5">
          <span id="other-club-label" className="hud text-ink-faint">
            Have you been or are you currently part of another club, chapter, or student team?
          </span>
          <div className="mt-3 flex flex-wrap gap-3">
            {(
              [
                ["yes", "Yes"],
                ["no", "No"],
              ] as const
            ).map(([val, textLabel]) => (
              <label
                key={val}
                className="cursor-pointer border border-ink/40 px-5 py-2.5 text-sm transition-colors duration-500 ease-flow hover:border-ink has-[:checked]:border-ink has-[:checked]:bg-ink has-[:checked]:text-paper has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-clay"
              >
                <input
                  type="radio"
                  name="other_club"
                  value={val}
                  checked={draft.other_club === val}
                  onChange={() => setField("other_club", val)}
                  className="sr-only"
                  {...field("other_club")}
                />
                {textLabel}
              </label>
            ))}
          </div>
          <Err errors={errors} k="other_club" />

          {draft.other_club === "yes" && (
            <div className="mt-6 grid gap-6 border-l-2 border-clay bg-paper-raised p-5">
              <div className="grid gap-6 md:grid-cols-2">
                <label className="block">
                  <span className="hud text-ink-faint">Which club(s)?</span>
                  <input
                    name="other_club_name"
                    maxLength={150}
                    value={draft.other_club_name}
                    onChange={(e) => setField("other_club_name", e.currentTarget.value)}
                    className={input}
                    {...field("other_club_name")}
                  />
                  <Err errors={errors} k="other_club_name" />
                </label>
                <label className="block">
                  <span className="hud text-ink-faint">What role did/do you have?</span>
                  <input
                    name="other_club_role"
                    maxLength={120}
                    placeholder="e.g. Member, Design Lead, Volunteer"
                    value={draft.other_club_role}
                    onChange={(e) => setField("other_club_role", e.currentTarget.value)}
                    className={input}
                    {...field("other_club_role")}
                  />
                  <Err errors={errors} k="other_club_role" />
                </label>
              </div>
              <label className="block">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="hud text-ink-faint">What projects or events have you participated in?</span>
                  <span className="hud text-ink-faint tabular-nums">{draft.other_club_work.length} / 1500</span>
                </span>
                <textarea
                  name="other_club_work"
                  rows={3}
                  maxLength={1500}
                  value={draft.other_club_work}
                  onChange={(e) => setField("other_club_work", e.currentTarget.value)}
                  className={area}
                  {...field("other_club_work")}
                />
                <Err errors={errors} k="other_club_work" />
              </label>
              <label className="block">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="hud text-ink-faint">What did you learn from that?</span>
                  <span className="hud text-ink-faint tabular-nums">{draft.other_club_learnings.length} / 1500</span>
                </span>
                <textarea
                  name="other_club_learnings"
                  rows={3}
                  maxLength={1500}
                  value={draft.other_club_learnings}
                  onChange={(e) => setField("other_club_learnings", e.currentTarget.value)}
                  className={area}
                  {...field("other_club_learnings")}
                />
                <Err errors={errors} k="other_club_learnings" />
              </label>
            </div>
          )}
        </div>
      </Part>

      <Part n="04" title="A short task">
        <div className="border-l-2 border-clay bg-paper-raised p-5">
          <p className="font-serif text-lg leading-relaxed">{taskPrompt}</p>
          <p className="mt-3 text-sm text-ink-soft">
            There is no right answer and no code needed. A few honest sentences are plenty; we want to see how you think.
          </p>
        </div>
        <label className="block">
          <span className="flex items-baseline justify-between gap-3">
            <span className="hud text-ink-faint">Your answer</span>
            <span className="hud text-ink-faint tabular-nums">{draft.task.length} / 3000</span>
          </span>
          <textarea
            name="task"
            rows={7}
            maxLength={3000}
            value={draft.task}
            onChange={(e) => setField("task", e.currentTarget.value)}
            className={area}
            {...field("task")}
          />
          <Err errors={errors} k="task" />
        </label>
      </Part>

      <div className="grid gap-6 border-t border-ink pt-6">
        <div>
          <label className="flex items-start gap-3">
            <input type="checkbox" name="consent" className="mt-1 size-5 accent-[var(--color-clay-deep)]" {...field("consent")} />
            <span className="text-sm text-ink-soft">
              I’m a VIT Chennai student and happy for the club to contact me about this application.
            </span>
          </label>
          <Err errors={errors} k="consent" />
          <p className="mt-3 max-w-[60ch] text-sm text-ink-faint">
            Your answers are used only for club recruitment and are seen only by the core board.
          </p>
        </div>
        {problem && (
          <p role="alert" className="text-sm text-destructive">
            {problem}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-4">
          <button
            type="submit"
            disabled={sending}
            className="h-14 bg-ink px-10 text-lg font-medium text-paper transition-colors duration-500 ease-flow hover:bg-clay-deep disabled:opacity-60"
          >
            {sending ? "Sending…" : "Send my application"}
          </button>
          <Hud className="text-ink-faint">One application per person. We reply by email.</Hud>
        </div>
      </div>
    </form>
  );
}
