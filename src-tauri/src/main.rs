#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod db;
mod desk;
mod git_center;
mod github;
mod integrations;
mod jobs;
mod scanner;
mod shell;
mod tools;
use db::Store;
use scanner::Project;
use std::{
    path::{Path, PathBuf},
    process::Command,
    sync::Mutex,
};
use tauri::{AppHandle, Manager};
#[derive(serde::Serialize, Clone, Default)]
struct Workspace {
    projects: Vec<Project>,
    roots: Vec<String>,
    stars: Vec<String>,
    recent: Vec<String>,
}
struct Backend {
    db: Store,
    workspace: Workspace,
}
fn execute(
    app: AppHandle,
    name: String,
    dir: String,
) -> Result<Option<Workspace>, Box<dyn std::error::Error>> {
    let folders = if name == "add" {
        let Some(folders) = rfd::FileDialog::new()
            .set_title("Select project folders")
            .pick_folders()
        else {
            return Ok(None);
        };
        folders
    } else {
        vec![]
    };
    let state = app.state::<Mutex<Backend>>();
    let mut locked = state.lock().unwrap();
    let Backend { db, workspace: w } = &mut *locked;
    let jobs = app.state::<jobs::Jobs>();
    match name.as_str() {
        "profile" => {
            Command::new("explorer.exe")
                .arg("https://github.com/leofrichudde")
                .spawn()?;
            return Ok(None);
        }
        "add" | "remove" | "scan" => {
            for folder in folders {
                db.set("roots", &folder.to_string_lossy(), true)?
            }
            if name == "remove" {
                db.set("roots", &dir, false)?
            }
            w.roots = db.list("roots")?;
            w.projects = scanner::scan(&w.roots);
        }
        "stop" => jobs.stop(Some(&dir)),
        _ => {
            let p = w
                .projects
                .iter()
                .find(|p| p.dir == dir)
                .ok_or("Unknown project")?;
            match name.as_str() {
                "star" => db.set("stars", &dir, !w.stars.contains(&dir))?,
                "open" => {
                    Command::new("explorer.exe").arg(&dir).spawn()?;
                    db.set("recent", &dir, true)?
                }
                "recent" => db.set("recent", &dir, true)?,
                "code" => {
                    let code = ["LOCALAPPDATA", "ProgramFiles"]
                        .iter()
                        .filter_map(std::env::var_os)
                        .map(PathBuf::from)
                        .flat_map(|base| {
                            [
                                base.join("Programs/Microsoft VS Code/Code.exe"),
                                base.join("Microsoft VS Code/Code.exe"),
                            ]
                        })
                        .find(|p| p.is_file())
                        .ok_or("VS Code not found")?;
                    Command::new(code).arg(&dir).spawn()?;
                    db.set("recent", &dir, true)?
                }
                "run" => {
                    let expected = (p.script.clone(), p.command.clone());
                    if expected.0.is_empty() {
                        return Err("No script available".into());
                    }
                    let confirmed=rfd::MessageDialog::new().set_title("Run trusted project?").set_level(rfd::MessageLevel::Warning).set_description(format!("{dir}\n\nnpm run {}\n{}\n\nOnly run trusted projects. npm can run pre/post scripts too.",p.script,p.command)).set_buttons(rfd::MessageButtons::OkCancel).show();
                    if confirmed == rfd::MessageDialogResult::Ok {
                        if scanner::script(Path::new(&dir)) != expected {
                            return Err("Project changed. Refresh first.".into());
                        }
                        jobs.run(app.clone(), dir, &p.script)?;
                    }
                }
                _ => return Err("Unknown action".into()),
            }
        }
    }
    w.stars = db.list("stars")?;
    w.recent = db.list("recent")?;
    Ok(Some(w.clone()))
}
#[tauri::command]
async fn action(app: AppHandle, name: String, dir: String) -> Result<Option<Workspace>, String> {
    tauri::async_runtime::spawn_blocking(move || execute(app, name, dir).map_err(|e| e.to_string()))
        .await
        .map_err(|e| e.to_string())?
}
fn initial_size(w: u32, h: u32, scale: f64) -> (u32, u32) {
    let fit = |available: u32, limit: f64| {
        ((available as f64 * 0.9).min(limit * scale))
            .round()
            .max(1.0) as u32
    };
    (fit(w, 1390.0), fit(h, 875.0))
}
#[test]
fn fits_scaled_work_area() {
    assert_eq!(initial_size(1366, 728, 1.), (1229, 655));
    assert_eq!(initial_size(1920, 1040, 1.5), (1728, 936));
    assert_eq!(initial_size(3840, 2080, 2.), (2780, 1750));
    assert_eq!(initial_size(1024, 728, 2.), (922, 655));
}
fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(desk::Monitor::default())
        .manage(jobs::Jobs::default())
        .manage(git_center::Operations::default())
        .manage(shell::Shell::default())
        .setup(|app| {
            desk::tray(app)?;
            let folder = app.path().app_data_dir()?;
            std::fs::create_dir_all(&folder)?;
            let legacy = app.path().config_dir()?.join("devnest/workspace.json");
            let mut args = std::env::args_os().skip(1);
            let db = if args.next().as_deref() == Some(std::ffi::OsStr::new("--workspace")) {
                let root = PathBuf::from(args.next().ok_or("Expected a workspace directory")?);
                if !root.is_dir() || !root.is_absolute() {
                    return Err("Expected an absolute workspace directory".into());
                }
                let temp = Store::open(Path::new(":memory:"), Path::new(""))?;
                temp.set("roots", &root.to_string_lossy(), true)?;
                temp
            } else {
                Store::open(&folder.join("devnest.sqlite3"), &legacy)?
            };
            app.manage(Mutex::new(Backend {
                db,
                workspace: Workspace::default(),
            }));
            if let Some(window) = app.get_webview_window("main") {
                if let Ok(Some(monitor)) = window.current_monitor() {
                    let area = monitor.work_area();
                    let scale = monitor.scale_factor();
                    let (width, height) = initial_size(area.size.width, area.size.height, scale);
                    let _ = window.set_min_size(Some(tauri::LogicalSize::new(
                        680f64.min(width as f64 / scale),
                        440f64.min(height as f64 / scale),
                    )));
                    let _ = window.set_size(tauri::PhysicalSize::new(width, height));
                    let _ = window.set_position(tauri::PhysicalPosition::new(
                        area.position.x + ((area.size.width - width) / 2) as i32,
                        area.position.y + ((area.size.height - height) / 2) as i32,
                    ));
                }
                window.show()?;
            }
            Ok(())
        })
        .on_window_event(|w, e| {
            if matches!(e, tauri::WindowEvent::CloseRequested { .. }) {
                w.state::<shell::Shell>().close();
                w.state::<jobs::Jobs>().stop(None)
            }
        })
        .invoke_handler(tauri::generate_handler![
            action,
            desk::desk,
            integrations::integrate,
            integrations::updates,
            github::github,
            git_center::git_center,
            tools::tool,
            shell::terminal
        ])
        .run(tauri::generate_context!())
        .expect("Failed to start Devroft");
}
#[cfg(test)]
mod tests;
