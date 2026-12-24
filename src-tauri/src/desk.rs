use crate::{jobs::Jobs, tools::confirmed, Backend};
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    fs,
    io::Write,
    os::windows::process::CommandExt,
    path::{Path, PathBuf},
    process::Command,
    sync::Mutex,
};
use sysinfo::{Pid, ProcessesToUpdate, System};
use tauri::{AppHandle, Manager};
type R<T> = Result<T, String>;
#[derive(Default)]
pub struct Monitor(Mutex<System>);

pub fn tray(app: &mut tauri::App) -> tauri::Result<()> {
    use tauri::{
        menu::{Menu, MenuItem},
        tray::TrayIconBuilder,
    };
    let show = MenuItem::with_id(app, "show", "Open Devroft", true, None::<&str>)?;
    let exit = MenuItem::with_id(app, "exit", "Quit and stop services", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&show, &exit])?;
    if let Some(icon) = app.default_window_icon() {
        TrayIconBuilder::with_id("devroft")
            .icon(icon.clone())
            .tooltip("Devroft")
            .menu(&menu)
            .on_menu_event(|app, event| match event.id.as_ref() {
                "show" => {
                    if let Some(w) = app.get_webview_window("main") {
                        let _ = w.show();
                        let _ = w.unminimize();
                        let _ = w.set_focus();
                    }
                }
                "exit" => {
                    app.state::<Jobs>().stop(None);
                    app.state::<crate::shell::Shell>().close();
                    app.exit(0)
                }
                _ => {}
            })
            .build(app)?;
    }
    Ok(())
}
fn owner(sys: &System, ids: &HashMap<String, u32>, mut id: Pid) -> Option<String> {
    for _ in 0..32 {
        if let Some((dir, _)) = ids.iter().find(|(_, pid)| **pid == id.as_u32()) {
            return Some(dir.clone());
        }
        let p = sys.process(id)?;
        let parent = p.parent()?;
        if sys.process(parent)?.start_time() > p.start_time() {
            return None;
        }
        id = parent;
    }
    None
}
fn listeners(text: &str) -> Vec<(u16, u32)> {
    let mut lines: Vec<_> = text
        .lines()
        .filter_map(|l| {
            let v = l.split_whitespace().collect::<Vec<_>>();
            if v.len() != 5 || v[0] != "TCP" || v[3] != "LISTENING" {
                return None;
            }
            Some((v[1].rsplit(':').next()?.parse().ok()?, v[4].parse().ok()?))
        })
        .collect();
    lines.sort_unstable();
    lines.dedup();
    lines
}
fn monitor(app: &AppHandle, ports: bool) -> R<Value> {
    let ids = app.state::<Jobs>().ids();
    let state = app.state::<Monitor>();
    let mut sys = state.0.lock().unwrap();
    sys.refresh_processes(ProcessesToUpdate::All, true);
    let cores = std::thread::available_parallelism()
        .map(usize::from)
        .unwrap_or(1) as f32;
    if ports {
        let exe =
            PathBuf::from(std::env::var_os("SystemRoot").unwrap()).join("System32/netstat.exe");
        let out = Command::new(exe)
            .creation_flags(0x08000000)
            .args(["-ano", "-p", "tcp"])
            .output()
            .map_err(|e| e.to_string())?;
        if !out.status.success() {
            return Err("Could not read Windows TCP listeners".into());
        }
        let mut records = vec![];
        for (port, pid) in listeners(&String::from_utf8_lossy(&out.stdout)) {
            let id = Pid::from_u32(pid);
            let p = sys.process(id);
            records.push(json!({"port":port,"pid":pid,"name":p.map(|p|p.name().to_string_lossy()),"dir":owner(&sys,&ids,id),"since":p.map(|p|p.start_time())}))
        }
        return Ok(json!(records));
    }
    let mut usage: HashMap<String, (f32, u64)> = HashMap::new();
    for (&id, p) in sys.processes() {
        if let Some(dir) = owner(&sys, &ids, id) {
            let u = usage.entry(dir).or_default();
            u.0 += p.cpu_usage() / cores;
            u.1 += p.memory();
        }
    }
    Ok(json!(ids.iter().map(|(dir,&pid)|{let (cpu,ram)=usage.get(dir).copied().unwrap_or_default();json!({"dir":dir,"pid":pid,"cpu":cpu,"ram":ram,"seconds":sys.process(Pid::from_u32(pid)).map(|p|p.run_time())})}).collect::<Vec<_>>()))
}
fn read_env(path: &Path) -> R<Option<String>> {
    match fs::symlink_metadata(path) {
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Ok(m) if m.is_file() && !m.is_symlink() && m.len() <= 262144 => fs::read_to_string(path)
            .map(Some)
            .map_err(|_| "Expected a UTF-8 environment file.".into()),
        _ => Err("Only regular environment files up to 256 KB are supported.".into()),
    }
}
fn env_file(d: &Path, data: &Value, save: bool) -> R<Value> {
    let file = data["file"].as_str().ok_or("Choose a file")?;
    if ![".env", ".env.local", ".env.development", ".env.production"].contains(&file) {
        return Err("Invalid environment file".into());
    }
    let path = d.join(file);
    let current = read_env(&path)?;
    if save {
        let text = data["text"]
            .as_str()
            .filter(|s| s.len() <= 262144 && !s.contains('\0'))
            .ok_or("Invalid file size or content")?;
        if data["original"] != json!(current) {
            return Err("File changed on disk. Reload before saving.".into());
        }
        let mut temp = tempfile::Builder::new()
            .prefix(".env.")
            .tempfile_in(d)
            .map_err(|e| e.to_string())?;
        temp.write_all(text.as_bytes()).map_err(|e| e.to_string())?;
        temp.as_file().sync_all().map_err(|e| e.to_string())?;
        if current != read_env(&path)? {
            return Err("File changed on disk.".into());
        }
        temp.persist(&path).map_err(|e| e.to_string())?;
    }
    let example = read_env(&d.join(".env.example"))?.unwrap_or_default();
    let keys: Vec<_> = example
        .lines()
        .filter_map(|l| {
            l.trim()
                .split_once('=')
                .map(|(k, _)| k.trim().trim_start_matches("export "))
        })
        .filter(|k| !k.is_empty() && k.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_'))
        .collect();
    let ignored =
        crate::scanner::git(d, &["check-ignore", "--", file]).is_some_and(|s| !s.trim().is_empty());
    Ok(json!({"text":read_env(&path)?,"keys":keys,"ignored":ignored}))
}
fn template(parent: &Path, name: &str, kind: &str) -> R<PathBuf> {
    if name.is_empty()
        || name.len() > 64
        || !name
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
    {
        return Err("Use letters, numbers, hyphens or underscores.".into());
    }
    let files:Vec<(&str,String)>=match kind{
 "node"=>vec![("package.json",json!({"name":name.to_lowercase(),"private":true,"scripts":{"dev":"node server.cjs"}}).to_string()),("server.cjs","const http = require('node:http');\nconst port = Number(process.env.PORT || 3000);\nhttp.createServer((req,res)=>res.end('Hello from Devroft')).listen(port,'127.0.0.1',()=>console.log('http://localhost:'+port));\n".into())],
 "python"=>vec![("requirements.txt","".into()),("main.py","print('Hello from Devroft')\n".into())],
 "rust"=>vec![("Cargo.toml",format!("[package]\nname = \"app_{}\"\nversion = \"0.1.0\"\nedition = \"2021\"\n",name.to_lowercase())),("src/main.rs","fn main() { println!(\"Hello from Devroft\"); }\n".into())],
 _=>return Err("Unknown template".into())};
    let path = parent.join(name);
    fs::create_dir(&path).map_err(|e| e.to_string())?;
    let write = || -> std::io::Result<()> {
        if kind == "rust" {
            fs::create_dir(path.join("src"))?;
        }
        for (file, content) in files {
            fs::write(path.join(file), content)?
        }
        fs::write(
            path.join(".gitignore"),
            ".env\n.env.*\n!.env.example\nnode_modules/\ntarget/\n__pycache__/\n",
        )?;
        fs::write(path.join("README.md"), format!("# {name}\n"))
    };
    write().map_err(|e| e.to_string())?;
    Ok(path)
}
fn editors() -> Vec<PathBuf> {
    let mut found = vec![];
    for base in ["LOCALAPPDATA", "ProgramFiles", "ProgramFiles(x86)"]
        .iter()
        .filter_map(std::env::var_os)
        .map(PathBuf::from)
    {
        for part in [
            "Microsoft VS Code/Code.exe",
            "Programs/Microsoft VS Code/Code.exe",
            "Programs/cursor/Cursor.exe",
            "Programs/Windsurf/Windsurf.exe",
            "Programs/Zed/Zed.exe",
            "Zed/Zed.exe",
            "Cursor/Cursor.exe",
            "Windsurf/Windsurf.exe",
        ] {
            let p = base.join(part);
            if p.is_file() {
                found.push(p)
            }
        }
        for sub in [
            "JetBrains",
            "Programs",
            "Microsoft Visual Studio/2022",
            "Microsoft Visual Studio/18",
        ] {
            if let Ok(list) = fs::read_dir(base.join(sub)) {
                for entry in list.flatten() {
                    for item in [
                        "bin/idea64.exe",
                        "bin/pycharm64.exe",
                        "bin/webstorm64.exe",
                        "Common7/IDE/devenv.exe",
                    ] {
                        let p = entry.path().join(item);
                        if p.is_file() {
                            found.push(p)
                        }
                    }
                }
            }
        }
    }
    found.sort();
    found.dedup();
    found
}
fn arg<'a>(v: &'a Value, k: &str) -> &'a str {
    v[k].as_str().unwrap_or("")
}

fn npm(d: &Path, op: &str, pkg: &str) -> R<Value> {
    let (node, cli) = std::env::split_paths(&std::env::var_os("PATH").unwrap_or_default())
        .filter(|p| p.is_absolute())
        .map(|p| {
            (
                p.join("node.exe"),
                p.join("node_modules/npm/bin/npm-cli.js"),
            )
        })
        .find(|(n, c)| n.is_file() && c.is_file())
        .ok_or("Install Node.js with npm.")?;
    let manifest: Value =
        serde_json::from_slice(&fs::read(d.join("package.json")).map_err(|_| "No package.json")?)
            .map_err(|_| "Invalid package.json")?;
    let mut cmd = Command::new(node);
    cmd.arg(cli)
        .current_dir(d)
        .creation_flags(0x08000000)
        .arg(op);
    if op == "update" {
        if !pkg.starts_with(['@', '_']) && !pkg.starts_with(|c: char| c.is_ascii_alphanumeric())
            || !pkg
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b"@/-_.".contains(&b))
            || pkg.contains("..")
            || (!pkg.starts_with('@') && pkg.contains('/'))
            || !["dependencies", "devDependencies"]
                .iter()
                .any(|k| manifest[k][pkg].is_string())
        {
            return Err("Select a declared dependency.".into());
        }
        cmd.arg(pkg);
    }
    if op == "outdated" {
        cmd.args(["--json", "--depth=0"]);
    } else if !confirmed(
        "Run npm in a trusted project?",
        &format!("{d:?}\nnpm {op} {pkg}\nThis may run package scripts and modify the lockfile."),
    ) {
        return Err("Cancelled".into());
    }
    let out = cmd
        .args([
            "--fetch-retries=1",
            "--fetch-timeout=15000",
            "--no-audit",
            "--no-fund",
        ])
        .output()
        .map_err(|e| e.to_string())?;
    if op == "outdated" && matches!(out.status.code(), Some(0 | 1)) {
        if let Ok(v) = serde_json::from_slice::<Value>(&out.stdout) {
            if v.is_object() && v.get("error").is_none() {
                return Ok(v);
            }
        }
    } else if out.status.success() {
        return Ok(json!("Completed"));
    }
    Err(format!(
        "npm {op} failed. Check your registry and project in Terminal."
    ))
}
fn perform(app: AppHandle, op: String, dir: String, data: Value) -> R<Value> {
    let state = app.state::<Mutex<Backend>>();
    let d = Path::new(&dir);
    match op.as_str() {
        "ports" | "resources" => return monitor(&app, op == "ports"),
        "hide" => {
            if app.tray_by_id("devroft").is_none() {
                return Err("Tray unavailable".into());
            }
            app.get_webview_window("main")
                .ok_or("Window unavailable")?
                .hide()
                .map_err(|e| e.to_string())?
        }
        "editors" => return Ok(json!(editors())),
        "choose" => {
            return Ok(json!(rfd::FileDialog::new()
                .add_filter("Editor", &["exe"])
                .pick_file()))
        }
        "template" => {
            if let Some(parent) = rfd::FileDialog::new().pick_folder() {
                let p = template(&parent, arg(&data, "name"), arg(&data, "kind"))?;
                state
                    .lock()
                    .unwrap()
                    .db
                    .set("roots", &p.to_string_lossy(), true)
                    .map_err(|e| e.to_string())?;
                return Ok(json!(p));
            }
        }
        "backup" => {
            if let Some(path) = rfd::FileDialog::new()
                .set_file_name("Devroft-settings.json")
                .save_file()
            {
                let s = state.lock().unwrap();
                let v = json!({"format":"Devroft-1","roots":s.workspace.roots,"stars":s.workspace.stars,"preferences":data});
                fs::write(path, serde_json::to_vec_pretty(&v).unwrap())
                    .map_err(|e| e.to_string())?;
                return Ok(json!(true));
            }
        }
        "restore" => {
            if let Some(path) = rfd::FileDialog::new()
                .add_filter("Settings", &["json"])
                .pick_file()
            {
                if path.metadata().map_err(|e| e.to_string())?.len() > 1048576 {
                    return Err("Backup too large".into());
                }
                let v: Value = serde_json::from_slice(&fs::read(path).map_err(|e| e.to_string())?)
                    .map_err(|_| "Invalid backup")?;
                if v["format"] != "Devroft-1" && v["format"] != "DevNest-1" {
                    return Err("Unknown backup format".into());
                }
                let mut list = vec![];
                for k in ["roots", "stars"] {
                    for p in v[k].as_array().ok_or("Invalid list")? {
                        let s = p.as_str().ok_or("Invalid path")?;
                        if Path::new(s).is_absolute() && s.as_bytes().get(1) == Some(&b':') {
                            list.push((k, s))
                        }
                    }
                }
                if confirmed("Import trusted backup?",&format!("Merge folders and favorites, and replace display preferences. Review these paths:\n{}",list.iter().map(|(_,p)|*p).collect::<Vec<_>>().join("\n"))){
 let s=state.lock().unwrap();for(k,p)in list{if Path::new(p).is_dir(){s.db.set(k,p,true).map_err(|e|e.to_string())?}}
 return Ok(v["preferences"].clone())
 }
            }
        }
        _ => {
            if !state
                .lock()
                .unwrap()
                .workspace
                .projects
                .iter()
                .any(|p| p.dir == dir)
            {
                return Err("Select a scanned project".into());
            }
            match op.as_str() {
                "env" | "save" => return env_file(d, &data, op == "save"),
                "install" | "update" | "outdated" => return npm(d, &op, arg(&data, "pkg")),
                "editor" => {
                    let p = PathBuf::from(arg(&data, "path"));
                    if !p.is_absolute()
                        || !p.is_file()
                        || p.extension().is_none_or(|e| !e.eq_ignore_ascii_case("exe"))
                    {
                        return Err("Select an installed editor in Settings.".into());
                    }
                    if editors().contains(&p)
                        || confirmed("Open custom editor?", &format!("Run {p:?} for {dir}?"))
                    {
                        Command::new(p).arg(d).spawn().map_err(|e| e.to_string())?;
                        return Ok(json!(true));
                    }
                }
                _ => return Err("Unknown action".into()),
            }
        }
    }
    Ok(Value::Null)
}
#[tauri::command]
pub async fn desk(app: AppHandle, op: String, dir: String, data: Value) -> R<Value> {
    tauri::async_runtime::spawn_blocking(move || perform(app, op, dir, data))
        .await
        .map_err(|e| e.to_string())?
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn tcp_only() {
        assert_eq!(listeners(" TCP [::]:80 [::]:0 LISTENING 56\n TCP 0.0.0.0:80 0.0.0.0:0 LISTENING 56\n TCP x:45 y:6 ESTABLISHED 23"),vec![(80,56)])
    }
    #[test]
    fn templates_and_env() {
        let t = tempfile::tempdir().unwrap();
        for k in ["node", "python", "rust"] {
            let d = template(t.path(), k, k).unwrap();
            assert!(template(t.path(), k, k).is_err());
            fs::write(d.join(".env.example"), "PORT=12\n").unwrap();
            let data = json!({"file":".env","text":"PORT=42","original":null});
            let x = env_file(&d, &data, true).unwrap();
            assert_eq!(x["keys"][0], "PORT");
            assert!(env_file(&d, &data, true).is_err());
            assert!(env_file(&d, &json!({"file":"../bad"}), true).is_err())
        }
        assert!(template(t.path(), "..", "node").is_err())
    }
}
