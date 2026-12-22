use serde::Serialize;
use serde_json::Value;
#[cfg(windows)]
use std::os::windows::process::CommandExt;
use std::{collections::HashSet, fs, path::Path, process::Command, time::UNIX_EPOCH};
use walkdir::WalkDir;

#[derive(Default, Serialize, Clone, Debug)]
pub struct Project {
    pub dir: String,
    pub name: String,
    pub tech: String,
    pub sub: String,
    pub script: String,
    pub command: String,
    pub invalid: bool,
    pub size: u64,
    pub deps: u64,
    pub build: u64,
    pub partial: bool,
    pub branch: String,
    pub remote: bool,
    pub hash: String,
    pub ahead: u32,
    pub behind: u32,
    pub changes: usize,
    pub dates: Vec<u64>,
    pub error: String,
    pub mtime: u64,
}
pub fn git(dir: &Path, args: &[&str]) -> Option<String> {
    let mut cmd = Command::new("git");
    #[cfg(windows)]
    cmd.creation_flags(0x08000000);
    let out = cmd
        .current_dir(dir)
        .args(["--no-optional-locks", "-c", "core.fsmonitor=false"])
        .args(args)
        .output()
        .ok()?;
    out.status
        .success()
        .then(|| String::from_utf8_lossy(&out.stdout).trim_end().to_owned())
}
fn git_info(p: &mut Project, dir: &Path) {
    let Some(status) = git(
        dir,
        &[
            "status",
            "--porcelain=v2",
            "--branch",
            "--ignore-submodules=all",
        ],
    ) else {
        p.error = "Git unavailable".into();
        return;
    };
    for line in status.lines() {
        if let Some(s) = line.strip_prefix("# branch.head ") {
            p.branch = s.into()
        } else if let Some(s) = line.strip_prefix("# branch.oid ") {
            if s != "(initial)" {
                p.hash = s.chars().take(7).collect()
            }
        } else if let Some(s) = line.strip_prefix("# branch.ab ") {
            p.remote = true;
            if let Some((a, b)) = s.split_once(' ') {
                p.ahead = a.parse().unwrap_or(0);
                p.behind = b.trim_start_matches('-').parse().unwrap_or(0)
            }
        } else if !line.starts_with('#') {
            p.changes += 1
        }
    }
    p.dates = git(dir, &["log", "--since=1 year ago", "--format=%ct"])
        .unwrap_or_default()
        .lines()
        .filter_map(|s| s.parse().ok())
        .collect()
}
const MARKERS: [(&str, &str); 11] = [
    ("package.json", "Node.js"),
    ("pyproject.toml", "Python"),
    ("requirements.txt", "Python"),
    ("Cargo.toml", "Rust"),
    ("go.mod", "Go"),
    ("composer.json", "PHP"),
    ("pom.xml", "Java"),
    ("pubspec.yaml", "Dart"),
    ("CMakeLists.txt", "C++"),
    ("Dockerfile", "Docker"),
    (".git", "Git"),
];
pub fn script(dir: &Path) -> (String, String) {
    let json = fs::read(dir.join("package.json")).unwrap_or_default();
    let pkg = serde_json::from_slice::<Value>(&json).unwrap_or_default();
    for s in ["dev", "start"] {
        if let Some(c) = pkg["scripts"][s].as_str().filter(|s| !s.trim().is_empty()) {
            return (s.into(), c.into());
        }
    }
    Default::default()
}
fn inspect(dir: &Path) -> Option<Project> {
    let files: HashSet<_> = fs::read_dir(dir)
        .ok()?
        .flatten()
        .map(|f| f.file_name().to_string_lossy().to_string())
        .collect();
    let tech = MARKERS
        .iter()
        .find(|(k, _)| files.contains(*k))
        .map(|(_, t)| *t)
        .or_else(|| {
            files
                .iter()
                .any(|f| f.ends_with(".csproj"))
                .then_some(".NET")
        })?;
    let mut p = Project {
        dir: dir.to_string_lossy().into(),
        name: dir.file_name()?.to_string_lossy().into(),
        tech: tech.into(),
        mtime: dir
            .metadata()
            .ok()?
            .modified()
            .ok()?
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_secs(),
        ..Default::default()
    };
    if tech == "Node.js" {
        let pkg = serde_json::from_slice::<Value>(
            &fs::read(dir.join("package.json")).unwrap_or_default(),
        )
        .unwrap_or_default();
        p.invalid = !pkg.is_object();
        let has =
            |s: &str| !pkg["dependencies"][s].is_null() || !pkg["devDependencies"][s].is_null();
        p.tech = if has("next") {
            "Next.js"
        } else if has("react") {
            "React"
        } else if has("vue") {
            "Vue"
        } else {
            tech
        }
        .into();
        p.sub = if has("tailwindcss") {
            "Tailwind"
        } else if has("typescript") || files.contains("tsconfig.json") {
            "TypeScript"
        } else {
            "JavaScript"
        }
        .into();
        (p.script, p.command) = script(dir)
    } else if tech == "Python"
        && ["requirements.txt", "pyproject.toml"].iter().any(|f| {
            fs::read_to_string(dir.join(f))
                .unwrap_or_default()
                .to_lowercase()
                .contains("fastapi")
        })
    {
        p.sub = "FastAPI".into()
    } else if tech == "Rust" && files.contains("tauri.conf.json") {
        p.sub = "Tauri".into()
    }
    if files.contains(".git") {
        git_info(&mut p, dir)
    }
    for entry in WalkDir::new(dir).follow_root_links(false) {
        let Ok(e) = entry else {
            p.partial = true;
            continue;
        };
        if !e.file_type().is_file() {
            continue;
        }
        let Ok(m) = e.metadata() else {
            p.partial = true;
            continue;
        };
        let n = m.len();
        p.size += n;
        for f in e.path().strip_prefix(dir).ok()?.iter() {
            match f.to_str().unwrap_or_default() {
                "node_modules" | "venv" | ".venv" | "vendor" => {
                    p.deps += n;
                    break;
                }
                "target" | "build" | "dist" | ".next" => {
                    p.build += n;
                    break;
                }
                _ => {}
            }
        }
    }
    Some(p)
}
pub fn scan(roots: &[String]) -> Vec<Project> {
    let mut seen = HashSet::new();
    let mut result = vec![];
    for root in roots {
        let mut it = WalkDir::new(root)
            .max_depth(6)
            .follow_root_links(false)
            .into_iter();
        while let Some(entry) = it.next() {
            let Ok(e) = entry else { continue };
            if !e.file_type().is_dir() {
                continue;
            }
            if !seen.insert(e.path().to_path_buf())
                || matches!(
                    e.file_name().to_str().unwrap_or_default(),
                    "node_modules"
                        | ".git"
                        | "target"
                        | "dist"
                        | "build"
                        | ".next"
                        | ".venv"
                        | "venv"
                        | "__pycache__"
                        | ".cache"
                        | "vendor"
                )
            {
                it.skip_current_dir();
                continue;
            }
            if let Some(p) = inspect(e.path()) {
                result.push(p);
                it.skip_current_dir()
            }
        }
    }
    result.sort_by_key(|p| std::cmp::Reverse(p.mtime));
    result
}
