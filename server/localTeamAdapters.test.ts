import { describe, expect, it } from "vitest";
import { mkdtemp, realpath, rm, access } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { runTeamProcess, localTeamEnvironment } from "./localTeamAdapters";

describe("team subprocess", () => {
  it("starts the real process in the selected folder", async () => {
    const project = await mkdtemp(path.join(tmpdir(), "naikaku-process-"));
    try {
      const run = await runTeamProcess(process.execPath, ["-e", "console.log(process.cwd())"], project, new AbortController().signal);
      expect(run.code).toBe(0);
      expect(run.stdout.trim()).toBe(await realpath(project));
    } finally { await rm(project, { recursive: true }); }
  });

  it("stops a real process before its scheduled file write", async () => {
    const project = await mkdtemp(path.join(tmpdir(), "naikaku-stop-"));
    try {
      const controller = new AbortController();
      const running = runTeamProcess(process.execPath, ["-e", "setTimeout(()=>require('fs').writeFileSync('late.txt','late'),5000)"], project, controller.signal);
      setTimeout(() => controller.abort(), 80);
      expect((await running).stopped).toBe(true);
      await expect(access(path.join(project, "late.txt"))).rejects.toThrow();
    } finally { await rm(project, { recursive: true }); }
  });

  it("does not inherit separately billed provider keys into CLI subprocesses", () => {
    expect(localTeamEnvironment()).not.toHaveProperty("OPENAI_API_KEY");
    expect(localTeamEnvironment()).not.toHaveProperty("ANTHROPIC_API_KEY");
    expect(localTeamEnvironment()).not.toHaveProperty("DASHSCOPE_API_KEY");
    expect(localTeamEnvironment().OLLAMA_HOST).toBe("127.0.0.1:11434");
  });
});
