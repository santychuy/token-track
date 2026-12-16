import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import { collect } from "../src/collect.ts"
import { summarize } from "../src/usage.ts"

test("local profiles, repeated assistant blocks and Codex mirrors count each response once", async t => {
  const home = await mkdtemp(join(tmpdir(), "token-track-"))
  t.after(() => rm(home, { recursive: true, force: true }))
  const now = new Date(2026, 2, 10, 12)
  async function log(folder: string, rows: object[]) {
    const dir = join(home, folder)
    await mkdir(dir, { recursive: true })
    const lines = rows.map(row => JSON.stringify({ timestamp: now, ...row }))
    await writeFile(join(dir, "session.jsonl"), lines.join("\n"))
  }
  const claude = {
    type: "assistant",
    message: { role: "assistant", model: "alpha", id: "private-id", content: "private-message",
      usage: { input_tokens: 2, cache_creation_input_tokens: 5, cache_read_input_tokens: 11, output_tokens: 7 } },
  }
  await log(".claude/projects/a", [claude, claude])
  await log(".claude-work/projects/b/subagents", [claude, { ...claude, message: { ...claude.message, id: "second" } }])
  await log(".pi/agent/sessions/a", [{ type: "message", message: {
    role: "assistant", model: "alpha", usage: { input: 8, cacheRead: 6, output: 4, reasoning: 2, totalTokens: 18 },
  } }])
  const usage = { input_tokens: 20, cached_input_tokens: 15, output_tokens: 6, reasoning_output_tokens: 3 }
  const turn = { type: "turn_context", payload: { model: "beta" } }
  const count = { type: "event_msg", payload: { type: "token_count", info: {
    last_token_usage: usage, total_token_usage: { total_tokens: 26 },
  } } }
  await log(".codex/sessions/2026", [turn, { type: "token_usage_record", payload: { usage } }, count])
  await log(".codex/archived_sessions", [turn, count, count])
  const { events, skipped } = await collect(home, {})
  const report = summarize(events, 7, now)
  assert.equal(skipped, 0)
  assert.equal(report.total, 120)
  assert.deepEqual(report.models.map(m => [m.name, m.total]), [["alpha", 68], ["beta", 52]])
  assert.deepEqual([report.input, report.cacheRead, report.cacheWrite, report.output], [22, 58, 10, 30])
  assert.doesNotMatch(JSON.stringify(events), /private/)
})

test("long UTF-8 sessions keep complete records across reads and mixed line endings", async t => {
  const home = await mkdtemp(join(tmpdir(), "token-track-"))
  t.after(() => rm(home, { recursive: true, force: true }))
  const dir = join(home, ".pi/agent/sessions")
  await mkdir(dir, { recursive: true })
  const row = JSON.stringify({ type: "message", timestamp: new Date(), message: {
    role: "assistant", model: "模型", usage: { input: 1, output: 2 },
  } })
  // Put the first multibyte character across a read boundary, before the usage field.
  const padding = " ".repeat(512 * 1024 - row.indexOf("模") - 1)
  await writeFile(join(dir, "long.jsonl"), `${padding}${row}\r\n\r\n${row}\r{"usage":\r${row}`)
  const { events, skipped } = await collect(home, {})
  assert.deepEqual(events.map(event => event.model), ["模型", "模型", "模型"])
  assert.equal(skipped, 1)
})

test("local calendar boundaries, missing days and a partial log line", async t => {
  const home = await mkdtemp(join(tmpdir(), "token-track-"))
  t.after(() => rm(home, { recursive: true, force: true }))
  const dir = join(home, ".pi/agent/sessions")
  await mkdir(dir, { recursive: true })
  const rows = [3, 4, 10, 11].map(day => JSON.stringify({
    timestamp: new Date(2026, 2, day, 0, 1), type: "message",
    message: { role: "assistant", model: "model", usage: { input: day, output: 1 } },
  }))
  await writeFile(join(dir, "run.jsonl"), [...rows, '{"message":{"usage":'].join("\n"))
  const { events, skipped } = await collect(home, {})
  assert.equal(skipped, 1)
  const report = summarize(events, 7, new Date(2026, 2, 10, 12))
  assert.deepEqual(report.daily.map(day => day.total), [5, 0, 0, 0, 0, 0, 11])
})

test("OpenCode v2 counts reasoning once and ignores forked copies and user messages", async t => {
  const home = await mkdtemp(join(tmpdir(), "token-track-"))
  t.after(() => rm(home, { recursive: true, force: true }))
  const dir = join(home, "opencode")
  await mkdir(dir)
  const { DatabaseSync } = await import("node:sqlite")
  const db = new DatabaseSync(join(dir, "opencode.db"))
  db.exec("CREATE TABLE session_message (id TEXT, seq INTEGER, time_created INTEGER, type TEXT, data TEXT)")
  const insert = db.prepare("INSERT INTO session_message VALUES (?, 8, ?, ?, ?)")
  const data = JSON.stringify({ model: { id: "gpt-small" },
    tokens: { input: 10, output: 7, reasoning: 3, cache: { read: 5, write: 1 } } })
  const now = new Date(2026, 2, 10, 12)
  insert.run("msg", now.getTime(), "assistant", data)
  insert.run("fork_8", now.getTime(), "assistant", data)
  insert.run("other", now.getTime(), "user", data)
  db.close()
  const { events, skipped } = await collect(home, { XDG_DATA_HOME: home })
  assert.equal(skipped, 0)
  const report = summarize(events, 7, now)
  assert.equal(report.total, 26)
  assert.equal(report.sources[0].name, "OpenCode")
  assert.equal(report.models[0].name, "gpt-small")
  assert.deepEqual(report.models[0].daily, [0, 0, 0, 0, 0, 0, 26])
})
