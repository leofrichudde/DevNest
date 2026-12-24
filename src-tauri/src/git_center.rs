use crate::Backend;
use serde_json::{json, Value};
#[cfg(windows)]
use std::os::windows::process::CommandExt;
use std::{
    io::{Read, Write},
    path::Path,
    process::{Command, Stdio},
    sync::Mutex,
};
use tauri::{AppHandle, Manager};
type Result<T> = std::result::Result<T, String>;
#[derive(Default)]
pub struct Operations(Mutex<()>);

// Paths come from Git's zero-terminated output and are always literal.
fn call(d: &Path, args: &[&str], input: Option<Vec<u8>>) -> Result<String> {
    let mut command = Command::new("git");
    #[cfg(windows)]
    command.creation_flags(0x08000000);
    command
        .current_dir(d)
        .env("GIT_TERMINAL_PROMPT", "0")
        .env("GCM_INTERACTIVE", "Never")
        .args([
            "--literal-pathspecs",
            "--no-optional-locks",
            "-c",
            "core.fsmonitor=false",
            "-c",
            "core.quotePath=false",
            "-c",
            "color.ui=false",
            "-c",
            "submodule.recurse=false",
        ]);
    let preview = matches!(args[0], "diff" | "show");
    let mut child = command
        .args(args)
        .stdin(if input.is_some() {
            Stdio::piped()
        } else {
            Stdio::null()
        })
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Cannot start Git: {e}"))?;
    let writer = input.map(|data| {
        let mut w = child.stdin.take().unwrap();
        std::thread::spawn(move || w.write_all(&data))
    });
    let reader = if preview {
        let mut stdout = child.stdout.take().unwrap();
        Some(std::thread::spawn(move || {
            let mut data = Vec::new();
            (&mut stdout).take(256001).read_to_end(&mut data)?;
            std::io::copy(&mut stdout, &mut std::io::sink())?;
            Ok::<_, std::io::Error>(data)
        }))
    } else {
        None
    };
    let out = child.wait_with_output().map_err(|e| e.to_string())?;
    if !out.status.success() && !(args.contains(&"--no-index") && out.status.code() == Some(1)) {
        let message = String::from_utf8_lossy(&out.stderr);
        // Git accepts configuration overrides before the subcommand.
        let mut command_args = args;
        while let ["-c", _, rest @ ..] = command_args {
            command_args = rest;
        }
        let operation = command_args.first().copied().unwrap_or(args[0]);
        if matches!(operation, "fetch" | "push" | "pull" | "remote") {
            let hint = if message.contains("non-fast-forward")
                || message.contains("rejected")
                || message.contains("fast-forward")
                || message.contains("diverg")
            {
                "Branches have diverged or the remote rejected the update. Fetch and review history."
            } else {
                "Check remote access, branch name and Git authentication."
            };
            return Err(format!("Git {operation} failed. {hint}"));
        }
        return Err(if message.trim().is_empty() {
            format!("Git {} failed.", args[0])
        } else {
            message.trim().chars().take(1400).collect()
        });
    }
    if let Some(w) = writer {
        w.join()
            .map_err(|_| "Input failed")?
            .map_err(|e| e.to_string())?
    }
    if let Some(r) = reader {
        let mut b = r
            .join()
            .map_err(|_| "Preview failed")?
            .map_err(|e| e.to_string())?;
        if b.len() > 256000 {
            b.truncate(256000);
            b.extend_from_slice(b"\n[Preview truncated at 256 KB]")
        }
        return Ok(String::from_utf8_lossy(&b).into_owned());
    }
    String::from_utf8(out.stdout)
        .map(|s| s.trim_end_matches(['\n', '\r']).to_string())
        .map_err(|_| "Git returned a non-UTF-8 path.".into())
}
fn git(d: &Path, args: &[&str]) -> Result<String> {
    call(d, args, None)
}
fn lines(d: &Path, args: &[&str]) -> Result<Vec<String>> {
    Ok(git(d, args)?.lines().map(str::to_owned).collect())
}
fn short_url(url: &str) -> String {
    let raw = url.split(['?', '#']).next().unwrap_or("");
    if let Some((proto, rest)) = raw.split_once("://") {
        format!("{}://{}", proto, rest.rsplit('@').next().unwrap_or(""))
    } else {
        raw.rsplit('@').next().unwrap_or("").to_string()
    }
}
fn busy(d: &Path) -> bool {
    [
        "MERGE_HEAD",
        "CHERRY_PICK_HEAD",
        "REVERT_HEAD",
        "rebase-merge",
        "rebase-apply",
        "sequencer",
        "BISECT_LOG",
    ]
    .iter()
    .any(|f| d.join(".git").join(f).exists())
}
fn snapshot(d: &Path) -> Result<Value> {
    if !d.join(".git").exists() {
        return Err("The repository is no longer available.".into());
    }
    let branch = git(d, &["symbolic-ref", "--quiet", "--short", "HEAD"]).unwrap_or_default();
    let head = git(d, &["rev-parse", "--verify", "HEAD"]).unwrap_or_default();
    let status = git(
        d,
        &[
            "status",
            "--porcelain=v1",
            "-z",
            "--no-renames",
            "--untracked-files=all",
        ],
    )?;
    let mut files = vec![];
    for row in status.split_terminator('\0') {
        if row.len() < 4 {
            return Err("Unexpected status format".into());
        }
        let xy = &row[..2];
        let conflict = matches!(xy, "DD" | "AU" | "UD" | "UA" | "DU" | "AA" | "UU");
        files.push(json!({"path":&row[3..],"x":&xy[..1],"y":&xy[1..],"conflict":conflict}));
    }
    let index = git(
        d,
        &[
            "diff",
            "--cached",
            "--raw",
            "--no-abbrev",
            "--no-renames",
            "-z",
        ],
    )?;
    let branches = lines(
        d,
        &[
            "for-each-ref",
            "--sort=-committerdate",
            "--format=%(refname:strip=2)",
            "refs/heads/",
        ],
    )?;
    let remotes = lines(d, &["remote"])?;
    let tracked =
        git(d, &["config", "--get", &format!("branch.{branch}.remote")]).unwrap_or_default();
    let remote = if remotes.contains(&tracked) {
        tracked
    } else if remotes.iter().any(|s| s == "origin") {
        "origin".into()
    } else if remotes.len() == 1 {
        remotes[0].clone()
    } else {
        String::new()
    };
    let remote = if branch.is_empty() || remote.starts_with('-') {
        String::new()
    } else {
        remote
    };
    let upstream = if remote.is_empty() {
        String::new()
    } else {
        git(d, &["config", "--get", &format!("branch.{branch}.merge")])
            .ok()
            .and_then(|s| s.strip_prefix("refs/heads/").map(str::to_owned))
            .unwrap_or_else(|| branch.clone())
    };
    let mut ahead = None;
    let mut behind = None;
    let mut dest = String::new();
    let mut source = String::new();
    if !remote.is_empty() {
        let urls = lines(d, &["remote", "get-url", "--push", "--all", &remote])?;
        if urls.len() == 1 {
            dest = short_url(&urls[0])
        }
        source = short_url(&git(d, &["remote", "get-url", &remote])?);
        if let Ok(count) = git(
            d,
            &[
                "rev-list",
                "--left-right",
                "--count",
                &format!("HEAD...refs/remotes/{remote}/{upstream}"),
            ],
        ) {
            let mut nums = count
                .split_whitespace()
                .filter_map(|s| s.parse::<u32>().ok());
            ahead = nums.next();
            behind = nums.next();
        }
    }
    let identified = git(d, &["var", "GIT_AUTHOR_IDENT"]).is_ok();
    Ok(
        json!({"identified":identified,"files":files,"branch":branch,"branches":branches,"head":head,"index":index,"remote":remote,"target":upstream,"dest":dest,"source":source,"ahead":ahead,"behind":behind,"busy":busy(d)}),
    )
}
fn history(d: &Path, skip: u64) -> Result<Value> {
    if git(d, &["rev-parse", "--verify", "HEAD"]).is_err() {
        return Ok(json!([]));
    }
    let log = git(
        d,
        &[
            "log",
            "--no-show-signature",
            "--max-count=50",
            &format!("--skip={skip}"),
            "--format=%H%x00%an%x00%as%x00%s%x00",
        ],
    )?;
    let parts = log.split('\0').collect::<Vec<_>>();
    Ok(Value::Array(
        parts
            .chunks_exact(4)
            .map(|p| json!({"id":p[0].trim(),"author":p[1],"date":p[2],"subject":p[3]}))
            .collect(),
    ))
}
fn env_path(name: &str) -> bool {
    let name = name.rsplit('/').next().unwrap_or("").to_ascii_lowercase();
    name == ".env" || (name.starts_with(".env.") && name != ".env.example")
}
fn stageable(f: &Value, staged: bool) -> bool {
    if staged {
        f["x"] != " " && f["x"] != "?" && f["conflict"] != true
    } else {
        f["y"] != " " || f["conflict"] == true
    }
}
fn execute(d: &Path, op: &str, data: &Value) -> Result<Value> {
    let arg = |k: &str| data[k].as_str().unwrap_or_default();
    if op == "init" {
        if d.join(".git").exists() || git(d, &["rev-parse", "--show-toplevel"]).is_ok() {
            return Err("A Git repository already exists here or in a parent folder.".into());
        }
        git(d, &["init", "-b", "main"])?;
        return Ok(json!(true));
    }
    if op == "history" {
        return history(d, data["skip"].as_u64().unwrap_or(0));
    }
    if op == "commitDiff" {
        let id = arg("id");
        if ![40, 64].contains(&id.len()) || !id.bytes().all(|c| c.is_ascii_hexdigit()) {
            return Err("Invalid commit.".into());
        }
        return git(
            d,
            &[
                "show",
                "--format=fuller",
                "--no-ext-diff",
                "--no-textconv",
                id,
                "--",
            ],
        )
        .map(Value::String);
    }
    let s = snapshot(d)?;
    if op == "status" {
        return Ok(s);
    }
    let branch = s["branch"].as_str().unwrap();
    let head = s["head"].as_str().unwrap();
    let remote = s["remote"].as_str().unwrap();
    let target = s["target"].as_str().unwrap();
    let files = s["files"].as_array().unwrap();
    let staged = data["staged"] == true;
    if op == "diff" {
        let path = arg("path");
        if env_path(path) {
            return Err("Open environment files in the Environment tab.".into());
        }
        let f = files
            .iter()
            .find(|f| f["path"] == path && stageable(f, staged))
            .ok_or("File changed. Refresh first.")?;
        let mut args = vec!["diff", "--no-ext-diff", "--no-textconv", "--no-renames"];
        if staged {
            args.push("--cached")
        }
        if f["x"] == "?" {
            args.extend(["--no-index", "--", "/dev/null", path])
        } else {
            args.extend(["--", path])
        }
        return git(d, &args).map(Value::String);
    }
    let expected = &data["expected"];
    if [
        "head", "index", "branch", "remote", "target", "dest", "source", "busy",
    ]
    .iter()
    .any(|k| s[*k] != expected[*k])
    {
        return Err("Repository changed. Refresh and review again.".into());
    }
    if s["busy"] == true || files.iter().any(|f| f["conflict"] == true) {
        return Err("Resolve the ongoing Git operation in Terminal first.".into());
    }
    let name = arg("name");
    let valid_branch = || -> Result<()> {
        if name.starts_with('-')
            || name.starts_with("@{")
            || name.trim() != name
            || name.is_empty()
            || git(d, &["check-ref-format", "--branch", name]).as_deref() != Ok(name)
        {
            return Err("Invalid branch name.".into());
        }
        Ok(())
    };
    let clean = || {
        if !files.is_empty() {
            Err("Commit or stash local changes first.")
        } else {
            Ok(())
        }
    };
    let mut result = json!({"ok":true});
    match op {
        "identity" => {
            let a = arg("author").trim();
            let e = arg("email").trim();
            if a.is_empty()
                || !e.contains('@')
                || a.contains(['<', '>', '\n', '\r'])
                || e.contains(['<', '>', '\n', '\r', ' '])
            {
                return Err("Enter a valid author name and email.".into());
            }
            git(d, &["config", "--local", "user.name", a])?;
            git(d, &["config", "--local", "user.email", e])?;
        }
        "stage" | "unstage" => {
            let paths = data["paths"]
                .as_array()
                .filter(|a| !a.is_empty())
                .ok_or("Select files first.")?;
            let mut bytes = Vec::new();
            for p in paths {
                let path = p.as_str().ok_or("Invalid selection")?;
                if !files
                    .iter()
                    .any(|f| f["path"] == path && stageable(f, op == "unstage"))
                {
                    return Err("File list changed. Refresh first.".into());
                }
                if op == "stage" && env_path(path) {
                    return Err(
                        "Environment files stay local. Stage a sanitized .env.example instead."
                            .into(),
                    );
                }
                bytes.extend_from_slice(path.as_bytes());
                bytes.push(0);
            }
            let mut args = if op == "stage" {
                vec!["add", "-A"]
            } else if head.is_empty() {
                vec!["rm", "--cached", "--quiet"]
            } else {
                vec!["restore", "--staged"]
            };
            args.extend(["--pathspec-from-file=-", "--pathspec-file-nul"]);
            call(d, &args, Some(bytes))?;
        }
        "create" => {
            valid_branch()?;
            git(d, &["switch", "-c", name])?;
        }
        "switch" => {
            valid_branch()?;
            clean()?;
            git(d, &["switch", "--no-guess", name])?;
        }
        "rename" => {
            valid_branch()?;
            git(d, &["branch", "-m", name])?;
        }
        "delete" => {
            valid_branch()?;
            if name == branch {
                return Err("Cannot delete the current branch.".into());
            }
            git(
                d,
                &[
                    "merge-base",
                    "--is-ancestor",
                    &format!("refs/heads/{name}"),
                    "HEAD",
                ],
            )
            .map_err(|_| "Branch is not merged into HEAD.".to_string())?;
            git(d, &["branch", "-d", name])?;
        }
        "fetch" | "pull" => {
            if remote.is_empty() {
                return Err("No remote configured.".into());
            }
            if op == "pull" {
                clean()?;
                git(
                    d,
                    &[
                        "pull",
                        "--ff-only",
                        "--no-rebase",
                        "--no-autostash",
                        remote,
                        &format!("refs/heads/{target}"),
                    ],
                )?;
            } else {
                git(d, &["fetch", remote])?;
            }
        }
        "commit" | "commitPush" | "push" => {
            if branch.is_empty() {
                return Err("Switch to a branch first.".into());
            }
            if op != "commit" && (remote.is_empty() || s["dest"] == "") {
                return Err("Configure a single push destination.".into());
            }
            if op != "push" {
                if files.iter().any(|f| {
                    stageable(f, true)
                        && f["x"] != "D"
                        && env_path(f["path"].as_str().unwrap_or(""))
                }) {
                    return Err("Unstage environment files before committing.".into());
                }
                let msg = arg("message").trim();
                if msg.is_empty() {
                    return Err("Write a commit message.".into());
                }
                if !files.iter().any(|f| stageable(f, true)) {
                    return Err("No staged changes.".into());
                }
                call(
                    d,
                    &["commit", "--file=-", "--cleanup=whitespace"],
                    Some(msg.as_bytes().to_vec()),
                )?;
                let id = git(d, &["rev-parse", "--short", "HEAD"])?;
                result["commit"] = json!(id);
            }
            if op != "commit" {
                let send = || -> Result<()> {
                    let current = snapshot(d)?;
                    if ["branch", "remote", "target", "dest"]
                        .iter()
                        .any(|k| current[*k] != s[*k])
                    {
                        return Err("Destination changed. Review before pushing.".into());
                    }
                    git(
                        d,
                        &[
                            "-c",
                            "push.followTags=false",
                            "push",
                            "--no-force",
                            "--set-upstream",
                            remote,
                            &format!("refs/heads/{branch}:refs/heads/{target}"),
                        ],
                    )?;
                    Ok(())
                };
                if let Err(e) = send() {
                    if op == "push" {
                        return Err(e);
                    }
                    result["pushError"] = json!(e)
                }
            }
        }
        _ => return Err("Unknown Git action".into()),
    }
    Ok(result)
}
#[tauri::command]
pub async fn git_center(app: AppHandle, dir: String, op: String, data: Value) -> Result<Value> {
    tauri::async_runtime::spawn_blocking(move || {
        let mutex = app.state::<Operations>();
        let _guard = mutex.0.lock().unwrap();
        if !app
            .state::<Mutex<Backend>>()
            .lock()
            .unwrap()
            .workspace
            .projects
            .iter()
            .any(|p| p.dir == dir)
        {
            return Err("Project not in workspace.".into());
        }
        execute(Path::new(&dir), &op, &data)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    struct Lab(std::path::PathBuf);
    impl Drop for Lab {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }
    fn lab(name: &str) -> Lab {
        let dir = std::env::temp_dir().join(format!(
            "devroft-center-{}-{}-{}",
            name,
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir(&dir).unwrap();
        Lab(dir)
    }
    fn setup(d: &Path) {
        fs::create_dir(d).unwrap();
        git(d, &["init", "-b", "main"]).unwrap();
        for (k, v) in [
            ("user.name", "Devroft QA"),
            ("user.email", "qa@example.invalid"),
            ("commit.gpgSign", "false"),
            ("core.autocrlf", "false"),
        ] {
            git(d, &["config", k, v]).unwrap();
        }
    }
    fn act(d: &Path, op: &str, mut data: Value) -> Result<Value> {
        data["expected"] = snapshot(d)?;
        execute(d, op, &data)
    }
    #[test]
    fn files_and_history() {
        let tmp = lab("files");
        let d = tmp.0.join("space and project ★");
        setup(&d);
        let f = "test [one] file ★.txt";
        fs::write(d.join(f), "one\n").unwrap();
        fs::write(d.join("test o file ★.txt"), "untouched").unwrap();
        let path = json!({"paths":[f]});
        assert!(execute(&d, "diff", &json!({"path":f}))
            .unwrap()
            .as_str()
            .unwrap()
            .contains("+one"));
        assert!(act(&d, "stage", json!({"paths":["missing"]})).is_err());
        act(&d, "stage", path.clone()).unwrap();
        act(&d, "unstage", path.clone()).unwrap();
        assert!(git(&d, &["ls-files"]).unwrap().is_empty());
        act(&d, "stage", path.clone()).unwrap();
        assert!(act(&d, "commit", json!({"message":"   "})).is_err());
        act(&d, "commit", json!({"message":"First\n\nDetails"})).unwrap();
        assert_eq!(
            git(&d, &["-c", "core.quotePath=false", "ls-files"]).unwrap(),
            f
        );
        assert!(act(&d, "commit", json!({"message":"empty"})).is_err());
        fs::write(d.join(f), "two\n").unwrap();
        let stale = snapshot(&d).unwrap();
        act(&d, "stage", path.clone()).unwrap();
        fs::write(d.join(f), "three\n").unwrap();
        assert!(execute(&d, "commit", &json!({"expected":stale,"message":"stale"})).is_err());
        for (staged, text) in [(true, "+two"), (false, "+three")] {
            assert!(execute(&d, "diff", &json!({"path":f,"staged":staged}))
                .unwrap()
                .as_str()
                .unwrap()
                .contains(text));
        }
        act(&d, "unstage", path.clone()).unwrap();
        fs::remove_file(d.join(f)).unwrap();
        act(&d, "stage", path).unwrap();
        let r = act(&d, "commit", json!({"message":"Remove"})).unwrap();
        assert!(r["commit"].is_string());
        let log = history(&d, 0).unwrap();
        assert_eq!(log.as_array().unwrap().len(), 2);
        assert_eq!(log[0]["subject"], "Remove");
        assert!(execute(&d, "commitDiff", &json!({"id":log[0]["id"]}))
            .unwrap()
            .as_str()
            .unwrap()
            .contains("-one"));
        assert!(history(&d, 2).unwrap().as_array().unwrap().is_empty());
    }
    #[test]
    fn local_remote_and_branches() {
        let tmp = lab("branches");
        let d = tmp.0.join("one");
        let other = tmp.0.join("two");
        let bare = tmp.0.join("remote.git");
        fs::create_dir(&bare).unwrap();
        git(&bare, &["init", "--bare", "-b", "main"]).unwrap();
        for path in [&d, &other] {
            setup(path);
            git(path, &["remote", "add", "origin", bare.to_str().unwrap()]).unwrap();
        }
        let commit = |d: &Path, file: &str, op: &str| {
            fs::write(d.join(file), file).unwrap();
            act(d, "stage", json!({"paths":[file]})).unwrap();
            act(d, op, json!({"message":file})).unwrap()
        };
        let r = commit(&d, "first", "commitPush");
        assert!(r["pushError"].is_null(), "{r}");
        git(&other, &["fetch", "origin"]).unwrap();
        git(&other, &["switch", "-C", "main", "origin/main"]).unwrap();
        assert!(act(&d, "create", json!({"name":"bad name"})).is_err());
        act(&d, "create", json!({"name":"topic/one"})).unwrap();
        act(&d, "rename", json!({"name":"topic/two"})).unwrap();
        assert!(act(&d, "delete", json!({"name":"topic/two"})).is_err());
        act(&d, "switch", json!({"name":"main"})).unwrap();
        act(&d, "delete", json!({"name":"topic/two"})).unwrap();
        commit(&other, "second", "commit");
        act(&other, "push", json!({})).unwrap();
        act(&d, "fetch", json!({})).unwrap();
        assert_eq!(snapshot(&d).unwrap()["behind"], 1);
        fs::write(d.join("dirty"), "x").unwrap();
        assert!(act(&d, "pull", json!({})).is_err());
        fs::remove_file(d.join("dirty")).unwrap();
        act(&d, "pull", json!({})).unwrap();
        assert!(d.join("second").is_file());
        commit(&other, "third", "commitPush");
        let r = commit(&d, "local", "commitPush");
        assert!(
            r["pushError"]
                .as_str()
                .is_some_and(|msg| msg.starts_with("Git push failed.") && msg.contains("Fetch")),
            "{r}"
        );
        assert_eq!(git(&d, &["log", "-1", "--format=%s"]).unwrap(), "local");
        assert!(act(&d, "pull", json!({})).is_err());
        assert_eq!(git(&bare, &["log", "-1", "--format=%s"]).unwrap(), "third");
        act(&d, "create", json!({"name":"unmerged"})).unwrap();
        commit(&d, "unique", "commit");
        act(&d, "switch", json!({"name":"main"})).unwrap();
        assert!(act(&d, "delete", json!({"name":"unmerged"})).is_err());
    }
}

#[test]
fn private_environment_paths() {
    for name in [".env", "src/.ENV.local", "api/.env.production"] {
        assert!(env_path(name))
    }
    assert!(!env_path(".env.example"));
}
