import { LocalTeamService } from "../server/localTeamRunner";
import { defaultTeamRoles, isTeamActive, type TeamLocale, type TeamRequest, type TeamRoleConfig } from "../src/domain/localTeam";
import { localTeamCopy } from "../src/localTeamCopy";

const args = process.argv.slice(2);
const options: Partial<TeamRequest> = { roles: defaultTeamRoles(), locale: "ja", maxRounds: 3 };
let help = false, list = false, resume: string | undefined, show: string | undefined;
const mission: string[] = [];

function role(value: string): TeamRoleConfig {
  const [backend, ...model] = value.split(":");
  if (!["codex", "claude", "qwen", "ollama"].includes(backend)) throw new Error("Unknown backend: " + backend);
  return { backend: backend as TeamRoleConfig["backend"], model: model.join(":") || undefined };
}

async function main() {
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const next = () => {
      const value = args[++i];
      if (!value) throw new Error("Missing value for " + arg);
      return value;
    };
    if (arg === "--help" || arg === "-h") help = true;
    else if (arg === "--project") options.project = next();
    else if (arg === "--locale") options.locale = next() as TeamLocale;
    else if (arg === "--planner") options.roles!.planner = role(next());
    else if (arg === "--reviewer") options.roles!.reviewer = role(next());
    else if (arg === "--max-rounds") options.maxRounds = Number(next());
    else if (arg === "--resume") resume = next();
    else if (arg === "--show") show = next();
    else if (arg === "--list") list = true;
    else if (arg === "--no-color") continue;
    else if (arg.startsWith("--")) throw new Error("Unknown option: " + arg);
    else mission.push(arg);
  }
  const copy = localTeamCopy[options.locale!] || localTeamCopy.ja;
  if (help || (!list && !resume && !show && (!options.project || !mission.length))) {
    console.log("Naikaku AI | " + copy.team);
    console.log('  naikaku team --project /path/to/project "task"');
    console.log("  --planner codex|claude|qwen|ollama:MODEL");
    console.log("  --reviewer codex|claude|qwen|ollama:MODEL");
    console.log("  --max-rounds 3   --locale ja|en|zh-Hans|zh-Hant|ko");
    console.log("  --list   --show RUN-ID   --resume RUN-ID");
    process.exitCode = help ? 0 : 1;
    return;
  }
  const service = new LocalTeamService();
  if (list) {
    for (const run of await service.list()) console.log(run.id + "  " + copy[run.status] + "  " + run.request.mission.slice(0, 80));
    return;
  }
  if (show) {
    console.log(JSON.stringify(await service.get(show), null, 2));
    return;
  }
  options.mission = mission.join(" ");
  const started = resume ? await service.resume(resume) : await service.start(options);
  const useColor = process.stdout.isTTY && !process.env.NO_COLOR && !args.includes("--no-color");
  const color = (value: string) => useColor ? "\u001b[36m" + value + "\u001b[0m" : value;
  console.log(color("Naikaku AI | " + copy.team));
  console.log(copy.project + ": " + started.request.project);
  console.log(copy.session + ": " + started.id);
  let closing = false;
  const stop = () => {
    if (!closing) { closing = true; void service.stop(started.id).catch(() => {}); }
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  try {
    let last = "";
    for (;;) {
      const current = await service.get(started.id);
      const signature = current.steps.map(step => step.id + step.status).join(",") + current.status;
      if (signature !== last) {
        const step = current.steps.at(-1);
        if (step) console.log(color(copy.round + " " + step.round + " · " + copy[step.role]) + "  " + copy[step.status]);
        last = signature;
      }
      if (!isTeamActive(current.status)) {
        console.log(color(copy[current.status]) + (current.message ? ": " + current.message : ""));
        console.log(copy.evidence + ": " + current.evidenceDir);
        console.log(copy.changes + ": " + current.changedFiles.length);
        process.exitCode = current.status === "passed" ? 0 : 1;
        break;
      }
      await new Promise(resolve => setTimeout(resolve, 1200));
    }
  } finally {
    process.removeListener("SIGINT", stop);
    process.removeListener("SIGTERM", stop);
    await service.wait(started.id);
  }
}

main().catch(error => { console.error(error instanceof Error ? error.message : String(error)); process.exitCode = 1; });
