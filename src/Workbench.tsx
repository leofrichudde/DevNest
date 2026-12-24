import { gt, valid } from "semver";
import { version as appVersion } from "../package.json";
import React, { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { Project } from "./workspace";
import { useGit } from "./account";
export const desk = <T = any,>(op: string, dir = "", data: any = {}) =>
  invoke<T>("desk", { op, dir, data });
const remote = (op: string, target = "", login = "") =>
  invoke<any>("integrate", { op, target, login });
type Act = (op: string, dir?: string) => Promise<void>;
const get = (k: string) => localStorage.getItem(k) || "";
function read(k: string, def: any) {
  try {
    return JSON.parse(get(k)) ?? def;
  } catch {
    return def;
  }
}
function useTask() {
  const [msg, tell] = useState(""),
    [busy, wait] = useState(false);
  async function run(fn: () => Promise<unknown>) {
    wait(true);
    tell("");
    try {
      await fn();
    } catch (e) {
      tell(String(e));
    } finally {
      wait(false);
    }
  }
  return {
    run,
    tell,
    busy,
    status: busy || msg ? <p role="status">{busy ? "Working…" : msg}</p> : null,
  };
}
function Tabs({
  items,
  value,
  set,
}: {
  items: string[];
  value: string;
  set: (s: string) => void;
}) {
  return (
    <div className="row">
      {items.map((x) => (
        <button key={x} aria-pressed={value === x} onClick={() => set(x)}>
          {x}
        </button>
      ))}
    </div>
  );
}
function Editor({ dir = "" }) {
  const editorId = React.useId();
  const key = "ide:" + dir,
    [path, set] = useState(get(key)),
    [paths, list] = useState<string[]>([]),
    { run, status } = useTask();
  useEffect(() => {
    void run(async () => list((await desk("editors")) || []));
  }, []);
  function choose(s: string) {
    set(s);
    localStorage.setItem(key, s);
  }
  return (
    <>
      <div className="row">
        <label className="editorCaption" htmlFor={editorId}>
          {dir ? "Project editor" : "Default editor"}
        </label>
        <select
          id={editorId}
          value={path}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">{dir ? "Use default" : "VS Code"}</option>
          {Array.from(new Set([...paths, path]))
            .filter(Boolean)
            .map((x) => (
              <option key={x} value={x} title={x}>
                {x.split(/[\\/]/).pop()}
              </option>
            ))}
        </select>
        <button
          onClick={() =>
            run(async () => {
              const p = await desk("choose");
              if (p) choose(p);
            })
          }
        >
          Browse EXE
        </button>
      </div>
      {path && <p>{path}</p>}
      {status}
    </>
  );
}
export async function editor(dir: string, act: Act) {
  const path = get("ide:" + dir) || get("ide:");
  if (path) {
    if (!(await desk<boolean>("editor", dir, { path }))) return;
    await act("recent", dir);
  } else await act("code", dir);
  if (get("restore") === "yes") localStorage.setItem("lastEditor", dir);
}
function Environment({ dir, file }: { dir: string; file: string }) {
  const [doc, load] = useState<any>(),
    [text, write] = useState(""),
    [show, reveal] = useState(false),
    { run, status, busy, tell } = useTask();
  function fetchFile(save = false) {
    return run(async () => {
      const v = await desk(save ? "save" : "env", dir, {
        file,
        ...(save ? { original: doc.text, text } : {}),
      });
      load(v);
      write(v.text ?? "");
      reveal(false);
      if (save) tell("Saved locally.");
    });
  }
  useEffect(() => {
    void fetchFile();
  }, []);
  const keys = Array.from(
    text.matchAll(/^\s*(?:export\s+)?([A-Za-z0-9_]+)\s*=/gm),
    (m) => m[1],
  );
  const missing = doc?.keys.filter((k: string) => !keys.includes(k)) || [];
  return (
    <>
      {doc && (
        <>
          <p>
            {doc.text === null ? "New file · " : ""}
            {doc.ignored
              ? "Ignored by Git"
              : "Git ignore not confirmed. Keep secrets out of commits."}
          </p>
          <p>
            {missing.length
              ? "Missing from example · " + missing.join(", ")
              : "No missing example keys"}
          </p>
          {show ? (
            <textarea
              spellCheck={false}
              aria-label="Environment file"
              value={text}
              onChange={(e) => write(e.target.value)}
            />
          ) : (
            <pre>
              {keys.map((k) => k + " = ••••••").join("\n") || "No keys"}
            </pre>
          )}
          <div className="row">
            <button onClick={() => reveal(!show)}>
              {show ? "Mask" : "Reveal & edit"}
            </button>
            <button
              disabled={busy || text === doc.text}
              onClick={() => fetchFile(true)}
            >
              Save file
            </button>
            <button disabled={busy} onClick={() => fetchFile()}>
              Discard & reload
            </button>
          </div>
        </>
      )}
      {status}
    </>
  );
}
export function ProjectTools({
  p,
  deps,
  refresh,
}: {
  p: Project;
  deps: string[];
  refresh: () => void;
}) {
  const [tab, set] = useState("Health"),
    [file, pick] = useState(".env"),
    [out, list] = useState<any>(),
    { run, status, busy, tell } = useTask();
  function npm(op: string, pkg = "") {
    return run(async () => {
      const result = await desk(op, p.dir, { pkg });
      if (op === "outdated") {
        list(result);
        tell(
          Object.keys(result).length
            ? "Updates available"
            : "No outdated packages found.",
        );
      } else {
        list(undefined);
        tell("Finished. Check again to refresh versions.");
        refresh();
      }
    });
  }
  return (
    <div className="bench">
      <Tabs
        items={["Health", "Dependencies", "Environment", "Editor"]}
        value={tab}
        set={set}
      />
      {tab === "Health" && (
        <p>
          Review runtimes, dependencies, environment keys and port availability
          below before starting a project.
        </p>
      )}
      {tab === "Editor" && <Editor dir={p.dir} />}
      {tab === "Dependencies" && (
        <>
          {deps.length ? (
            <ul
              className="dependencyList"
              aria-label="Declared npm dependencies"
            >
              {deps.map((entry) => {
                const [name, ...version] = entry.split(/\s+/);
                return (
                  <li key={entry}>
                    <span>{name}</span>
                    <code>{version.join(" ")}</code>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p>No declared npm dependencies detected.</p>
          )}
          <div className="row">
            <button disabled={busy} onClick={() => npm("outdated")}>
              Check outdated
            </button>
            <button disabled={busy} onClick={() => npm("install")}>
              npm install
            </button>
          </div>
          {Object.entries<any>(out || {}).map(([k, v]) => (
            <div className="row" key={k}>
              <code>{k}</code>
              {v.current || "Missing"} → {v.wanted} · Latest {v.latest}
              <button
                disabled={busy || v.wanted === v.current}
                onClick={() => npm("update", k)}
              >
                Update compatible
              </button>
            </div>
          ))}
          {status}
        </>
      )}
      {tab === "Environment" && (
        <>
          <select value={file} onChange={(e) => pick(e.target.value)}>
            {[".env", ".env.local", ".env.development", ".env.production"].map(
              (x) => (
                <option key={x}>{x}</option>
              ),
            )}
          </select>
          <Environment dir={p.dir} file={file} key={file} />
        </>
      )}
    </div>
  );
}
function Commands({ all }: { all: Project[] }) {
  const [dir, pick] = useState(all[0]?.dir || ""),
    [cmd, edit] = useState(""),
    [items, list] = useState<string[]>(read("library", [])),
    { run, status } = useTask();
  function save(xs: string[]) {
    list(xs);
    localStorage.setItem("library", JSON.stringify(xs));
  }
  return (
    <>
      <p>
        Save reusable PowerShell commands locally. Never include credentials.
      </p>
      <div className="row">
        <select value={dir} onChange={(e) => pick(e.target.value)}>
          {all.map((p) => (
            <option key={p.dir} value={p.dir}>
              {p.name}
            </option>
          ))}
        </select>
        <input
          maxLength={500}
          placeholder="PowerShell command"
          value={cmd}
          onChange={(e) => edit(e.target.value)}
        />
        <button
          disabled={!cmd.trim()}
          onClick={() => {
            save(Array.from(new Set([...items, cmd.trim()])));
            edit("");
          }}
        >
          Save command
        </button>
      </div>
      {items.map((c) => (
        <div className="row" key={c}>
          <code>{c}</code>
          <button
            disabled={!dir}
            onClick={() =>
              run(() =>
                invoke("tool", {
                  op: "services",
                  dir,
                  param: JSON.stringify([[dir, c]]),
                }),
              )
            }
          >
            Run command
          </button>
          <button onClick={() => save(items.filter((x) => x !== c))}>
            Remove
          </button>
        </div>
      ))}
      {status}
    </>
  );
}
function Live({ tab, act }: { tab: string; act: Act }) {
  const [rows, list] = useState<any[]>([]),
    [filter, q] = useState(""),
    [err, warn] = useState("");
  useEffect(() => {
    let stale = false,
      id: number;
    async function update() {
      try {
        const v = await desk(tab.toLowerCase());
        if (!stale) {
          list(v || []);
          warn("");
        }
      } catch (e) {
        if (!stale) warn(String(e));
      }
      if (!stale) id = window.setTimeout(update, 2500);
    }
    void update();
    return () => {
      stale = true;
      clearTimeout(id);
    };
  }, [tab]);
  return (
    <>
      <div className="row">
        <input
          placeholder="Filter by name, PID or port"
          value={filter}
          onChange={(e) => q(e.target.value)}
        />
        <small>Live · Only Devroft services can be stopped</small>
      </div>
      {err || (!rows.length && <p>No active entries.</p>)}
      {rows
        .filter((r) =>
          [r.dir, r.pid, r.port, r.name]
            .join(" ")
            .toLowerCase()
            .includes(filter.toLowerCase()),
        )
        .map((r) => (
          <div className="row entry" key={r.pid + ":" + r.port}>
            <strong>
              {r.port ? ":" + r.port : r.cpu.toFixed(1) + "% CPU"}
            </strong>
            <code>{r.dir || r.name || "System"}</code>PID {r.pid}
            {!r.port && (
              <span>
                {(r.ram / 1048576).toFixed(1)} MB · {r.seconds || 0}s
              </span>
            )}
            {r.dir && <button onClick={() => act("stop", r.dir)}>Stop</button>}
          </div>
        ))}
    </>
  );
}
function Docker() {
  const [rows, list] = useState<any[]>([]),
    [logs, view] = useState(""),
    { run, status, busy } = useTask();
  function load(op = "", id = "") {
    return run(async () => {
      view("");
      if (op) {
        const s = await remote(op, id);
        if (op === "logs") {
          view(s || "No logs");
          return;
        }
      }
      list((await remote("containers")) || []);
    });
  }
  useEffect(() => {
    void load();
  }, []);
  return (
    <>
      <div className="row">
        <button disabled={busy} onClick={() => load()}>
          Refresh containers
        </button>
        <small>Active Docker context · {rows.length} {rows.length === 1 ? "container" : "containers"}</small>
      </div>
      {status}
      {rows.map((r) => (
        <div className="row entry" key={r.ID}>
          <code>
            {r.Names} · {r.Image} · {r.Status}
          </code>
          {[r.State === "running" ? "stop" : "start", "restart", "logs"].map(
            (op) => (
              <button key={op} disabled={busy} onClick={() => load(op, r.ID)}>
                {op}
              </button>
            ),
          )}
        </div>
      ))}
      {logs && <pre>{logs}</pre>}
    </>
  );
}
export function ProcessTools({
  all,
  act,
  children,
}: {
  all: Project[];
  act: Act;
  children: React.ReactNode;
}) {
  const [tab, set] = useState("Launcher");
  return (
    <>
      <section className="panel bench">
        <Tabs
          items={["Launcher", "Resources", "Ports", "Commands", "Docker"]}
          value={tab}
          set={set}
        />
        {tab === "Commands" ? (
          <Commands all={all} />
        ) : tab === "Docker" ? (
          <Docker />
        ) : tab !== "Launcher" ? (
          <Live key={tab} tab={tab} act={act} />
        ) : null}
      </section>
      <div hidden={tab !== "Launcher"}>{children}</div>
    </>
  );
}

export function ActivityFeed() {
  const { account, login } = useGit(),
    [target, choose] = useState(""),
    [op, select] = useState("Summary"),
    [result, show] = useState<any>(),
    { run, status, busy } = useTask();
  const repo = target || account?.repos[0]?.nameWithOwner || "";
  if (!login || !account?.repos.length) return null;
  return (
    <details className="panel bench activityFeed">
      <summary>Repository activity</summary>
      <div className="row">
        <select
          disabled={busy}
          value={repo}
          onChange={(e) => {
            choose(e.target.value);
            show(null);
          }}
        >
          {account.repos.map((r) => (
            <option key={r.nameWithOwner}>{r.nameWithOwner}</option>
          ))}
        </select>
        <select
          disabled={busy}
          value={op}
          onChange={(e) => {
            select(e.target.value);
            show(null);
          }}
        >
          {[
            "Summary",
            "Issues",
            "Pull requests",
            "Actions",
            "Releases",
            "Notifications",
          ].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <button
          disabled={busy}
          onClick={() =>
            run(async () => {
              show(null);
              show(await remote(op, repo, login));
            })
          }
        >
          Load activity
        </button>
      </div>
      {status}
      {result &&
        (Array.isArray(result) ? (
          result.length ? (
            result.map((r, i) => (
              <button
                key={i}
                onClick={() =>
                  run(() =>
                    remote(
                      "open",
                      op === "Notifications"
                        ? "https://github.com/notifications"
                        : r.url,
                    ),
                  )
                }
              >
                {r.title}
              </button>
            ))
          ) : (
            <p>No entries.</p>
          )
        ) : (
          <p>
            {result.stars} stars · {result.forks} forks · {result.branch}
          </p>
        ))}
    </details>
  );
}
export function WorkspaceTools({
  act,
  all,
  go,
}: {
  act: Act;
  all: Project[];
  go: (s: string) => void;
}) {
  const [kind, pick] = useState("node"),
    [name, set] = useState(""),
    { run, status, busy, tell } = useTask(),
    [restore, enable] = useState(get("restore") === "yes");
  const snapshot = read("lastLaunch", null),
    last = get("lastEditor"),
    tabs: string[] = read("shellDirs", []).filter((p: string) =>
      all.some((x) => x.dir === p),
    );
  return (
    <section className="panel bench">
      <h3>New project</h3>
      <div className="row">
        <select onChange={(e) => pick(e.target.value)} value={kind}>
          <option value="node">Node.js server</option>
          <option value="python">Python</option>
          <option value="rust">Rust</option>
        </select>
        <input
          placeholder="Project name"
          value={name}
          onChange={(e) => set(e.target.value)}
        />
        <button
          disabled={busy || !name.trim()}
          onClick={() =>
            run(async () => {
              if (await desk("template", "", { kind, name })) await act("scan");
            })
          }
        >
          Choose parent & create
        </button>
      </div>
      <details>
        <summary>Restore workspace</summary>
        <p>
          Remember the last successful profile, its local browser port, editor
          project and terminal folders. Commands are stored locally. Keep
          secrets out of profiles.
        </p>
        <label className="formChoice">
          <input
            type="checkbox"
            checked={restore}
            onChange={(e) => {
              enable(e.target.checked);
              localStorage.setItem("restore", e.target.checked ? "yes" : "no");
              if (!e.target.checked)
                for (const k of ["lastEditor", "lastLaunch", "shellDirs"])
                  localStorage.removeItem(k);
            }}
          />{" "}
          Remember sessions
        </label>
        {restore && (
          <div className="row">
            <button
              disabled={busy || !snapshot}
              onClick={() =>
                run(async () => {
                  if (
                    await invoke("tool", {
                      op: "services",
                      dir: snapshot.rows[0][0],
                      param: JSON.stringify(snapshot),
                    })
                  )
                    tell("Profile restored.");
                })
              }
            >
              Restore services & browser
            </button>
            <button disabled={!last} onClick={() => act("code", last)}>
              Reopen editor
            </button>
            <button
              disabled={!tabs.length}
              onClick={() => {
                window.dispatchEvent(
                  new CustomEvent("restoreTabs", { detail: tabs }),
                );
                go("Terminal");
              }}
            >
              Restore terminal folders ({tabs.length})
            </button>
          </div>
        )}
      </details>
      {status}
    </section>
  );
}
const allowed = (k: string) =>
  [
    "theme",
    "autoRefresh",
    "refreshSeconds",
    "compactSidebar",
    "collections",
  ].includes(k) || k.startsWith("tag:");
// The 1.1 installer exits before the previous WebView can clear this value.
function pendingUpdate() {
  const cached = get("newVersion");
  if (!cached || !valid(cached) || !gt(cached, appVersion)) {
    if (cached) localStorage.removeItem("newVersion");
    return "";
  }
  return cached;
}
export function Preferences() {
  const [auto, enable] = useState(get("checkUpdates") === "yes"),
    [version, set] = useState(pendingUpdate),
    { run, status, tell, busy } = useTask();
  function check(install = "") {
    return run(async () => {
      const v = await invoke<string>("updates", { install });
      localStorage.setItem("newVersion", v || "");
      set(v || "");
      tell(v ? "Available · " + v : "Up to date.");
    });
  }
  return (
    <section className="panel bench">
      <Editor />
      <details>
        <summary>Settings backup</summary>
        <p>
          Includes local folder paths, favorites, categories and display
          preferences. Keep this file private. Accounts, commands and
          environment files are excluded.
        </p>
        <div className="row">
          <button
            onClick={() =>
              run(async () => {
                if (
                  await desk(
                    "backup",
                    "",
                    Object.fromEntries(
                      Object.keys(localStorage)
                        .filter(allowed)
                        .map((k) => [k, get(k)]),
                    ),
                  )
                )
                  tell("Settings exported.");
              })
            }
          >
            Export settings
          </button>
          <button
            onClick={() =>
              run(async () => {
                const v = await desk("restore");
                if (!v) return;
                for (const [k, x] of Object.entries(v))
                  if (allowed(k) && typeof x === "string")
                    localStorage.setItem(k, x);
                tell("Imported. Restart Devroft to apply changes.");
              })
            }
          >
            Import settings
          </button>
        </div>
      </details>
      <div className="row updateControls">
        <h3>Updates</h3>
        <label className="formChoice">
          <input
            type="checkbox"
            checked={auto}
            onChange={(e) => {
              enable(e.target.checked);
              localStorage.setItem(
                "checkUpdates",
                e.target.checked ? "yes" : "no",
              );
            }}
          />{" "}
          Check daily at startup
        </label>
        <div className="updateActions">
          <button disabled={busy} onClick={() => check()}>
            Check now
          </button>
          {version && (
            <button disabled={busy} onClick={() => check(version)}>
              Run installer · {version}
            </button>
          )}
          <button
            onClick={() =>
              run(() =>
                remote(
                  "open",
                  "https://github.com/leofrichudde/DevNest/releases/latest",
                ),
              )
            }
          >
            Portable downloads
          </button>
        </div>
      </div>
      {status}
      <details>
        <summary>Getting started</summary>
        <p>
          Add a trusted folder under Workspace. Select a project name to check
          runtimes, configure an editor or compare environment keys. Install
          Node.js with npm for scripts, Git for version control, GitHub CLI for
          account features and Docker CLI with a running engine for containers.
          Use Ctrl K for quick actions. Hide to tray keeps services active. Quit
          stops them.
        </p>
      </details>
    </section>
  );
}
export function Startup() {
  const [v, set] = useState(pendingUpdate);
  useEffect(() => {
    if (
      get("checkUpdates") === "yes" &&
      Date.now() - Number(get("checked")) > 86400000
    ) {
      localStorage.setItem("checked", String(Date.now()));
      invoke<string>("updates", { install: "" })
        .then((x) => {
          localStorage.setItem("newVersion", x || "");
          set(x || "");
        })
        .catch(() => {});
    }
  }, []);
  return v ? <p>Update {v} available in Settings.</p> : null;
}
