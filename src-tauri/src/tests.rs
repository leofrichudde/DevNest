use super::*;
#[test]
fn scan_git_and_migrate() {
    let root = std::env::temp_dir().join(format!("devnest-fixture-{}", std::process::id()));
    std::fs::create_dir(&root).unwrap();
    let dir = root.join("My Project ★");
    std::fs::create_dir_all(dir.join("node_modules/lib")).unwrap();
    std::fs::write(dir.join("node_modules/lib/package.json"), "{}").unwrap();
    std::fs::write(
        dir.join("package.json"),
        r#"{"dependencies":{"react":"*","typescript":"*"},"scripts":{"dev":"vite"}}"#,
    )
    .unwrap();
    let git = |args: &[&str]| {
        assert!(Command::new("git")
            .current_dir(&dir)
            .args(args)
            .status()
            .unwrap()
            .success())
    };
    git(&["init", "-b", "main"]);
    git(&["add", "package.json"]);
    git(&[
        "-c",
        "user.name=Test",
        "-c",
        "user.email=test@example.com",
        "-c",
        "commit.gpgsign=false",
        "commit",
        "-m",
        "test",
    ]);
    let projects = scanner::scan(&[root.to_string_lossy().to_string()]);
    assert_eq!(projects.len(), 1);
    let p = &projects[0];
    assert_eq!(p.branch, "main");
    assert_eq!(p.changes, 1);
    assert_eq!(p.tech, "React");
    assert_eq!(p.sub, "TypeScript");
    assert_eq!(p.deps, 2);
    assert_eq!(p.script, "dev");
    assert_eq!(p.dates.len(), 1);
    let legacy = root.join("workspace.json");
    std::fs::write(
        &legacy,
        serde_json::json!({"roots":[root],"stars":[dir]}).to_string(),
    )
    .unwrap();
    let db = root.join("test.db");
    {
        let s = Store::open(&db, &legacy).unwrap();
        assert_eq!(s.list("stars").unwrap(), [p.dir.clone()]);
        s.set("stars", &p.dir, false).unwrap();
    }
    assert!(Store::open(&db, &legacy)
        .unwrap()
        .list("stars")
        .unwrap()
        .is_empty());
    std::fs::remove_dir_all(root).unwrap()
}
