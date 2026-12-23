use portable_pty::{native_pty_system, Child, CommandBuilder, MasterPty, PtySize};
use std::{
    io::{Read, Write},
    sync::Mutex,
};
use tauri::{AppHandle, Emitter};
struct Session {
    master: Box<dyn MasterPty + Send>,
    writer: Box<dyn Write + Send>,
    child: Box<dyn Child + Send + Sync>,
}
impl Drop for Session {
    fn drop(&mut self) {
        let _ = self.child.kill();
    }
}
#[derive(Default)]
pub struct Shell(Mutex<std::collections::HashMap<String, Session>>);
impl Shell {
    pub fn busy(&self) -> bool {
        !self.0.lock().unwrap().is_empty()
    }
    pub fn close(&self) {
        self.0.lock().unwrap().clear();
    }
    pub fn end(&self, id: &str) {
        self.0.lock().unwrap().remove(id);
    }
    pub fn start(&self, app: AppHandle, dir: &str, id: String) -> Result<(), String> {
        let mut guard = self.0.lock().unwrap();
        if guard.len() >= 12
            || id.len() > 64
            || !id.bytes().all(|b| b.is_ascii_alphanumeric() || b == 45)
        {
            return Err("Invalid session or too many tabs".into());
        }
        let pair = native_pty_system()
            .openpty(PtySize {
                rows: 24,
                cols: 100,
                pixel_width: 0,
                pixel_height: 0,
            })
            .map_err(|e| e.to_string())?;
        let mut cmd = CommandBuilder::new(
            std::path::PathBuf::from(std::env::var_os("SystemRoot").unwrap())
                .join("System32/WindowsPowerShell/v1.0/powershell.exe"),
        );
        cmd.args(["-NoLogo", "-NoProfile"]);
        cmd.cwd(dir);
        let child = pair.slave.spawn_command(cmd).map_err(|e| e.to_string())?;
        drop(pair.slave);
        let mut reader = pair.master.try_clone_reader().map_err(|e| e.to_string())?;
        let writer = pair.master.take_writer().map_err(|e| e.to_string())?;
        guard.insert(
            id.clone(),
            Session {
                master: pair.master,
                writer,
                child,
            },
        );
        std::thread::spawn(move || {
            let mut buf = [0; 8192];
            while let Ok(n) = reader.read(&mut buf) {
                if n == 0 {
                    break;
                }
                if app.emit(&format!("shell-output-{id}"), &buf[..n]).is_err() {
                    break;
                }
            }
        });
        Ok(())
    }
}
#[tauri::command]
pub fn terminal(
    shell: tauri::State<Shell>,
    id: String,
    input: String,
    cols: u16,
    rows: u16,
) -> Result<(), String> {
    let mut guard = shell.0.lock().unwrap();
    if let Some(s) = guard.get_mut(&id) {
        if cols > 0 && rows > 0 {
            s.master
                .resize(PtySize {
                    rows,
                    cols,
                    pixel_width: 0,
                    pixel_height: 0,
                })
                .map_err(|e| e.to_string())?
        }
        if !input.is_empty() {
            s.writer
                .write_all(input.as_bytes())
                .map_err(|e| e.to_string())?;
            s.writer.flush().map_err(|e| e.to_string())?
        }
    }
    Ok(())
}
