use crate::{github::gh, jobs::Jobs, tools::confirmed};
use serde_json::{json, Value};
use std::{os::windows::process::CommandExt, process::Command, time::Duration};
use tauri::{AppHandle, Manager};
use tauri_plugin_updater::UpdaterExt;
type R<T> = Result<T, String>;
fn valid_repo(s: &str) -> bool {
    s.split('/').count() == 2
        && s.split('/').all(|x| {
            !x.is_empty()
                && x != "."
                && x != ".."
                && x.bytes()
                    .all(|b| b.is_ascii_alphanumeric() || b"._-".contains(&b))
        })
}
fn github(op: &str, repo: &str, login: &str) -> R<Value> {
    if !valid_repo(repo) || login.is_empty() || gh(&["api", "user", "--jq", ".login"])? != login {
        return Err("Refresh your GitHub connection.".into());
    }
    let (tail, filter) = match op {
        "Summary" => (
            "",
            "{stars:.stargazers_count,forks:.forks_count,branch:.default_branch}",
        ),
        "Pull requests" => ("/pulls?per_page=25", "map({title,url:.html_url})"),
        "Issues" => (
            "/issues?per_page=50",
            "map(select(.pull_request==null)|{title,url:.html_url})",
        ),
        "Releases" => (
            "/releases?per_page=15",
            "map({title:.tag_name,url:.html_url})",
        ),
        "Actions" => (
            "/actions/runs?per_page=20",
            ".workflow_runs|map({title:(.name+\" · \"+(.conclusion//.status)),url:.html_url})",
        ),
        "Notifications" => (
            "/notifications?per_page=25",
            "map({title:.subject.title,url:(.repository.html_url+\"/notifications\")})",
        ),
        _ => return Err("Unknown view".into()),
    };
    let output = gh(&["api", &format!("repos/{repo}{tail}"), "--jq", filter])?;
    serde_json::from_str(&output).map_err(|_| "Cannot read the GitHub response.".into())
}
fn docker(op: &str, id: &str) -> R<Value> {
    let mut cmd = Command::new("docker.exe");
    cmd.creation_flags(0x08000000);
    if op == "containers" {
        cmd.args(["ps", "-a", "--format", "{{json .}}"]);
    } else {
        if !(12..=64).contains(&id.len()) || !id.bytes().all(|b| b.is_ascii_hexdigit()) {
            return Err("Invalid container ID".into());
        }
        match op {
            "logs" => {
                cmd.args(["logs", "--tail", "120", id]);
            }
            "start" | "stop" | "restart" => {
                if !confirmed(
                    "Manage Docker container?",
                    &format!("docker {op} {id} on the active Docker context"),
                ) {
                    return Err("Cancelled".into());
                }
                cmd.args([op, id]);
            }
            _ => return Err("Unknown Docker action".into()),
        }
    }
    let out = cmd
        .output()
        .map_err(|_| "Install Docker CLI and restart Devroft.")?;
    if !out.status.success() {
        return Err(
            "Docker command failed. Check your active context, permissions and engine.".into(),
        );
    }
    let text = String::from_utf8_lossy(&out.stdout);
    if op == "containers" {
        return text
            .lines()
            .map(|l| {
                serde_json::from_str::<Value>(l).map_err(|_| "Invalid container data".to_string())
            })
            .collect::<R<Vec<_>>>()
            .map(Value::Array);
    }
    Ok(json!(format!(
        "{text}{}",
        String::from_utf8_lossy(&out.stderr)
    )))
}
#[tauri::command]
pub async fn integrate(op: String, target: String, login: String) -> R<Value> {
    tauri::async_runtime::spawn_blocking(move || match op.as_str() {
        "containers" | "logs" | "start" | "stop" | "restart" => docker(&op, &target),
        "open" => {
            if !target.starts_with("https://github.com/")
                || target.contains(['\\', '"', '\n', '\r'])
            {
                return Err("Invalid link".into());
            }
            Command::new("explorer.exe")
                .arg(target)
                .spawn()
                .map_err(|e| e.to_string())?;
            Ok(Value::Null)
        }
        _ => github(&op, &target, &login),
    })
    .await
    .map_err(|e| e.to_string())?
}
#[tauri::command]
pub async fn updates(app: AppHandle, install: String) -> R<Value> {
    let Some(u) = app
        .updater_builder()
        .timeout(Duration::from_secs(20))
        .build()
        .map_err(|e| e.to_string())?
        .check()
        .await
        .map_err(|_| "No update feed available. Check GitHub Releases or try again later.")?
    else {
        return Ok(Value::Null);
    };
    if !["Devroft", "DevNest"].iter().any(|repo| {
        u.download_url.as_str().starts_with(&format!(
            "https://github.com/leofrichudde/{repo}/releases/download/"
        ))
    }) {
        return Err("Unexpected update source".into());
    }
    if !install.is_empty() {
        if install != u.version
            || !app.state::<Jobs>().ids().is_empty()
            || app.state::<crate::shell::Shell>().busy()
        {
            return Err("End terminals and services, then check again.".into());
        }
        if confirmed(
            "Install signed update?",
            &format!(
                "Save your work first. Devroft will exit and run the Windows installer for {}.",
                u.version
            ),
        ) {
            u.download_and_install(|_, _| {}, || {})
                .await
                .map_err(|e| e.to_string())?
        }
    }
    Ok(json!(u.version))
}
#[test]
fn checks_targets() {
    assert!(valid_repo("owner/repo"));
    assert!(!valid_repo("a/.."));
    assert!(!valid_repo("a/b/issues"));
    assert!(docker("logs", "--invalid").is_err())
}

#[cfg(test)]
#[test]
#[ignore = "Requires the connected GitHub CLI account and a network connection"]
fn read_only_activity() {
    let login = gh(&["api", "user", "--jq", ".login"]).unwrap();
    for page in [
        "Summary",
        "Issues",
        "Pull requests",
        "Actions",
        "Releases",
        "Notifications",
    ] {
        let value = github(page, "leofrichudde/DevNest", &login)
            .unwrap_or_else(|_| panic!("Failed to load {page}"));
        assert!(if page == "Summary" {
            value["stars"].is_number()
        } else {
            value.is_array()
        });
        println!("Loaded {page}");
    }
}
