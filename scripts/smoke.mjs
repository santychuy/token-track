import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { DatabaseSync } from "node:sqlite"
import pkg from "../package.json" with { type: "json" }

// Exercise the installed command, including the runtime embedded in each binary.
const executable = resolve(process.argv[2])
const home = mkdtempSync(join(tmpdir(), "token-track-"))
const env = { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, HOME: home, USERPROFILE: home }
const run = (...args) => execFileSync(executable, args, { cwd: home, env, encoding: "utf8" })

try {
  assert.equal(run("--version").trim(), pkg.version)
  const pi = join(home, ".pi/agent/sessions")
  mkdirSync(pi, { recursive: true })
  writeFileSync(join(pi, "session.jsonl"), JSON.stringify({
    timestamp: new Date(), type: "message",
    message: { role: "assistant", model: "test", usage: { input: 8, output: 2 } },
  }))
  const data = join(home, ".local/share/opencode")
  mkdirSync(data, { recursive: true })
  const db = new DatabaseSync(join(data, "opencode.db"))
  db.exec("CREATE TABLE session_message (id TEXT, seq INTEGER, time_created INTEGER, type TEXT, data TEXT)")
  db.prepare("INSERT INTO session_message VALUES ('m', 1, ?, 'assistant', ?)")
    .run(Date.now(), JSON.stringify({ model: { id: "test" }, tokens: { input: 20, output: 5 } }))
  db.close()

  const report = JSON.parse(run("--days", "7", "--json"))
  assert.equal(report.skipped, 0)
  assert.equal(report.total, 35)
  assert.equal(report.daily.length, 7)
} finally {
  rmSync(home, { recursive: true, force: true })
}
