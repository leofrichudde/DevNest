#[cfg(windows)]
use std::os::windows::process::CommandExt;
use std::{
    collections::HashMap,
    io::Read,
    process::{Command, Stdio},
    sync::{Arc, Mutex},
    thread,
};
use tauri::{AppHandle, Emitter};
#[derive(Clone, Default)]
pub struct Jobs(Arc<Mutex<HashMap<String, u32>>>);
#[derive(Clone, serde::Serialize)]
struct Output {
    dir: String,
    text: String,
    running: bool,
}
fn pipe(
    mut stream: impl Read + Send + 'static,
    app: AppHandle,
    dir: String,
) -> thread::JoinHandle<()> {
    thread::spawn(move || {
        let mut buf = [0; 4096];
        while let Ok(n) = stream.read(&mut buf) {
            if n == 0 {
                break;
            }
            let _ = app.emit(
                "output",
                Output {
                    dir: dir.clone(),
                    text: String::from_utf8_lossy(&buf[..n]).into(),
                    running: true,
                },
            );
        }
    })
}
impl Jobs {
    pub fn run(&self, app: AppHandle, dir: String, script: &str) -> Result<(), String> {
        if !matches!(script, "dev" | "start") {
            return Err("Unknown script".into());
        }
        #[cfg(windows)]
        let cmd = {
            let path = std::env::var_os("PATH").unwrap_or_default();
            let (node, cli) = std::env::split_paths(&path)
                .filter(|p| p.is_absolute())
                .map(|p| {
                    (
                        p.join("node.exe"),
                        p.join("node_modules/npm/bin/npm-cli.js"),
                    )
                })
                .find(|(node, cli)| node.is_file() && cli.is_file())
                .ok_or("Install Node.js with npm and restart DevNest.")?;
            let mut c = Command::new(node);
            c.creation_flags(0x08000000).arg(cli).args(["run", script]);
            c
        };
        #[cfg(not(windows))]
        let mut cmd = Command::new("npm");
        #[cfg(not(windows))]
        cmd.args(["run", script]);
        self.launch(app, dir, cmd, format!("npm run {script}"))
    }
    pub fn active(&self, dir: &str) -> bool {
        self.0.lock().unwrap().contains_key(dir)
    }
    pub fn custom(&self, app: AppHandle, dir: String, line: &str) -> Result<(), String> {
        let mut cmd = Command::new(
            std::path::PathBuf::from(std::env::var_os("SystemRoot").unwrap())
                .join("System32/WindowsPowerShell/v1.0/powershell.exe"),
        );
        cmd.creation_flags(0x08000000).args([
            "-NoLogo",
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            line,
        ]);
        self.launch(app, dir, cmd, line.to_string())
    }
    fn launch(
        &self,
        app: AppHandle,
        dir: String,
        mut cmd: Command,
        label: String,
    ) -> Result<(), String> {
        let mut map = self.0.lock().unwrap();
        if map.contains_key(&dir) {
            return Err("Already running".into());
        }
        let mut child = cmd
            .current_dir(&dir)
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()
            .map_err(|e| e.to_string())?;
        map.insert(dir.clone(), child.id());
        let _ = app.emit(
            "output",
            Output {
                dir: dir.clone(),
                text: format!("> {label}\n"),
                running: true,
            },
        );
        let a = pipe(child.stdout.take().unwrap(), app.clone(), dir.clone());
        let b = pipe(child.stderr.take().unwrap(), app.clone(), dir.clone());
        let jobs = self.clone();
        thread::spawn(move || {
            let status = child.wait();
            let _ = a.join();
            let _ = b.join();
            jobs.0.lock().unwrap().remove(&dir);
            let _ = app.emit(
                "output",
                Output {
                    dir,
                    text: match status {
                        Ok(s) => format!("\nProcess exited with code {}\n", s.code().unwrap_or(-1)),
                        Err(e) => format!("\nProcess error: {e}\n"),
                    },
                    running: false,
                },
            );
        });
        Ok(())
    }
    pub fn stop(&self, dir: Option<&str>) {
        for (key, pid) in self.0.lock().unwrap().iter() {
            if dir.is_some() && dir != Some(key) {
                continue;
            }
            #[cfg(windows)]
            let _ = Command::new(
                std::path::PathBuf::from(std::env::var_os("SystemRoot").unwrap())
                    .join("System32/taskkill.exe"),
            )
            .creation_flags(0x08000000)
            .args(["/pid", &pid.to_string(), "/t", "/f"])
            .status();
            #[cfg(not(windows))]
            let _ = Command::new("kill").arg(pid.to_string()).status();
        }
    }
}
