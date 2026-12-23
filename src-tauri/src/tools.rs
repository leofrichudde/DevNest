use super::{jobs::Jobs, scanner, shell::Shell, Backend};
use serde_json::{json, Value};
use std::{fs, os::windows::process::CommandExt, path::Path, process::Command, sync::Mutex};
use tauri::{AppHandle, Manager};
type R<T> = Result<T, String>;
const FOLDERS: [&str; 8] = [
    "node_modules",
    "target",
    "dist",
    "build",
    ".next",
    ".venv",
    "venv",
    "__pycache__",
];
fn candidates(d: &Path) -> Vec<Value> {
    FOLDERS
        .iter()
        .filter_map(|s| {
            let p = d.join(s);
            if !p.is_dir() || p.is_symlink() || p.join(".git").exists() {
                return None;
            }
            let mut bytes = 0;
            for item in walkdir::WalkDir::new(&p).follow_root_links(false) {
                let e = item.ok()?;
                if e.file_name() == ".git" || e.path_is_symlink() && e.depth() == 0 {
                    return None;
                }
                if e.file_type().is_file() {
                    bytes += e.metadata().ok()?.len()
                }
            }
            Some(json!({"name":s,"bytes":bytes}))
        })
        .collect()
}
fn version(tool: &str) -> String {
    let path = std::env::var_os("PATH").unwrap_or_default();
    let Some(exe) = std::env::split_paths(&path)
        .filter(|p| p.is_absolute())
        .map(|p| p.join(format!("{tool}.exe")))
        .find(|p| p.is_file() && !p.to_string_lossy().contains("WindowsApps"))
    else {
        return "".into();
    };
    Command::new(exe)
        .arg("--version")
        .creation_flags(0x08000000)
        .output()
        .ok()
        .filter(|o| o.status.success())
        .map(|o| String::from_utf8_lossy(&o.stdout).trim().to_string())
        .unwrap_or_default()
}
fn read(d: &Path, file: &str) -> String {
    let p = d.join(file);
    if p.is_symlink() || p.metadata().map_or(true, |m| m.len() > 2_000_000) {
        return String::new();
    }
    fs::read_to_string(p).unwrap_or_default()
}
fn info(d: &Path, port: u16) -> Value {
    let pkg: Value = serde_json::from_str(&read(d, "package.json")).unwrap_or_default();
    let names = |s: &str| {
        s.lines()
            .filter_map(|l| {
                l.trim()
                    .strip_prefix("export ")
                    .unwrap_or(l.trim())
                    .split_once('=')
                    .map(|p| p.0.trim().to_owned())
            })
            .filter(|k| !k.is_empty() && k.chars().all(|c| c.is_ascii_alphanumeric() || c == '_'))
            .collect::<Vec<_>>()
    };
    let expected = names(&read(d, ".env.example"));
    let keys = names(&read(d, ".env"));
    let missing: Vec<_> = expected.iter().filter(|k| !keys.contains(k)).collect();
    let mut languages = std::collections::BTreeMap::new();
    for f in walkdir::WalkDir::new(d)
        .into_iter()
        .filter_entry(|e| {
            !e.file_type().is_dir()
                || !(FOLDERS.contains(&e.file_name().to_str().unwrap_or_default())
                    || e.file_name() == ".git")
        })
        .flatten()
    {
        if !f.file_type().is_file() {
            continue;
        }
        let lang = match f.path().extension().and_then(|s| s.to_str()).unwrap_or("") {
            "ts" | "tsx" => "TypeScript",
            "js" | "jsx" | "cjs" | "mjs" => "JavaScript",
            "py" => "Python",
            "rs" => "Rust",
            "css" | "scss" => "CSS",
            "html" => "HTML",
            "cs" => "C#",
            "go" => "Go",
            "java" => "Java",
            "cpp" | "h" | "c" => "C/C++",
            "php" => "PHP",
            "dart" => "Dart",
            "vue" => "Vue",
            _ => continue,
        };
        *languages.entry(lang).or_insert(0u64) += f.metadata().map_or(0, |m| m.len());
    }
    let mut tools = serde_json::Map::new();
    tools.insert("git".into(), json!(version("git")));
    for (file, tool) in [
        ("package.json", "node"),
        ("Cargo.toml", "cargo"),
        ("requirements.txt", "python"),
        ("pyproject.toml", "python"),
        ("go.mod", "go"),
    ] {
        if d.join(file).exists() {
            tools.insert(tool.into(), json!(version(tool)));
        }
    }
    let mut deps = vec![];
    for key in ["dependencies", "devDependencies"] {
        if let Some(obj) = pkg[key].as_object() {
            for (k, v) in obj {
                deps.push(format!("{}  {}", k, v.as_str().unwrap_or("")))
            }
        }
    }
    json!({"tools":tools,"node":pkg["engines"]["node"],"dependencies":deps,"installed":d.join("node_modules").is_dir(),"missing":missing,"env":d.join(".env").exists(),"scripts":pkg["scripts"],"languages":languages,"port":std::net::TcpListener::bind(("127.0.0.1",port)).is_ok(),"readme":read(d,"README.md").chars().take(40000).collect::<String>(),"history":scanner::git(d,&["log","-25","--oneline","--decorate"]),"status":scanner::git(d,&["status","--short"]),"diff":scanner::git(d,&["diff","--no-ext-diff","--no-textconv","HEAD","--",".",":(exclude,icase,glob)**/.env",":(exclude,icase,glob)**/.env.*"]).unwrap_or_default().chars().take(60000).collect::<String>()})
}

pub(crate) fn confirmed(title: &str, body: &str) -> bool {
    rfd::MessageDialog::new()
        .set_title(title)
        .set_description(body)
        .set_level(rfd::MessageLevel::Warning)
        .set_buttons(rfd::MessageButtons::OkCancel)
        .show()
        == rfd::MessageDialogResult::Ok
}
fn perform(app: AppHandle, op: String, dir: String, param: String) -> R<Value> {
    let shell = app.state::<Shell>();
    if op == "close" {
        shell.end(&param);
        return Ok(Value::Null);
    }
    let state = app.state::<Mutex<Backend>>();
    let projects = state.lock().unwrap().workspace.projects.clone();
    if !projects.iter().any(|p| p.dir == dir) {
        return Err("Select a scanned project.".into());
    }
    let d = Path::new(&dir);
    let jobs = app.state::<Jobs>();
    match op.as_str() {
        "shell" => shell.start(app.clone(), &dir, param.clone())?,
        "info" => return Ok(info(d, param.parse().unwrap_or(3000))),
        "folders" => return Ok(json!(candidates(d))),
        "recycle" => {
            if jobs.active(&dir) {
                return Err("Stop this project first.".into());
            }
            if !FOLDERS.contains(&param.as_str())
                || !candidates(d).iter().any(|v| v["name"] == param)
            {
                return Err("Not a cleanup candidate.".into());
            }
            let path = d.join(&param);
            if projects
                .iter()
                .any(|p| Path::new(&p.dir).starts_with(&path))
            {
                return Err("Contains another project.".into());
            }
            if d.join(".git").exists()
                && !scanner::git(d, &["ls-files", "--", &param]).is_some_and(|s| s.is_empty())
            {
                return Err("Tracked files or unknown Git status. Nothing moved.".into());
            }
            if confirmed("Move to Recycle Bin?",&format!("{}\n\nThis moves the entire folder, including any local files. Make sure it can be rebuilt.",path.display())){
 if path.is_symlink()||path.join(".git").exists(){return Err("Folder changed.".into())}
 trash::delete(&path).map_err(|e|e.to_string())?;
 return Ok(json!(true))
 }
        }
        "fetch" => {
            if !d.join(".git").exists() {
                return Err("No repository".into());
            }
            let out = Command::new("git")
                .creation_flags(0x08000000)
                .env("GIT_TERMINAL_PROMPT", "0")
                .current_dir(d)
                .args(["fetch", "origin"])
                .output()
                .map_err(|e| e.to_string())?;
            if !out.status.success() {
                return Err("Fetch failed. Check your origin and Git authentication.".into());
            }
        }
        "services" | "restart" => {
            let opts: Value = serde_json::from_str(&param).map_err(|_| "Invalid settings")?;
            let retry = opts["retry"] == true;
            let entries: Vec<(String, String)> =
                serde_json::from_value(opts.get("rows").unwrap_or(&opts).clone())
                    .map_err(|_| "Invalid service list")?;
            if entries.is_empty()
                || entries.iter().any(|(path, line)| {
                    !projects.iter().any(|p| p.dir == *path)
                        || line.trim().is_empty()
                        || line.len() > 500
                        || line.contains(['\n', '\r'])
                })
            {
                return Err("Choose valid projects and commands.".into());
            }
            for value in entries
                .iter()
                .map(|(path, _)| &opts["ports"][path])
                .chain(std::iter::once(&opts["browser"]))
            {
                if !value.is_null()
                    && value != ""
                    && !value
                        .as_str()
                        .and_then(|s| s.parse::<u16>().ok())
                        .is_some_and(|p| p > 0)
                {
                    return Err("Use a port from 1 to 65535 or leave it blank.".into());
                }
            }
            let mut seen = std::collections::HashSet::new();
            if entries
                .iter()
                .any(|(p, _)| !seen.insert(p) || (op == "services" && jobs.active(p)))
            {
                return Err("Choose one command per stopped project.".into());
            }
            let summary = entries
                .iter()
                .map(|(p, c)| format!("{p}\n> {c}"))
                .collect::<Vec<_>>()
                .join("\n\n");
            if confirmed(
                "Run trusted services?",
                &format!("Review these PowerShell commands before running.\n\n{summary}"),
            ) {
                if op == "restart" {
                    for (p, _) in &entries {
                        jobs.stop(Some(p))
                    }
                    for _ in 0..50 {
                        if entries.iter().all(|(p, _)| !jobs.active(p)) {
                            break;
                        }
                        std::thread::sleep(std::time::Duration::from_millis(100));
                    }
                    if entries.iter().any(|(p, _)| jobs.active(p)) {
                        return Err("Service is still stopping. Please retry.".into());
                    }
                }
                let mut started: Vec<String> = vec![];
                for (path, line) in entries {
                    let port = opts["ports"][&path]
                        .as_str()
                        .unwrap_or("")
                        .parse::<u16>()
                        .unwrap_or_default();
                    let ready = || {
                        std::net::TcpStream::connect_timeout(
                            &([127, 0, 0, 1], port).into(),
                            std::time::Duration::from_millis(150),
                        )
                        .is_ok()
                    };
                    if port > 0 && ready() {
                        for p in started {
                            jobs.stop(Some(&p))
                        }
                        return Err(format!("Port {port} is already in use."));
                    }
                    if let Err(e) = jobs.custom(app.clone(), path.clone(), &line, retry) {
                        for p in started {
                            jobs.stop(Some(&p))
                        }
                        return Err(e);
                    }
                    started.push(path.clone());
                    if port > 0 {
                        for _ in 0..60 {
                            if ready() || !jobs.active(&path) {
                                break;
                            }
                            std::thread::sleep(std::time::Duration::from_millis(200))
                        }
                        if !jobs.active(&path) || !ready() {
                            for p in started {
                                jobs.stop(Some(&p))
                            }
                            return Err(format!("Service failed to listen on port {port}."));
                        }
                    }
                }
                if let Some(port) = opts["browser"]
                    .as_str()
                    .and_then(|x| x.parse::<u16>().ok())
                    .filter(|p| *p > 0)
                {
                    let _ = std::process::Command::new("explorer.exe")
                        .arg(format!("http://127.0.0.1:{port}"))
                        .spawn();
                }
                return Ok(json!(true));
            }
        }
        _ => return Err("Unknown tool".into()),
    }
    Ok(Value::Null)
}
#[tauri::command]
pub async fn tool(app: AppHandle, op: String, dir: String, param: String) -> R<Value> {
    tauri::async_runtime::spawn_blocking(move || perform(app, op, dir, param))
        .await
        .map_err(|e| e.to_string())?
}
#[test]
fn diagnostics() {
    let dir = std::env::temp_dir().join(format!("devnest-check-{}", std::process::id()));
    fs::create_dir(&dir).unwrap();
    fs::write(dir.join(".env.example"), "ONE=\nTWO=").unwrap();
    fs::write(dir.join(".env"), "ONE=hidden_test_value").unwrap();
    fs::create_dir(dir.join("dist")).unwrap();
    fs::write(dir.join("dist/test"), "test").unwrap();
    let v = info(&dir, 0);
    assert_eq!(v["missing"], json!(["TWO"]));
    assert!(!v.to_string().contains("hidden_test_value"));
    assert_eq!(candidates(&dir)[0]["bytes"], 4);
    fs::remove_dir_all(dir).unwrap()
}
