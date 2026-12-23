const fs = require("node:fs"),
  crypto = require("node:crypto"),
  assert = require("node:assert/strict");
const file = process.argv[2];
const decode = (s) => Buffer.from(s, "base64");
const lines = (s) => decode(s).toString("utf8").trim().split(/\r?\n/);
const key = decode(
  lines(process.argv[3]||require("../src-tauri/tauri.conf.json").plugins.updater.pubkey)[1],
);
const [, raw, comment, globalSig] = lines(
  fs.readFileSync(file + ".sig", "utf8"),
);
const sig = decode(raw);
assert.equal(sig.subarray(0, 2).toString(), "ED");
assert.deepEqual(sig.subarray(2, 10), key.subarray(2, 10));
const publicKey = crypto.createPublicKey({
  key: Buffer.concat([
    Buffer.from("302a300506032b6570032100", "hex"),
    key.subarray(10),
  ]),
  format: "der",
  type: "spki",
});
const digest = crypto
  .createHash("blake2b512")
  .update(fs.readFileSync(file))
  .digest();
assert(crypto.verify(null, digest, publicKey, sig.subarray(10)));
assert(
  crypto.verify(
    null,
    Buffer.concat([
      sig.subarray(10),
      Buffer.from(comment.replace(/^trusted comment: /, "")),
    ]),
    publicKey,
    decode(globalSig),
  ),
);
console.log("Verified updater signature and trusted comment.");
