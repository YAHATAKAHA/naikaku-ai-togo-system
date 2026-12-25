import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { accessSync, constants } from "node:fs";
import { delimiter, join } from "node:path";
import type { TeamBackendReadiness, TeamRole, TeamRoleConfig } from "../src/domain/localTeam";
import { defaultRoles } from "../src/data/defaultCabinet";
import { invokeRoleProvider, validateProviderConfig } from "./providerAdapters";

export interface ProcessResult {
  code: number | null;
  stdout: string;
  stderr: string;
  stopped: boolean;
  timedOut: boolean;
}

export interface TeamAgentResult extends ProcessResult {
  text: string;
  sessionId?: string;
  sessionKind?: "provider" | "invocation";
}

const outputLimit = 2 * 1024 * 1024;

export function localTeamEnvironment(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const key of [
    "HOME", "USER", "LOGNAME", "PATH", "TMPDIR", "SHELL", "LANG", "LC_ALL",
    "LC_CTYPE", "CODEX_HOME", "CLAUDE_CONFIG_DIR", "XDG_CONFIG_HOME", "XDG_CACHE_HOME",
    "SystemRoot", "APPDATA", "LOCALAPPDATA", "PATHEXT"
  ]) {
    if (process.env[key]) env[key] = process.env[key];
  }
  return { ...env, CI: "1", NO_COLOR: "1", OLLAMA_HOST: "127.0.0.1:11434", OLLAMA_NOHISTORY: "1" };
}

export function commandAvailable(command: string) {
  return (process.env.PATH || "").split(delimiter).some(dir => {
    try {
      accessSync(join(dir, command), constants.X_OK);
      return true;
    } catch { return false; }
  });
}

export function runTeamProcess(command: string, args: string[], cwd: string,
  signal: AbortSignal, timeoutMs = 300_000, input?: string): Promise<ProcessResult> {
  if (signal.aborted) return Promise.resolve({ code: null, stdout: "", stderr: "", stopped: true, timedOut: false });
  return new Promise(resolve => {
    const grouped = process.platform !== "win32";
    const child = spawn(command, args, {
      cwd, env: localTeamEnvironment(), detached: grouped,
      stdio: [input === undefined ? "ignore" : "pipe", "pipe", "pipe"]
    });
    let stdout = "", stderr = "", timedOut = false, stopped = false;
    const terminate = (sig: NodeJS.Signals) => {
      try {
        if (grouped && child.pid) process.kill(-child.pid, sig);
        else child.kill(sig);
      } catch { /* process already exited */ }
    };
    let escalation: NodeJS.Timeout | undefined;
    const stop = () => {
      terminate("SIGTERM");
      if (!escalation) escalation = setTimeout(() => terminate("SIGKILL"), 3000);
    };
    const onAbort = () => { stopped = true; stop(); };
    const timeout = setTimeout(() => { timedOut = true; stop(); }, timeoutMs);
    signal.addEventListener("abort", onAbort, { once: true });
    if (signal.aborted) onAbort();
    child.stdout?.setEncoding("utf8").on("data", chunk => { stdout = (stdout + chunk).slice(-outputLimit); });
    child.stderr?.setEncoding("utf8").on("data", chunk => { stderr = (stderr + chunk).slice(-outputLimit); });
    child.stdin?.on("error", () => {});
    if (input !== undefined) child.stdin?.end(input);
    child.once("error", error => { stderr += "\n" + error.message; });
    child.once("close", code => {
      clearTimeout(timeout);
      if (escalation) clearTimeout(escalation);
      signal.removeEventListener("abort", onAbort);
      resolve({ code, stdout, stderr, stopped, timedOut });
    });
  });
}

const allRoles: TeamRole[] = ["planner", "executor", "reviewer"];
const readRoles: TeamRole[] = ["planner", "reviewer"];

export async function localTeamReadiness(cwd = process.cwd()): Promise<TeamBackendReadiness[]> {
  const signal = new AbortController().signal;
  const codex = commandAvailable("codex");
  const claude = commandAvailable("claude");
  const qwen = commandAvailable("qwen");
  const ollama = commandAvailable("ollama");
  const [codexStatus, claudeStatus, ollamaStatus] = await Promise.all([
    codex ? runTeamProcess("codex", ["login", "status"], cwd, signal, 10_000) : null,
    claude ? runTeamProcess("claude", ["auth", "status"], cwd, signal, 10_000) : null,
    ollama ? runTeamProcess("ollama", ["list"], cwd, signal, 10_000) : null
  ]);
  const codexLogin = codexStatus && /logged in/i.test(codexStatus.stdout + codexStatus.stderr) && codexStatus.code === 0;
  const codexSubscription = codexStatus && /logged in using chatgpt/i.test(codexStatus.stdout + codexStatus.stderr);
  let claudeLogin = false, claudeMethod = "";
  try {
    const result = JSON.parse(claudeStatus?.stdout || "{}");
    claudeLogin = result.loggedIn === true;
    claudeMethod = String(result.authMethod || "");
  } catch {}
  const models = (ollamaStatus?.code === 0 ? ollamaStatus.stdout : "").split("\n").slice(1)
    .map(line => line.trim().split(/\s+/)[0]).filter(name => name && !/cloud|remote/i.test(name));
  return [
    { backend: "codex", installed: codex, ready: Boolean(codexLogin), roles: allRoles,
      detail: codexSubscription ? "chatgpt" : codexLogin ? "configured" : codex ? "login-required" : "not-installed" },
    { backend: "claude", installed: claude, ready: claudeLogin, roles: readRoles,
      detail: claudeLogin ? (claudeMethod === "oauth" || claudeMethod === "claude.ai" ? "subscription" : "configured") : claude ? "login-required" : "not-installed" },
    { backend: "qwen", installed: qwen, ready: qwen, roles: readRoles, detail: qwen ? "upstream-login-unverified" : "not-installed" },
    { backend: "ollama", installed: ollama, ready: models.length > 0, roles: readRoles,
      detail: models.length ? "local-model" : ollama ? "model-required" : "not-installed", models },
    { backend: "api", installed: true, ready: true, roles: readRoles, detail: "byok" }
  ];
}

export const reviewSchema = {
  type: "object",
  additionalProperties: false,
  required: ["verdict", "summary", "findings"],
  properties: {
    verdict: { type: "string", enum: ["pass", "revise", "block"] },
    summary: { type: "string" },
    findings: { type: "array", items: { type: "string" } }
  }
};

function jsonEvents(raw: string): any[] {
  return raw.split("\n").flatMap(line => {
    try { return [JSON.parse(line)]; } catch { return []; }
  });
}

export async function callTeamAgent({ config, role, project, prompt, schemaPath, signal }: {
  config: TeamRoleConfig; role: TeamRole; project: string; prompt: string; schemaPath: string; signal: AbortSignal;
}): Promise<TeamAgentResult> {
  const review = role === "reviewer";
  let process: ProcessResult;
  if (config.backend === "codex") {
    process = await runTeamProcess("codex", [
      "-a", "never", "exec", "--ephemeral", "--ignore-user-config", "--ignore-rules",
      "--sandbox", role === "executor" ? "workspace-write" : "read-only",
      "--json",
      ...(config.model ? ["--model", config.model] : []),
      ...(review ? ["--output-schema", schemaPath] : []),
      "-"
    ], project, signal, 300_000, prompt);
    const events = jsonEvents(process.stdout);
    const sessionId = events.find(event => event.type === "thread.started")?.thread_id;
    const text = events.filter(event => event.type === "item.completed" && event.item?.type === "agent_message").at(-1)?.item?.text || "";
    return { ...process, text, sessionId, sessionKind: sessionId ? "provider" : undefined };
  }
  if (role === "executor") throw new Error("This backend does not have a verified workspace-write adapter in the team workflow.");
  if (config.backend === "api") {
    if (!config.provider) throw new Error("Choose a configured API provider.");
    const readiness = validateProviderConfig(config.provider);
    if (!readiness.ok || !readiness.secretReady) throw new Error(readiness.message);
    const base = defaultRoles.find(candidate => candidate.stage === (role === "reviewer" ? "critique" : "planning")) || defaultRoles[0];
    const controller = new AbortController();
    const stop = () => controller.abort();
    const timer = setTimeout(stop, 90_000);
    signal.addEventListener("abort", stop, { once: true });
    if (signal.aborted) stop();
    let result;
    try {
      result = await invokeRoleProvider({
        role: { ...base, provider: config.provider, systemPrompt: "Independent read-only AI cabinet role. Follow the supplied task and evidence contract." },
        mission: prompt,
        context: [],
        fetchImpl: (input, init) => fetch(input, { ...init, signal: controller.signal })
      });
    } finally {
      clearTimeout(timer);
      signal.removeEventListener("abort", stop);
    }
    return {
      code: result.status === "called" ? 0 : 1, stdout: result.text, stderr: result.detail,
      stopped: signal.aborted, timedOut: controller.signal.aborted && !signal.aborted,
      text: result.text, sessionId: randomUUID(), sessionKind: "invocation"
    };
  }
  if (config.backend === "claude") {
    process = await runTeamProcess("claude", [
      "--print", "--safe-mode", "--no-chrome", "--no-session-persistence",
      "--tools", "", "--permission-mode", "plan", "--strict-mcp-config",
      "--output-format", "json", ...(config.model ? ["--model", config.model] : []),
      ...(review ? ["--json-schema", JSON.stringify(reviewSchema)] : [])
    ], project, signal, 300_000, prompt);
    let result: any = {};
    try { result = JSON.parse(process.stdout); } catch {}
    const text = result.structured_output ? JSON.stringify(result.structured_output) : String(result.result || "");
    return { ...process, text, sessionId: result.session_id, sessionKind: result.session_id ? "provider" : undefined };
  }
  if (config.backend === "qwen") {
    process = await runTeamProcess("qwen", [
      "--prompt", prompt, "--output-format", "json", "--approval-mode", "plan", "--safe-mode",
      ...(config.model ? ["--model", config.model] : [])
    ], project, signal);
    let result: any = {};
    try { result = JSON.parse(process.stdout); } catch {}
    const item = Array.isArray(result) ? result.filter(event => event.type === "result").at(-1) : result;
    const sessionId = item?.session_id || item?.sessionId;
    const text = String(item?.result || item?.response || item?.text || "");
    return { ...process, text, sessionId, sessionKind: sessionId ? "provider" : undefined };
  }
  if (!config.model || /cloud|remote/i.test(config.model)) throw new Error("Choose an installed, local Ollama model.");
  // Check again before launch; ollama run can otherwise pull a missing model automatically.
  const readiness = await localTeamReadiness(project);
  if (!readiness.find(item => item.backend === "ollama")?.models?.includes(config.model)) {
    throw new Error("The selected Ollama model is not installed locally.");
  }
  process = await runTeamProcess("ollama", [
    "run", config.model, "--nowordwrap", ...(review ? ["--format", "json"] : [])
  ], project, signal, 300_000, prompt);
  const text = process.stdout.replace(/\u001b\[[0-9;?]*[A-Za-z]/g, "").trim();
  return { ...process, text, sessionId: randomUUID(), sessionKind: "invocation" };
}
