import React, { useEffect, useRef, useState } from "react";
import { FolderPlus, X } from "lucide-react";
import type { Project } from "./workspace";

function read(key: string) {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}
export function collection(dir: string) {
  const value = read("tag:" + dir);
  return typeof value === "string" ? value.trim() : "";
}
export function useCollections(projects: Project[]) {
  const [filter, select] = useState("");
  const [target, show] = useState<Project | "manage" | null>(null);
  const saved = read("collections");
  const names = Array.from(
    new Set<string>([
      ...(Array.isArray(saved)
        ? saved.filter((n) => typeof n === "string" && n.trim())
        : []),
      ...projects.map((p) => collection(p.dir)).filter(Boolean),
    ]),
  ).sort((a, b) => a.localeCompare(b));
  const current =
    filter === "-" || names.includes(filter.slice(1)) ? filter : "";
  const matches = (p: Project) =>
    !current ||
    (current === "-"
      ? !collection(p.dir)
      : collection(p.dir) === current.slice(1));
  const controls = (
    <div className="row collectionTools">
      <select
        aria-label="Filter by collection"
        value={current}
        onChange={(e) => select(e.target.value)}
      >
        <option value="">All collections</option>
        <option value="-">Uncategorized</option>
        {names.map((n) => (
          <option key={n} value={"=" + n}>
            {n}
          </option>
        ))}
      </select>
      <button onClick={() => show("manage")}>
        <FolderPlus />
        Collections
      </button>
    </div>
  );
  const button = (p: Project) => (
    <button
      className="moveProject"
      title="Move to collection"
      aria-label={"Move " + p.name + " to collection"}
      onClick={() => show(p)}
    >
      <FolderPlus />
      <span>{collection(p.dir) || "Collection"}</span>
    </button>
  );
  const dialog = target && (
    <Editor
      target={target}
      names={names}
      current={current}
      close={() => show(null)}
      save={(updated, filter) => {
        localStorage.setItem("collections", JSON.stringify(updated));
        select(filter);
        show(null);
      }}
    />
  );
  return {
    controls,
    button,
    matches,
    dialog,
    clear: () => select(""),
    editing: !!target,
  };
}
function Editor({
  target,
  names,
  current,
  close,
  save,
}: {
  target: Project | "manage";
  names: string[];
  current: string;
  close: () => void;
  save: (names: string[], filter: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current!.showModal();
  }, []);
  const project = target === "manage" ? null : target;
  const [old, choose] = useState(
    project ? collection(project.dir) : current.slice(1),
  );
  const [input, type] = useState(project ? old : "");
  const [remove, ask] = useState(false);
  const name = input.trim();
  const existing = names.find((n) => n.toLowerCase() === name.toLowerCase());
  const invalid =
    !project && (!name || name === old || (!!existing && existing !== old));
  const apply = () => {
    if (project) {
      const dest = existing || name;
      localStorage.setItem("tag:" + project.dir, JSON.stringify(dest));
      save(
        dest && !existing ? [...names, dest] : names,
        current ? (dest ? "=" + dest : "-") : "",
      );
      return;
    }
    const next = remove ? "" : name;
    if (old)
      for (const key of Object.keys(localStorage)) {
        if (key.startsWith("tag:") && collection(key.slice(4)) === old)
          localStorage.setItem(key, JSON.stringify(next));
      }
    save(
      [...names.filter((n) => n !== old), ...(next ? [next] : [])],
      old && current === "=" + old ? (next ? "=" + next : "") : current,
    );
  };
  return (
    <dialog className="gitPanel collectionEditor" ref={ref} onCancel={close}>
      <div className="gcRow">
        <h2>{project ? "Move to collection" : "Collections"}</h2>
        <button aria-label="Close collections" onClick={close}>
          <X />
        </button>
      </div>
      <p>
        {project
          ? project.name
          : "Organize projects without moving files on disk."}
      </p>
      {remove ? (
        <p>
          Delete “{old}”? Its projects will become uncategorized. No files will
          be removed.
        </p>
      ) : (
        <>
          <div className="gcRow choices">
            {["", ...names].map((n) => (
              <button
                key={n}
                className={old === n ? "current" : ""}
                onClick={() => {
                  choose(n);
                  type(n);
                }}
              >
                {n || (project ? "Uncategorized" : "+ New collection")}
              </button>
            ))}
          </div>
          <input
            autoFocus
            maxLength={60}
            aria-label="Collection name"
            placeholder={
              project
                ? "Choose above or type a new collection"
                : "Collection name"
            }
            value={input}
            onChange={(e) => type(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !invalid && !e.nativeEvent.isComposing)
                apply();
            }}
          />
          {!project && existing && existing !== old && (
            <p>This collection already exists.</p>
          )}
        </>
      )}
      <div className="gcRow">
        {!!old && !project && !remove && (
          <button className="red" onClick={() => ask(true)}>
            Delete
          </button>
        )}
        <div className="spacer" />
        <button onClick={close}>Cancel</button>
        <button
          className="primary"
          disabled={!remove && invalid}
          onClick={apply}
        >
          {remove
            ? "Delete collection"
            : project
              ? "Save"
              : old
                ? "Rename"
                : "Create"}
        </button>
      </div>
    </dialog>
  );
}
