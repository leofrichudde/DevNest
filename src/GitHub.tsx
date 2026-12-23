import { useGit, repositories, connectAccount, signIn } from "./account";
import React, { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Github, Download, Upload, Lock, RefreshCw } from "lucide-react";
import type { Project } from "./workspace";
type Plan = {
  mode: "init" | "publish" | "push";
  target: string;
  branch: string;
  first: boolean;
  head: string;
  dirty: boolean;
  files: string[];
};
const api = <T,>(op: string, data: object = {}) =>
  invoke<T>("github", { op, data });
export function GitHub({
  projects,
  refresh,
  open,
}: {
  projects: Project[];
  refresh: () => Promise<void>;
  open: (dir: string) => void;
}) {
  const { account, login, disconnected, checking, loading, issue } = useGit();
  const [pending, wait] = useState(false);
  const busy = pending || checking || loading;
  const [message, notify] = useState(""),
    [query, filter] = useState(""),
    [dir, choose] = useState(""),
    [name, rename] = useState(""),
    [plan, review] = useState<Plan>(),
    [pub, visibility] = useState(false),
    [ok, approve] = useState(false);
  async function perform(fn: () => Promise<void>) {
    wait(true);
    notify("");
    try {
      await fn();
    } catch (err) {
      notify(String(err));
    } finally {
      wait(false);
    }
  }
  async function load() {
    await repositories();
    review(undefined);
    approve(false);
  }
  React.useEffect(() => {
    review(undefined);
    approve(false);
    notify("");
    if (login && !account && !checking && !issue) void repositories();
  }, [login, checking, issue]);
  const clone = (repo: string) =>
    perform(async () => {
      const dest = await api<string | null>("clone", { repo });
      if (dest) {
        await refresh();
        await load();
        const health = await invoke<{
          missing: string[];
          dependencies: string[];
          installed: boolean;
          tools: Record<string, string>;
        }>("tool", { op: "info", dir: dest, param: "3000" }).catch(() => null);
        const checks = health
          ? [
              ...Object.entries(health.tools)
                .filter(([, v]) => !v)
                .map(([k]) => "Install " + k),
              ...(health.dependencies.length && !health.installed
                ? ["Install dependencies"]
                : []),
              ...health.missing.map((k) => "Set " + k),
            ]
          : [];
        notify(
          "Cloned to " +
            dest +
            " · " +
            (checks.join(" · ") || "Open the project to review health checks."),
        );
      }
    });
  const target =
    plan?.mode === "push" ? plan.target : (account?.login || "") + "/" + name;
  return (
    <div className="hub">
      <section>
        <div className="row connection">
          <Github />
          <h3>
            {login
              ? "Connected as " + login
              : checking
                ? "Checking GitHub…"
                : "Connect to GitHub"}
          </h3>
          <div className="connection-actions">
            {!login && !checking && (
              <button
                disabled={busy}
                onClick={() =>
                  perform(async () => {
                    await signIn();
                    notify(
                      "Finish signing in through GitHub CLI. Your repositories will load automatically.",
                    );
                  })
                }
              >
                Sign in with browser
              </button>
            )}
            <button
              className="primary"
              disabled={busy}
              onClick={() => perform(disconnected ? connectAccount : load)}
            >
              <RefreshCw />
              {disconnected
                ? "Connect GitHub"
                : login
                  ? "Refresh"
                  : "Load repositories"}
            </button>
          </div>
        </div>
        {!login && !checking && (
          <p>
            {disconnected
              ? "Disconnected in DevNest. Choose Connect GitHub to use your current CLI account."
              : "DevNest uses your active GitHub CLI account. Sign in once to restore it automatically on startup."}
          </p>
        )}
        {issue && <p role="status">{issue}</p>}
        {busy && (
          <p role="status">{loading ? "Loading repositories…" : "Working…"}</p>
        )}
        {message && <p role="status">{message}</p>}
      </section>
      {account && (
        <>
          <section>
            <div className="row">
              <Upload />
              <h3>Publish or push</h3>
            </div>
            <div className="row">
              <select
                aria-label="Local project"
                disabled={busy}
                value={dir}
                onChange={(e) => {
                  choose(e.target.value);
                  rename(
                    projects.find((p) => p.dir === e.target.value)?.name || "",
                  );
                  review(undefined);
                  approve(false);
                  visibility(false);
                }}
              >
                <option value="">Select a local project</option>
                {projects.map((p) => (
                  <option key={p.dir} value={p.dir}>
                    {p.dir}
                  </option>
                ))}
              </select>
              <button
                disabled={busy || !dir}
                onClick={() =>
                  perform(async () => {
                    review(await api<Plan>("plan", { dir }));
                    approve(false);
                  })
                }
              >
                Review
              </button>
            </div>
            {plan?.mode === "init" ? (
              <button
                disabled={busy}
                onClick={() =>
                  perform(async () => {
                    review(await api<Plan>("init", { dir }));
                    await refresh();
                  })
                }
              >
                Initialize local Git repository
              </button>
            ) : (
              plan && (
                <>
                  {plan.mode === "publish" && (
                    <div className="row">
                      <input
                        aria-label="Repository name"
                        value={name}
                        onChange={(e) => {
                          rename(e.target.value);
                          approve(false);
                        }}
                      />
                      <select
                        aria-label="Visibility"
                        value={pub ? "public" : "private"}
                        onChange={(e) => {
                          visibility(e.target.value === "public");
                          approve(false);
                        }}
                      >
                        <option value="private">Private</option>
                        <option value="public">Public</option>
                      </select>
                    </div>
                  )}
                  <h3>
                    {target} · {plan.branch}
                  </h3>
                  <p>
                    {plan.first
                      ? "Creates the first commit with the listed files. Common credentials and build folders are excluded. Review for sensitive data."
                      : "Sends committed history on this branch, including files deleted in earlier commits. The list shows the latest commit only."}
                  </p>
                  {plan.dirty && <p>Uncommitted changes will stay local.</p>}
                  <details open>
                    <summary>{plan.files.length} files</summary>
                    <pre>{plan.files.join("\n")}</pre>
                  </details>
                  <div className="row">
                    <input
                      type="checkbox"
                      aria-label="Confirm upload"
                      checked={ok}
                      onChange={(e) => approve(e.target.checked)}
                    />
                    I reviewed the destination, files and history.
                    <button
                      className="primary"
                      disabled={
                        !ok ||
                        busy ||
                        !name ||
                        (!plan.files.length && plan.first)
                      }
                      onClick={() =>
                        perform(async () => {
                          approve(false);
                          const result = await api<string>("send", {
                            dir,
                            name,
                            login: account.login,
                            plan,
                            public: pub,
                          });
                          review(undefined);
                          await refresh();
                          await load();
                          notify("Pushed to github.com/" + result);
                        })
                      }
                    >
                      {plan.mode === "push"
                        ? "Push"
                        : pub
                          ? "Publish publicly"
                          : "Publish privately"}
                    </button>
                  </div>
                </>
              )
            )}
          </section>
          <section>
            <div className="row">
              <Download />
              <h3>Repositories · {account.repos.length}</h3>
            </div>
            <div className="row">
              <input
                value={query}
                onChange={(e) => filter(e.target.value)}
                placeholder="Search or enter owner/repository"
              />
              <button
                disabled={busy || !query.includes("/")}
                onClick={() => clone(query.trim())}
              >
                Clone by name
              </button>
            </div>
            {account.repos
              .filter((r) =>
                r.nameWithOwner.toLowerCase().includes(query.toLowerCase()),
              )
              .map((r) => {
                const local = account.local[r.nameWithOwner.toLowerCase()];
                return (
                  <div key={r.nameWithOwner} className="row repo">
                    {r.isPrivate && <Lock />}
                    <div>
                      {r.nameWithOwner}
                      <p>{local || r.description}</p>
                    </div>
                    <button
                      disabled={busy}
                      onClick={() =>
                        local ? open(local) : clone(r.nameWithOwner)
                      }
                    >
                      {local ? "Open local" : "Clone"}
                    </button>
                  </div>
                );
              })}
            <p>
              Up to 500 owned repositories. For other accessible repositories,
              enter owner/repository above.
            </p>
          </section>
        </>
      )}
    </div>
  );
}
