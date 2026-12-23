"use strict";

const vscode = require("vscode");
const https = require("https");

const SECRET_RULES = [
  { id: "OPENAI_KEY", label: "OpenAI API Key", regex: /\bsk-(?:proj-)?[A-Za-z0-9_-]{24,}\b/g },
  { id: "ANTHROPIC_KEY", label: "Anthropic API Key", regex: /\bsk-ant-[A-Za-z0-9_-]{24,}\b/g },
  { id: "GITHUB_PAT", label: "GitHub Personal Access Token", regex: /\b(?:ghp|gho|ghu|ghs)_[A-Za-z0-9]{30,}\b/g },
  { id: "AWS_ACCESS_KEY", label: "AWS Access Key ID", regex: /\bAKIA[0-9A-Z]{16}\b/g },
  { id: "STRIPE_CREEM_KEY", label: "Stripe / Creem Live Key", regex: /\b(?:sk_live|rk_live|creem_live)_[A-Za-z0-9]{16,}\b/g },
  { id: "PEM_PRIVATE_KEY", label: "Private Key Block", regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g },
  {
    id: "PROD_DB_URI",
    label: "Non-Local Database URI With Credentials",
    regex: /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis):\/\/[^:\s"']+:[^@\s"']+@(?!localhost\b|127\.0\.0\.1\b|0\.0\.0\.0\b|example\.com\b|db\b)[A-Za-z0-9._-]+/gi
  }
];

const MODEL_RATES = {
  "gpt-6.3-astra": { name: "GPT-6.3 Astra (Persistent Mode)", inPer1M: 8.0, cachedInPer1M: 0.4, outPer1M: 40.0 },
  "claude-opus-4": { name: "Claude Opus", inPer1M: 15.0, cachedInPer1M: 1.5, outPer1M: 75.0 },
  "claude-sonnet-4": { name: "Claude Sonnet", inPer1M: 3.0, cachedInPer1M: 0.3, outPer1M: 15.0 },
  "gemini-2.5-pro": { name: "Gemini Pro", inPer1M: 2.5, cachedInPer1M: 0.25, outPer1M: 15.0 }
};

function scanTextForSecrets(text) {
  const hits = [];
  const lines = text.split(/\r?\n/);
  for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
    const line = lines[lineIdx];
    for (const rule of SECRET_RULES) {
      rule.regex.lastIndex = 0;
      let match;
      while ((match = rule.regex.exec(line)) !== null) {
        hits.push({
          ruleId: rule.id,
          label: rule.label,
          line: lineIdx,
          start: match.index,
          end: match.index + match[0].length
        });
      }
    }
  }
  return hits;
}

function estimateBurn(modelKey, hours, callsPerHour, avgInTokens, avgOutTokens, cacheHitRatio) {
  const rate = MODEL_RATES[modelKey] || MODEL_RATES["gpt-6.3-astra"];
  const totalCalls = hours * callsPerHour;
  const cachedIn = totalCalls * avgInTokens * cacheHitRatio;
  const freshIn = totalCalls * avgInTokens * (1 - cacheHitRatio);
  const out = totalCalls * avgOutTokens;
  const usd = (freshIn / 1e6) * rate.inPer1M + (cachedIn / 1e6) * rate.cachedInPer1M + (out / 1e6) * rate.outPer1M;
  return Number(usd.toFixed(2));
}

function renderSimulatorHtml(budgetCap, isPro) {
  const badge = isPro
    ? '<span style="background:#065f46;color:#6ee7b7;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:700">PRO LICENSE ACTIVE</span>'
    : '<span style="background:#1e293b;color:#cbd5e1;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:700">FREE LOCAL EDITION</span>';
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<style>
  body{font-family:system-ui,-apple-system,sans-serif;background:#0b1120;color:#e2e8f0;padding:20px;line-height:1.5}
  .card{background:#111827;border:1px solid #1e293b;border-radius:12px;padding:18px;margin-bottom:16px}
  label{display:block;font-size:12px;color:#94a3b8;margin-top:10px}
  select,input{width:100%;padding:8px;margin-top:4px;background:#0f172a;color:#f8fafc;border:1px solid #334155;border-radius:6px}
  .big{font-size:32px;font-weight:800;color:#f87171;margin:8px 0}
  .saved{font-size:18px;font-weight:700;color:#34d399}
  .btn{display:inline-block;background:#10b981;color:#052e16;font-weight:700;padding:10px 16px;border-radius:8px;text-decoration:none;border:none;cursor:pointer;margin-top:12px;margin-right:8px}
  .btn-sec{background:#1e293b;color:#f8fafc}
  pre{background:#020617;padding:12px;border-radius:8px;overflow:auto;font-size:12px;color:#a7f3d0}
</style>
</head>
<body>
  <div style="display:flex;justify-content:space-between;align-items:center">
    <h2 style="margin:0">AgentCost Guard — Overnight Burn Simulator</h2>
    ${badge}
  </div>
  <div class="card" style="margin-top:14px">
    <label>Model</label>
    <select id="model">
      <option value="gpt-6.3-astra">GPT-6.3 Astra ($8 in / $40 out per 1M)</option>
      <option value="claude-opus-4">Claude Opus ($15 in / $75 out per 1M)</option>
      <option value="claude-sonnet-4">Claude Sonnet ($3 in / $15 out per 1M)</option>
      <option value="gemini-2.5-pro">Gemini Pro ($2.50 in / $15 out per 1M)</option>
    </select>
    <label>Unattended Run Hours (e.g. 24h Persistent Mode)</label>
    <input id="hours" type="number" value="24" min="1" max="168">
    <label>Agent Calls / Hour</label>
    <input id="calls" type="number" value="60" min="1" max="1000">
    <label>Hard Budget Cap (USD)</label>
    <input id="cap" type="number" value="${budgetCap}" min="1" max="10000">
    <div class="big" id="burnOut">$3,926.02</div>
    <div class="saved" id="savedOut">Saved with AgentCost Guard: $3,901.02</div>
  </div>
  <div class="card">
    <h3 style="margin-top:0">1-Command Zero-Dependency Local Firewall</h3>
    <pre id="cmdBox">pip install "git+https://github.com/iix-ai/agentcost-guard.git"
agentcost-guard --max-usd ${budgetCap} --max-minutes 120 --max-loops 5 --block-secrets --port 4100
export OPENAI_BASE_URL=http://127.0.0.1:4100/v1</pre>
    <a class="btn" href="https://guard.ii-x.com/#pricing">Upgrade Pro ($29 One-Time) / Team ($49/mo)</a>
    <a class="btn btn-sec" href="https://github.com/iix-ai/agentcost-guard">GitHub Repo (MIT)</a>
  </div>
  <script>
    const RATES = ${JSON.stringify(MODEL_RATES)};
    function recalc() {
      const r = RATES[document.getElementById("model").value];
      const h = Number(document.getElementById("hours").value) || 24;
      const cph = Number(document.getElementById("calls").value) || 60;
      const cap = Number(document.getElementById("cap").value) || 25;
      const calls = h * cph;
      const usd = ((calls * 45000 * 0.25) / 1e6) * r.inPer1M + ((calls * 45000 * 0.75) / 1e6) * r.cachedInPer1M + ((calls * 2200) / 1e6) * r.outPer1M;
      const saved = Math.max(0, usd - cap);
      document.getElementById("burnOut").textContent = "Runaway Spend Risk: $" + usd.toFixed(2);
      document.getElementById("savedOut").textContent = "Protected by --max-usd $" + cap + " -> Saves $" + saved.toFixed(2);
      document.getElementById("cmdBox").textContent =
        'pip install "git+https://github.com/iix-ai/agentcost-guard.git"\\n' +
        'agentcost-guard --max-usd ' + cap + ' --max-minutes 120 --max-loops 5 --block-secrets --port 4100\\n' +
        'export OPENAI_BASE_URL=http://127.0.0.1:4100/v1';
    }
    ["model","hours","calls","cap"].forEach(id => document.getElementById(id).addEventListener("input", recalc));
    recalc();
  </script>
</body>
</html>`;
}

function validateCreemKeyFormat(key) {
  return /^(acg_live_[a-f0-9]{32}|[A-Z0-9]{4,8}-[A-Z0-9]{4,8}-[A-Z0-9]{4,8})$/i.test((key || "").trim());
}

function activate(context) {
  const diagCollection = vscode.languages.createDiagnosticCollection("agentcost-guard");
  const statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  statusBar.command = "agentcostGuard.openSimulator";

  function updateStatusBar() {
    const cfg = vscode.workspace.getConfiguration("agentcostGuard");
    const cap = cfg.get("dailyBudgetUsd", 25);
    const key = cfg.get("licenseKey", "");
    const tier = validateCreemKeyFormat(key) ? "Pro" : "Free";
    statusBar.text = `$(shield) CostGuard: $${cap} Cap (${tier})`;
    statusBar.tooltip = "AgentCost Guard — Click to open overnight burn simulator & local budget firewall";
    statusBar.show();
  }

  function lintDocument(doc) {
    if (!doc || doc.uri.scheme !== "file") return;
    const cfg = vscode.workspace.getConfiguration("agentcostGuard");
    if (!cfg.get("enableSecretDiagnostics", true)) {
      diagCollection.delete(doc.uri);
      return;
    }
    const hits = scanTextForSecrets(doc.getText());
    const diags = hits.map((h) => {
      const range = new vscode.Range(h.line, h.start, h.line, h.end);
      const d = new vscode.Diagnostic(
        range,
        `AgentCost Guard: Potential ${h.label} (${h.ruleId}) could leak to upstream LLM APIs.`,
        vscode.DiagnosticSeverity.Warning
      );
      d.source = "AgentCost Guard";
      return d;
    });
    diagCollection.set(doc.uri, diags);
  }

  context.subscriptions.push(
    diagCollection,
    statusBar,
    vscode.workspace.onDidOpenTextDocument(lintDocument),
    vscode.workspace.onDidChangeTextDocument((e) => lintDocument(e.document)),
    vscode.workspace.onDidChangeConfiguration(updateStatusBar),
    vscode.commands.registerCommand("agentcostGuard.openSimulator", () => {
      const cfg = vscode.workspace.getConfiguration("agentcostGuard");
      const cap = cfg.get("dailyBudgetUsd", 25);
      const isPro = validateCreemKeyFormat(cfg.get("licenseKey", ""));
      const panel = vscode.window.createWebviewPanel("agentcostGuardSim", "AgentCost Guard", vscode.ViewColumn.Beside, { enableScripts: true });
      panel.webview.html = renderSimulatorHtml(cap, isPro);
    }),
    vscode.commands.registerCommand("agentcostGuard.scanWorkspace", () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) {
        vscode.window.showInformationMessage("AgentCost Guard: Open any file to scan for outbound API secret leaks.");
        return;
      }
      lintDocument(editor.document);
      const hits = scanTextForSecrets(editor.document.getText());
      if (hits.length === 0) {
        vscode.window.showInformationMessage("AgentCost Guard: Zero exposed API secrets detected in active file.");
      } else {
        vscode.window.showWarningMessage(`AgentCost Guard detected ${hits.length} potential secret leak(s). Check the Problems panel.`);
      }
    }),
    vscode.commands.registerCommand("agentcostGuard.activateLicense", async () => {
      const input = await vscode.window.showInputBox({
        prompt: "Enter your AgentCost Guard Creem Pro / Team License Key (get one at https://guard.ii-x.com/#pricing)",
        placeHolder: "acg_live_... or XXXX-XXXX-XXXX"
      });
      if (!input) return;
      if (!validateCreemKeyFormat(input)) {
        vscode.window.showErrorMessage("Invalid key format. Get an instant key at https://guard.ii-x.com/#pricing");
        return;
      }
      await vscode.workspace.getConfiguration("agentcostGuard").update("licenseKey", input.trim(), vscode.ConfigurationTarget.Global);
      updateStatusBar();
      vscode.window.showInformationMessage("AgentCost Guard Pro license activated.");
    })
  );

  updateStatusBar();
  if (vscode.window.activeTextEditor) {
    lintDocument(vscode.window.activeTextEditor.document);
  }
}

function deactivate() {}

module.exports = { activate, deactivate, scanTextForSecrets, estimateBurn, validateCreemKeyFormat };
