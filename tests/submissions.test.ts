import { afterEach, describe, expect, it, vi } from "vitest";

// The applications route reads the recruitment settings from content/club.json; tests set them here.
const rec = vi.hoisted(() => ({ value: { status: "open", intake: "2026-27", taskPrompt: "t" } as Record<string, unknown> }));
vi.mock("@/lib/content", async (orig) => ({ ...(await orig<object>()), readRecruitment: () => rec.value }));
import { ApplicationInput, QuestionInput, RegistrationInput, applicationRow, fieldErrors, guardRequest, insertRow, mapDbError, readJsonLimited } from "@/lib/submissions";
import { POST as postQuestion } from "@/app/api/questions/route";
import { POST as postRegistration } from "@/app/api/registrations/route";
import { POST as postApplication } from "@/app/api/applications/route";
import { backupQuestionFor, questionsFor } from "@/lib/team-questions";

const person = { name: "Ada Lovelace", reg_no: "25abc1234", email: "ada@vit.ac.in", department: "CSE", year: "2nd", consent: true };
const reg = (o: Record<string, unknown> = {}) => ({ ...person, event_slug: "some-event", ...o });
const app = (o: Record<string, unknown> = {}) => ({
  ...person,
  email: "Ada.Lovelace2025@VITstudent.ac.in",
  phone: "+91 98765 43210",
  resume_url: "",
  github_url: "",
  linkedin_url: "",
  portfolio_url: "",
  team: "Agentic AI",
  tools: "Python, Claude Code, Git",
  answers: [
    "I built a Discord bot with Claude Code that triages issues.",
    "A reminder agent reading the event sheet, checked by a daily test run.",
    "I would validate tool arguments and add a dry-run confirmation before external actions.",
    "I ran my hostel's fest stall for three days when the lead dropped out.",
  ],
  team_2: "Web Development",
  team_2_tools: "React, Next.js, Tailwind",
  team_2_a: "Yes, I built and deployed a club event page using Next.js on Vercel.",
  team_3: "",
  team_3_tools: "",
  team_3_a: "",
  why: "I want to build agents with Claude.",
  other_club: false,
  other_club_name: "",
  other_club_role: "",
  other_club_work: "",
  other_club_learnings: "",
  task: "I would hand it my lab-record formatting, with read access to my notes only.",
  ...o,
});

const env = { NEXT_PUBLIC_SUPABASE_URL: "https://p.supabase.co", NEXT_PUBLIC_SUPABASE_ANON_KEY: "pk" };
const request = (body: unknown, headers: Record<string, string> = {}) =>
  new Request("https://thefableclub.com/api/x", {
    method: "POST",
    headers: { "content-type": "application/json", host: "thefableclub.com", origin: "https://thefableclub.com", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
const stubDb = (status: number, body: object | null = null) => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", env.NEXT_PUBLIC_SUPABASE_URL);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  const f = vi.fn(async () => new Response(body ? JSON.stringify(body) : null, { status }));
  vi.stubGlobal("fetch", f);
  return f;
};

describe("validation", () => {
  it("accepts a good registration and upper-cases the registration number", () => {
    const r = RegistrationInput.safeParse(reg());
    expect(r.success && r.data.reg_no).toBe("25ABC1234");
  });
  it("rejects each bad field with a readable message", () => {
    const bad = (o: Record<string, unknown>) => {
      const r = RegistrationInput.safeParse(reg(o));
      return r.success ? null : fieldErrors(r.error);
    };
    expect(bad({ name: "A" })?.name).toBeTruthy();
    expect(bad({ reg_no: "123" })?.reg_no).toMatch(/registration number/i);
    expect(bad({ email: "nope" })?.email).toBeTruthy();
    expect(bad({ year: "5th" })?.year).toBeTruthy();
    expect(bad({ consent: false })?.consent).toBeTruthy();
    expect(bad({ event_slug: "Bad Slug" })?.event_slug).toBeTruthy();
    expect(bad({ phone: "abc" })?.phone).toBeTruthy();
    expect(RegistrationInput.safeParse(reg({ phone: "" })).success).toBe(true);
    expect(RegistrationInput.safeParse(reg({ phone: "+91 98765 43210" })).success).toBe(true);
  });
  it("application: every answer the club asked for, with readable errors", () => {
    expect(ApplicationInput.safeParse(app()).success).toBe(true);
    expect(ApplicationInput.safeParse(app({ team: "Cloud DevOps & Security", team_2: "Not sure yet" })).success).toBe(true);
    expect(
      ApplicationInput.safeParse(
        app({
          team_3: "Cloud DevOps & Security",
          team_3_tools: "Linux, Docker",
          team_3_a: "Deployed a containerized app behind Nginx with GitHub Actions.",
          resume_url: "https://drive.google.com/file/d/123",
          github_url: "https://github.com/adalovelace",
          linkedin_url: "https://linkedin.com/in/adalovelace",
          portfolio_url: "https://adalovelace.example",
        }),
      ).success,
    ).toBe(true);
    const bad = (o: Record<string, unknown>) => {
      const r = ApplicationInput.safeParse(app(o));
      return r.success ? null : fieldErrors(r.error);
    };
    expect(bad({ email: "ada@gmail.com" })?.email).toMatch(/vitstudent/);
    expect(bad({ email: "ada@vitstudent.ac.in.evil.com" })?.email).toBeTruthy();
    expect(bad({ phone: "" })?.phone).toBeTruthy();
    expect(bad({ phone: "call me" })?.phone).toBeTruthy();
    expect(bad({ team: "Marketing" })?.team).toBeTruthy();
    expect(bad({ team: "Projects" })?.team).toBeTruthy();
    expect(bad({ team: "Not sure yet" })?.team).toBeTruthy();
    expect(bad({ tools: "a" })?.tools).toBeTruthy();
    // team answers: one per question (3 team + 1 shared), each a sentence or two; the error names the box
    expect(bad({ answers: ["A real first answer, long enough.", "short", "A real third answer, long enough.", "A real fourth answer, long enough."] })?.a1).toBeTruthy();
    expect(bad({ answers: ["Only one answer, though it is long enough."] })?.answers).toBeTruthy();
    expect(bad({ answers: undefined })?.answers).toBeTruthy();
    expect(
      bad({
        answers: ["x".repeat(1201), "A real second answer, long enough.", "A real third answer, long enough.", "A real fourth answer, long enough."],
      })?.a0,
    ).toBeTruthy();
    expect(bad({ team: "Finance" })).toBeNull(); // every department asks four (3 own + 1 shared)
    // 2nd and 3rd preferences
    expect(bad({ team_2: "" })?.team_2).toBeTruthy();
    expect(bad({ team_2: "Agentic AI" })?.team_2).toBeTruthy();
    expect(bad({ team_2_tools: "x" })?.team_2_tools).toBeTruthy();
    expect(bad({ team_2_a: "too short" })?.team_2_a).toBeTruthy();
    expect(bad({ team_3: "Agentic AI", team_3_tools: "Python", team_3_a: "Long enough answer for 3rd choice." })?.team_3).toBeTruthy();
    expect(bad({ team_3: "Web Development", team_3_tools: "React", team_3_a: "Long enough answer for 3rd choice." })?.team_3).toBeTruthy();
    expect(bad({ team_2: "Not sure yet", team_3: "Not sure yet", team_3_tools: "Tools", team_3_a: "Long enough answer for 3rd choice." })?.team_3).toBeTruthy();
    expect(bad({ team_3: "Operations", team_3_tools: "", team_3_a: "short" })?.team_3_tools).toBeTruthy();
    expect(bad({ team_3: "Operations", team_3_tools: "Notion", team_3_a: "short" })?.team_3_a).toBeTruthy();
    // optional URLs: invalid rejected, blank accepted
    expect(bad({ resume_url: "javascript:alert(1)" })?.resume_url).toBeTruthy();
    expect(bad({ github_url: "not-a-url" })?.github_url).toBeTruthy();
    expect(bad({ linkedin_url: "ftp://linkedin.com/in/x" })?.linkedin_url).toBeTruthy();
    expect(bad({ portfolio_url: "https://evil.example/with spaces" })?.portfolio_url).toBeTruthy();
    // other clubs: required boolean + conditional 4 fields
    expect(bad({ other_club: undefined })?.other_club).toBeTruthy();
    expect(bad({ other_club: true })?.other_club_name).toBeTruthy();
    expect(bad({ other_club: true, other_club_name: "ACM" })?.other_club_role).toBeTruthy();
    expect(bad({ other_club: true, other_club_name: "ACM", other_club_role: "Lead" })?.other_club_work).toBeTruthy();
    expect(
      bad({ other_club: true, other_club_name: "ACM", other_club_role: "Lead", other_club_work: "Organized two campus hackathons." })?.other_club_learnings,
    ).toBeTruthy();
    expect(
      ApplicationInput.safeParse(
        app({
          other_club: true,
          other_club_name: "ACM",
          other_club_role: "Lead",
          other_club_work: "Organized two campus hackathons.",
          other_club_learnings: "Learned how to coordinate speakers and logistics cleanly.",
        }),
      ).success,
    ).toBe(true);
    // other_club=false strips leftover conditional fields in applicationRow
    const stripped = applicationRow(
      ApplicationInput.parse(
        app({
          other_club: false,
          other_club_name: "Leftover Club",
          other_club_role: "Member",
          other_club_work: "Should not be stored.",
          other_club_learnings: "Should not be stored.",
        }),
      ),
      "2026-27",
    );
    expect(stripped.other_club_name).toBeNull();
    expect(stripped.other_club_role).toBeNull();
    expect(stripped.other_club_work).toBeNull();
    expect(stripped.other_club_learnings).toBeNull();
    expect(bad({ why: "short" })?.why).toBeTruthy();
    expect(bad({ why: "x".repeat(2001) })?.why).toBeTruthy();
    expect(bad({ task: "too short" })?.task).toBeTruthy();
    expect(bad({ task: undefined })?.task).toBeTruthy();
  });
});

describe("guardRequest", () => {
  it("accepts same-origin JSON, and requests without an Origin header", () => {
    expect(guardRequest(request({})).ok).toBe(true);
    const noOrigin = new Request("https://thefableclub.com/x", { method: "POST", headers: { "content-type": "application/json", host: "thefableclub.com" }, body: "{}" });
    expect(guardRequest(noOrigin).ok).toBe(true);
  });
  it("rejects other origins, non-JSON and oversized bodies", () => {
    expect(guardRequest(request({}, { origin: "https://evil.example" }))).toMatchObject({ ok: false, status: 403 });
    expect(guardRequest(request({}, { origin: "not a url" }))).toMatchObject({ ok: false, status: 403 });
    expect(guardRequest(request({}, { "content-type": "text/plain" }))).toMatchObject({ ok: false, status: 415 });
    expect(guardRequest(request({}, { "content-length": "999999" }))).toMatchObject({ ok: false, status: 413 });
  });
});

describe("database error mapping", () => {
  it("maps codes to outcomes", () => {
    expect(mapDbError(409, { code: "23505" })).toMatchObject({ status: 409, code: "duplicate" });
    expect(mapDbError(409, { code: "23505" }, "applications")).toMatchObject({ message: expect.stringMatching(/already applied/) });
    expect(mapDbError(401, { code: "42501" })).toMatchObject({ status: 403, code: "closed" });
    expect(mapDbError(400, { code: "P0001" })).toMatchObject({ status: 429, code: "busy" });
    expect(mapDbError(400, { code: "23514" })).toMatchObject({ status: 422, code: "invalid" });
    expect(mapDbError(500, null)).toMatchObject({ status: 503, code: "unavailable" });
  });
});

describe("insertRow", () => {
  it("posts with the publishable key and asks for no data back", async () => {
    const f = stubDb(201);
    expect(await insertRow("registrations", { a: 1 })).toEqual({ ok: true });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://p.supabase.co/rest/v1/registrations");
    const h = init.headers as Record<string, string>;
    expect(h.Prefer).toBe("return=minimal");
    expect(h.apikey).toBe("pk");
  });
  it("fails closed without configuration and on network errors", async () => {
    expect(await insertRow("applications", {}, {} as NodeJS.ProcessEnv)).toMatchObject({ ok: false, status: 503 });
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", env.NEXT_PUBLIC_SUPABASE_URL);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("down"); }));
    expect(await insertRow("applications", {})).toMatchObject({ ok: false, status: 503 });
  });
});

describe("API routes", () => {
  it("registration: valid -> saved, only the table columns are sent", async () => {
    const f = stubDb(201);
    const res = await postRegistration(request(reg({ phone: "" })));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    const sent = JSON.parse((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(sent).toEqual({ event_slug: "some-event", name: "Ada Lovelace", reg_no: "25ABC1234", email: "ada@vit.ac.in", department: "CSE", year: "2nd", phone: null });
  });
  it("registration: invalid -> 422 with per-field errors, nothing stored", async () => {
    const f = stubDb(201);
    const res = await postRegistration(request(reg({ email: "x", reg_no: "1" })));
    expect(res.status).toBe(422);
    const j = await res.json();
    expect(Object.keys(j.errors)).toEqual(expect.arrayContaining(["email", "reg_no"]));
    expect(f).not.toHaveBeenCalled();
  });
  it("honeypot: pretends success and stores nothing", async () => {
    const f = stubDb(201);
    const res = await postRegistration(request(reg({ website: "http://spam.example" })));
    expect(await res.json()).toEqual({ ok: true });
    expect(f).not.toHaveBeenCalled();
  });
  it("duplicate, closed and busy come back as clear statuses", async () => {
    stubDb(409, { code: "23505" });
    expect((await postRegistration(request(reg()))).status).toBe(409);
    stubDb(401, { code: "42501" });
    expect((await postRegistration(request(reg()))).status).toBe(403);
    stubDb(400, { code: "P0001" });
    expect((await postApplication(request(app()))).status).toBe(429);
  });
  it("rejects cross-site and unreadable requests before touching the database", async () => {
    const f = stubDb(201);
    expect((await postRegistration(request(reg(), { origin: "https://evil.example" }))).status).toBe(403);
    expect((await postRegistration(request("{not json"))).status).toBe(400);
    expect(f).not.toHaveBeenCalled();
  });
  it("application: valid -> saved into the current intake, only the table columns are sent", async () => {
    const f = stubDb(201);
    const res = await postApplication(request(app({ intake: "pre-launch", status: "accepted" })));
    expect(res.status).toBe(200);
    const sent = JSON.parse((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(sent).toEqual({
      name: "Ada Lovelace",
      reg_no: "25ABC1234",
      email: "ada.lovelace2025@vitstudent.ac.in",
      phone: "+91 98765 43210",
      department: "CSE",
      year: "2nd",
      resume_url: null,
      github_url: null,
      linkedin_url: null,
      portfolio_url: null,
      team: "Agentic AI",
      tools: "Python, Claude Code, Git",
      answers: questionsFor("Agentic AI").map((q, i) => ({ q, a: (app().answers as string[])[i] })),
      team_2: "Web Development",
      team_2_tools: "React, Next.js, Tailwind",
      team_2_answer: { q: backupQuestionFor("Web Development"), a: app().team_2_a },
      team_3: null,
      team_3_tools: null,
      team_3_answer: null,
      why: "I want to build agents with Claude.",
      other_club: false,
      other_club_name: null,
      other_club_role: null,
      other_club_work: null,
      other_club_learnings: null,
      task: "I would hand it my lab-record formatting, with read access to my notes only.",
      intake: "2026-27",
    });
  });
  it("application: refused while applications are not open, before touching the database", async () => {
    const f = stubDb(201);
    try {
      rec.value = { ...rec.value, status: "soon" };
      const soon = await postApplication(request(app()));
      expect(soon.status).toBe(403);
      expect((await soon.json()).message).toMatch(/not open yet/);
      rec.value = { ...rec.value, status: "open", closes: "2020-01-01" };
      expect((await postApplication(request(app()))).status).toBe(403);
      expect(f).not.toHaveBeenCalled();
    } finally {
      rec.value = { status: "open", intake: "2026-27", taskPrompt: "t" };
    }
  });
  it("application: a second one in the same intake says so", async () => {
    stubDb(409, { code: "23505" });
    const res = await postApplication(request(app()));
    expect(res.status).toBe(409);
    expect((await res.json()).message).toMatch(/already applied/);
  });
});

describe("questions", () => {
  const ask = (o: Record<string, unknown> = {}) => ({ event_slug: "some-event", question: "Is it free to attend?", ...o });
  it("validates: question length, optional name and email", () => {
    expect(QuestionInput.safeParse(ask()).success).toBe(true);
    expect(QuestionInput.safeParse(ask({ name: "", email: "" })).success).toBe(true);
    expect(QuestionInput.safeParse(ask({ question: "Hi" })).success).toBe(false);
    expect(QuestionInput.safeParse(ask({ question: "x".repeat(501) })).success).toBe(false);
    expect(QuestionInput.safeParse(ask({ email: "nope" })).success).toBe(false);
    expect(QuestionInput.safeParse(ask({ event_slug: "Bad Slug" })).success).toBe(false);
  });
  it("saves only the question columns; empty name and email become null", async () => {
    const f = stubDb(201);
    const res = await postQuestion(request(ask({ name: "", email: "", website: "" })));
    expect(res.status).toBe(200);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://p.supabase.co/rest/v1/event_questions");
    expect(JSON.parse(init.body as string)).toEqual({ event_slug: "some-event", question: "Is it free to attend?", name: null, email: null });
  });
  it("cannot set an answer or publish itself (extra fields are dropped)", async () => {
    const f = stubDb(201);
    await postQuestion(request(ask({ answer: "Yes", show_on_site: true, hidden: false })));
    const sent = JSON.parse((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(Object.keys(sent).sort()).toEqual(["email", "event_slug", "name", "question"]);
  });
  it("closed events, spam and bots", async () => {
    stubDb(401, { code: "42501" });
    expect((await postQuestion(request(ask()))).status).toBe(403);
    stubDb(400, { code: "P0001" });
    expect((await postQuestion(request(ask()))).status).toBe(429);
    const f = stubDb(201);
    expect(await (await postQuestion(request(ask({ website: "http://spam" })))).json()).toEqual({ ok: true });
    expect(f).not.toHaveBeenCalled();
  });
});

describe("readJsonLimited", () => {
  const streamed = (text: string, chunk = 1000) => {
    const bytes = new TextEncoder().encode(text);
    let at = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(c) {
        if (at >= bytes.length) return c.close();
        c.enqueue(bytes.slice(at, (at += chunk)));
      },
    });
    // no Content-Length header, like a chunked upload
    return new Request("https://x.test/api/x", { method: "POST", body, duplex: "half" } as RequestInit);
  };
  it("reads a normal body", async () => {
    expect(await readJsonLimited(streamed(JSON.stringify({ a: 1 })))).toEqual({ ok: true, body: { a: 1 } });
  });
  it("stops at the limit even without Content-Length", async () => {
    expect(await readJsonLimited(streamed(JSON.stringify({ a: "x".repeat(50_000) })))).toEqual({ ok: false, tooLarge: true });
  });
  it("says when it is not JSON", async () => {
    expect(await readJsonLimited(streamed("not json"))).toEqual({ ok: false, tooLarge: false });
  });
  it("keeps multi-byte characters split across chunks intact", async () => {
    expect(await readJsonLimited(streamed(JSON.stringify({ n: "தமிழ் ✓" }), 3))).toEqual({ ok: true, body: { n: "தமிழ் ✓" } });
  });
});
