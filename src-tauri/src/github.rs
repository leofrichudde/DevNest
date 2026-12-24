use super::Backend;
use serde_json::{json, Value};
#[cfg(windows)]
use std::os::windows::process::CommandExt;
use std::{
    io::Write,
    path::{Path, PathBuf},
    process::{Command, Stdio},
    sync::Mutex,
};
use tauri::{AppHandle, Manager};

type R<T> = Result<T, String>;
fn gh_path() -> PathBuf {
    let path = PathBuf::from(std::env::var_os("ProgramFiles").unwrap_or_default())
        .join("GitHub CLI/gh.exe");
    if path.is_file() {
        path
    } else {
        PathBuf::from("gh")
    }
}
fn run(mut cmd: Command, args: &[&str], input: Option<Vec<u8>>) -> R<String> {
    #[cfg(windows)]
    cmd.creation_flags(0x08000000);
    let mut child = cmd
        .args(args)
        .env("GIT_TERMINAL_PROMPT", "0")
        .env("GH_PROMPT_DISABLED", "1")
        .stdin(if input.is_some() {
            Stdio::piped()
        } else {
            Stdio::null()
        })
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Cannot start {}: {e}", cmd.get_program().to_string_lossy()))?;
    if let Some(buf) = input {
        child
            .stdin
            .take()
            .unwrap()
            .write_all(&buf)
            .map_err(|e| e.to_string())?
    }
    let o = child.wait_with_output().map_err(|e| e.to_string())?;
    if !o.status.success() {
        let s = String::from_utf8_lossy(&o.stderr);
        return Err(if s.trim().is_empty() {
            "Command failed. Check your connection and permissions.".into()
        } else {
            s.chars().take(500).collect()
        });
    }
    Ok(String::from_utf8(o.stdout)
        .map_err(|_| "Unsupported file name encoding")?
        .trim_end_matches(['\n', '\r'])
        .to_string())
}
pub(crate) fn gh(args: &[&str]) -> R<String> {
    let mut c = Command::new(gh_path());
    c.env("GH_HOST", "github.com");
    run(c, args, None)
}
fn git_cmd(dir: &Path) -> Command {
    let mut c = Command::new("git");
    c.current_dir(dir)
        .args(["--no-optional-locks", "-c", "core.fsmonitor=false"]);
    c
}
fn git(dir: &Path, args: &[&str]) -> R<String> {
    run(git_cmd(dir), args, None)
}
fn valid(s: &str) -> bool {
    !s.is_empty()
        && s.len() <= 100
        && !s.starts_with(['-', '.'])
        && !s.ends_with('.')
        && s.bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"._-".contains(&b))
}
fn remote(url: &str) -> Option<String> {
    let rest = url
        .strip_prefix("https://github.com/")
        .or_else(|| url.strip_prefix("git@github.com:"))?
        .trim_end_matches('/');
    let name = rest.strip_suffix(".git").unwrap_or(rest);
    let (a, b) = name.split_once('/')?;
    (valid(a) && valid(b)).then(|| name.into())
}
fn origin(d: &Path) -> Option<String> {
    remote(&git(d, &["remote", "get-url", "--push", "origin"]).ok()?)
}
fn excluded(file: &str) -> bool {
    file.to_lowercase().split('/').any(|s| {
        [
            "node_modules",
            "target",
            "dist",
            "build",
            "venv",
            ".venv",
            ".next",
            ".git",
            "release",
            "__pycache__",
            ".npmrc",
            "id_rsa",
            "id_ed25519",
            "credentials.json",
        ]
        .contains(&s)
            || s.starts_with(".env") && s != ".env.example"
            || [".pem", ".pfx", ".key", ".p12", ".log"]
                .iter()
                .any(|e| s.ends_with(e))
    })
}
fn plan(d: &Path) -> R<Value> {
    if !d.join(".git").exists() {
        return Ok(json!({"mode":"init"}));
    }
    let branch = git(d, &["symbolic-ref", "--short", "HEAD"])
        .map_err(|_| "Switch to a local branch first.")?;
    let head = git(d, &["rev-parse", "--verify", "HEAD"]).unwrap_or_default();
    let has = git(d, &["remote"])?.lines().any(|s| s == "origin");
    let target = if has {
        origin(d).ok_or("Only standard GitHub HTTPS or SSH origins are supported.")?
    } else {
        String::new()
    };
    let first = head.is_empty();
    if first && has {
        return Err("Make a first commit before pushing to an existing remote.".into());
    }
    let files = if first {
        if !git(d, &["ls-files", "--cached"])?.is_empty() {
            return Err("Commit or unstage existing staged files first.".into());
        }
        git(d, &["ls-files", "--others", "--exclude-standard", "-z"])?
    } else {
        git(d, &["ls-tree", "-r", "--name-only", "-z", "HEAD"])?
    };
    let list: Vec<&str> = files
        .split_terminator('\0')
        .filter(|s| !first || !excluded(s))
        .collect();
    let dirty = !first && !git(d, &["status", "--porcelain"])?.is_empty();
    Ok(
        json!({"mode":if has{"push"}else{"publish"},"target":target,"first":first,"files":list,"head":head,"branch":branch,"dirty":dirty}),
    )
}
fn push(d: &Path, target: &str, branch: &str, head: &str) -> R<()> {
    if origin(d).as_deref() != Some(target) {
        return Err("Origin changed. Review again.".into());
    }
    let mut c = git_cmd(d);
    let helper = format!(
        "credential.helper=!\"{}\" auth git-credential",
        gh_path().to_string_lossy().replace('\\', "/")
    );
    c.args(["-c", "credential.helper=", "-c", &helper]);
    run(
        c,
        &[
            "push",
            "--porcelain",
            "origin",
            &format!("{head}:refs/heads/{branch}"),
        ],
        None,
    )?;
    Ok(())
}
fn account() -> R<String> {
    gh(&["api", "user", "--jq", ".login"])
}

fn execute(app: AppHandle, op: String, data: Value) -> R<Value> {
    let arg = |k: &str| data[k].as_str().unwrap_or_default();
    if std::env::var_os("DEVNEST_OFFLINE_TEST").is_some() {
        return Err("Not logged in".into());
    }
    if op == "accounts" {
        let list = gh(&[
            "auth",
            "status",
            "--hostname",
            "github.com",
            "--json",
            "hosts",
            "--jq",
            r#"[.hosts["github.com"][] | .login]"#,
        ])?;
        return serde_json::from_str(&list).map_err(|_| "Could not list GitHub accounts.".into());
    }
    if op == "switch" {
        let user = arg("user");
        if !valid(user) {
            return Err("Invalid account".into());
        }
        gh(&["auth", "switch", "--hostname", "github.com", "--user", user])?;
        return Ok(Value::Null);
    }
    if op == "identity" {
        return account().map(Value::String);
    }
    let state = app.state::<Mutex<Backend>>();
    let dirs: Vec<_> = state
        .lock()
        .unwrap()
        .workspace
        .projects
        .iter()
        .map(|p| p.dir.clone())
        .collect();
    match op.as_str() {
        "login" => {
            let mut cmd = Command::new(gh_path());
            #[cfg(windows)]
            cmd.creation_flags(0x10);
            let mut child = cmd
                .args([
                    "auth",
                    "login",
                    "--hostname",
                    "github.com",
                    "--web",
                    "--git-protocol",
                    "https",
                ])
                .spawn()
                .map_err(|_| "Install GitHub CLI and restart Devroft.")?;
            std::thread::spawn(move || {
                use tauri::Emitter;
                let _ = child.wait();
                let _ = app.emit("github-login-finished", ());
            });
            return Ok(Value::Null);
        }
        "list" => {
            let login = account()?;
            let repos: Value = serde_json::from_str(&gh(&[
                "repo",
                "list",
                "--limit",
                "500",
                "--json",
                "nameWithOwner,isPrivate,description,updatedAt",
            ])?)
            .map_err(|_| "Invalid GitHub response")?;
            let mut local = serde_json::Map::new();
            for dir in dirs {
                if let Some(name) = origin(Path::new(&dir)) {
                    local.insert(name.to_lowercase(), json!(dir));
                }
            }
            return Ok(json!({"login":login,"repos":repos,"local":local}));
        }
        "clone" => {
            let repo = arg("repo");
            let (a, b) = repo.split_once('/').ok_or("Enter owner/repository")?;
            if !valid(a) || !valid(b) {
                return Err("Invalid repository name".into());
            }
            let Some(parent) = rfd::FileDialog::new()
                .set_title("Choose a parent folder")
                .pick_folder()
            else {
                return Ok(Value::Null);
            };
            let dest = parent.join(b);
            if dest.exists() {
                return Err("Destination already exists. Choose a different folder.".into());
            }
            let s = dest.to_str().ok_or("Unsupported path")?;
            gh(&["repo", "clone", repo, s])?;
            state
                .lock()
                .unwrap()
                .db
                .set("roots", s, true)
                .map_err(|e| e.to_string())?;
            return Ok(json!(s));
        }
        _ => {}
    }
    let dir = arg("dir");
    if !dirs.iter().any(|d| d == dir) {
        return Err("Choose a scanned project.".into());
    }
    let d = Path::new(dir);
    if op == "init" {
        if d.join(".git").exists() || git(d, &["rev-parse", "--show-toplevel"]).is_ok() {
            return Err("A Git repository already exists here or in a parent folder.".into());
        }
        git(d, &["init", "-b", "main"])?;
    }
    let preview = plan(d)?;
    if op == "plan" || op == "init" {
        return Ok(preview);
    }
    if op != "send" || preview != data["plan"] || preview["mode"] == "init" {
        return Err("Project changed. Review it again.".into());
    }
    let user = account()?;
    if user != arg("login") || !valid(&user) {
        return Err("Account changed. Refresh first.".into());
    }
    let name = arg("name");
    let publish = preview["mode"] == "publish";
    if publish && !valid(name) {
        return Err("Choose a valid repository name.".into());
    }
    let target = if publish {
        format!("{user}/{name}")
    } else {
        preview["target"].as_str().unwrap().into()
    };
    let branch = preview["branch"].as_str().unwrap();
    let first = preview["first"] == true;
    if first {
        let files = preview["files"].as_array().unwrap();
        if files.is_empty() {
            return Err("No files to commit.".into());
        }
        let mut buf = vec![];
        for f in files {
            buf.extend(f.as_str().unwrap().as_bytes());
            buf.push(0)
        }
        run(
            git_cmd(d),
            &[
                "--literal-pathspecs",
                "add",
                "--pathspec-from-file=-",
                "--pathspec-file-nul",
            ],
            Some(buf),
        )?;
        git(
            d,
            &[
                "-c",
                &format!("user.name={user}"),
                "-c",
                &format!("user.email={user}@users.noreply.github.com"),
                "commit",
                "-m",
                "Initial commit",
            ],
        )?;
    }
    let head = git(d, &["rev-parse", "HEAD"])?;
    if !first && head != preview["head"] {
        return Err("HEAD changed. Review again.".into());
    }
    if publish {
        gh(&[
            "repo",
            "create",
            &target,
            if data["public"] == true {
                "--public"
            } else {
                "--private"
            },
        ])?;
        git(
            d,
            &[
                "remote",
                "add",
                "origin",
                &format!("https://github.com/{target}.git"),
            ],
        )?;
    }
    push(d, &target, branch, &head).map_err(|e| {
        if publish {
            format!("Repository created. Push failed. Review again to retry. {e}")
        } else {
            e
        }
    })?;
    Ok(json!(target))
}
#[tauri::command]
pub async fn github(app: AppHandle, op: String, data: Value) -> R<Value> {
    tauri::async_runtime::spawn_blocking(move || execute(app, op, data))
        .await
        .map_err(|e| e.to_string())?
}
#[test]
fn validate() {
    assert_eq!(
        remote("git@github.com:org/demo.git").as_deref(),
        Some("org/demo")
    );
    assert_eq!(remote("https://github.com/a/b").as_deref(), Some("a/b"));
    assert!(remote("https://example.com/a/b").is_none());
    assert!(!valid("../bad"));
    assert!(!valid("--arg"));
    assert!(excluded("src/.env.local"));
    assert!(excluded("node_modules/lib/index.js"));
    assert!(!excluded("src/main.rs"));
}

#[test]
fn preview_local_repository() {
    let d = std::env::temp_dir().join(format!("devroft-git-{}", std::process::id()));
    std::fs::create_dir(&d).unwrap();
    assert_eq!(plan(&d).unwrap()["mode"], "init");
    git(&d, &["init", "-b", "main"]).unwrap();
    for (f, data) in [
        (".gitignore", "cache.txt\n"),
        ("cache.txt", "ignore"),
        (".env", "sample"),
        ("file one.txt", "hello"),
    ] {
        std::fs::write(d.join(f), data).unwrap()
    }
    let p = plan(&d).unwrap();
    assert_eq!(p["mode"], "publish");
    assert_eq!(p["files"], json!([".gitignore", "file one.txt"]));
    git(&d, &["add", "file one.txt"]).unwrap();
    git(
        &d,
        &[
            "-c",
            "user.name=Test",
            "-c",
            "user.email=test@example.com",
            "-c",
            "commit.gpgsign=false",
            "commit",
            "-m",
            "Test",
        ],
    )
    .unwrap();
    git(
        &d,
        &[
            "remote",
            "add",
            "origin",
            "https://github.com/example/demo.git",
        ],
    )
    .unwrap();
    let p = plan(&d).unwrap();
    assert_eq!(p["mode"], "push");
    assert_eq!(p["target"], "example/demo");
    assert_eq!(p["first"], false);
    std::fs::remove_dir_all(d).unwrap()
}
