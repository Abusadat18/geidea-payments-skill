# geidea-payments — Agent Skill for the Geidea payment gateway

A community [Agent Skill](https://agentskills.io) that teaches AI coding agents how to integrate **[Geidea](https://docs.geidea.net)** payments (Saudi Arabia, UAE, Egypt) correctly. Without it, agents tend to guess the signature field order, trust the browser's success callback, or mix up regional hosts.

> **Unofficial.** Not made, maintained or endorsed by Geidea. Built from Geidea's public docs (`https://docs.geidea.net/llms.txt`) as of December 2026. Their docs are the source of truth, and the skill tells the agent to defer to them when anything conflicts.

## What it covers

- Region routing (KSA / UAE / Egypt API hosts and checkout scripts)
- HPP Checkout: create session → `GeideaCheckout.startPayment` (popup, drop-in, redirect)
- **Request signatures** for every endpoint (each one uses a different field order), with tested Node and Python helpers that match Geidea's PHP sample
- **Callback/webhook verification**: signature, amount/currency/reference checks, idempotency
- Saved cards (CIT), merchant-initiated payments (MIT), token management
- Refund, void, capture, cancel, fetch order
- Direct API with 3DS (PCI DSS merchants only)
- Test cards, simulated failures, go-live checklist

## Install

It's a plain folder with a `SKILL.md`, so it works in any agent that supports the Agent Skills format.

**Any agent (recommended):** the cross-agent installer puts it in the right place for Claude Code, Codex, Cursor, Copilot, Gemini CLI and others:

```bash
npx skills add Abusadat18/geidea-payments-skill
```

**Manual:** copy the [`geidea-payments/`](geidea-payments) folder into your agent's skills directory:

| Agent | Project | Global |
|---|---|---|
| Claude Code | `.claude/skills/` | `~/.claude/skills/` |
| Codex, Cursor, Gemini CLI, Amp, Cline (shared path) | `.agents/skills/` | see your tool's docs |
| GitHub Copilot | `.github/skills/` | `~/.copilot/skills/` |

**Claude apps (claude.ai / desktop):** upload the zip as a skill in your settings.

**Agents without skill support:** add this to your `AGENTS.md` (or `.cursorrules`, `copilot-instructions.md`, `GEMINI.md`):

```md
For anything involving Geidea payments, first read `skills/geidea-payments/SKILL.md`
and follow it, opening the files in its `references/` folder as it directs.
```

## Use

Just work normally: "add Geidea checkout to this Express app", "write the Geidea webhook handler", "refund order X". The agent loads the skill when Geidea comes up.

Signature helpers can also be used directly:

```bash
export GEIDEA_API_PASSWORD=...        # never pass secrets as CLI args
node scripts/geidea-signature.js session --publicKey <key> --amount 10 --currency SAR --merchantReferenceId <id> --timestamp "2025/01/15 10:30:00"
node scripts/geidea-signature.js callback --publicKey <key> --file callback.json   # VALID / INVALID
```

## Known gaps

- The example signatures printed in Geidea's docs don't reproduce from the inputs shown beside them, so they seem to be illustrative. The helpers follow the documented algorithm and match Geidea's own PHP sample code. For callbacks, confirm the status field and amount format on your first sandbox callback (`references/signatures.md` explains how).
- Not covered in depth: Pay by Link, Apple Pay / Google Pay, Meeza QR, BNPL, subscriptions, plugins, mobile SDKs. For these the skill tells the agent to fetch the relevant doc page instead of guessing.

Issues and PRs welcome, especially from anyone who has verified a flow against a live sandbox.

## License

MIT
