import React, { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  ArrowDown,
  ArrowUp,
  ArrowLeft,
  Check,
  ChevronRight,
  FileDiff,
  GitBranch,
  GitCommitHorizontal,
  History,
  RefreshCw,
  X,
  UploadCloud,
} from "lucide-react";
import type { Project } from "./workspace";
import "./git.css";

export type GitPage = "Changes" | "History" | "Branches" | "Push" | "Pull";
type FileState = { path: string; x: string; y: string; conflict: boolean };
type Status = {
  files: FileState[];
  branch: string;
  head: string;
  index: string;
  branches: string[];
  busy: boolean;
  identified: boolean;
  remote: string;
  target: string;
  dest: string;
  source: string;
  ahead: number | null;
  behind: number | null;
};
type Commit = { id: string; subject: string; date: string; author: string };
type Result = { commit?: string; pushError?: string };
type Preview = { title: string; body: string };
type Pending = {
  op: string;
  title: string;
  text: string;
  confirm: string;
  data?: Record<string, unknown>;
};
const tabs: GitPage[] = ["Changes", "History", "Branches"];
const describe: Record<string, string> = {
  A: "Added",
  D: "Deleted",
  M: "Modified",
  "?": "Untracked",
  T: "Type change",
  U: "Conflict",
};
const commits = (s: Status) =>
  s.files.filter((f) => !f.conflict && f.x !== " " && f.x !== "?");
const working = (s: Status) => s.files.filter((f) => f.conflict || f.y !== " ");
const request = <T,>(dir: string, op: string, data: object = {}) =>
  invoke<T>("git_center", { dir, op, data });
export function GitPanel({
  p,
  initial,
  close,
  github,
}: {
  p: Project;
  initial: GitPage;
  close: (changed: boolean) => void;
  github: () => void;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const [author, setAuthor] = useState(""),
    [email, setEmail] = useState("");
  const [s, status] = useState<Status>(),
    [tab, page] = useState(initial),
    [loading, wait] = useState(true),
    [error, fail] = useState(""),
    [note, report] = useState(""),
    [preview, display] = useState<Preview>(),
    [selected, select] = useState<string[]>([]),
    [message, write] = useState(""),
    [name, rename] = useState(""),
    [log, list] = useState<Commit[]>([]),
    [more, next] = useState(false),
    [approve, confirm] = useState<Pending>();
  const dirty = useRef(false);
  const blocked = s?.busy || s?.files.some((f) => f.conflict);
  const staged = s ? commits(s) : [],
    unstaged = s ? working(s) : [];
  const empty = !s?.head;
  const canCommit =
    s?.identified &&
    !!s?.branch &&
    !!message.trim() &&
    staged.length > 0 &&
    !blocked &&
    !loading;
  const go = (t: GitPage) => {
    page(t);
    fail("");
    report("");
    display(undefined);
    confirm(undefined);
    select([]);
  };
  async function refresh() {
    const fresh = await request<Status>(p.dir, "status");
    status(fresh);
    select([]);
    display(undefined);
    list([]);
    next(false);
  }
  async function task(fn: () => Promise<void>) {
    wait(true);
    fail("");
    report("");
    try {
      await fn();
    } catch (e) {
      fail(String(e));
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    const dialog = modal.current!;
    dialog.showModal();
    void task(refresh);
    return () => dialog.close();
  }, []);
  const readLog = (offset: number) =>
    task(async () => {
      const items = await request<Commit[]>(p.dir, "history", { skip: offset });
      list(offset ? [...log, ...items] : items);
      next(items.length === 50);
    });
  useEffect(() => {
    if (tab === "History" && s?.head) void readLog(0);
  }, [tab, s]);
  async function change(op: string, data: Record<string, unknown> = {}) {
    if (!s || loading) return;
    confirm(undefined);
    const { files, branches, ...expected } = s;
    await task(async () => {
      let result: Result;
      try {
        result = await request<Result>(p.dir, op, { ...data, expected });
      } catch (e) {
        await refresh().catch(() => {});
        throw e;
      }
      dirty.current = true;
      if (op === "push" || op === "pull") page("Changes");
      if (result.commit) write("");
      if (op === "create" || op === "rename") rename("");
      if (result.pushError) {
        fail(
          "Committed " +
            result.commit +
            " locally. " +
            result.pushError,
        );
      } else
        report(
          result.commit
            ? "Committed " +
                result.commit +
                (op === "commitPush" ? " and pushed." : ".")
            : (
                {
                  identity: "Commit author saved for this repository.",
                  stage: "Files staged.",
                  unstage: "Files unstaged.",
                  push: "Push complete.",
                  pull: "Pull complete.",
                  fetch: "Remote updated.",
                  create: "Branch created and checked out.",
                  switch: "Branch switched.",
                  rename: "Branch renamed.",
                  delete: "Local branch deleted.",
                } as Record<string, string>
              )[op],
        );
      await refresh();
    });
  }
  function send(op: "push" | "commitPush" | "pull") {
    if (!s) return;
    const pull = op === "pull",
      both = op === "commitPush";
    confirm({
      op,
      title: pull
        ? "Pull changes?"
        : both
          ? "Commit and push?"
          : "Push commits?",
      text:
        (pull ? s.source : s.dest) +
        "\n" +
        (pull
          ? s.remote + "/" + s.target + " → " + s.branch
          : s.branch + " → " + s.remote + "/" + s.target) +
        "\n\n" +
        (pull
          ? "Only fast-forward updates are allowed."
          : (both
              ? staged.length + " staged files · " + message.trim() + "\n\n"
              : "") +
            "All outgoing commits on this branch will be sent. Unstaged edits stay local."),
      confirm: pull
        ? "Confirm pull"
        : both
          ? "Confirm commit & push"
          : "Confirm push",
      data: both ? { message } : {},
    });
  }
  function fileGroup(items: FileState[], indexed: boolean) {
    const checked = items.filter((f) =>
      selected.includes((indexed ? "i" : "w") + f.path),
    );
    const selectedPaths = checked.map((f) => f.path);
    const action = indexed ? "Unstage" : "Stage";
    const keys = items.map((f) => (indexed ? "i" : "w") + f.path);
    return (
      <div className="fileGroup">
        <div className="gcRow">
          <h4>
            {indexed ? "Staged" : "Unstaged"} · {items.length}
          </h4>
          {items.length > 0 && (
            <>
              <button
                onClick={() =>
                  select(
                    checked.length === items.length
                      ? selected.filter((i) => !keys.includes(i))
                      : [...new Set([...selected, ...keys])],
                  )
                }
              >
                {checked.length === items.length ? "Clear" : "Select all"}
              </button>
              <button
                className="gcTint"
                disabled={blocked || !checked.length}
                onClick={() =>
                  change(indexed ? "unstage" : "stage", {
                    paths: selectedPaths,
                  })
                }
              >
                {action} selected
                {checked.length ? " (" + checked.length + ")" : ""}
              </button>
            </>
          )}
        </div>
        {items.length === 0 && (
          <p>
            {indexed
              ? "Stage a file to include it in the commit."
              : "No unstaged changes."}
          </p>
        )}
        <div className="gcFiles">
          {items.map((f, i) => {
            const key = keys[i],
              letter = indexed ? f.x : f.y;
            return (
              <div className="gcRow gcFile" key={key}>
                <input
                  type="checkbox"
                  aria-label={
                    "Select " + (indexed ? "staged " : "unstaged ") + f.path
                  }
                  checked={selected.includes(key)}
                  onChange={(e) =>
                    select(
                      e.target.checked
                        ? [...selected, key]
                        : selected.filter((k) => k !== key),
                    )
                  }
                />
                <button
                  className="gcFileName"
                  title={"Diff · " + f.path}
                  onClick={() =>
                    task(async () =>
                      display({
                        title: (indexed ? "Staged · " : "Unstaged · ") + f.path,
                        body:
                          (await request<string>(p.dir, "diff", {
                            path: f.path,
                            staged: indexed,
                          })) || "No textual changes.",
                      }),
                    )
                  }
                >
                  <code
                    className={
                      "flag " +
                      (letter === "D"
                        ? "red"
                        : letter === "M"
                          ? "amber"
                          : "green")
                    }
                    title={describe[letter]}
                  >
                    {letter}
                  </code>
                  <span>{f.path}</span>
                  <FileDiff />
                </button>
                <button
                  disabled={blocked}
                  aria-label={action + " " + f.path}
                  onClick={() =>
                    change(indexed ? "unstage" : "stage", { paths: [f.path] })
                  }
                >
                  {action}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    );
  }
  return (
    <dialog
      className="gitPanel"
      ref={modal}
      onCancel={(e) => {
        e.preventDefault();
        if (loading) return;
        if (approve) confirm(undefined);
        else if (preview) display(undefined);
        else close(dirty.current);
      }}
    >
      <div className="gcRow gcHead">
        <GitBranch />
        <h2>{p.name}</h2>
        <button
          disabled={loading}
          title="Refresh repository"
          onClick={() => {
            confirm(undefined);
            dirty.current = true;
            void task(refresh);
          }}
        >
          <RefreshCw />
        </button>
        <button
          aria-label="Close Git panel"
          disabled={loading && !!s}
          onClick={() => close(dirty.current)}
        >
          <X />
        </button>
      </div>
      <div className="gcPath">{p.dir}</div>
      {loading && (
        <div className="gcProgress" role="status">
          Working…
        </div>
      )}
      {error && (
        <div className="gcAlert" role="alert">
          {error}
        </div>
      )}
      {note && (
        <div role="status" className="gcSuccess">
          {note}
        </div>
      )}
      {s && (
        <fieldset disabled={loading}>
          <div className="gcRow gcBar">
            <button
              className="gcTint"
              title="Manage branches"
              onClick={() => go("Branches")}
            >
              <GitBranch />
              {s.branch || "Detached HEAD"}
            </button>
            <code>{s.head.slice(0, 8) || "No commits"}</code>
            <div className="spacer" />
            <button disabled={!s.remote} onClick={() => change("fetch")}>
              <RefreshCw />
              Fetch
            </button>
            <button
              className={tab === "Pull" ? "gcTint" : ""}
              onClick={() => go("Pull")}
            >
              <ArrowDown />
              Pull{s.behind ? " " + s.behind : ""}
            </button>
            <button
              className={tab === "Push" ? "gcTint" : ""}
              onClick={() => go("Push")}
            >
              <ArrowUp />
              Push{s.ahead ? " " + s.ahead : ""}
            </button>
          </div>
          <div className="gcRow gcTabs">
            {tabs.map((t) => (
              <button
                key={t}
                className={tab === t ? "current" : ""}
                onClick={() => go(t)}
              >
                {t === "Changes" ? (
                  <FileDiff />
                ) : t === "History" ? (
                  <History />
                ) : (
                  <GitBranch />
                )}
                {t}
                {t === "Changes" ? " · " + s.files.length : ""}
              </button>
            ))}
          </div>
          {blocked && (
            <div className="gcAlert">
              Resolve the ongoing Git operation in Terminal before continuing.
            </div>
          )}
          {approve ? (
            <div className="gcBox">
              <h3>{approve.title}</h3>
              <p className="multiline">{approve.text}</p>
              <div className="gcRow">
                <button onClick={() => confirm(undefined)}>Cancel</button>
                <button
                  className="primary"
                  onClick={() => change(approve.op, approve.data)}
                >
                  {approve.confirm}
                </button>
              </div>
            </div>
          ) : preview ? (
            <>
              <div className="gcRow">
                <button onClick={() => display(undefined)}>
                  <ArrowLeft />
                  Back
                </button>
                <b>{preview.title}</b>
              </div>
              <pre className="gcDiff">
                {preview.body.split("\n").map((line, i) => (
                  <div
                    key={i}
                    className={
                      line.startsWith("+")
                        ? "plus"
                        : line.startsWith("-")
                          ? "minus"
                          : line.startsWith("@@")
                            ? "hunk"
                            : ""
                    }
                  >
                    {line || " "}
                  </div>
                ))}
              </pre>
            </>
          ) : tab === "Changes" ? (
            <>
              <div className="gcColumns">
                <div>
                  {fileGroup(unstaged, false)}
                  {fileGroup(staged, true)}
                </div>
                <div className="gcBox">
                  <h3>Commit changes</h3>
                  <p>
                    {staged.length} staged · {s.branch || "Detached HEAD"}
                  </p>
                  {!s.identified && (
                    <div className="gitAuthor">
                      <p>Set a commit author for this repository only.</p>
                      <input
                        aria-label="Author name"
                        placeholder="Author name"
                        value={author}
                        onChange={(e) => setAuthor(e.target.value)}
                      />
                      <input
                        aria-label="Author email"
                        placeholder="Email or GitHub noreply address"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                      />
                      <button
                        disabled={!author.trim() || !email.includes("@")}
                        onClick={() => change("identity", { author, email })}
                      >
                        Save local author
                      </button>
                    </div>
                  )}
                  <textarea
                    placeholder="Commit message"
                    aria-label="Commit message"
                    value={message}
                    onChange={(e) => write(e.target.value)}
                  />
                  <button
                    className="primary wide"
                    disabled={!canCommit}
                    onClick={() => change("commit", { message })}
                  >
                    <GitCommitHorizontal />
                    Commit
                  </button>
                  <button
                    className="wide"
                    disabled={!canCommit || !s.dest}
                    onClick={() => send("commitPush")}
                  >
                    <UploadCloud />
                    Commit &amp; Push
                  </button>
                  <p>
                    {!s.branch
                      ? "Switch to a local branch to commit."
                      : !s.remote
                        ? "Local repository. Add a remote to push."
                        : "Only staged changes will be committed."}
                  </p>
                </div>
              </div>
            </>
          ) : tab === "History" ? (
            <>
              <div className="gcRow">
                <h3>Commit history</h3>
                <span>{s.branch}</span>
              </div>
              {empty && <p>No commits yet.</p>}
              {log.map((c) => (
                <button
                  className="gcCommit"
                  key={c.id}
                  onClick={() =>
                    task(async () =>
                      display({
                        title: c.id.slice(0, 10),
                        body: await request<string>(p.dir, "commitDiff", {
                          id: c.id,
                        }),
                      }),
                    )
                  }
                >
                  <code>{c.id.slice(0, 8)}</code>
                  <div>
                    <b>{c.subject}</b>
                    <small>
                      {c.author} · {c.date}
                    </small>
                  </div>
                  <ChevronRight />
                </button>
              ))}
              {more && (
                <button onClick={() => readLog(log.length)}>Load more</button>
              )}
            </>
          ) : tab === "Branches" ? (
            <>
              <h3>Local branches</h3>
              <p>
                Create a branch from HEAD, or rename the current branch.
                Switching requires a clean working tree.
              </p>
              <div className="gcRow gcNew">
                <input
                  placeholder="Branch name"
                  aria-label="Branch name"
                  value={name}
                  onChange={(e) => rename(e.target.value)}
                />
                <button
                  className="primary"
                  disabled={!name || empty || blocked}
                  onClick={() => change("create", { name })}
                >
                  Create &amp; switch
                </button>
                <button
                  disabled={!name || !s.branch || blocked || empty}
                  onClick={() =>
                    confirm({
                      op: "rename",
                      title: "Rename current branch?",
                      text: s.branch + " → " + name,
                      confirm: "Confirm rename",
                      data: { name },
                    })
                  }
                >
                  Rename current
                </button>
              </div>
              {empty && <p>Make your first commit to manage branches.</p>}
              {s.branches.map((b) => (
                <div key={b} className="gcRow gcBranch">
                  <GitBranch />
                  <b>{b}</b>
                  {b === s.branch ? (
                    <span className="green">
                      <Check />
                      Current
                    </span>
                  ) : (
                    <>
                      <button
                        disabled={blocked || s.files.length > 0}
                        onClick={() => change("switch", { name: b })}
                      >
                        Switch
                      </button>
                      <button
                        className="red"
                        disabled={blocked}
                        onClick={() =>
                          confirm({
                            op: "delete",
                            title: "Delete local branch?",
                            text:
                              b +
                              "\nOnly merged local branches can be deleted. Remote branches are untouched.",
                            confirm: "Delete branch",
                            data: { name: b },
                          })
                        }
                      >
                        Delete
                      </button>
                    </>
                  )}
                </div>
              ))}
            </>
          ) : (
            <div className="gcBox">
              <h3>{tab === "Push" ? "Push commits" : "Pull changes"}</h3>
              {!s.remote || (!s.dest && tab === "Push") ? (
                <>
                  <p>
                    Choose an upstream in Git or use GitHub to publish a new
                    repository.
                  </p>
                  <button className="primary" onClick={github}>
                    Open GitHub
                  </button>
                </>
              ) : (
                <>
                  <p className="multiline">
                    {tab === "Push" ? s.dest : s.source}
                    {"\n"}
                    {s.branch} {tab === "Push" ? "→" : "←"} {s.remote}/
                    {s.target}
                  </p>
                  <p>
                    {s.ahead === null
                      ? "No tracking information."
                      : s.ahead +
                        " ahead · " +
                        s.behind +
                        " behind at last fetch."}{" "}
                    {tab === "Push"
                      ? "This sends committed history only. Uncommitted edits stay local."
                      : "Pull only fast-forwards a clean branch."}
                  </p>
                  <div className="gcRow">
                    <button onClick={() => go("Changes")}>
                      Review changes
                    </button>
                    <button
                      disabled={
                        blocked || empty || (tab === "Pull" && !!s.files.length)
                      }
                      className="primary"
                      onClick={() => change(tab === "Push" ? "push" : "pull")}
                    >
                      {tab === "Push" ? "Confirm push" : "Confirm pull"}
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </fieldset>
      )}
    </dialog>
  );
}
