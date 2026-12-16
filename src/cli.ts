#!/usr/bin/env node
import { parseArgs } from "node:util"
import pkg from "../package.json" with { type: "json" }
import { matchesShortcut, runApp } from "tui"
import { peakIndex } from "./charts.ts"
import { collect } from "./collect.ts"
import { dashboard, periods, type State } from "./dashboard.ts"
import { summarize, type Usage } from "./usage.ts"

const help = `Usage: token-track [--days 7|30|90] [--json] [--version]

Show local Claude Code, Pi, Codex and OpenCode v2 token usage (default: 30 days).
[ / ] inspect the previous or next day
←/→ change period   ↑/↓ scroll models   r refresh   q quit
s copy top 7 models as an image   Shift+S save PNG to ~/Pictures
--json  Write aggregate totals without opening the dashboard.`

function options() {
  try {
    return parseArgs({ options: {
      days: { type: "string", default: "30" },
      json: { type: "boolean" },
      help: { type: "boolean", short: "h" },
      version: { type: "boolean", short: "v" },
    } }).values
  } catch {
    console.error(help)
    process.exit(2)
  }
}

const args = options()
if (args.help || args.version) {
  console.log(args.help ? help : pkg.version)
  process.exit(0)
}
const days = Number(args.days)
if (!periods.includes(days)) {
  console.error(help)
  process.exit(2)
}

if (args.json || !process.stdin.isTTY || !process.stderr.isTTY || !process.stdout.isTTY) {
  const { events, skipped } = await collect()
  console.log(JSON.stringify({ ...summarize(events, days), skipped }))
} else {
  let events: Usage[] = []
  const state: State = { days, offset: 0, loading: false, skipped: 0 }

  let exporting: Promise<void> | undefined
  let clearNotice: NodeJS.Timeout | undefined

  async function snapshot(save: boolean) {
    const { report } = state
    clearTimeout(clearNotice)
    state.notice = "Rendering model image…"
    try {
      if (!report?.total) {
        state.notice = "No model usage to export"
        return
      }
      const { exportModels } = await import("./snapshot.ts")
      state.notice = await exportModels(report, save)
    } catch {
      state.notice = save ? "Could not save to ~/Pictures" : "Copy failed · Shift+S to save"
    } finally {
      app.redraw()
      clearNotice = setTimeout(() => {
        state.notice = undefined
        app.redraw()
      }, 4500)
    }
  }

  async function refresh() {
    if (state.loading) return
    state.loading = true
    app.redraw()
    const data = await collect()
    events = data.events
    state.skipped = data.skipped
    const report = summarize(events, state.days)
    state.intro = !state.report && report.total > 0
    state.report = report
    state.day = undefined
    state.loading = false
    state.started = state.intro ? -1 : undefined
    app.redraw()
  }

  const app = runApp({
    output: process.stderr,
    view: frame => dashboard(frame, state),
    keys(key) {
      if (state.intro) {
        state.intro = false
        state.started = undefined
      }
      if (matchesShortcut(key, "q")) app.exit()
      else if (matchesShortcut(key, "r")) void refresh()
      else if (key.name === "char" && key.base === "s" && !key.ctrl && !key.alt && key.alone && key.event === "press") {
        exporting ??= snapshot(key.shift || key.text === "S").finally(() => { exporting = undefined })
      } else if (key.name === "left" || key.name === "right") {
        const index = periods.indexOf(state.days) + (key.name === "right" ? 1 : -1)
        state.days = periods.at(index % periods.length)!
        state.offset = 0
        state.started = -1
        state.day = undefined
        if (state.report) state.report = summarize(events, state.days)
      } else if (state.report && (matchesShortcut(key, "[") || matchesShortcut(key, "]"))) {
        const daily = state.report.daily
        const index = state.day ?? peakIndex(daily)
        state.day = (index + (key.text === "]" ? 1 : -1) + daily.length) % daily.length
      } else if (key.name === "up" || key.name === "down") {
        state.offset = Math.max(0, state.offset + (key.name === "down" ? 1 : -1))
      } else return false
      return true
    },
  })
  void refresh()
  const code = await app.done()
  await exporting
  process.exit(code)
}
