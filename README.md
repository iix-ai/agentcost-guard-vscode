# AgentCost Guard for VS Code & Cursor

**Real-time in-editor secret-leak detection, GPT-6.3 Astra / Claude / Gemini overnight burn simulator, and 1-command USD budget firewall for AI coding agents.**

## Features

- **Live Status Bar Budget Cap**: Always-visible hard daily USD cap indicator (`CostGuard: $25 Cap`).
- **Real-Time Outbound Secret-Leak Diagnostics**: Immediately flags exposed OpenAI (`sk-`), Anthropic (`sk-ant-`), GitHub (`ghp_`), AWS (`AKIA`), Stripe/Creem live keys, PEM private keys, and non-local production database URIs (smartly ignoring `localhost` / `127.0.0.1` / `example.com` test fixtures).
- **Overnight Persistent Mode Burn Simulator**: Interactive webview estimating runaway 24-hour LLM spend across GPT-6.3 Astra, Claude Opus/Sonnet, and Gemini Pro, paired with a copy-ready zero-dependency `agentcost-guard` local proxy command.
- **Open-Core + Pro / Team Plans**: Free local edition forever (MIT). Optional Indie Pro (`$29` one-time) and Team Cloud Gateway (`$49/mo`) keys available at [https://guard.ii-x.com/#pricing](https://guard.ii-x.com/#pricing).

## Quick Start

1. Install **AgentCost Guard** from VS Code Marketplace or Open VSX.
2. Open the Command Palette (`Ctrl+Shift+P` / `Cmd+Shift+P`) and run **`AgentCost Guard: Open Overnight Burn Simulator & Budget Cap`**.
3. Run **`AgentCost Guard: Scan Active File for API Secret Leaks`** at any time (or let real-time diagnostics protect every open file automatically).

## Links

- Hosted Simulator & Pricing: https://guard.ii-x.com
- Core Zero-Dep Python Firewall & MCP Server: https://github.com/iix-ai/agentcost-guard
- Support: support@ii-x.com
