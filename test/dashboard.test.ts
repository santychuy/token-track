import assert from "node:assert/strict"
import test from "node:test"
import { createTestApp } from "tui"
import { chart } from "../src/charts.ts"
import { dashboard, type State } from "../src/dashboard.ts"
import { modelCard } from "../src/snapshot.ts"
import { summarize } from "../src/usage.ts"

test("the splash animates only until the first report, even when it is empty", () => {
  const state: State = { days: 30, offset: 0, loading: true, skipped: 0 }
  const app = createTestApp({ columns: 32, rows: 12, view: frame => dashboard(frame, state) })
  const first = app.screen()
  app.advance(200)
  assert.ok(app.find("Reading local sessions"))
  assert.notDeepEqual(app.screen(), first)
  state.report = summarize([], 30)
  state.loading = false
  app.advance(16)
  assert.ok(app.find("No usage in the last 30 days"))
  state.loading = true
  app.resize(90, 37)
  assert.ok(app.find("No usage in the last 30 days"))
  assert.ok(app.find("Reading logs"))
})

test("the startup ring lands in the live harness chart before the model list opens", () => {
  const state: State = { days: 7, offset: 0, loading: true, skipped: 0 }
  const app = createTestApp({ columns: 90, rows: 37, graphics: true, cellSize: { width: 24, height: 56 },
    view: frame => dashboard(frame, state) })
  app.advance(500)
  state.report = summarize([{ day: "2026-03-07", source: "Pi", model: "gpt-small",
    input: 140, output: 10, cacheRead: 0, cacheWrite: 0 }], 7, new Date(2026, 2, 7))
  state.loading = false
  state.intro = true
  state.started = -1
  app.advance(16)
  assert.ok(!app.find("Reading local sessions"))
  app.advance(540)
  const docked = app.screen()
  const total = app.find("Total tokens")!
  const fading = app.cell(total.x, total.y)
  assert.notEqual(fading.fg, fading.bg)
  assert.ok(app.find("Daily avg") && !app.find("Active days"))
  app.advance(70)
  const harness = app.find("Harnesses")!
  assert.ok(harness && !app.find("Daily tokens"))
  app.advance(100)
  assert.notEqual(app.cell(total.x, total.y).fg, fading.fg)
  assert.ok(app.find("Daily tokens") && !app.find("Models"))
  app.advance(600)
  const ringRow = docked.findIndex((line, y) => y > harness.y && line.trim() !== "")
  assert.equal(docked[ringRow].search(/\S/), harness.x)
  assert.ok(app.screen()[ringRow].slice(harness.x).startsWith(docked[ringRow].trim()))
  assert.ok(app.find("Models") && app.find("gpt-small"))
})

test("dashboard preserves summary and harness rankings after resizing, without technical counters", () => {
  const events = ["Claude Code", "Codex", "Pi", "OpenCode"].map((source, index) => ({
    source, day: "2026-03-10", model: index ? "gpt-small" : "claude-large",
    input: index ? 50 : 700, output: 1, cacheRead: 0, cacheWrite: 0,
  }))
  const report = summarize(events, 30, new Date(2026, 2, 10))
  const state: State = { days: 30, report, loading: false, offset: 0, skipped: 0 }
  const app = createTestApp({ columns: 110, rows: 28, view: frame => dashboard(frame, state) })
  for (const width of [110, 80, 38, 32]) {
    app.resize(width, 24)
    const screen = app.screen().join("\n")
    for (const value of ["Token Track", "Daily tokens", "854", "Daily avg", "1/30", "claude-large", "701", "★", "Claude", "Codex", "Pi", "OpenCode", "q quit"]) {
      assert.ok(app.find(value), `${value} missing at ${width} columns:\n${screen}`)
    }
    assert.doesNotMatch(screen, /Cache|Input|Output|Trend|Harnesses by tokens/)
    assert.ok(app.find("Harnesses"))
  }
})

test("model bars show each share of the full period, even while inspecting one day", () => {
  const report = summarize([822, 90, 88].map((input, i) => ({
    day: `2026-03-0${i + 1}`, source: "Pi", model: `gpt-${i}`,
    input, output: 0, cacheRead: 0, cacheWrite: 0,
  })), 7, new Date(2026, 2, 7))
  const state: State = { days: 7, report, day: 1, offset: 0, loading: false, skipped: 0 }
  const app = createTestApp({ columns: 90, rows: 30, view: frame => dashboard(frame, state) })
  assert.ok(app.find("Mar 2 · 90"))
  for (const [i, share] of [82.2, 9, 8.8].entries()) {
    const row = app.screen().find(s => s.includes(`gpt-${i}`) && s.includes("%"))!
    assert.ok(row.includes(`${share}%`))
    const bar = row.match(/[░▏▎▍▌▋▊▉█]+/)?.[0]
    assert.ok(bar, row)
    const filled = [...bar].reduce((sum, cell) => sum + "░▏▎▍▌▋▊▉█".indexOf(cell), 0)
    assert.equal(filled, Math.round(share / 100 * bar.length * 8))
  }
})

test("the share image includes the seventh model but excludes the eighth", () => {
  const report = summarize(Array.from({ length: 8 }, (_, i) => ({
    day: "2026-03-07", source: "Pi", model: `gpt-${i}`, input: 8 - i,
    output: 0, cacheRead: 0, cacheWrite: 0,
  })), 7, new Date(2026, 2, 7))
  const png = () => modelCard(report).toBuffer("image/png")
  const original = png()
  report.models[7].name = "unlisted"
  assert.ok(original.equals(png()))
  report.models[6].name = "listed"
  assert.ok(!original.equals(png()))
})

test("adjacent days stay distinct while inspecting a 90-day period", () => {
  const report = summarize([261306622, 593679394].map((input, i) => ({
    day: `2026-12-0${i + 2}`, source: "Pi", model: "gpt-small", input, output: 0, cacheRead: 0, cacheWrite: 0,
  })), 90, new Date(2026, 11, 15))
  const state: State = { days: 90, report, day: 76, loading: false, offset: 0, skipped: 0 }
  const app = createTestApp({ columns: 95, rows: 37, view: frame => dashboard(frame, state) })
  assert.ok(app.find("Dec 2 · 261M"))
  const scale = app.find("300M")!
  assert.ok(app.find("600M"))
  // Above the midpoint only Dec 3 is filled; nearer the baseline both days are.
  const plotStart = scale.x + 5
  const background = app.cell(scale.x, scale.y).bg
  const filled = (y: number) => {
    let count = 0
    for (let x = plotStart; x < app.find("Harnesses")!.x - 4; x++) {
      if (app.cell(x, y).bg !== background) count++
    }
    return count
  }
  assert.equal(filled(scale.y - 2), 1)
  assert.equal(filled(scale.y + 2), 2)
  state.day = 77
  app.resize(96, 37)
  assert.ok(app.find("Dec 3 · 594M"))
  assert.ok(app.find("600M"))
})

test("the 90-day image fills the plot even with tall terminal cells", () => {
  const { daily } = summarize([{ day: "2026-12-03", source: "Pi", model: "gpt-small",
    input: 594000000, output: 0, cacheRead: 0, cacheWrite: 0 }], 90, new Date(2026, 11, 15))
  const cellSize = { width: 24, height: 56 }
  const app = createTestApp({ columns: 45, rows: 12, graphics: true, cellSize,
    view: frame => chart(frame, frame.rect, daily, 1) })
  // Kitty fits the image (s,v pixels) into its placement (c,r cells) without stretching.
  const data = app.graphics()
  const [, w, h] = data.match(/s=(\d+),v=(\d+)/)!
  const [, cols, rows] = data.match(/c=(\d+),r=(\d+)/)!
  const targetHeight = Number(w) * Number(rows) * cellSize.height / (Number(cols) * cellSize.width)
  assert.ok(Math.abs(Number(h) - targetHeight) <= 1, `expected ${targetHeight}px, got ${h}px`)
})

test("graphics keep the background of both the model row and the harness panel", () => {
  const report = summarize([{ day: "2026-03-10", source: "Pi", model: "gpt-small",
    input: 12, cacheRead: 0, cacheWrite: 0, output: 3 },
    { day: "2026-03-10", source: "Codex", model: "gpt-large",
      input: 100, cacheRead: 0, cacheWrite: 0, output: 2 }], 7, new Date(2026, 2, 10))
  const state: State = { days: 7, report, loading: false, offset: 0, skipped: 0 }
  const app = createTestApp({ columns: 100, rows: 30, graphics: true, view: frame => dashboard(frame, state) })
  assert.doesNotMatch(app.screen().join("\n"), /\bLab\b|\bOpenAI\b/)
  for (const name of ["gpt-small", "Pi"]) {
    const { x, y } = app.find(name)!
    const color = app.cell(x, y).bg
    for (const left of [x - 3, x - 2]) {
      assert.equal(app.cell(left, y).bg, color, `${name} icon background`)
      assert.notEqual(app.cell(left, y).text.trim(), "")
    }
  }
})
