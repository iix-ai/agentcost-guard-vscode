"use strict";
const fs = require("fs");
const path = require("path");
const Module = require("module");

// Mock vscode module for deterministic unit tests outside VS Code host
const origLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "vscode") return {};
  return origLoad.apply(this, arguments);
};

const ext = require("./extension.js");
const CJK_RE = /[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/;

function assert(cond, msg) {
  if (!cond) throw new Error("FAIL: " + msg);
}

// 1. Zero CJK across all files
for (const fname of ["package.json", "extension.js", "README.md"]) {
  const txt = fs.readFileSync(path.join(__dirname, fname), "utf8");
  assert(!CJK_RE.test(txt), "CJK found in " + fname);
}

// 2. Secret detection + zero false positive on localhost DB URI
const sample = [
  "OPENAI_KEY=sk-proj-1234567890abcdefghijklmnop",
  "LOCAL_DB=postgres://dev:pass@localhost:5432/testdb",
  "PROD_DB=postgres://admin:supersecret@prod-db.acme.internal:5432/app",
  "AWS=AKIAIOSFODNN7EXAMPLE"
].join("\n");
const hits = ext.scanTextForSecrets(sample);
assert(hits.length === 3, "Expected 3 secret hits (ignoring localhost), got " + hits.length);
assert(hits.some((h) => h.ruleId === "OPENAI_KEY"), "Missing OPENAI_KEY");
assert(hits.some((h) => h.ruleId === "PROD_DB_URI"), "Missing PROD_DB_URI");
assert(hits.some((h) => h.ruleId === "AWS_ACCESS_KEY"), "Missing AWS_ACCESS_KEY");

// 3. Burn estimator & license key check
const burn = ext.estimateBurn("gpt-6.3-astra", 24, 60, 45000, 2200, 0.75);
assert(burn > 200, "Unexpected burn estimate: " + burn);
assert(ext.validateCreemKeyFormat("acg_live_0123456789abcdef0123456789abcdef"), "Valid Creem live key rejected");
assert(!ext.validateCreemKeyFormat("invalid-key"), "Invalid key accepted");

console.log("AGENTCOST_VSCODE_VERIFY: 8/8 PASS (burn_24h=$" + burn + ")");
