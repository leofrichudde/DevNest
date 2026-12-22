const assert = require("node:assert/strict");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
global.localStorage = { getItem: () => null };
const source = require("esbuild").buildSync({
  stdin: {
    contents:
      'export {AccountSettings} from "./src/Accounts"; export {useGit} from "./src/account"',
    resolveDir: process.cwd(),
  },
  write: false,
  bundle: true,
  platform: "node",
  format: "cjs",
  external: ["react"],
}).outputFiles[0].text;
const bundle = { exports: {} };
new Function("module", "require", source)(bundle, require);
const components = bundle.exports;
const state = components.useGit.getInitialState();
state.checking = false;
for (const login of ["example-one", "example-two", ""]) {
  state.login = login;
  const markup = renderToStaticMarkup(
    React.createElement(components.AccountSettings),
  );
  assert(!markup.includes("Disconnect DevNest"));
  assert.equal(markup.includes("Disconnect @" + login), !!login);
}
console.log("PASS account labels for two test users and signed-out state");
