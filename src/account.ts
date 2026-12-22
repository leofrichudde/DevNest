import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
export type Account = {
  login: string;
  repos: { nameWithOwner: string; isPrivate: boolean; description: string }[];
  local: Record<string, string>;
};
type GitState = {
  disconnected: boolean;
  login: string;
  account?: Account;
  checking: boolean;
  loading: boolean;
  issue: string;
};
export const useGit = create<GitState>(() => ({
  disconnected: localStorage.getItem("gh-off") === "true",
  login: "",
  checking: localStorage.getItem("gh-off") !== "true",
  loading: false,
  issue: "",
}));
let epoch = 0;
let last = 0;
const get = useGit.getState;
const update = useGit.setState;
const issue = (e: unknown) => {
  const s = String(e);
  return /not logged|gh auth login|authenticate|requires authentication|401/i.test(
    s,
  )
    ? "Sign in with GitHub CLI to connect."
    : /Cannot start/.test(s)
      ? "Install GitHub CLI and restart DevNest."
      : "Could not reach GitHub. Check your connection and retry.";
};
export async function identity(force = false) {
  if (get().disconnected) return;
  if (!force && Date.now() - last < 60000) return;
  last = Date.now();
  const key = ++epoch;
  update({ checking: true, issue: "", loading: false });
  try {
    const login = await invoke<string>("github", { op: "identity", data: {} });
    if (key !== epoch) return;
    update({
      login,
      account: get().login === login ? get().account : undefined,
      checking: false,
    });
  } catch (e) {
    if (key === epoch)
      update({
        login: "",
        account: undefined,
        issue: issue(e),
        checking: false,
      });
  }
}
export async function repositories() {
  if (get().loading || get().disconnected) return;
  const key = ++epoch;
  update({ loading: true, checking: false, issue: "" });
  try {
    const account = await invoke<Account>("github", { op: "list", data: {} });
    if (key !== epoch) return;
    last = Date.now();
    update({ login: account.login, account, loading: false });
  } catch (e) {
    if (key !== epoch) return;
    const error = issue(e);
    update({
      loading: false,
      account: undefined,
      issue: error,
      login: error.startsWith("Sign in") ? "" : get().login,
    });
  }
}
export function observeAccount() {
  const finished = listen("github-login-finished", () => identity(true));
  const focus = () => {
    if (!get().loading && !get().checking) void identity();
  };
  const online = () => identity(true);
  window.addEventListener("focus", focus);
  window.addEventListener("online", online);
  void identity(true);
  return () => {
    window.removeEventListener("focus", focus);
    window.removeEventListener("online", online);
    void finished.then((f) => f());
  };
}

export function disconnect() {
  ++epoch;
  localStorage.setItem("gh-off", "true");
  update({
    disconnected: true,
    login: "",
    account: undefined,
    checking: false,
    loading: false,
    issue: "",
  });
}
export async function connectAccount() {
  localStorage.removeItem("gh-off");
  update({ disconnected: false, account: undefined });
  await identity(true);
}
export async function signIn() {
  await invoke("github", { op: "login", data: {} });
  localStorage.removeItem("gh-off");
  update({ disconnected: false, issue: "" });
}
