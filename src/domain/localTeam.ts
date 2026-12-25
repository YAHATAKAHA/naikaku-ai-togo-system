import type { ProviderConfig } from "./types";

export const teamRoles = ["planner", "executor", "reviewer"] as const;
export type TeamRole = typeof teamRoles[number];
export type TeamBackend = "codex" | "claude" | "qwen" | "ollama" | "api";
export type TeamLocale = "ja" | "en" | "zh-Hans" | "zh-Hant" | "ko";
export type TeamStatus = "queued" | "running" | "passed" | "needs-review" | "failed" | "stopped" | "interrupted";
export type TeamPhase = TeamRole | "verification";

export interface TeamRoleConfig {
  backend: TeamBackend;
  model?: string;
  provider?: ProviderConfig;
}

export interface TeamRequest {
  project: string;
  mission: string;
  locale: TeamLocale;
  roles: Record<TeamRole, TeamRoleConfig>;
  maxRounds: number;
}

export interface TeamReview {
  verdict: "pass" | "revise" | "block";
  summary: string;
  findings: string[];
}

export interface TeamStep {
  id: string;
  role: TeamPhase;
  round: number;
  backend: string;
  status: "running" | "completed" | "failed" | "stopped";
  sessionId?: string;
  sessionKind?: "provider" | "invocation";
  startedAt: string;
  finishedAt?: string;
  exitCode?: number | null;
  summary?: string;
  transcript?: string;
}

export interface TeamVerification {
  command: string;
  round: number;
  exitCode: number | null;
  transcript: string;
  output: string;
}

export interface TeamRun {
  schema: "naikaku.local-team.v1";
  id: string;
  request: TeamRequest;
  status: TeamStatus;
  phase?: TeamPhase;
  round: number;
  roundLimit: number;
  createdAt: string;
  updatedAt: string;
  plan?: string;
  review?: TeamReview;
  steps: TeamStep[];
  verification: TeamVerification[];
  changedFiles: string[];
  evidenceDir: string;
  message?: string;
}

export interface TeamBackendReadiness {
  backend: TeamBackend;
  installed: boolean;
  ready: boolean;
  roles: TeamRole[];
  detail: string;
  models?: string[];
}

export function defaultTeamRoles(): TeamRequest["roles"] {
  return {
    planner: { backend: "codex" },
    executor: { backend: "codex" },
    reviewer: { backend: "codex" }
  };
}

export function isTeamActive(status: TeamStatus) {
  return status === "queued" || status === "running";
}
