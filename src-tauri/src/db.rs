use rusqlite::{params, Connection};
use std::path::Path;
pub struct Store(pub Connection);
impl Store {
    pub fn open(path: &Path, legacy: &Path) -> rusqlite::Result<Self> {
        let mut db = Connection::open(path)?;
        db.execute_batch("CREATE TABLE IF NOT EXISTS items(id INTEGER PRIMARY KEY, category TEXT NOT NULL, path TEXT NOT NULL, UNIQUE(category,path))")?;
        let v: i64 = db.query_row("PRAGMA user_version", [], |r| r.get(0))?;
        if v == 0 {
            let tx = db.transaction()?;
            if let Some(data) = std::fs::read(legacy)
                .ok()
                .and_then(|b| serde_json::from_slice::<serde_json::Value>(&b).ok())
            {
                for k in ["roots", "stars", "recent"] {
                    if let Some(arr) = data[k].as_array() {
                        for s in arr.iter().rev().filter_map(|s| s.as_str()) {
                            tx.execute(
                                "INSERT OR IGNORE INTO items(category,path) VALUES (?,?)",
                                params![k, s],
                            )?;
                        }
                    }
                }
            }
            tx.pragma_update(None, "user_version", 1)?;
            tx.commit()?;
        }
        Ok(Self(db))
    }
    pub fn list(&self, k: &str) -> rusqlite::Result<Vec<String>> {
        let mut stmt = self
            .0
            .prepare("SELECT path FROM items WHERE category=? ORDER BY id DESC")?;
        let rows = stmt.query_map([k], |r| r.get(0))?;
        rows.collect()
    }
    pub fn set(&self, k: &str, path: &str, on: bool) -> rusqlite::Result<()> {
        self.0.execute(
            if on {
                "INSERT OR REPLACE INTO items(category,path) VALUES (?,?)"
            } else {
                "DELETE FROM items WHERE category=? AND path=?"
            },
            params![k, path],
        )?;
        Ok(())
    }
}
#[test]
fn persists() {
    let s = Store::open(Path::new(":memory:"), Path::new("")).unwrap();
    for _ in 0..2 {
        s.set("stars", "My Project ★", true).unwrap()
    }
    assert_eq!(s.list("stars").unwrap(), ["My Project ★"]);
    s.set("stars", "My Project ★", false).unwrap();
    assert!(s.list("stars").unwrap().is_empty())
}
