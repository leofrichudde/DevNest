import React, { useState } from "react";
import { Github } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { useGit, connectAccount, disconnect, signIn } from "./account";
export function AccountSettings() {
  const { login, disconnected, checking, loading, issue } = useGit();
  const [list, show] = useState<string[] | null>(null),
    [msg, notify] = useState(""),
    [work, wait] = useState(false);
  const disabled = work || checking || loading;
  const task = async (fn: () => Promise<void>) => {
    wait(true);
    notify("");
    try {
      await fn();
    } catch (e) {
      notify(String(e));
    } finally {
      wait(false);
    }
  };
  const enter = () =>
    task(async () => {
      await signIn();
      notify(
        "Follow the terminal and browser prompts. DevNest will check your account automatically.",
      );
      show(null);
    });
  return (
    <div className="panel connections">
      <div className="row">
        <Github />
        <h3>GitHub account</h3>
        <span>
          {checking
            ? "Checking…"
            : login
              ? "@" + login
              : disconnected
                ? "Disconnected"
                : "Not connected"}
        </span>
      </div>
      <p>
        Disconnect clears this app’s account view and stops automatic
        reconnection. GitHub CLI stays signed in.
      </p>
      <div className="row">
        {!login && (
          <button
            className="primary"
            disabled={disabled}
            onClick={() => task(connectAccount)}
          >
            Connect GitHub
          </button>
        )}
        {!login && (
          <button disabled={disabled} onClick={enter}>
            Sign in with browser
          </button>
        )}
        {login && !disconnected && (
          <button
            disabled={work}
            onClick={() => {
              disconnect();
              show(null);
              notify("");
            }}
          >
            Disconnect @{login}
          </button>
        )}
        <button
          disabled={disabled}
          onClick={() =>
            task(async () => {
              if (list) {
                show(null);
                return;
              }
              show(
                await invoke<string[]>("github", {
                  op: "accounts",
                  data: {},
                }).catch(() => []),
              );
            })
          }
        >
          {list ? "Cancel" : "Switch account"}
        </button>
      </div>
      {list && (
        <>
          <p>
            Switching or adding an account changes the active GitHub CLI account
            for other tools on this computer.
          </p>
          <div className="row">
            {list.map((user) => (
              <button
                key={user}
                disabled={disabled || user === login}
                onClick={() =>
                  task(async () => {
                    await invoke("github", { op: "switch", data: { user } });
                    await connectAccount();
                    show(null);
                  })
                }
              >
                {user === login ? "Active · " : "Switch to "}@{user}
              </button>
            ))}
            <button className="primary" disabled={disabled} onClick={enter}>
              Add another account
            </button>
          </div>
        </>
      )}
      {(msg || issue) && <p role="status">{msg || issue}</p>}
    </div>
  );
}
