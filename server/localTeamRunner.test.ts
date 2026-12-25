import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { LocalTeamService, normalizeTeamRequest } from "./localTeamRunner";
import { defaultTeamRoles, type TeamRequest } from "../src/domain/localTeam";
import type { TeamAgentResult } from "./localTeamAdapters";

describe("local independent team", () => {
  let root: string, project: string, dir: string;
  const readiness = async () => [{ backend: "codex" as const, installed: true, ready: true, detail: "chatgpt",
    roles: ["planner", "executor", "reviewer"] as const as ("planner" | "executor" | "reviewer")[] }];
  const makeRequest = (): TeamRequest => ({ project, mission: "Implement the function", roles: defaultTeamRoles(), locale: "en", maxRounds: 2 });
  let sequence = 0;
  const result = (text: string, code: number | null = 0): TeamAgentResult => ({
    text, code, stdout: text, stderr: "", stopped: false, timedOut: false, sessionId: "session-" + (++sequence), sessionKind: "provider"
  });

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), "naikaku-team-test-"));
    project = path.join(root, "project");
    dir = path.join(root, "runs");
    await mkdir(project);
    await writeFile(path.join(project, "package.json"), JSON.stringify({ scripts: { test: "node test.js" } }));
    await writeFile(path.join(project, "index.js"), "baseline");
  });
  afterEach(async () => { await rm(root, { recursive: true, force: true }); });

  it("uses the plan and actual review feedback in independent rounds and persists evidence", async () => {
    let rounds = 0;
    const agent = vi.fn(async ({ role, project: cwd, prompt }) => {
      expect(await readFile(path.join(cwd, "package.json"), "utf8")).toContain("node test.js");
      if (role === "planner") return result("PLAN: implement safe output");
      if (role === "executor") {
        expect(prompt).toContain("PLAN: implement safe output");
        if (++rounds === 2) expect(prompt).toContain("Handle the edge case");
        await writeFile(path.join(cwd, "index.js"), "revision " + rounds);
        return result("Implemented");
      }
      expect(prompt).toContain("index.js");
      expect(prompt).toContain("npm run test exit=0");
      return result(JSON.stringify({ verdict: rounds === 1 ? "revise" : "pass", summary: "Reviewed", findings: ["Handle the edge case"] }));
    });
    const process = vi.fn(async () => ({ code: 0, stdout: "tests pass", stderr: "", stopped: false, timedOut: false }));
    const service = new LocalTeamService({ dir, readiness, agent, process });
    const start = await service.start(makeRequest());
    const run = await service.wait(start.id);
    expect(run.status).toBe("passed");
    expect(run.round).toBe(2);
    expect(run.changedFiles).toEqual(["index.js"]);
    const roles = run.steps.filter(step => step.role !== "verification");
    expect(roles.map(step => step.role)).toEqual(["planner", "executor", "reviewer", "executor", "reviewer"]);
    expect(new Set(roles.map(step => step.sessionId)).size).toBe(5);
    expect(run.verification).toHaveLength(2);
    expect(await readFile(path.join(run.evidenceDir, "review-1.json"), "utf8")).toContain("revise");
    expect((await new LocalTeamService({ dir }).get(start.id)).status).toBe("passed");
  });

  it("cannot accept failed tests even if the AI votes pass", async () => {
    const agent: NonNullable<ConstructorParameters<typeof LocalTeamService>[0]>["agent"] =
      async ({ role }) => result(role === "reviewer" ? '{"verdict":"pass","summary":"ok","findings":[]}' : "working");
    const service = new LocalTeamService({ dir, readiness, agent,
      process: async () => ({ code: 1, stdout: "assertion failure", stderr: "", stopped: false, timedOut: false }) });
    const run = await service.start({ ...makeRequest(), maxRounds: 1 });
    const final = await service.wait(run.id);
    expect(final.status).toBe("needs-review");
    expect(final.review?.verdict).toBe("revise");
    expect(final.verification[0].exitCode).toBe(1);
  });

  it("does not accept a reused provider session", async () => {
    const service = new LocalTeamService({ dir, readiness,
      agent: async () => ({ ...result("working"), sessionId: "same" }) });
    const run = await service.start(makeRequest());
    const final = await service.wait(run.id);
    expect(final.status).toBe("failed");
    expect(final.message).toContain("reused");
  });

  it("stops and resumes with a new session without dropping earlier evidence", async () => {
    let stopped = false;
    const agent: NonNullable<ConstructorParameters<typeof LocalTeamService>[0]>["agent"] = async ({ role, signal, project: cwd }) => {
      if (!stopped) {
        if (!signal.aborted) await new Promise<void>(resolve => signal.addEventListener("abort", () => resolve(), { once: true }));
        stopped = true;
        return { ...result("stopped", null), stopped: true };
      }
      if (role === "executor") await writeFile(path.join(cwd, "index.js"), "done");
      return result(role === "reviewer" ? '{"verdict":"pass","summary":"ok","findings":[]}' : "working");
    };
    const service = new LocalTeamService({ dir, readiness, agent, process: async () => ({ code: 0, stdout: "pass", stderr: "", stopped: false, timedOut: false }) });
    const first = await service.start(makeRequest());
    await vi.waitFor(async () => expect((await service.get(first.id)).steps[0]?.status).toBe("running"));
    expect((await service.stop(first.id)).status).toBe("stopped");
    await service.resume(first.id);
    const final = await service.wait(first.id);
    expect(final.status).toBe("passed");
    expect(final.steps[0].status).toBe("stopped");
    expect(final.steps.length).toBeGreaterThan(3);
  });

  it("does not launch an unready backend or grant read-only providers executor access", async () => {
    expect(() => normalizeTeamRequest({ ...makeRequest(), roles: { ...defaultTeamRoles(), executor: { backend: "ollama" } } })).toThrow("Codex");
    const service = new LocalTeamService({ dir, readiness: async () => [] });
    await expect(service.start(makeRequest())).rejects.toThrow("unavailable");
    expect(await service.list()).toEqual([]);
  });

  it("rejects simultaneous starts in one project", async () => {
    const service = new LocalTeamService({ dir, readiness, agent: async () => result("working"),
      process: async () => ({ code: 0, stdout: "pass", stderr: "", stopped: false, timedOut: false }) });
    const results = await Promise.allSettled([service.start(makeRequest()), service.start(makeRequest())]);
    expect(results.filter(item => item.status === "fulfilled")).toHaveLength(1);
    const run = results.find(item => item.status === "fulfilled");
    if (run?.status === "fulfilled") await service.wait(run.value.id);
  });
});
