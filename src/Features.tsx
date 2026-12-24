import { ProjectTools } from "./Workbench";
import React, { useEffect, useState, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { Terminal as Console } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";
import satisfies from "semver/functions/satisfies";
import type { Project } from "./workspace";
import {
  Search,
  Trash2,
  Play,
  Square,
  Folder,
  Copy,
  ArrowRight,
} from "lucide-react";
const tool = <T,>(op: string, dir: string, param = "") =>
  invoke<T>("tool", { op, dir, param });
type Act = (name: string, dir?: string) => Promise<void>;
type Props = { all: Project[]; act: Act };
const defaultLine = (p?: Project) =>
  p?.script
    ? "npm.cmd run " + p.script
    : p?.tech === "Rust"
      ? "cargo run"
      : p?.tech === "Python"
        ? "python main.py"
        : p?.tech === "Go"
          ? "go run ."
          : p?.tech === ".NET"
            ? "dotnet run"
            : "";
function stored<T>(key: string, initial: T): [T, (v: T) => void] {
  const [value, set] = useState<T>(() => {
    try {
      return JSON.parse(localStorage.getItem(key)!) ?? initial;
    } catch {
      return initial;
    }
  });
  return [
    value,
    (v: T) => {
      set(v);
      localStorage.setItem(key, JSON.stringify(v));
    },
  ];
}
export function Palette({
  all,
  act,
  go,
  close,
  select,
  git,
  pages,
}: Props & {
  go: (s: string) => void;
  close: () => void;
  select: (p: Project) => void;
  git: (
    p: Project,
    tab: "Changes" | "History" | "Branches" | "Push" | "Pull",
  ) => void;
  pages: string[];
}) {
  const [term, q] = useState(""),
    [cursor, pick] = useState(0);
  const commands: [string, () => void][] = [];
  for (const page of pages) commands.push(["Go to " + page, () => go(page)]);
  for (const p of all) {
    commands.push(
      ["Inspect " + p.name, () => select(p)],
      ["Open " + p.name + " in editor", () => act("code", p.dir)],
      ["Show " + p.name + " in Explorer", () => act("open", p.dir)],
      ["Copy path · " + p.name, () => navigator.clipboard.writeText(p.dir)],
    );
    if (p.branch)
      commands.push(
        ["Commit changes · " + p.name, () => git(p, "Changes")],
        ["Push · " + p.name, () => git(p, "Push")],
        ["Pull · " + p.name, () => git(p, "Pull")],
        ["Branches · " + p.name, () => git(p, "Branches")],
        ["History · " + p.name, () => git(p, "History")],
      );
    if (p.script) commands.push(["Run " + p.name, () => act("run", p.dir)]);
  }
  const hits = commands
    .filter(([s]) =>
      term
        .toLowerCase()
        .split(" ")
        .every((k) => s.toLowerCase().includes(k)),
    )
    .slice(0, 40);
  const run = (i: number) => {
    if (hits[i]) {
      close();
      hits[i][1]();
    }
  };
  return (
    <div className="overlay" onClick={close}>
      <section className="palette" onClick={(e) => e.stopPropagation()}>
        <div className="row">
          <Search />
          <input
            autoFocus
            placeholder="Search projects and actions"
            value={term}
            onChange={(e) => {
              q(e.target.value);
              pick(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                e.stopPropagation();
                run(cursor);
              }
              if (e.key.startsWith("Arrow")) {
                e.preventDefault();
                const n = Math.max(
                  0,
                  Math.min(
                    hits.length - 1,
                    cursor + (e.key === "ArrowDown" ? 1 : -1),
                  ),
                );
                pick(n);
                document
                  .getElementById("cmd" + n)
                  ?.scrollIntoView({ block: "nearest" });
              }
            }}
          />
          <button aria-label="Close search" onClick={close}>
            Esc
          </button>
        </div>
        {!hits.length && <p>No matching actions or projects.</p>}
        {hits.map(([s], i) => (
          <button
            id={"cmd" + i}
            key={i}
            className={cursor === i ? "active" : ""}
            onClick={() => run(i)}
          >
            {s}
            <ArrowRight />
          </button>
        ))}
      </section>
    </div>
  );
}
function Picker({
  all,
  value,
  onChange,
}: {
  all: Project[];
  value: string;
  onChange: (s: string) => void;
}) {
  return (
    <select
      aria-label="Project folder"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">Select a project</option>
      {all.map((p) => (
        <option key={p.dir} value={p.dir}>
          {p.name} · {p.dir}
        </option>
      ))}
    </select>
  );
}
export function Shell({ all, visible }: { all: Project[]; visible: boolean }) {
  const [tabs, list] = useState<{ id: string; dir: string }[]>([]),
    [active, select] = useState(""),
    [split, toggle] = useState(false);
  function add(dirs: string[]) {
    const next = dirs
      .slice(0, 12 - tabs.length)
      .map((dir) => ({ dir, id: crypto.randomUUID() }));
    if (next.length) {
      list([...tabs, ...next]);
      select(next[0].id);
    }
  }
  useEffect(() => {
    const restore = (e: Event) => add((e as CustomEvent).detail);
    window.addEventListener("restoreTabs", restore);
    return () => window.removeEventListener("restoreTabs", restore);
  }, [tabs]);
  useEffect(() => {
    if (localStorage.getItem("restore") === "yes" && tabs.length)
      localStorage.setItem("shellDirs", JSON.stringify(tabs.map((t) => t.dir)));
  }, [tabs]);
  const second = tabs.find((t) => t.id !== active)?.id;
  return (
    <>
      {visible && (
        <div className="row bench terminalTabs">
          {tabs.map((t, i) => (
            <React.Fragment key={t.id}>
              <button
                aria-pressed={active === t.id}
                onClick={() => select(t.id)}
              >
                {i + 1} · {t.dir.split(/[\\/]/).pop()}
              </button>
              <button
                title="Close tab"
                onClick={() => {
                  list(tabs.filter((x) => x !== t));
                  if (t.id === active) select(second || "");
                }}
              >
                ×
              </button>
            </React.Fragment>
          ))}
          <button
            disabled={!all.length || tabs.length >= 12}
            onClick={() => add([all[0].dir])}
          >
            + New tab
          </button>
          <button disabled={tabs.length < 2} onClick={() => toggle(!split)}>
            {split ? "Single pane" : "Split"}
          </button>
        </div>
      )}
      {visible && !tabs.length && (
        <Pane
          all={all}
          id="initial"
          initial=""
          onOpen={(d) => {
            list([{ id: "initial", dir: d }]);
            select("initial");
          }}
        />
      )}
      <div className={split && tabs.length > 1 ? "panes" : ""}>
        {tabs.map((t) => (
          <div
            hidden={active !== t.id && (!split || t.id !== second)}
            key={t.id}
          >
            <Pane
              all={all}
              id={t.id}
              initial={t.dir}
              onFolder={(dir) =>
                list(
                  tabs.map((item) =>
                    item.id === t.id ? { ...item, dir } : item,
                  ),
                )
              }
            />
          </div>
        ))}
      </div>
    </>
  );
}
function Pane({
  all,
  id,
  initial,
  onOpen,
  onFolder,
}: {
  all: Project[];
  id: string;
  initial: string;
  onOpen?: (d: string) => void;
  onFolder?: (d: string) => void;
}) {
  const [dir, set] = useState(initial || all[0]?.dir || ""),
    [live, start] = useState(id === "initial" && !onOpen),
    [error, warn] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!live || !ref.current) return;
    const c = new Console({
      fontSize: 14,
      fontFamily: "Consolas, monospace",
      cursorBlink: true,
      theme: {
        background: "#101116",
        foreground: "#e4e6f4",
        cursor: "#bb9aff",
      },
    });
    const fit = new FitAddon();
    c.loadAddon(fit);
    c.open(ref.current);
    fit.fit();
    let gone = false;
    const send = (input = "") =>
      invoke("terminal", {
        id,
        input,
        cols: input ? 0 : c.cols,
        rows: input ? 0 : c.rows,
      }).catch((e) => warn(String(e)));
    const sub = listen<number[]>("shell-output-" + id, (e) => {
      if (!gone) c.write(new Uint8Array(e.payload));
    });
    const ob = new ResizeObserver(() => {
      if (!ref.current?.offsetWidth) return;
      fit.fit();
      send();
    });
    ob.observe(ref.current);
    c.onData((s) => send(s));
    sub
      .then(async () => {
        if (!gone) {
          await tool("shell", dir, id);
          if (gone) await tool("close", "", id);
          if (!gone) {
            send();
            c.focus();
          }
        }
      })
      .catch((e) => {
        warn(String(e));
        start(false);
      });
    return () => {
      gone = true;
      ob.disconnect();
      void sub.then((off) => off());
      c.dispose();
      void tool("close", "", id);
    };
  }, [live]);
  return (
    <section className="panel">
      <div className="row">
        <h3>PowerShell</h3>
        {!live && (
          <Picker
            all={all}
            value={dir}
            onChange={(d) => {
              set(d);
              onFolder?.(d);
            }}
          />
        )}
        <button
          disabled={!dir}
          className="primary"
          onClick={() => {
            warn("");
            if (onOpen) onOpen(dir);
            else start(!live);
          }}
        >
          {live ? "End session" : "Open shell"}
        </button>
      </div>
      {live && (
        <>
          <p>{dir} · Session stays open across pages.</p>
          <div className="console" ref={ref} />
        </>
      )}
      {error && <p>{error}</p>}
    </section>
  );
}
type Line = [string, string];
export function GitTable({
  items,
  inspect,
}: {
  items: Project[];
  inspect: (p: Project) => void;
}) {
  const [filter, set] = useState("all");
  const shown = items.filter(
    (p) =>
      filter === "all" ||
      (filter === "changes"
        ? p.changes
        : filter === "push"
          ? p.ahead
          : p.behind),
  );
  return (
    <section className="panel gitview">
      <div className="row">
        <h3>
          {items.length} {items.length === 1 ? "repository" : "repositories"}
        </h3>
        <select
          value={filter}
          aria-label="Repository filter"
          onChange={(e) => set(e.target.value)}
        >
          <option value="all">All repositories</option>
          <option value="changes">Uncommitted changes</option>
          <option value="push">Ahead of upstream</option>
          <option value="pull">Behind upstream</option>
        </select>
      </div>
      <p>
        Select a repository to stage files, commit or sync. Counts reflect the
        last fetch.
      </p>
      <div className="gitline">
        <span>Repository</span>
        <span>Branch</span>
        <span>Changes</span>
        <span>Ahead</span>
        <span>Behind</span>
        <span>Last commit</span>
      </div>
      {shown.map((p) => (
        <button
          key={p.dir}
          className="gitline"
          onClick={() => inspect(p)}
          title={p.dir}
        >
          <b>{p.name}</b>
          <code>{p.branch || p.error}</code>
          <span className={p.changes ? "pending" : ""}>{p.changes}</span>
          <span>{p.remote ? p.ahead : "—"}</span>
          <span>{p.remote ? p.behind || 0 : "—"}</span>
          <code>{p.hash || "—"}</code>
        </button>
      ))}
      {!shown.length && <p>No repositories match this filter.</p>}
    </section>
  );
}
export function Services({ all, act, running }: Props & { running: string[] }) {
  const [profiles, save] = stored<Record<string, Line[]>>("profiles", {});
  const [name, set] = useState("Local stack"),
    [rows, edit] = useState<Line[]>(profiles["Local stack"] || [["", ""]]),
    [msg, notify] = useState("");
  const [configs, store] = stored<Record<string, any>>("launchOptions", {}),
    [options, configure] = useState<any>(configs["Local stack"] || {});
  const payload = { ...options, rows };
  function remember(ok: unknown) {
    if (ok && localStorage.getItem("restore") === "yes")
      localStorage.setItem("lastLaunch", JSON.stringify(payload));
  }
  const update = (i: number, row: Line) =>
    edit(rows.map((v, k) => (i === k ? row : v)));
  return (
    <section className="panel">
      <div className="row">
        <h3>Launch profiles</h3>
        <select
          value=""
          onChange={(e) => {
            if (e.target.value) {
              set(e.target.value);
              edit(profiles[e.target.value]);
              configure(configs[e.target.value] || {});
            }
          }}
        >
          <option value="">
            {Object.keys(profiles).length
              ? "Load profile…"
              : "No saved profiles"}
          </option>
          {Object.keys(profiles).map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
        <input
          aria-label="Profile name"
          value={name}
          onChange={(e) => set(e.target.value)}
        />
        <button
          disabled={
            !name.trim() ||
            !rows.length ||
            rows.some(([d, c]) => !d || !c.trim())
          }
          onClick={() => {
            save({ ...profiles, [name]: rows });
            store({ ...configs, [name]: options });
            notify("Saved on this device.");
          }}
        >
          Save
        </button>
      </div>
      <p>
        Choose one PowerShell command per project. Keep credentials out of saved
        commands.
      </p>
      <details className="bench">
        <summary>Startup order & recovery</summary>
        <p>
          Services start from top to bottom. A port pauses startup until it
          listens on localhost. A timeout stops this launch.
        </p>
        {rows.map(
          ([d], i) =>
            d && (
              <div className="row" key={i}>
                <code>
                  {i + 1} · {d}
                </code>
                <input
                  type="number"
                  min="1"
                  max="65535"
                  placeholder="Wait for port"
                  value={options.ports?.[d] || ""}
                  onChange={(e) =>
                    configure({
                      ...options,
                      ports: { ...options.ports, [d]: e.target.value },
                    })
                  }
                />
              </div>
            ),
        )}
        <div className="row recoveryControls">
          <label className="formChoice">
            <input
              type="checkbox"
              checked={!!options.retry}
              onChange={(e) =>
                configure({ ...options, retry: e.target.checked })
              }
            />{" "}
            Retry once on failure
          </label>
          <input
            type="number"
            min="1"
            max="65535"
            aria-label="Open browser port"
            placeholder="Open browser port"
            value={options.browser || ""}
            onChange={(e) => configure({ ...options, browser: e.target.value })}
          />
        </div>
      </details>
      {rows.map(([d, c], i) => (
        <div className="row" key={i}>
          <Picker
            all={all}
            value={d}
            onChange={(v) =>
              update(i, [v, defaultLine(all.find((p) => p.dir === v))])
            }
          />
          <input
            aria-label="Service command"
            value={c}
            placeholder="npm.cmd run dev"
            onChange={(e) => update(i, [d, e.target.value])}
          />
          <button
            title="Remove service"
            onClick={() => edit(rows.filter((_, k) => k !== i))}
          >
            ×
          </button>
        </div>
      ))}
      <div className="row">
        <button onClick={() => edit([...rows, ["", ""]])}>+ Add service</button>
        <button
          disabled={!rows.length || rows.some(([d, c]) => !d || !c)}
          className="primary"
          onClick={() => {
            notify("");
            tool("services", rows[0][0], JSON.stringify(payload))
              .then(remember)
              .catch((e) => notify(String(e)));
          }}
        >
          <Play />
          Run profile
        </button>
        <button
          disabled={!rows.some(([d]) => running.includes(d))}
          onClick={() =>
            rows.forEach(([d]) => running.includes(d) && act("stop", d))
          }
        >
          <Square />
          Stop profile
        </button>
        <button
          disabled={!rows.some(([d]) => running.includes(d))}
          onClick={() => {
            notify("");
            tool("restart", rows[0][0], JSON.stringify(payload))
              .then(remember)
              .catch((e) => notify(String(e)));
          }}
        >
          Restart profile
        </button>
        {Object.hasOwn(profiles, name) && (
          <button
            onClick={() => {
              const obj = { ...profiles };
              delete obj[name];
              save(obj);
              notify("Profile removed.");
            }}
          >
            Remove profile
          </button>
        )}
      </div>
      {msg && <p>{msg}</p>}
    </section>
  );
}
export function Cleanup({ all, act }: Props) {
  const [dir, set] = useState(""),
    [items, list] = useState<{ name: string; bytes: number }[]>([]),
    [msg, notify] = useState("");
  useEffect(() => {
    let stale = false;
    list([]);
    notify("");
    if (dir) {
      notify("Calculating folder sizes…");
      tool<typeof items>("folders", dir)
        .then((a) => {
          if (!stale) {
            list(a);
            notify(
              a.length
                ? "Review folders before recycling. Check for local files first."
                : "No eligible folders.",
            );
          }
        })
        .catch((e) => notify(String(e)));
    }
    return () => {
      stale = true;
    };
  }, [dir]);
  return (
    <section className="panel">
      <div className="row">
        <h3>Storage cleanup</h3>
        <Picker all={all} value={dir} onChange={set} />
      </div>
      <p>{msg}</p>
      {items.map((i) => (
        <div key={i.name} className="row">
          <code>
            {dir}\\{i.name}
          </code>
          <span>{(i.bytes / 1e6).toFixed(2)} MB</span>
          <button
            onClick={() =>
              tool<boolean>("recycle", dir, i.name)
                .then((done) => {
                  if (done) act("scan");
                })
                .catch((e) => notify(String(e)))
            }
          >
            <Trash2 />
            Recycle
          </button>
        </div>
      ))}
    </section>
  );
}

type Info = {
  tools: Record<string, string>;
  node?: string;
  dependencies: string[];
  installed: boolean;
  missing: string[];
  env: boolean;
  scripts: Record<string, string> | null;
  languages: Record<string, number>;
  port: boolean;
  readme: string;
  history: string;
  status: string;
  diff: string;
};
export function Inspect({
  p,
  act,
  close,
}: {
  p: Project;
  act: Act;
  close: () => void;
}) {
  const [note, write] = stored("note:" + p.dir, ""),
    [tag, tagged] = stored("tag:" + p.dir, ""),
    [links, link] = stored("links:" + p.dir, "");
  const [info, fill] = useState<Info>(),
    [port, setPort] = useState("3000"),
    [msg, notify] = useState("");
  const read = () => {
    notify("");
    tool<Info>("info", p.dir, port)
      .then(fill)
      .catch((e) => notify(String(e)));
  };
  useEffect(read, [p.dir]);
  const total = Object.values(info?.languages || {}).reduce((a, b) => a + b, 0);
  return (
    <div className="panel inspect">
      <div className="row">
        <button onClick={() => act("open", p.dir)}>
          <Folder />
          Explorer
        </button>
        <button onClick={() => navigator.clipboard.writeText(p.dir)}>
          <Copy />
          Copy path
        </button>
        {p.branch && (
          <button
            onClick={() =>
              tool("fetch", p.dir)
                .then(() => {
                  close();
                  act("scan");
                })
                .catch((e) => notify(String(e)))
            }
          >
            Fetch origin
          </button>
        )}
      </div>
      {msg && <p>{msg}</p>}
      {!info ? (
        <p>Checking project…</p>
      ) : (
        <>
          <ProjectTools
            key={p.dir}
            p={p}
            deps={info.dependencies}
            refresh={read}
          />
          <details open>
            <summary>Environment checker</summary>
            {Object.entries(info.tools).map(([k, v]) => (
              <p key={k}>
                {k} · {v || "Not found on PATH"}{" "}
                {k === "node" && info.node && (
                  <>
                    {" "}
                    · Requires {info.node} ·{" "}
                    {satisfies(v, info.node) ? "Compatible" : "Check version"}
                  </>
                )}
              </p>
            ))}
            {info.dependencies.length > 0 && (
              <p>
                node_modules ·{" "}
                {info.installed
                  ? "Present"
                  : "Missing — install dependencies first"}
              </p>
            )}
            <p>
              .env · {info.env ? "Present" : "Not present"}{" "}
              {info.missing.length > 0 &&
                "· Missing keys: " + info.missing.join(", ")}
            </p>
            <div className="row">
              Local TCP port{" "}
              <input
                type="number"
                aria-label="Port"
                value={port}
                min="1"
                max="65535"
                onChange={(e) => {
                  setPort(e.target.value);
                  notify("Run the check to update the result.");
                }}
              />
              <button
                disabled={
                  !Number.isInteger(+port) || +port < 1 || +port > 65535
                }
                onClick={read}
              >
                Check port
              </button>
              {!msg && (info.port ? "Available" : "Unavailable")}
            </div>
          </details>
          <details>
            <summary>Languages, dependencies and scripts</summary>
            {Object.entries(info.languages).map(([k, v]) => (
              <p key={k}>
                {k} · {((v / total) * 100).toFixed(1)}%
              </p>
            ))}
            <pre>
              {Object.entries(info.scripts || {})
                .map(([k, v]) => k + " → " + v)
                .join("\n")}
            </pre>
            <pre>{info.dependencies.join("\n") || "No npm dependencies"}</pre>
          </details>
          {p.branch && (
            <details open={!!p.changes}>
              <summary>Changes and commit history</summary>
              <pre>{info.status || "Working tree clean"}</pre>
              {info.diff && <pre>{info.diff}</pre>}
              <pre>{info.history || "No commits"}</pre>
            </details>
          )}
          <details>
            <summary>README</summary>
            <pre>{info.readme || "No README.md found"}</pre>
          </details>
        </>
      )}
      <details open>
        <summary>Personal workspace</summary>
        <input
          value={tag}
          onChange={(e) => tagged(e.target.value)}
          placeholder="Collection, e.g. Freelance"
        />
        <input
          value={links}
          onChange={(e) => link(e.target.value)}
          placeholder="Project links"
        />
        <textarea
          value={note}
          onChange={(e) => write(e.target.value)}
          placeholder="Private notes on this device"
        />
      </details>
    </div>
  );
}
export function Analytics({ all }: { all: Project[] }) {
  const tech = [...new Set(all.map((p) => p.tech))];
  const [track, tracking] = stored("tracking", false);
  const seconds: Record<string, number> = JSON.parse(
    localStorage.getItem("seconds") || "{}",
  );
  const cutoff = Date.now() / 1000 - 90 * 86400;
  return (
    <section className="panel">
      <div className="row">
        <h3>Workspace activity</h3>
        <button onClick={() => tracking(!track)}>
          Process time tracking · {track ? "On" : "Off"}
        </button>
      </div>
      <p>
        Time counts running services while Devroft is open, not editor activity.
        Commits cover the last year.
      </p>
      {tech.map((t) => {
        const ps = all.filter((p) => p.tech === t);
        return (
          <div className="row metric" key={t}>
            <span>{t}</span>
            <progress max={Math.max(all.length, 1)} value={ps.length} />
            {ps.length} {ps.length === 1 ? "project" : "projects"} ·{" "}
            {(ps.reduce((a, p) => a + p.size, 0) / 1e6).toFixed(1)} MB
          </div>
        );
      })}
      <h3>Activity by project</h3>
      {[...all]
        .sort((a, b) => (b.dates?.length || 0) - (a.dates?.length || 0))
        .map((p) => (
          <div key={p.dir} className="row metric">
            <span>{p.name}</span>
            {p.dates?.length || 0}{" "}
            {p.dates?.length === 1 ? "commit" : "commits"} ·{" "}
            {Math.floor((seconds[p.dir] || 0) / 60)} min{" "}
            {p.branch &&
              !p.dates?.some((d) => d >= cutoff) &&
              " · No commits in 90 days"}
          </div>
        ))}
    </section>
  );
}
export function useTime(running: string[]) {
  useEffect(() => {
    const timer = setInterval(() => {
      if (localStorage.getItem("tracking") !== "true" || !running.length)
        return;
      const seconds = JSON.parse(localStorage.getItem("seconds") || "{}");
      for (const p of running) seconds[p] = (seconds[p] || 0) + 10;
      localStorage.setItem("seconds", JSON.stringify(seconds));
    }, 10000);
    return () => clearInterval(timer);
  }, [running.join("\n")]);
}
