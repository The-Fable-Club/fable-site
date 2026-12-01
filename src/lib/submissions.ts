// Validation and the database insert for the two live forms (join application,
// event registration). Pure where possible so it can be tested without a network.
import { z } from "zod";
import { backupQuestionFor, questionsFor } from "@/lib/team-questions";

// No compiled validators: they need eval, which the site's CSP forbids (zod would only probe for it, but the probe is reported as a violation).
z.config({ jitless: true });

export const REG_NO = /^\d{2}[A-Za-z]{3}\d{4,5}$/;
export const YEARS = ["1st", "2nd", "3rd", "4th", "Postgraduate"] as const;
/** Core departments (compulsory 1st preference on /join). */
export const DEPARTMENTS = ["Web Development", "Agentic AI", "Cloud DevOps & Security", "Operations", "Finance", "Creative & Communications"] as const;
/** All teams selectable for 2nd/3rd preferences and CMS filters. */
export const TEAMS = [...DEPARTMENTS, "Not sure yet"] as const;
/** VIT student mailboxes. */
export const VIT_EMAIL = /^[^\s@]+@vitstudent\.ac\.in$/i;
export const PHONE = /^[0-9+()\- ]{7,20}$/;

const text = (min: number, max: number, msg: string) => z.string().trim().min(min, msg).max(max, msg);
const optionalText = (max: number, msg = `Keep this under ${max} characters.`) =>
  z
    .string()
    .trim()
    .max(max, msg)
    .optional()
    .transform((v) => (v === "" ? undefined : v));

const optionalUrl = z
  .string()
  .trim()
  .max(500, "Keep the link under 500 characters.")
  .refine((v) => {
    if (v === "") return true;
    try {
      const u = new URL(v);
      return (u.protocol === "https:" || u.protocol === "http:") && !/\s/.test(v);
    } catch {
      return false;
    }
  }, "Enter a valid link starting with https:// (or leave it empty).")
  .optional()
  .transform((v) => (v === "" ? undefined : v));

const person = {
  name: text(2, 120, "Enter your full name."),
  reg_no: z
    .string()
    .trim()
    .regex(REG_NO, "Use your VIT registration number, like 25ABC1234.")
    .transform((v) => v.toUpperCase()),
  email: z.string().trim().max(200).email("Enter a valid email address."),
  department: text(2, 120, "Enter your department or programme."),
  year: z.enum(YEARS, { message: "Choose your year." }),
  consent: z.literal(true, { message: "Please confirm so we can contact you." }),
  // Hidden field: real people leave it empty, bots fill it.
  website: z.string().max(0).optional(),
};

/** One answer to a team question (fable-site#24): the questions themselves come from content/teams.json. */
export const ANSWER_MAX = 1200;

export const ApplicationInput = z
  .object({
    ...person,
    email: z
      .string()
      .trim()
      .max(200)
      .regex(VIT_EMAIL, "Use your VIT student email (it ends in @vitstudent.ac.in).")
      .transform((v) => v.toLowerCase()),
    phone: z.string().trim().regex(PHONE, "Enter your phone or WhatsApp number."),
    resume_url: optionalUrl,
    github_url: optionalUrl,
    linkedin_url: optionalUrl,
    portfolio_url: optionalUrl,
    team: z.enum(DEPARTMENTS, { message: "Pick your first preference department." }),
    tools: text(2, 600, "List the tools, software, or languages you can use (at least 2 characters)."),
    // in the order questionsFor(team) lists them
    answers: z.array(text(15, ANSWER_MAX, "Answer this in a sentence or two.")).max(6).default([]),
    team_2: z.enum(TEAMS, { message: "Pick a second preference." }),
    team_2_tools: text(2, 600, "List any tools you can use for your second preference."),
    team_2_a: text(15, ANSWER_MAX, "Answer this in a sentence or two."),
    team_3: z
      .union([z.literal(""), z.enum(TEAMS, { message: "Choose a valid third preference." })])
      .optional()
      .transform((v) => (v === "" ? undefined : v)),
    team_3_tools: optionalText(600),
    team_3_a: optionalText(ANSWER_MAX),
    why: text(20, 2000, "Tell us a little more (at least a sentence)."),
    other_club: z.boolean({ message: "Choose Yes or No for other club experience." }),
    other_club_name: optionalText(150),
    other_club_role: optionalText(120),
    other_club_work: optionalText(1500),
    other_club_learnings: optionalText(1500),
    task: text(20, 3000, "Answer the short task in a few sentences."),
  })
  .superRefine((v, ctx) => {
    if (v.answers.length !== questionsFor(v.team).length) {
      ctx.addIssue({ code: "custom", path: ["answers"], message: "Answer each of your team’s questions." });
    }
    if (v.team_2 === v.team) {
      ctx.addIssue({ code: "custom", path: ["team_2"], message: "Second preference must be different from your first." });
    }
    if (v.team_3) {
      if (v.team_3 === v.team || v.team_3 === v.team_2) {
        ctx.addIssue({ code: "custom", path: ["team_3"], message: "Third preference must be different from your first two." });
      }
      if (!v.team_3_tools || v.team_3_tools.length < 2) {
        ctx.addIssue({ code: "custom", path: ["team_3_tools"], message: "List any tools you can use for your third preference." });
      }
      if (!v.team_3_a || v.team_3_a.length < 15) {
        ctx.addIssue({ code: "custom", path: ["team_3_a"], message: "Answer this in a sentence or two." });
      }
    }
    if (v.other_club) {
      if (!v.other_club_name || v.other_club_name.length < 2) {
        ctx.addIssue({ code: "custom", path: ["other_club_name"], message: "Tell us which club(s) you were part of." });
      }
      if (!v.other_club_role || v.other_club_role.length < 2) {
        ctx.addIssue({ code: "custom", path: ["other_club_role"], message: "Tell us what role you had." });
      }
      if (!v.other_club_work || v.other_club_work.length < 10) {
        ctx.addIssue({ code: "custom", path: ["other_club_work"], message: "Tell us about the projects or events you took part in (at least 10 characters)." });
      }
      if (!v.other_club_learnings || v.other_club_learnings.length < 10) {
        ctx.addIssue({ code: "custom", path: ["other_club_learnings"], message: "Tell us what you learnt from that experience (at least 10 characters)." });
      }
    }
  });
export type ApplicationInput = z.infer<typeof ApplicationInput>;

export const RegistrationInput = z.object({
  ...person,
  event_slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(80),
  phone: z
    .string()
    .trim()
    .regex(PHONE, "Enter a valid phone number, or leave it empty.")
    .optional()
    .or(z.literal("").transform(() => undefined)),
});
export type RegistrationInput = z.infer<typeof RegistrationInput>;

/** A question asked under an event. Name and email are optional; the email is only used to send the answer. */
export const QuestionInput = z.object({
  event_slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(80),
  question: z.string().trim().min(5, "Write a question (at least a few words).").max(500, "Keep it under 500 characters."),
  name: z.string().trim().max(80, "Keep your name under 80 characters.").optional().transform((v) => v || undefined),
  email: z
    .string()
    .trim()
    .max(200)
    .email("Enter a valid email, or leave it empty.")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  website: z.string().max(0).optional(),
});
export type QuestionInput = z.infer<typeof QuestionInput>;
export const questionRow = (v: QuestionInput) => ({ event_slug: v.event_slug, question: v.question, name: v.name ?? null, email: v.email ?? null });

export type FieldErrors = Record<string, string>;
export function fieldErrors(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const i of error.issues) {
    // a team answer is reported as a0, a1, …: one message per box
    const k = i.path[0] === "answers" && typeof i.path[1] === "number" ? `a${i.path[1]}` : String(i.path[0] ?? "form");
    out[k] ??= i.message;
  }
  return out;
}

/** The row sent to Supabase (no consent/honeypot columns). */
export function applicationRow(v: ApplicationInput, intake: string) {
  const q2 = backupQuestionFor(v.team_2);
  const q3 = v.team_3 ? backupQuestionFor(v.team_3) : null;
  return {
    name: v.name,
    reg_no: v.reg_no,
    email: v.email,
    phone: v.phone,
    department: v.department,
    year: v.year,
    resume_url: v.resume_url ?? null,
    github_url: v.github_url ?? null,
    linkedin_url: v.linkedin_url ?? null,
    portfolio_url: v.portfolio_url ?? null,
    team: v.team,
    tools: v.tools,
    // kept with the wording asked, so the CMS shows the right question even after teams.json changes
    answers: questionsFor(v.team).map((q, i) => ({ q, a: v.answers[i] })),
    team_2: v.team_2,
    team_2_tools: v.team_2_tools,
    team_2_answer: q2 ? { q: q2, a: v.team_2_a } : null,
    team_3: v.team_3 ?? null,
    team_3_tools: v.team_3 ? (v.team_3_tools ?? null) : null,
    team_3_answer: v.team_3 && q3 && v.team_3_a ? { q: q3, a: v.team_3_a } : null,
    why: v.why,
    other_club: v.other_club,
    other_club_name: v.other_club ? (v.other_club_name ?? null) : null,
    other_club_role: v.other_club ? (v.other_club_role ?? null) : null,
    other_club_work: v.other_club ? (v.other_club_work ?? null) : null,
    other_club_learnings: v.other_club ? (v.other_club_learnings ?? null) : null,
    task: v.task,
    intake,
  };
}
export function registrationRow(v: RegistrationInput) {
  return { event_slug: v.event_slug, name: v.name, reg_no: v.reg_no, email: v.email, department: v.department, year: v.year, phone: v.phone ?? null };
}

export type InsertOutcome =
  | { ok: true }
  | { ok: false; status: number; code: "duplicate" | "closed" | "busy" | "invalid" | "unavailable"; message: string };

/** Map a PostgREST error to something a person can act on. */
export function mapDbError(httpStatus: number, body: { code?: string; message?: string } | null, table?: string): InsertOutcome {
  const code = body?.code;
  if (code === "23505")
    return {
      ok: false,
      status: 409,
      code: "duplicate",
      message: table === "applications" ? "You have already applied in this intake. We will be in touch by email." : "You have already registered with this email.",
    };
  if (code === "42501") return { ok: false, status: 403, code: "closed", message: "This is not open right now." };
  if (code === "P0001") return { ok: false, status: 429, code: "busy", message: "Too many attempts right now. Please try again in a while." };
  if (code === "23514" || code === "22P02" || httpStatus === 400) return { ok: false, status: 422, code: "invalid", message: "Some details were not accepted. Please check them and try again." };
  return { ok: false, status: 503, code: "unavailable", message: "We could not save this right now. Please try again shortly." };
}

/** Insert one row with the publishable key; RLS only allows insert, nothing is read back. */
export async function insertRow(table: "applications" | "registrations" | "event_questions", row: object, env = process.env): Promise<InsertOutcome> {
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return { ok: false, status: 503, code: "unavailable", message: "Submissions are not available right now." };
  try {
    const res = await fetch(`${url}/rest/v1/${table}`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify(row),
      signal: AbortSignal.timeout(10000),
    });
    if (res.ok) return { ok: true };
    const body = (await res.json().catch(() => null)) as { code?: string; message?: string } | null;
    return mapDbError(res.status, body, table);
  } catch {
    return { ok: false, status: 503, code: "unavailable", message: "We could not save this right now. Please try again shortly." };
  }
}

/**
 * Read a JSON body, stopping at maxBytes even when the request sends no Content-Length
 * (chunked uploads). `tooLarge` says why it failed: too big, or not JSON.
 */
export async function readJsonLimited(req: Request, maxBytes = 10_000): Promise<{ ok: true; body: unknown } | { ok: false; tooLarge: boolean }> {
  const reader = req.body?.getReader();
  if (!reader) return { ok: false, tooLarge: false };
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel().catch(() => {});
      return { ok: false, tooLarge: true };
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    bytes.set(c, at);
    at += c.byteLength;
  }
  try {
    return { ok: true, body: JSON.parse(new TextDecoder().decode(bytes)) };
  } catch {
    return { ok: false, tooLarge: false };
  }
}

/** Reject cross-site posts and oversized bodies before doing any work. */
export function guardRequest(req: Request, maxBytes = 10_000): { ok: true } | { ok: false; status: number; message: string } {
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > maxBytes) return { ok: false, status: 413, message: "That request is too large." };
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (origin) {
    let originHost = "";
    try {
      originHost = new URL(origin).host;
    } catch {
      /* falls through to the rejection below */
    }
    if (!host || originHost !== host) return { ok: false, status: 403, message: "Cross-site requests are not allowed." };
  }
  if (!(req.headers.get("content-type") ?? "").includes("application/json")) return { ok: false, status: 415, message: "Send JSON." };
  return { ok: true };
}
