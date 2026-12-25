import { useEffect, useState } from "react";
import {
  ArrowRight, Brain, CheckCircle2, CircleAlert, CircleStop, Clock3, Code2, FolderOpen,
  History, KeyRound, Play, Plus, RefreshCw, ScanEye, ShieldCheck, Terminal
} from "lucide-react";
import { defaultTeamRoles, isTeamActive, teamRoles, type TeamBackendReadiness, type TeamLocale,
  type TeamRequest, type TeamRole, type TeamRoleConfig, type TeamRun } from "../domain/localTeam";
import { gatewayBaseUrl } from "../domain/gatewayClient";
import { localTeamCopy } from "../localTeamCopy";
import type { CabinetRole } from "../domain/types";

const backendNames = { codex: "Codex CLI", claude: "Claude Code", qwen: "Qwen Code", ollama: "Ollama", api: "API (BYOK)" };
const roleIcons = { planner: Brain, executor: Code2, reviewer: ScanEye, verification: ShieldCheck };
const settingsKey = "naikaku.local-team.settings.v1";
const runKey = "naikaku.local-team.selected.v1";

function readSettings() {
  try {
    const data = JSON.parse(localStorage.getItem(settingsKey) || "{}");
    return {
      project: typeof data.project === "string" ? data.project : "",
      roles: data.roles && teamRoles.every(role => backendNames[data.roles[role]?.backend as keyof typeof backendNames])
        ? data.roles as TeamRequest["roles"] : defaultTeamRoles(),
      maxRounds: [1, 2, 3, 5, 10].includes(data.maxRounds) ? data.maxRounds as number : 3
    };
  } catch { return { project: "", roles: defaultTeamRoles(), maxRounds: 3 }; }
}

async function teamRequest<T>(route: string, body?: unknown): Promise<T> {
  const response = await fetch(gatewayBaseUrl() + "/v1/team/local" + route, body === undefined ? undefined : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || "HTTP " + response.status);
  return data as T;
}

interface Props {
  locale: TeamLocale;
  mission: string;
  onMissionChange: (mission: string) => void;
  onSingle: () => void;
  onPreview: () => void;
  onProviders: () => void;
  onAdvanced: () => void;
  apiRoles: CabinetRole[];
}

export function LocalTeamWorkbench({ locale, mission, onMissionChange, onSingle, onPreview, onProviders, onAdvanced, apiRoles }: Props) {
  const copy = localTeamCopy[locale];
  const [initial] = useState(readSettings);
  const [project, setProject] = useState(initial.project);
  const [roles, setRoles] = useState(initial.roles);
  const [maxRounds, setMaxRounds] = useState(initial.maxRounds);
  const [readiness, setReadiness] = useState<TeamBackendReadiness[]>([]);
  const [checking, setChecking] = useState(true);
  const [history, setHistory] = useState<TeamRun[]>([]);
  const [run, setRun] = useState<TeamRun | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [offline, setOffline] = useState(false);
  const apiChoices = apiRoles.filter(item => item.provider.endpoint && item.provider.model &&
    (!item.provider.apiKeyAlias || /^[A-Z][A-Z0-9_]*$/.test(item.provider.apiKeyAlias)));
  const running = run ? isTeamActive(run.status) : false;
  const ready = teamRoles.every(role => {
    const config = roles[role];
    const backend = readiness.find(item => item.backend === config.backend);
    return backend?.ready && backend.roles.includes(role) &&
      (config.backend !== "ollama" || backend.models?.includes(config.model || "")) &&
      (config.backend !== "api" || Boolean(config.provider?.model && config.provider.endpoint));
  });

  async function loadConnections() {
    setChecking(true);
    setOffline(false);
    setError("");
    try {
      const [backends, runs] = await Promise.all([
        teamRequest<TeamBackendReadiness[]>("/readiness"),
        teamRequest<TeamRun[]>("/runs")
      ]);
      setReadiness(backends);
      setHistory(runs);
      setRun(current => {
        if (current) return runs.find(item => item.id === current.id) || current;
        let selected = "";
        try { selected = localStorage.getItem(runKey) || ""; } catch {}
        return runs.find(item => item.id === selected) || runs.find(item => isTeamActive(item.status)) || null;
      });
    } catch { setOffline(true); }
    finally { setChecking(false); }
  }

  useEffect(() => { void loadConnections(); }, []);
  useEffect(() => {
    try { localStorage.setItem(settingsKey, JSON.stringify({ project, roles, maxRounds })); } catch {}
  }, [project, roles, maxRounds]);
  useEffect(() => {
    if (run) {
      try { localStorage.setItem(runKey, run.id); } catch {}
    }
  }, [run?.id]);
  useEffect(() => {
    if (!run || !running) return;
    const id = run.id;
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const current = await teamRequest<TeamRun>("/runs/" + id);
        if (disposed) return;
        setOffline(false);
        setRun(previous => previous?.id === id ? current : previous);
        setHistory(previous => [current, ...previous.filter(item => item.id !== id)]);
        if (!isTeamActive(current.status)) return;
      } catch { if (!disposed) setOffline(true); }
      if (!disposed) timer = setTimeout(poll, 1600);
    }
    timer = setTimeout(poll, 600);
    return () => { disposed = true; clearTimeout(timer); };
  }, [run?.id, running]);

  function setRole(role: TeamRole, config: TeamRoleConfig) {
    setRoles(previous => ({ ...previous, [role]: config }));
  }

  function selectRun(item: TeamRun) {
    setRun(item);
    setProject(item.request.project);
    setRoles(item.request.roles);
    setMaxRounds(item.request.maxRounds);
    onMissionChange(item.request.mission);
  }

  function newTask() {
    setRun(null);
    onMissionChange("");
    try { localStorage.removeItem(runKey); } catch {}
  }

  async function chooseProject() {
    setBusy(true); setError("");
    try {
      const result = await teamRequest<{ project: string }>("/choose-project", {});
      setProject(result.project);
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
    finally { setBusy(false); }
  }

  async function start() {
    setBusy(true); setError("");
    try {
      const created = await teamRequest<TeamRun>("/runs", { project, mission, locale, roles, maxRounds });
      setRun(created);
      setHistory(previous => [created, ...previous.filter(item => item.id !== created.id)]);
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
    finally { setBusy(false); }
  }

  async function act(action: "stop" | "resume") {
    if (!run) return;
    setBusy(true); setError("");
    try {
      const result = await teamRequest<TeamRun>("/runs/" + run.id + "/" + action, {});
      setRun(result); setHistory(previous => [result, ...previous.filter(item => item.id !== result.id)]);
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
    finally { setBusy(false); }
  }

  function detail(backend?: TeamBackendReadiness) {
    if (!backend) return checking ? copy.loading : copy.unavailable;
    switch (backend.detail) {
      case "chatgpt": return "ChatGPT";
      case "subscription": return copy.subscription;
      case "configured": return copy.configured;
      case "local-model": return copy.localModel;
      case "byok": return "BYOK";
      case "login-required": return copy.loginRequired;
      case "model-required": return copy.modelRequired;
      case "not-installed": return copy.notInstalled;
      default: return copy.unverified;
    }
  }

  const displayRequest = running && run ? run.request : { project, mission, roles, maxRounds };
  return (
    <section className="team-workbench">
      <div className="team-heading">
        <div><div className="team-kicker">NAIKAKU / WORKBENCH</div><h1>{copy.title}</h1></div>
        <button type="button" className="secondary-button" onClick={() => void loadConnections()} disabled={checking} title={copy.refresh}>
          <RefreshCw size={16} className={checking ? "team-spin" : undefined} /> {copy.refresh}
        </button>
      </div>
      {offline && <div className="team-alert" role="alert"><CircleAlert size={18} /><div>{copy.connection} <code>npm run dev</code></div><button type="button" className="secondary-button" onClick={() => void loadConnections()}>{copy.retry}</button></div>}
      {error && <div className="team-alert" role="alert"><CircleAlert size={18} /><span>{error}</span></div>}
      <div className="team-columns">
        <div className="team-composer">
          <label htmlFor="team-project">{copy.project}</label>
          <div className="team-folder">
            <input id="team-project" value={displayRequest.project} placeholder={copy.projectPlaceholder}
              onChange={event => setProject(event.target.value)} disabled={running || busy} spellCheck={false} />
            <button type="button" className="secondary-button" onClick={() => void chooseProject()} disabled={running || busy || offline}
              title={copy.choose} aria-label={copy.choose}><FolderOpen size={18} /><span>{copy.choose}</span></button>
          </div>
          <label htmlFor="team-mission">{copy.mission}</label>
          <textarea id="team-mission" rows={6} value={displayRequest.mission} placeholder={copy.missionPlaceholder}
            onChange={event => onMissionChange(event.target.value)} disabled={running || busy} />
          <div className="team-role-heading"><h2>{copy.team}</h2><span>03</span></div>
          <div className="team-role-list">
            {teamRoles.map((role, index) => {
              const config = displayRequest.roles[role];
              const selected = readiness.find(item => item.backend === config.backend);
              const Icon = roleIcons[role];
              const options = role === "executor" ? ["codex"] as const : ["codex", "claude", "qwen", "ollama", "api"] as const;
              return <article key={role} className="team-role" data-role={role}>
                <div className="team-role-title"><span className="team-role-icon"><Icon size={18} /></span>
                  <div><small>{String(index + 1).padStart(2, "0")}</small><label htmlFor={"team-" + role}>{copy[role]}</label></div>
                </div>
                <select id={"team-" + role} value={config.backend} disabled={busy || running}
                  onChange={event => {
                    const backend = event.target.value as TeamRoleConfig["backend"];
                    const model = readiness.find(item => item.backend === backend)?.models?.[0];
                    setRole(role, { backend, model });
                  }}>
                  {options.map(backend => <option key={backend} value={backend} disabled={Boolean(readiness.length) && !readiness.find(item => item.backend === backend)?.ready}>
                    {backendNames[backend]}
                  </option>)}
                </select>
                {config.backend === "ollama" && <select aria-label={copy.model + ": " + copy[role]} value={config.model || ""}
                  disabled={busy || running} onChange={event => setRole(role, { ...config, model: event.target.value })}>
                  <option value="">{copy.model}</option>{selected?.models?.map(model => <option key={model}>{model}</option>)}
                </select>}
                {config.backend === "api" && <select aria-label={copy.model + ": " + copy[role]} value={apiChoices.find(item =>
                    config.provider && item.provider.model === config.provider.model && item.provider.endpoint === config.provider.endpoint &&
                    item.provider.apiKeyAlias === config.provider.apiKeyAlias)?.id || ""}
                  disabled={busy || running} onChange={event => setRole(role, { backend: "api", provider: apiChoices.find(item => item.id === event.target.value)?.provider })}>
                  <option value="">{copy.model}</option>
                  {apiChoices.map(item => <option key={item.id} value={item.id}>{item.provider.provider}: {item.provider.model}</option>)}
                </select>}
                <small className="team-backend-state" data-ready={Boolean(selected?.ready)}><span />{detail(selected)}</small>
              </article>;
            })}
          </div>
          <div className="team-start-line">
            <label>{copy.rounds}<select aria-label={copy.rounds} value={displayRequest.maxRounds} disabled={running || busy}
              onChange={event => setMaxRounds(Number(event.target.value))}>{[1,2,3,5,10].map(n => <option key={n}>{n}</option>)}</select></label>
            <button className="primary-button" type="button" disabled={running || busy || checking || offline || !ready || !project.trim() || !mission.trim()}
              onClick={() => void start()}><Play size={18} /> {busy ? copy.busy : copy.start}</button>
          </div>
          <p className="team-scope"><ShieldCheck size={16} />{copy.scope}</p>
          {!checking && !ready && <p className="team-hint">{copy.needsBackend}</p>}
          <div className="team-other-actions">
            <button type="button" onClick={onPreview} disabled={!mission.trim() || running || busy}><ScanEye size={15}/>{copy.preview}</button>
            <button type="button" onClick={onSingle}><Terminal size={15}/>{copy.single}</button>
            <button type="button" onClick={onProviders}><KeyRound size={15}/>{copy.providers}</button>
            <button type="button" onClick={onAdvanced}>{copy.advanced}<ArrowRight size={14}/></button>
          </div>
        </div>
        <aside className="team-results">
          <div className="team-result-heading"><h2>{copy.current}</h2>
            {run && <span className="team-status" data-status={run.status}>{copy[run.status]}</span>}
          </div>
          {!run ? <div className="team-wait"><Clock3 size={28}/><strong>{copy.noRun}</strong></div> : <>
            <div className="team-run-task"><strong>{run.request.mission}</strong><code>{run.request.project}</code></div>
            <div className="team-run-actions">
              {running ? <button className="secondary-button" disabled={busy} onClick={() => void act("stop")}><CircleStop size={16}/>{copy.stop}</button> :
                <><button className="secondary-button" disabled={busy} onClick={newTask}><Plus size={16}/>{copy.newTask}</button>
                  {run.status !== "passed" && <button className="primary-button" disabled={busy} onClick={() => void act("resume")}><Play size={16}/>{copy.resume}</button>}</>}
              <small>{copy.round} {run.round}/{run.roundLimit}</small>
            </div>
            <ol className="team-timeline" aria-live="polite">
              {run.steps.map(step => {
                const Icon = roleIcons[step.role];
                return <li key={step.id} data-status={step.status}><span className="team-step-icon"><Icon size={17}/></span><div>
                  <strong>{copy[step.role]} <small>{step.backend === "local" ? "" : backendNames[step.backend as keyof typeof backendNames]}</small></strong>
                  <span>{copy[step.status]} · {copy.round} {step.round || "–"}</span>
                  {step.sessionId && <code title={step.sessionId}>{step.sessionKind === "provider" ? copy.session : copy.invocation}: {step.sessionId.slice(0, 12)}…</code>}
                  {step.summary && <details><summary>{copy.showLog}</summary><pre>{step.summary}</pre></details>}
                </div>{step.status === "completed" && <CheckCircle2 size={16}/>}</li>;
              })}
            </ol>
            {run.message && <p className="team-verdict" data-status={run.status}>{run.message}</p>}
            {run.plan && <details className="team-evidence-detail"><summary>{copy.plan}</summary><pre>{run.plan}</pre></details>}
            {run.review && <details className="team-evidence-detail" open={run.status !== "running"}>
              <summary>{copy.review} · {copy[run.review.verdict === "pass" ? "passed" : run.review.verdict]}</summary>
              <p>{run.review.summary}</p><ul>{run.review.findings.map((finding, index) => <li key={index}>{finding}</li>)}</ul>
            </details>}
            <details className="team-evidence-detail" open={run.status === "passed"}>
              <summary>{copy.checks} ({run.verification.length})</summary>
              {run.verification.map((check, index) => <div className="team-check" key={index}><code>{check.command}</code><span data-pass={check.exitCode === 0}>exit {String(check.exitCode)}</span></div>)}
              {!run.verification.length && <p>{copy.noEvidence}</p>}
            </details>
            <details className="team-evidence-detail"><summary>{copy.changes} ({run.changedFiles.length})</summary>
              {run.changedFiles.length ? <ul>{run.changedFiles.map(file => <li key={file}><code>{file}</code></li>)}</ul> : <p>{copy.noChange}</p>}
            </details>
            <div className="team-evidence-path"><span>{copy.evidence}</span><code>{run.evidenceDir}</code></div>
          </>}
          <div className="team-history">
            <h2><History size={16}/> {copy.history}</h2>
            {!history.length ? <p>{copy.noHistory}</p> : history.slice(0, 20).map(item =>
              <button type="button" key={item.id} data-active={item.id === run?.id} onClick={() => selectRun(item)}>
                <span>{item.request.mission}</span><small>{copy[item.status]} · {new Date(item.createdAt).toLocaleDateString(locale)}</small>
              </button>)}
          </div>
        </aside>
      </div>
    </section>
  );
}
