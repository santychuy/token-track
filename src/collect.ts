import { open, readdir, stat } from "node:fs/promises"
import { homedir } from "node:os"
import { join } from "node:path"
import { localDay, type Usage } from "./usage.ts"

type Source = "Claude Code" | "Pi" | "Codex"

// One decoder per file: Codex records the model separately from token counts.
function decoder(source: Source, path: string) {
  let session = path
  let model = "Unknown"
  let hasUsageRecords = false
  let lastTotal = 0

  return (line: string) => {
    if (source !== "Codex" && !line.includes('"usage"')) return
    const row = JSON.parse(line)
    const msg = row?.message
    let id: unknown
    let input, output, cacheRead, cacheWrite
    if (source === "Codex") {
      const p = row?.payload
      if (row?.type === "session_meta") session = p?.id ?? path
      if (row?.type === "turn_context") model = p?.model ?? "Unknown"
      let usage
      if (row?.type === "token_usage_record") {
        // Recent Codex also emits a token_count mirror of this response.
        hasUsageRecords = true
        usage = p?.usage
        id = p?.response_id
      } else if (!hasUsageRecords && row?.type === "event_msg" && p?.type === "token_count") {
        const total = p.info?.total_token_usage?.total_tokens
        if (total != null) {
          if (total === lastTotal) return
          lastTotal = total
          id = `${session}:${total}`
        }
        usage = p.info?.last_token_usage
      }
      if (!usage) return
      cacheRead = usage.cached_input_tokens ?? 0
      cacheWrite = usage.cache_write_input_tokens ?? 0
      // Codex input already includes cached tokens; output includes reasoning.
      input = usage.input_tokens - cacheRead - cacheWrite
      output = usage.output_tokens
    } else {
      const usage = msg?.usage
      if (msg?.role !== "assistant" || !usage || msg.model === "<synthetic>") return
      model = msg.model ?? "Unknown"
      if (source === "Pi") {
        if (row.type !== "message") return
        id = msg.responseId ?? row.id
        input = usage.input
        output = usage.output
        cacheRead = usage.cacheRead ?? 0
        cacheWrite = usage.cacheWrite ?? 0
      } else {
        if (row.type !== "assistant") return
        id = msg.id ?? row.uuid
        input = usage.input_tokens
        output = usage.output_tokens
        cacheRead = usage.cache_read_input_tokens ?? 0
        cacheWrite = usage.cache_creation_input_tokens ?? 0
      }
    }

    const event = normalize(new Date(row.timestamp ?? msg?.timestamp), { source, model, input, output, cacheRead, cacheWrite })
    if (event) return { key: typeof id === "string" && id ? `${source}:${id}` : undefined, event }
  }
}

function normalize(date: Date, usage: Omit<Usage, "day">): Usage | undefined {
  const { model, input, output, cacheRead, cacheWrite } = usage
  if (!Number.isFinite(date.getTime()) || typeof model !== "string" ||
      ![input, output, cacheRead, cacheWrite].every(n => Number.isSafeInteger(n) && n >= 0)) {
    throw new Error("Invalid usage")
  }
  if (input + output + cacheRead + cacheWrite === 0) return
  const name = model.replace(/[\p{Cc}\p{Cf}]/gu, "").trim().slice(0, 160) || "Unknown"
  return { ...usage, model: name, day: localDay(date) }
}

const usageKey = Buffer.from('"usage"')

async function readLog(path: string, source: Source, buffer: Buffer, consume: (line: string) => void) {
  // Most bytes are not token records. Codex also needs context and session lines.
  function line(bytes: Buffer) {
    if (source !== "Codex" && !bytes.includes(usageKey)) return
    const value = bytes.toString()
    if (!value.includes("\r")) consume(value)
    else for (const part of value.split("\r")) consume(part)
  }

  await using file = await open(path, "r")
  let carry = 0
  while (true) {
    const { bytesRead } = await file.read(buffer, carry, buffer.length - carry)
    if (!bytesRead) break
    const chunk = buffer.subarray(0, carry + bytesRead)
    let start = 0
    for (let end = chunk.indexOf(10, carry); end !== -1; end = chunk.indexOf(10, start)) {
      line(chunk.subarray(start, end))
      start = end + 1
    }
    // Carry raw bytes across reads, growing only when one record exceeds the buffer.
    if (start === 0 && chunk.length === buffer.length) buffer = Buffer.allocUnsafe(buffer.length * 2)
    carry = chunk.copy(buffer, 0, start)
  }
  if (carry) line(buffer.subarray(0, carry))
}

export async function collect(home = homedir(), env = process.env) {
  const buffer = Buffer.allocUnsafe(512 * 1024)
  const events: Usage[] = []
  const seen = new Set<string>()
  let skipped = 0

  async function entries(path: string) {
    try {
      return await readdir(path, { withFileTypes: true })
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") skipped++
      return []
    }
  }

  async function scan(source: Source, dir: string) {
    for (const item of await entries(dir)) {
      const path = join(dir, item.name)
      if (item.isDirectory()) {
        await scan(source, path)
      } else if (item.isFile() && item.name.endsWith(".jsonl")) {
        const decode = decoder(source, path)
        try {
          await readLog(path, source, buffer, line => {
            if (!line) return
            try {
              const record = decode(line)
              if (!record || (record.key && seen.has(record.key))) return
              if (record.key) seen.add(record.key)
              events.push(record.event)
            } catch {
              // A running session may still be writing its last line.
              skipped++
            }
          })
        } catch {
          skipped++
        }
      }
    }
  }

  const profiles = new Set([join(home, ".claude")])
  for (const dir of await entries(home)) {
    if (dir.isDirectory() && dir.name.startsWith(".claude-")) profiles.add(join(home, dir.name))
  }
  if (env.CLAUDE_CONFIG_DIR) profiles.add(env.CLAUDE_CONFIG_DIR)
  for (const profile of profiles) await scan("Claude Code", join(profile, "projects"))
  for (const root of new Set([join(home, ".pi/agent"), env.PI_CODING_AGENT_DIR])) {
    if (root) await scan("Pi", join(root, "sessions"))
  }
  for (const root of new Set([join(home, ".codex"), env.CODEX_HOME])) {
    if (root) {
      await scan("Codex", join(root, "sessions"))
      await scan("Codex", join(root, "archived_sessions"))
    }
  }
  const path = join(env.XDG_DATA_HOME || join(home, ".local/share"), "opencode/opencode.db")
  if ((await stat(path).catch(() => undefined))?.isFile()) {
    try {
      const { DatabaseSync } = await import("node:sqlite")
      const db = new DatabaseSync(path, { readOnly: true })
      try {
        // OpenCode v2 forks copy the parent's history with IDs ending in _<seq>.
        const messages = db.prepare(`
          SELECT time_created, json_extract(data, '$.model.id') AS model,
                 json_extract(data, '$.tokens') AS tokens
          FROM session_message
          WHERE type IN ('assistant', 'compaction') AND id NOT GLOB ('*_' || seq)
            AND json_valid(data) AND json_type(data, '$.tokens') = 'object'
        `)
        for (const row of messages.iterate()) {
          try {
            const tokens = JSON.parse(String(row.tokens))
            const event = normalize(new Date(Number(row.time_created)), {
              source: "OpenCode", model: String(row.model ?? "Unknown"),
              input: tokens.input, output: tokens.output + (tokens.reasoning ?? 0),
              cacheRead: tokens.cache?.read ?? 0, cacheWrite: tokens.cache?.write ?? 0,
            })
            if (event) events.push(event)
          } catch {
            skipped++
          }
        }
      } finally {
        db.close()
      }
    } catch {
      skipped++
    }
  }
  return { events, skipped }
}
