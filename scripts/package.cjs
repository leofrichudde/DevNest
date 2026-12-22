const { spawnSync } = require("node:child_process");
const { homedir } = require("node:os");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const flags = [
  process.env.CARGO_ENCODED_RUSTFLAGS,
  "--remap-path-prefix=" + homedir() + "=/user",
  "--remap-path-prefix=" + root + "=/devnest",
]
  .filter(Boolean)
  .join("\x1f");
const cli = path.resolve(root, "node_modules/@tauri-apps/cli/tauri.js");
const result = spawnSync(
  process.execPath,
  [cli, "build", "--bundles", "nsis"],
  {
    stdio: "inherit",
    cwd: root,
    env: { ...process.env, CARGO_ENCODED_RUSTFLAGS: flags },
  },
);
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
