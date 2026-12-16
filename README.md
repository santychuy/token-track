# Token Track

A local terminal dashboard for **Claude Code, Pi, Codex and OpenCode v2**.
See daily token usage, your most-used tools and each model’s share over
7, 30 or 90 days. No account, API keys or telemetry.

## Run it

**With Node.js 24+**, run the packaged CLI from GitHub without a global install:

```sh
npx --allow-remote=root https://github.com/santychuy/token-track/releases/latest/download/token-track.tgz
```

npm 12 requires `--allow-remote=root` for the release URL. On older npm versions
that don't recognize the flag, omit it. npm downloads and caches the CLI;
Token Track itself reads local files and does not contact providers.

**Without Node.js**, download the archive for your OS and CPU from
[Releases](https://github.com/santychuy/token-track/releases/latest).
Choose macOS or Linux (x64 or arm64), or Windows (x64). Extract it and run
`./token-track` or `.\token-track.exe`. Linux builds target glibc.
Compare your archive’s SHA-256 with `SHA256SUMS` before running it.
The binaries are not notarized or publisher-signed.

![Token Track showing a daily chart, harness split and model shares with sample data](https://raw.githubusercontent.com/santychuy/token-track/main/docs/dashboard.png)

## Controls

| Key | Action |
| --- | --- |
| ← / → | Switch between 7, 30 (default) and 90 days |
| `[` / `]` | Inspect a day, starting at the peak |
| ↑ / ↓ | Scroll models |
| `s` / `Shift+S` | Copy a ranking image / save a PNG in `~/Pictures` |
| `r` / `q` | Refresh / quit |

Use a terminal at least 32×12. Terminals with Kitty graphics show logos
and dense charts; others use text and pan across dates. **★** marks the
leading harness. Model bars show a percentage of **all** tokens in the
period, even when you inspect a day. The daily average includes inactive days.

For scripts, append `--days 7 --json` to the command. Non-interactive runs
also print JSON. It includes exact totals, input, output, cache reads and
writes, daily counts, rankings and a skipped-record/file count.

## What counts

| Tool | Local history |
| --- | --- |
| Claude Code | `~/.claude/projects`, `~/.claude-*/projects`, `$CLAUDE_CONFIG_DIR/projects` |
| Pi | `~/.pi/agent/sessions`, `$PI_CODING_AGENT_DIR/sessions` |
| Codex | `sessions` and `archived_sessions` under `~/.codex` and `$CODEX_HOME` |
| OpenCode v2 | `opencode/opencode.db` under `$XDG_DATA_HOME` or `~/.local/share` (read-only) |

**Tokens = uncached input + cache reads + cache writes + output.** Reasoning
is included once. Local calendar days include today. Profiles and subagents
are combined; repeated response IDs within a tool count once. This measures
local activity, **not billing or quota**. Missing logs and cloud-only chats
aren't counted. If the dashboard is empty, check the paths above or try 90 days.

Token Track reads session files locally, discards message content and keeps
no persistent index. Review activity dates and model names before sharing
JSON or images. Clipboard copy runs on the host; use PNG export over SSH.

[Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [MIT](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)
