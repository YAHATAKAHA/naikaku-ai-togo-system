import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { lstat, readFile, readdir, realpath, stat } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { sanitizeInformationLeaks } from "../src/domain/dataLeakProtection";
import { localTeamEnvironment } from "./localTeamAdapters";

const exec = promisify(execFile);
export type WorkspaceSnapshot = Record<string, string>;

const ignoredDirectories = new Set([
  ".git", ".naikaku-data", "node_modules", ".venv", "venv", "__pycache__",
  ".pytest_cache", ".next", "dist", "build", "coverage", "target", ".DS_Store"
]);
const secretName = /(^|\/)(?:\.env(?:\..*)?|\.ssh|\.aws|\.config|\.codex|\.claude|\.qwen|credentials(?:\.[^/]*)?|secrets(?:\.[^/]*)?|[^/]+\.(?:pem|key|p12|pfx))(?=$|\/)/i;
const isTextFile = /(?:\.(?:js|mjs|cjs|jsx|ts|tsx|py|rb|go|rs|java|kt|swift|json|md|txt|toml|yaml|yml|css|html|sh|sql)|(?:^|\/)(?:Makefile|Dockerfile))$/i;

export function evidenceText(text: string, limit = 30_000) {
  return sanitizeInformationLeaks(text.replace(/\u001b\[[0-9;?]*[A-Za-z]/g, "")).sanitized.slice(-limit);
}

export async function canonicalProject(project: string) {
  const value = project.trim().replace(/^~(?=\/)/, homedir());
  if (!value || value.includes("\0")) throw new Error("Select a project directory.");
  const canonical = await realpath(path.resolve(value));
  if (!(await stat(canonical)).isDirectory()) throw new Error("Select a directory, not a file.");
  if (canonical === path.parse(canonical).root || canonical === await realpath(homedir())) {
    throw new Error("Select a specific project, not the home or filesystem root.");
  }
  return canonical;
}

async function git(project: string, args: string[]) {
  return (await exec("git", ["-C", project, ...args], {
    env: localTeamEnvironment(), maxBuffer: 64 * 1024 * 1024, timeout: 15_000
  })).stdout;
}

async function projectFiles(project: string) {
  try {
    return [...new Set((await git(project, ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", "."]))
      .split("\0").filter(Boolean))].sort();
  } catch {
    const files: string[] = [];
    const walk = async (dir: string) => {
      for (const entry of await readdir(path.join(project, dir), { withFileTypes: true })) {
        const relative = path.join(dir, entry.name);
        if (ignoredDirectories.has(entry.name) || secretName.test(relative)) continue;
        if (entry.isDirectory()) await walk(relative);
        else if (entry.isFile()) files.push(relative);
      }
    };
    await walk("");
    return files.sort();
  }
}

function inProject(file: string) {
  return !path.isAbsolute(file) && !file.split(path.sep).some(part => part === ".." || part === ".git" || part === ".naikaku-data");
}

export async function snapshotWorkspace(project: string): Promise<WorkspaceSnapshot> {
  const snapshot: WorkspaceSnapshot = Object.create(null);
  const files = await projectFiles(project);
  for (let index = 0; index < files.length; index += 12) {
    await Promise.all(files.slice(index, index + 12).map(async file => {
      if (!inProject(file) || secretName.test(file)) return;
      const full = path.join(project, file);
      try {
        if (!(await lstat(full)).isFile()) return;
        const hash = createHash("sha256");
        for await (const chunk of createReadStream(full)) hash.update(chunk);
        snapshot[file] = hash.digest("hex");
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      }
    }));
  }
  return snapshot;
}

export function changedTeamFiles(before: WorkspaceSnapshot, after: WorkspaceSnapshot) {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter(file => before[file] !== after[file]).sort();
}

export async function teamProjectContext(project: string, files: string[], changed?: string[]) {
  const wanted = changed || files;
  const sorted = [...wanted].sort((a, b) => {
    const score = (file: string) => /(?:test|spec|README|package\.json|pyproject)/i.test(file) ? 0 : 1;
    return score(a) - score(b);
  });
  const sections: string[] = [];
  let size = 0;
  for (const file of sorted) {
    if (size > 15_000 || !inProject(file) || !isTextFile.test(file) || secretName.test(file)) continue;
    try {
      const absolute = path.join(project, file);
      const info = await lstat(absolute);
      if (!info.isFile() || info.size > 80_000) continue;
      // Only excerpts are sent to non-tool roles, never hidden credential files.
      const content = evidenceText((await readFile(absolute, "utf8")).slice(0, 2400));
      sections.push("File: " + file + "\n" + content);
      size += content.length;
    } catch { /* deleted or unreadable */ }
  }
  return evidenceText("Project files: " + files.slice(0, 200).join(", ") + "\n\n" + sections.join("\n\n"), 20_000);
}

export async function teamProjectDiff(project: string, changed: string[]) {
  if (!changed.length) return "";
  let diff = "";
  try {
    diff = await git(project, ["diff", "--no-ext-diff", "--no-color", "HEAD", "--", ...changed.filter(file => !secretName.test(file))]);
  } catch { /* non-Git projects still have content-hash evidence */ }
  return evidenceText(diff, 45_000);
}

export interface TeamCheckCommand {
  command: string;
  args: string[];
}

export async function projectVerificationCommands(project: string): Promise<TeamCheckCommand[]> {
  const checks: TeamCheckCommand[] = [];
  try {
    const pkg = JSON.parse(await readFile(path.join(project, "package.json"), "utf8"));
    if (typeof pkg.scripts?.test === "string") checks.push({ command: "npm", args: ["run", "test"] });
    if (typeof pkg.scripts?.build === "string") checks.push({ command: "npm", args: ["run", "build"] });
  } catch {}
  try {
    if ((await stat(path.join(project, "tests"))).isDirectory()) {
      const files = await readdir(path.join(project, "tests"));
      if (files.some(file => /^test.*\.py$/.test(file))) checks.push({ command: "python3", args: ["-m", "unittest", "discover", "-s", "tests"] });
    }
  } catch {}
  return checks;
}
