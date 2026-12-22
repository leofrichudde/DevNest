import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
export type Project = {
  name: string;
  dir: string;
  tech: string;
  sub: string;
  hash: string;
  branch: string;
  script: string;
  command?: string;
  changes: number;
  ahead: number;
  behind?: number;
  remote: boolean;
  size: number;
  deps?: number;
  build?: number;
  error?: string;
  partial?: boolean;
  dates?: number[];
  invalid?: boolean;
};
type Workspace = {
  roots: string[];
  projects: Project[];
  stars: string[];
  recent: string[];
};
type Output = { dir: string; text: string; running: boolean };
type State = {
  data: Workspace;
  setData: (data: Workspace) => void;
  jobs: { running: string[]; logs: Record<string, string> };
};
export const useWorkspace = create<State>((set) => ({
  data: { roots: [], projects: [], stars: [], recent: [] },
  setData: (data) => set({ data }),
  jobs: { running: [], logs: {} },
}));
export const connect = () =>
  listen<Output>("output", ({ payload: { dir, text, running } }) =>
    useWorkspace.setState(({ jobs }) => {
      const active = new Set(jobs.running);
      if (running) active.add(dir);
      else active.delete(dir);
      return {
        jobs: {
          running: [...active],
          logs: {
            ...jobs.logs,
            [dir]: ((jobs.logs[dir] || "") + text).slice(-20000),
          },
        },
      };
    }),
  );
export async function action(name: string, dir = "") {
  const win = getCurrentWindow();
  if (name === "min") return win.minimize();
  if (name === "max") return win.toggleMaximize();
  if (name === "close") return win.close();
  return invoke<Workspace | null>("action", { name, dir });
}
