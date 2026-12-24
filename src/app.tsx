import orbit from "../logo.svg";
import { resizeCorner } from "./resize";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Copy, PanelBottomClose } from "lucide-react";
import { useCollections, collection } from "./Collections";
import { GitPanel, type GitPage } from "./GitPanel";
import { GitCommitHorizontal, ArrowDown, History } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { AccountSettings } from "./Accounts";
import { Sun, Moon } from "lucide-react";
import { useGit, observeAccount } from "./account";
import {
  GitTable,
  Palette,
  Shell,
  Cleanup,
  Services,
  Inspect,
  Analytics,
  useTime,
} from "./Features";
import { BarChart3 } from "lucide-react";
import { GitHub } from "./GitHub";
import { useWorkspace, connect, action, type Project } from "./workspace";
import { Button } from "./components/ui/button";
import { motion } from "motion/react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import "./tailwind.css";
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  House,
  Folder,
  Star,
  Clock,
  GitBranch,
  Database,
  Activity,
  Terminal,
  Settings,
  Search,
  Minus,
  Square,
  X,
  Plus,
  Play,
  LayoutGrid,
  List,
  Ellipsis,
  ExternalLink,
  Check,
  ArrowUp,
  Github,
  ChevronDown,
  Atom,
  Zap,
  Cog,
  RefreshCw,
  FolderOpen,
} from "lucide-react";
import "@fontsource-variable/inter/index.css";
import "./style.css";
import "./studio.css";
import "./bench.css";
import {
  ActivityFeed,
  Startup,
  ProcessTools,
  WorkspaceTools,
  Preferences,
  desk,
  editor,
} from "./Workbench";
import {
  ArrowUpRight,
  HardDrive,
  LayoutDashboard,
  FolderGit2,
  Command,
  ChevronRight,
  CalendarDays,
  TriangleAlert,
  PanelLeft,
  FileCode2,
} from "lucide-react";

const nav = {
  Dashboard: LayoutDashboard,
  Projects: Folder,

  Favorites: Star,
  Recent: Clock,
  "Git Center": GitBranch,
  GitHub: Github,

  Processes: Activity,
  Terminal,
  Workspace: FolderOpen,
  Storage: HardDrive,
  Analytics: BarChart3,
  Settings,
};
const demoProjects: Project[] = [
  ["storefront-web", "React", "TypeScript", "a9f3e2b"],
  ["payment-api", "Python", "FastAPI", "f4c7d91"],
  ["portfolio", "Next.js", "Tailwind", "d3b8a77"],
  ["file-manager", "Rust", "Tauri", "c1e9f04"],
].map(([name, tech, sub, hash], i) => ({
  name,
  tech,
  sub,
  hash,
  branch: i === 1 ? "dev" : "main",
  dir: name,
  script: "dev",
  changes: i === 1 ? 3 : 0,
  ahead: i === 3 ? 2 : 0,
  remote: true,
  size: 1e9,
}));
const fmt = (n: number) =>
  n >= 1e9
    ? (n / 1e9).toFixed(1) + " GB"
    : n >= 1e6
      ? (n / 1e6).toFixed(1) + " MB"
      : Math.ceil(n / 1000) + " KB";
function Logo({ p }: { p: Project }) {
  if (p.tech === "Git")
    return (
      <i className="gitMark">
        <GitBranch />
      </i>
    );
  if (p.tech === "React")
    return (
      <svg
        className="react"
        viewBox="0 0 70 70"
        fill="none"
        stroke="currentColor"
        style={{ transform: "none", strokeWidth: 3 }}
      >
        {[0, 60, 120].map((a) => (
          <ellipse
            key={a}
            cx="35"
            cy="35"
            rx="33"
            ry="12"
            transform={"rotate(" + a + " 35 35)"}
          />
        ))}
        <circle cx="35" cy="35" r="5" fill="currentColor" />
      </svg>
    );
  if (p.sub === "FastAPI")
    return (
      <i className="fast">
        <Zap fill="white" />
      </i>
    );
  if (p.tech === "Next.js") return <i className="next">N</i>;
  if (p.tech === "Rust")
    return (
      <i className="rust">
        <Cog />
        <b>R</b>
      </i>
    );
  return <i className="generic">{p.tech.slice(0, 2)}</i>;
}
function Heat({ projects, demo }: { projects: Project[]; demo: boolean }) {
  const [months, set] = useState(12);
  const now = new Date(),
    start = new Date(now.getFullYear(), now.getMonth() - months + 1, 1);
  const labels = Array.from({ length: months }, (_, i) =>
    new Date(start.getFullYear(), start.getMonth() + i, 1).toLocaleString(
      "en",
      { month: "short" },
    ),
  );
  start.setDate(start.getDate() - start.getDay());
  const counts: Record<string, number> = {};
  for (const p of projects)
    for (const d of p.dates || []) {
      const key = new Date(d * 1000).toDateString();
      counts[key] = (counts[key] || 0) + 1;
    }
  let sum = 0;
  const days = [];
  for (let d = new Date(start); d <= now; d.setDate(d.getDate() + 1)) {
    const n = demo
      ? Math.floor(
          Math.pow(Math.abs(Math.sin(days.length * 387.87 + 94)), 5) * 5,
        )
      : counts[d.toDateString()] || 0;
    sum += n;
    days.push(
      <b
        key={days.length}
        title={d.toDateString() + " · " + n + " commits"}
        className={"level" + Math.min(4, n)}
      />,
    );
  }
  return (
    <section className="heat">
      <div className="row">
        <CalendarDays />
        <h3>Commit activity</h3>
        <select
          aria-label="Activity period"
          value={months}
          onChange={(e) => set(+e.target.value)}
        >
          {[12, 6, 3].map((n) => (
            <option key={n} value={n}>
              Last {n} months
            </option>
          ))}
        </select>
      </div>
      <div className="calendar">
        <div className="months">
          {labels.map((m) => (
            <span key={m}>{m}</span>
          ))}
        </div>
        <div className="row">
          <div className="week">
            Mon
            <br />
            Wed
            <br />
            Fri
          </div>
          <div
            className="days"
            role="img"
            aria-label={sum + " commits in the selected period"}
          >
            {days}
          </div>
        </div>
      </div>
      <div className="heatFoot">
        <span>
          {sum.toLocaleString("en")} {sum === 1 ? "commit" : "commits"}
        </span>
        <div>
          Less{" "}
          {[0, 1, 2, 3, 4].map((n) => (
            <b key={n} className={"level" + n} />
          ))}{" "}
          More
        </div>
      </div>
    </section>
  );
}
function Usage({
  labels,
  vals,
  amount,
  open,
}: {
  labels: string[];
  vals: number[];
  amount: string;
  open?: () => void;
}) {
  const total = vals.reduce((a, b) => a + Math.max(0, b), 0);
  let end = 0;
  return (
    <section className="usage">
      <div className="row">
        <HardDrive />
        <h3>Storage breakdown</h3>
        {open && (
          <button title="Open storage" onClick={open}>
            <ArrowUpRight />
          </button>
        )}
      </div>
      <div className="usageBody">
        <div className="diskRing">
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <circle cx="50" cy="50" r="42" stroke="var(--line)" />
            {vals.map((v, i) => {
              const start = end;
              const part = total ? (Math.max(v, 0) / total) * 100 : 0;
              end += part;
              return part > 0 ? (
                <circle
                  key={i}
                  cx="50"
                  cy="50"
                  r="42"
                  pathLength="100"
                  stroke={"var(--slice" + i + ")"}
                  strokeDasharray={Math.max(part - 0.55, part * 0.8) + " 100"}
                  strokeDashoffset={-start}
                />
              ) : null;
            })}
          </svg>
          <strong>{amount}</strong>
        </div>
        <div className="diskLabels">
          {labels.map((l, i) => (
            <div key={l}>
              <b style={{ background: "var(--slice" + i + ")" }} />
              {l}
              <strong>{fmt(Math.max(vals[i], 0))}</strong>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
function App() {
  const [collapsed, collapse] = useState(
    () => localStorage.getItem("compactSidebar") === "yes",
  );

  useEffect(() => {
    localStorage.setItem("compactSidebar", collapsed ? "yes" : "no");
  }, [collapsed]);

  const [maximized, setMaximized] = useState(false);
  useEffect(() => {
    const win = getCurrentWindow();
    const sync = () => void win.isMaximized().then(setMaximized);
    sync();
    const stop = win.onResized(sync);
    window.addEventListener("resize", sync);
    return () => {
      void stop.then((off) => off());
      window.removeEventListener("resize", sync);
    };
  }, []);
  const { login, checking, disconnected } = useGit();
  useEffect(observeAccount, []);
  const { data, setData, jobs } = useWorkspace();
  const [palette, pop] = useState(false),
    [light, theme] = useState(localStorage.getItem("theme") === "light");
  useEffect(() => {
    document.body.classList.toggle("light", light);
    localStorage.setItem("theme", light ? "light" : "dark");
  }, [light]);
  useTime(jobs.running);
  const [page, go] = useState("Dashboard"),
    [query, search] = useState(""),
    [list, toggle] = useState(false),
    [demo, preview] = useState(false),
    [busy, wait] = useState(true),
    [error, warn] = useState(""),
    [detail, show] = useState<Project | null>(null);
  const [repo, showRepo] = useState<{ p: Project; initial: GitPage } | null>(
    null,
  );
  const [auto, setAuto] = useState(
    () => localStorage.getItem("autoRefresh") === "on",
  );
  const intervals = [30, 60, 120, 300, 600, 900, 1800, 3600];
  const [seconds, setSeconds] = useState(() => {
    const value = Number(localStorage.getItem("refreshSeconds"));
    return intervals.includes(value) ? value : 300;
  });
  const [last, setLast] = useState("");
  const scanning = React.useRef(false);
  useEffect(() => {
    localStorage.setItem("autoRefresh", auto ? "on" : "off");
    localStorage.setItem("refreshSeconds", String(seconds));
    if (!auto || demo || busy || repo || detail) return;
    let cancelled = false;
    const timer = window.setInterval(async () => {
      if (scanning.current || document.querySelector("dialog[open]")) return;
      scanning.current = true;
      const before = useWorkspace.getState().data;
      try {
        const result = await action("scan");
        if (!cancelled && result && before === useWorkspace.getState().data) {
          setData(result);
          setLast(new Date().toLocaleTimeString("en-GB"));
        }
      } catch (e) {
        if (!cancelled) warn(String(e));
      } finally {
        scanning.current = false;
      }
    }, seconds * 1000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [auto, seconds, demo, busy, repo, detail, setData]);
  const openGit = (p: Project, initial: GitPage = "Changes") => {
    if (demo) {
      warn("Sample repository. Exit demo and select a local project.");
      return;
    }
    showRepo({ p, initial });
  };
  async function initialize(p: Project) {
    if (demo) return;
    try {
      await invoke("git_center", { op: "init", dir: p.dir, data: {} });
      await act("scan");
      openGit(p);
    } catch (e) {
      warn(String(e));
    }
  }
  async function act(a: string, dir?: string) {
    if (demo && dir) {
      warn("Sample project. Add a real project to use this action.");
      return;
    }
    if (
      ["scan", "add", "remove"].includes(a) &&
      !(a === "scan" && page === "GitHub")
    )
      wait(true);
    try {
      if (a === "code" && dir)
        return await editor(dir, async (op) => {
          const updated = await action(op, dir);
          if (updated) setData(updated);
        });
      const r = await action(a, dir);
      if (r) {
        setData(r);
        if (["scan", "add", "remove"].includes(a))
          setLast(new Date().toLocaleTimeString("en-GB"));
        if (a === "add") {
          preview(false);
          go(page === "Workspace" ? "Workspace" : "Dashboard");
          search("");
        }
      }
    } catch (e) {
      warn(String(e));
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    const unlisten = connect();
    act("scan");
    window.onkeydown = (e) => {
      if (document.querySelector("dialog[open]")) return;
      if (
        e.ctrlKey &&
        !e.altKey &&
        (e.code === "KeyK" || e.key.toLowerCase() === "k")
      ) {
        e.preventDefault();
        pop(true);
      }
      if (e.key === "Escape") {
        pop(false);
        show(null);
        warn("");
        search("");
      }
    };
    return () => {
      window.onkeydown = null;
      void unlisten.then((f) => f());
    };
  }, []);
  const all = demo ? demoProjects : data.projects,
    running = demo ? ["storefront-web"] : jobs.running;
  const total = (k: "size" | "deps" | "build" | "changes") =>
      all.reduce((a, p) => a + (p[k] || 0), 0),
    size = total("size");
  const vals = demo
    ? [12.4e9, 6.1e9, 3.2e9, 2.3e9]
    : [size - total("deps") - total("build"), total("deps"), total("build")];
  const labels = demo
    ? ["Projects", "Dependencies", "Docker", "Other"]
    : ["Projects", "Dependencies", "Build"];
  const metrics: [typeof Folder, string, number | string][] = [
    [FolderGit2, "Projects", all.length],
    [Activity, "Running", running.length],
    [GitBranch, "Git changes", total("changes")],
    [HardDrive, "Disk usage", demo ? "24 GB" : fmt(size)],
  ];
  const dashboard = page === "Dashboard";
  const groups = useCollections(data.projects);
  const rank = (p: Project) =>
    data.recent.includes(p.dir) ? data.recent.indexOf(p.dir) : 999;
  const filtered = all
    .filter(
      (p) =>
        (demo || page !== "Projects" || groups.matches(p)) &&
        [p.name, p.tech, p.sub, p.dir, collection(p.dir)]
          .join(" ")
          .toLowerCase()
          .includes(query.toLowerCase()) &&
        (page !== "Favorites" || data.stars.includes(p.dir)) &&
        (page !== "Recent" || demo || data.recent.includes(p.dir)) &&
        (page !== "Git Center" || p.branch || p.error) &&
        (page !== "Processes" || running.includes(p.dir)),
    )
    .sort((a, b) => (page === "Storage" ? b.size - a.size : rank(a) - rank(b)));
  function change(key: string) {
    document.querySelector("main")?.scrollTo(0, 0);
    go(key);
    search("");
    show(null);
  }
  return (
    <>
      {!maximized &&
        (
          [
            "North",
            "South",
            "West",
            "East",
            "NorthWest",
            "NorthEast",
            "SouthWest",
            "SouthEast",
          ] as const
        ).map((edge) => (
          <div
            aria-hidden
            key={edge}
            className={"resizeEdge " + edge}
            onPointerDown={(e) => {
              if (e.isPrimary && e.button === 0) {
                e.preventDefault();
                if (edge === "SouthWest" || edge === "SouthEast")
                  resizeCorner(e, edge === "SouthWest");
                else void getCurrentWindow().startResizeDragging(edge);
              }
            }}
          />
        ))}
      <header data-tauri-drag-region className="row">
        <div data-tauri-drag-region className="brand row">
          <img src={orbit} draggable={false} alt="" />
          Devroft
        </div>
        <button
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="railToggle"
          aria-pressed={collapsed}
          onClick={() => collapse(!collapsed)}
        >
          <PanelLeft />
        </button>
        <label className="row">
          <Search />
          <input
            placeholder="Search projects…"
            aria-label="Search projects"
            value={query}
            onChange={(e) => {
              search(e.target.value);
              if (e.target.value) groups.clear();
              if (
                [
                  "Workspace",
                  "Settings",
                  "Terminal",
                  "GitHub",
                  "Analytics",
                ].includes(page)
              )
                go("Projects");
            }}
          />
          <button
            className="shortcut"
            title="Search actions and projects"
            aria-label="Command palette"
            onClick={() => pop(true)}
          >
            Ctrl K
          </button>
        </label>
        {!demo && (
          <button
            className="tray-toggle"
            title="Hide to system tray"
            aria-label="Hide to system tray"
            onClick={() => desk("hide").catch((e) => warn(String(e)))}
          >
            <PanelBottomClose />
          </button>
        )}
        {demo && (
          <button
            className="sample"
            onClick={() => {
              preview(false);
              change("Dashboard");
            }}
          >
            Demo · Exit
          </button>
        )}
        <button
          className="theme-toggle"
          title={light ? "Use dark theme" : "Use light theme"}
          aria-label={light ? "Use dark theme" : "Use light theme"}
          onClick={() => theme(!light)}
        >
          {light ? <Moon /> : <Sun />}
        </button>
        {(
          [
            [Minus, "min"],
            [maximized ? Copy : Square, "max"],
            [X, "close"],
          ] as const
        ).map(([Icon, a]) => (
          <button
            title={a === "max" ? (maximized ? "Restore" : "Maximize") : a}
            aria-label={
              a === "min"
                ? "Minimize"
                : a === "max"
                  ? maximized
                    ? "Restore"
                    : "Maximize"
                  : "Close"
            }
            key={a}
            onClick={() => act(a)}
          >
            <Icon />
          </button>
        ))}
      </header>
      <aside className={collapsed ? "compact" : ""} aria-label="Navigation">
        {Object.entries(nav).map(([key, Icon], idx) => (
          <React.Fragment key={key}>
            {[0, 4, 8].includes(idx) && (
              <div className="navHeading">
                {idx === 0
                  ? "Overview"
                  : idx === 4
                    ? "Development"
                    : "Management"}
              </div>
            )}
            <button
              aria-label={key}
              title={key}
              aria-current={page === key ? "page" : undefined}
              className={page === key ? "active" : ""}
              onClick={() => change(key)}
            >
              <Icon />
              <span>{key}</span>
              {key === "Processes" && running.length > 0 && (
                <small>{running.length}</small>
              )}
            </button>
          </React.Fragment>
        ))}
        <button
          className="gh-account"
          title={demo ? "Demo" : login ? "@" + login : "GitHub"}
          onClick={() => change("Settings")}
        >
          <i className="avatar">
            {!demo && login ? login.slice(0, 2).toUpperCase() : <Github />}
          </i>
          <div>
            <b>
              {demo
                ? "Demo workspace"
                : login
                  ? "@" + login
                  : checking
                    ? "Checking…"
                    : "GitHub"}
            </b>
            <small>
              {demo
                ? "Sample data"
                : checking
                  ? "Checking account"
                  : login
                    ? "Connected"
                    : disconnected
                      ? "Disconnected"
                      : "Not connected"}
            </small>
          </div>
          <ChevronDown />
        </button>
      </aside>
      <main data-page={page}>
        <div className="row title">
          <h1>{page}</h1>
          {demo && <small className="demoFlag">Sample data</small>}
          {!demo && !["GitHub", "Settings", "Terminal"].includes(page) && (
            <button
              disabled={busy}
              title="Refresh workspace"
              onClick={() => act("scan")}
            >
              <RefreshCw /> Refresh
            </button>
          )}
          {!["Settings", "Terminal", "GitHub"].includes(page) && (
            <Button disabled={busy} onClick={() => act("add")}>
              <Plus />
              {page === "Workspace" ? "Add folder" : "Add project"}
            </Button>
          )}
        </div>
        <div hidden={page !== "Terminal" || demo}>
          <Shell all={data.projects} visible={page === "Terminal" && !demo} />
        </div>
        {!demo && page === "Dashboard" && <Startup />}
        {!demo && !busy && page === "Dashboard" && !data.roots.length && (
          <section className="panel bench">
            <h3>Set up your workspace</h3>
            <p>
              Add a trusted folder or create a project from a template. Click a
              project name to review requirements. Press Ctrl K to find actions.
            </p>
            <div className="row">
              <button onClick={() => change("Workspace")}>
                Browse templates
              </button>
              <button onClick={() => change("Settings")}>
                Setup guide & preferences
              </button>
            </div>
          </section>
        )}
        {!demo && page === "Settings" && <Preferences />}
        {!demo && page === "Workspace" && (
          <WorkspaceTools act={act} go={change} all={all} />
        )}
        {!demo && page === "GitHub" && <ActivityFeed key={login} />}
        {busy ? (
          <section className="empty">Scanning workspace…</section>
        ) : page === "GitHub" ? (
          demo ? (
            <section>Exit demo to connect to GitHub.</section>
          ) : (
            <GitHub
              projects={data.projects}
              refresh={() => act("scan")}
              open={(dir) => act("open", dir)}
            />
          )
        ) : page === "Workspace" ? (
          <section>
            {demo ? (
              <p>Exit demo to manage workspace folders.</p>
            ) : (
              <>
                <h3>Workspace folders</h3>
                <p>
                  Add a project folder or a parent folder to discover projects.
                  Use Refresh to scan again.
                </p>
                {!data.roots.length && (
                  <p>No folders yet. Choose Add folder to get started.</p>
                )}
                {data.roots.map((r) => (
                  <div className="row line workspaceRoot" key={r}>
                    <FolderOpen />
                    <strong style={{ overflowWrap: "anywhere", flex: 1 }}>
                      {r}
                    </strong>
                    <button
                      disabled={demo || !!running.length}
                      onClick={() => act("remove", r)}
                    >
                      Remove from workspace
                    </button>
                  </div>
                ))}
                <p>
                  Removing a folder leaves files on disk. Stop running projects
                  first.
                </p>
              </>
            )}
          </section>
        ) : page === "Settings" ? (
          <section className="settingsPanel">
            <div className="row panel">
              <Sun />
              <h3>Appearance</h3>
              <button onClick={() => theme(!light)}>
                {light ? "Use dark theme" : "Use light theme"}
              </button>
            </div>
            <br />
            <div className="panel">
              <div className="row">
                <RefreshCw />
                <h3>Auto-refresh</h3>
                <button
                  role="switch"
                  aria-checked={auto}
                  aria-label="Auto-refresh"
                  className={auto ? "primary" : ""}
                  onClick={() => setAuto(!auto)}
                >
                  <RefreshCw />
                  {auto ? "On" : "Off"}
                </button>
                <select
                  aria-label="Refresh interval"
                  value={seconds}
                  onChange={(e) => setSeconds(+e.target.value)}
                >
                  {intervals.map((n) => (
                    <option key={n} value={n}>
                      Every{" "}
                      {n === 30
                        ? "30 seconds"
                        : n === 60
                          ? "minute"
                          : n === 3600
                            ? "hour"
                            : n / 60 + " minutes"}
                    </option>
                  ))}
                </select>
                <button disabled={demo} onClick={() => act("scan")}>
                  Refresh now
                </button>
              </div>
              <p>
                Checks local projects while Devroft is open. Pauses in demo mode
                and during Git or project review. {last && "Last scan " + last}
              </p>
            </div>
            <br />
            {!demo && <AccountSettings />}
            <div className="about">
              <h3>About Devroft</h3>
              <p>Version 1.2.0 · MIT License · © 2026 Leofric Hudde</p>
              <button className="primary" onClick={() => act("profile")}>
                github.com/leofrichudde ↗
              </button>
            </div>
            <br />
            <p>
              Explore the dashboard with sample data. Use Demo · Exit to return
              to your projects.
            </p>
            <button
              className="primary"
              onClick={() => {
                preview(!demo);
                change("Dashboard");
              }}
            >
              {demo ? "Exit demo" : "Preview sample dashboard"}
            </button>
          </section>
        ) : page === "Git Center" ? (
          <GitTable items={filtered} inspect={(p) => openGit(p)} />
        ) : page === "Analytics" ? (
          <>
            <Analytics all={all} />
            <Heat projects={all} demo={demo} />
          </>
        ) : page === "Terminal" ? (
          <>
            <section>
              <h3>Process output</h3>
              {Object.keys(jobs.logs).length === 0 && (
                <p>Run a project to see its npm output here.</p>
              )}
              {Object.entries(jobs.logs).map(([dir, log]) => (
                <div key={dir}>
                  <p>{dir}</p>
                  <pre>{log}</pre>
                </div>
              ))}
            </section>
          </>
        ) : (
          <>
            {page === "Processes" && !demo && (
              <ProcessTools all={all} act={act}>
                <Services all={all} act={act} running={running} />
              </ProcessTools>
            )}
            {page === "Storage" && !demo && <Cleanup all={all} act={act} />}

            {(dashboard || page === "Storage") && (
              <section className="stats row" aria-label="Workspace summary">
                {metrics.map(([Icon, key, n], i) => {
                  const target = [
                    "Projects",
                    "Processes",
                    "Git Center",
                    "Storage",
                  ][i];
                  return (
                    <button
                      key={key}
                      className={"metricTile tone" + i}
                      aria-label={"Open " + target + " · " + n}
                      onClick={() => {
                        groups.clear();
                        change(target);
                      }}
                    >
                      <i>
                        <Icon />
                      </i>
                      <div>
                        {key}
                        <strong>{n}</strong>
                      </div>
                      <ArrowUpRight />
                    </button>
                  );
                })}
              </section>
            )}
            {page === "Storage" && (
              <Usage
                labels={labels}
                vals={vals}
                amount={String(metrics[3][2])}
              />
            )}
            {page === "Storage" && all.length > 0 && (
              <section className="mt-4">
                <h3>Largest projects · MB</h3>
                <ResponsiveContainer
                  width="100%"
                  height={Math.max(110, Math.min(filtered.length, 8) * 34 + 35)}
                >
                  <BarChart
                    layout="vertical"
                    margin={{ right: 26 }}
                    data={[...filtered]
                      .sort((a, b) => b.size - a.size)
                      .slice(0, 8)
                      .map((p) => ({
                        name: p.name,
                        MB: +(p.size / 1e6).toFixed(2),
                      }))}
                  >
                    <XAxis
                      type="number"
                      tick={{ fill: "var(--muted)", fontSize: 11 }}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={125}
                      tickFormatter={(name: string) =>
                        name.length > 17 ? name.slice(0, 15) + "…" : name
                      }
                      tick={{ fill: "var(--ink)", fontSize: 11 }}
                    />
                    <Tooltip
                      contentStyle={{
                        background: "var(--surface)",
                        color: "var(--ink)",
                      }}
                    />
                    <Bar
                      dataKey="MB"
                      fill="var(--accent)"
                      radius={[0, 4, 4, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </section>
            )}
            {!(page === "Processes" && !filtered.length) && (
              <div className="row toolbar">
                <h2>
                  {query
                    ? "Search results"
                    : dashboard
                      ? demo ||
                        (filtered.length > 0 &&
                          filtered
                            .slice(0, 4)
                            .every((p) => data.recent.includes(p.dir)))
                        ? "Recent projects"
                        : "Workspace projects"
                      : filtered.length +
                        (filtered.length === 1 ? " project" : " projects")}
                </h2>
                {dashboard && all.length > 0 && (
                  <button
                    className="viewAll"
                    onClick={() => {
                      groups.clear();
                      change("Projects");
                    }}
                  >
                    View all <ChevronRight />
                  </button>
                )}
                {page === "Projects" && !demo && groups.controls}
                <button
                  aria-pressed={!list}
                  title="Grid"
                  className={!list ? "primary" : ""}
                  onClick={() => toggle(false)}
                >
                  <LayoutGrid />
                </button>
                <button
                  aria-pressed={list}
                  title="List"
                  className={list ? "primary" : ""}
                  onClick={() => toggle(true)}
                >
                  <List />
                </button>
              </div>
            )}
            {!filtered.length && page !== "Processes" && (
              <section className="empty">
                <FolderOpen />
                <h3>
                  {all.length
                    ? query
                      ? "No matching projects"
                      : page === "Recent"
                        ? "Open a project in your editor or Explorer to see it here."
                        : page === "Favorites"
                          ? "Star a project to add it to Favorites."
                          : "No matching projects"
                    : data.roots.length
                      ? "No supported projects found"
                      : "Add your first project"}
                </h3>
                {!all.length && (
                  <>
                    <p>
                      Select a project or a folder of projects to scan locally.
                    </p>
                    <button className="primary" onClick={() => act("add")}>
                      <Plus />
                      Choose folder
                    </button>
                    <button
                      onClick={() => {
                        preview(true);
                        change("Dashboard");
                      }}
                    >
                      Preview sample dashboard
                    </button>
                  </>
                )}
              </section>
            )}
            <div className={list ? "cards list" : "cards"}>
              {filtered
                .slice(0, dashboard && !query ? 4 : undefined)
                .map((p) => {
                  const live = running.includes(p.dir),
                    star = data.stars.includes(p.dir);
                  return (
                    <motion.section
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.15 }}
                      key={p.dir}
                      className="card"
                      title={p.dir}
                    >
                      <div className="row top">
                        <Logo p={p} />
                        <div className="info">
                          <h3
                            tabIndex={0}
                            role="link"
                            aria-label={"Project details · " + p.name}
                            title={p.name}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") show(p);
                            }}
                            onClick={() => show(p)}
                          >
                            {p.name}
                          </h3>
                          {p.tech}
                          {p.sub && "  •  " + p.sub}
                        </div>
                        {page === "Projects" && !demo && groups.button(p)}
                        <button
                          aria-pressed={star}
                          title="Favorite"
                          onClick={() => act("star", p.dir)}
                        >
                          <Star fill={star ? "gold" : "none"} />
                        </button>
                        <button
                          aria-label={"Details for " + p.name}
                          title="Project details and tools"
                          onClick={() => show(p)}
                        >
                          <Ellipsis />
                        </button>
                      </div>
                      <div className="row status">
                        {p.branch ? (
                          <button
                            className="gcChip"
                            title="Manage branches"
                            aria-label={"Manage branches · " + p.branch}
                            onClick={() => openGit(p, "Branches")}
                          >
                            <GitBranch />
                            <b>{p.branch}</b>
                          </button>
                        ) : (
                          <span>
                            <GitBranch />
                            No Git
                          </span>
                        )}
                        {page === "Storage" ? (
                          fmt(p.size) + (p.partial ? " (partial)" : "")
                        ) : live ? (
                          <em>● Running</em>
                        ) : p.changes ? (
                          <em className="yellow">
                            ● {p.changes}{" "}
                            {p.changes === 1 ? "change" : "changes"}
                          </em>
                        ) : p.ahead ? (
                          <em className="blue">
                            <ArrowUp />
                            {p.ahead} {p.ahead === 1 ? "commit" : "commits"}{" "}
                            ahead
                          </em>
                        ) : p.behind ? (
                          p.behind + " behind"
                        ) : (
                          p.error ||
                          (p.branch && (
                            <>
                              <Check />
                              {p.remote ? "Synced" : "Local"}
                            </>
                          ))
                        )}
                        {p.branch ? (
                          <button
                            className="gcHash"
                            aria-label="Commit history"
                            title="Commit history"
                            onClick={() => openGit(p, "History")}
                          >
                            <History />
                            <code>{p.hash || "History"}</code>
                          </button>
                        ) : null}
                      </div>
                      <div className="row actions">
                        <button
                          title="Open folder"
                          onClick={() => act("open", p.dir)}
                        >
                          <ExternalLink /> Open
                        </button>
                        <button
                          disabled={!p.script && !live}
                          title={
                            p.script
                              ? "npm run " + p.script
                              : "No npm dev or start script"
                          }
                          onClick={() => act(live ? "stop" : "run", p.dir)}
                        >
                          {live ? (
                            <Square fill="currentColor" />
                          ) : (
                            <Play fill="currentColor" />
                          )}
                          {live ? "Stop" : "Run"}
                        </button>
                        {p.branch ? (
                          <>
                            <button
                              className="gitQuick"
                              onClick={() => openGit(p)}
                            >
                              <GitCommitHorizontal />
                              Commit
                            </button>
                            <button
                              className="gitQuick"
                              onClick={() => openGit(p, "Push")}
                            >
                              <ArrowUp />
                              Push
                            </button>
                            <button
                              className="gitQuick"
                              onClick={() => openGit(p, "Pull")}
                            >
                              <ArrowDown />
                              Pull
                            </button>
                          </>
                        ) : (
                          !p.error && (
                            <button
                              className="gitQuick"
                              onClick={() => initialize(p)}
                              title="Create a local Git repository with a main branch"
                            >
                              <GitBranch />
                              Initialize Git
                            </button>
                          )
                        )}
                      </div>
                    </motion.section>
                  );
                })}
            </div>
            {dashboard && all.length > 0 && !query && (
              <div className="insights">
                <Heat projects={all} demo={demo} />
                <Usage
                  labels={labels}
                  vals={vals}
                  amount={String(metrics[3][2])}
                  open={() => change("Storage")}
                />
              </div>
            )}
          </>
        )}
      </main>
      {repo && (
        <GitPanel
          {...repo}
          close={(changed) => {
            showRepo(null);
            if (changed) act("scan");
          }}
          github={() => {
            showRepo(null);
            change("GitHub");
            act("scan");
          }}
        />
      )}
      {groups.dialog}
      {palette && (
        <Palette
          all={all}
          act={act}
          go={change}
          close={() => pop(false)}
          select={show}
          git={openGit}
          pages={Object.keys(nav)}
        />
      )}
      {detail && (
        <div className="overlay" onClick={() => show(null)}>
          <section onClick={(e) => e.stopPropagation()}>
            <div className="row">
              <h2>{detail.name}</h2>
              <button
                aria-label="Close project details"
                onClick={() => show(null)}
              >
                <X />
              </button>
            </div>
            <p>{detail.dir}</p>
            <p>
              {fmt(detail.size)} · {detail.branch || "No Git"} ·{" "}
              {detail.changes || 0}{" "}
              {detail.changes === 1 ? "change" : "changes"} ·{" "}
              {detail.ahead || 0} ahead · {detail.behind || 0} behind
            </p>
            <p>{detail.invalid ? "Invalid package.json" : detail.command}</p>
            <button className="primary" onClick={() => act("code", detail.dir)}>
              Open in editor
            </button>
            {!demo && <Inspect p={detail} act={act} close={() => show(null)} />}
          </section>
        </div>
      )}
      {error && (
        <button className="toast" onClick={() => warn("")}>
          {error}
          <X />
        </button>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
