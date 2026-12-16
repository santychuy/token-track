import { easeOut, inset, paint, split, text, truncate, widthOf, type Frame, type Rect } from "tui"
import { donutRect, harnesses, percent } from "./harnesses.ts"
import { intro, introDuration } from "./intro.ts"
import { accent, chart, fade, fmt, ink, modelBars, muted, white } from "./charts.ts"
import { labMark } from "./labs.ts"
import type { Report } from "./usage.ts"

export const periods = [7, 30, 90]
export interface State {
  days: number
  started?: number
  intro?: boolean
  day?: number
  report?: Report
  offset: number
  loading: boolean
  skipped: number
  notice?: string
}

const subtle = { bg: ink, fg: muted } as const
const heading = { bg: ink, fg: white, bold: true } as const
const highlight = { ...heading, fg: accent } as const

function phase(elapsed: number, start: number, duration: number) {
  return Math.max(0, Math.min(1, (elapsed - start) / duration))
}

function models(frame: Frame, rect: Rect, state: State, report: Report, progress: number) {
  const { x, y, columns, rows } = rect
  const right = x + columns
  const capacity = rows - 1
  state.offset = Math.min(state.offset, Math.max(0, report.models.length - capacity))
  const visible = report.models.slice(state.offset, state.offset + capacity)
  const title = report.models.length > capacity
    ? `Models ${state.offset + 1}–${state.offset + visible.length}/${report.models.length}`
    : `Models · ${report.models.length}`
  const nameX = x + 3
  const valueEnd = right - (columns < 37 ? 7 : 8)
  const nameWidth = Math.min(valueEnd - 6 - nameX, 32, Math.max(18, ...report.models.map(m => widthOf(m.name))))
  const barX = nameX + nameWidth + 2
  const barWidth = valueEnd - 7 - barX
  const opacity = state.intro ? easeOut(phase(progress, 0, 0.4)) : 1
  const header = { bg: ink, fg: fade(muted, opacity) } as const
  text(frame, x, y, title, { ...heading, fg: fade(white, opacity) })
  text(frame, valueEnd - 5, y, "Share", header)
  text(frame, right - 6, y, "Tokens", header)
  const shares = visible.map((row, i) => {
    const top = y + 1 + i
    const fill = easeOut(phase(progress, i / capacity / 3, 2 / 3))
    const alpha = state.intro ? Math.min(1, fill * 1.6) : 1
    if (!alpha) return 0
    const fg = fade(white, alpha)
    labMark(frame, x, top, row.name, { bg: ink, fg: fade(accent, alpha) }, alpha)
    text(frame, nameX, top, truncate(row.name, nameWidth), { bg: ink, fg })
    const ratio = row.total / report.total
    const value = percent(ratio).replace(".0%", "%")
    const amount = fmt(row.total)
    text(frame, valueEnd - widthOf(value), top, value, { bg: ink, fg: fade(muted, alpha) })
    text(frame, right - widthOf(amount), top, amount, { ...heading, fg })
    return ratio * fill
  })
  modelBars(frame, { x: barX, y: y + 1, columns: barWidth, rows: shares.length }, shares, opacity)
}

export function dashboard(frame: Frame, state: State) {
  paint(frame, frame.rect, { bg: ink })
  const page = inset(frame.rect, [0, frame.rect.columns >= 80 ? 2 : 1])
  const { x, columns, rows } = page
  const { report, days, skipped, loading } = state
  if (columns < 30 || rows < 12) {
    text(frame, x, 0, "Token Track · need 32×12", subtle)
    return
  }
  const spacious = rows >= 22 && (columns >= 75 || rows >= 28)
  const top = spacious ? 1 : 0
  if (!report) return intro(frame, x, top)

  const hero = top + (spacious ? 2 : 1)
  const start = hero + (spacious ? 3 : 2)
  const body = { x, y: start, columns, rows: rows - start - (spacious ? 2 : 1) }
  const gap = rows >= 20 ? 1 : 0
  const wide = columns >= 75 && body.rows >= 10
  const tallChart = days > 7 && body.rows >= 18
  let toolRows = 0
  if (!wide) {
    toolRows = body.rows < 14 ? 2 : Math.min(9, Math.floor(body.rows / 3) + 1)
    if (tallChart) toolRows = Math.min(9, Math.max(5, body.rows - 15))
  }
  const ideal = Math.min(13, Math.max(days > 7 ? 10 : 7, Math.floor(rows * 0.34)))
  const height = Math.max(tallChart ? 9 : wide ? 5 : 4, Math.min(ideal, body.rows - toolRows - 3 - gap * (wide ? 1 : 2)))
  const [region, list] = split(body, "rows", [height, -1], gap)
  const [history, tools] = wide
    ? split(region, "columns", [-1, Math.max(39, Math.floor(columns / 3))], 2)
    : [region, { ...list, rows: toolRows }]
  if (state.started === -1) state.started = frame.time
  const elapsed = state.started === undefined ? Infinity : frame.time - state.started
  // Sequence the reveal relative to the ring landing, overlapping the fades.
  const sinceDock = state.intro ? elapsed - introDuration : Infinity
  if (sinceDock < 0) {
    intro(frame, x, top, elapsed, report, donutRect(frame, tools))
    if (sinceDock < -100) return
  } else text(frame, x, top, "Token Track", highlight)
  const reveal = (start: number) => easeOut(phase(sinceDock, start, 200))
  const tabs = reveal(-100)
  periods.forEach((n, i) => {
    const active = n === days
    text(frame, x + columns - 15 + 5 * i, top, active ? `[${n}D]` : ` ${n}D `,
      active ? { bg: fade(accent, tabs), fg: ink, bold: true } : { bg: ink, fg: fade(muted, tabs) })
  })
  const status = loading ? "Reading logs…" : skipped ? `${skipped} skipped` : ""
  const keys = columns >= 77
    ? "←→ period   [ ] inspect   ↑↓ models   s copy   S save PNG   r reload   q quit"
    : columns >= 49 ? "←→ period  [ ] day  ↑↓ models  s/S PNG  r  q quit"
    : "←→ [ ] day ↑↓ s/S PNG r q quit"
  const fits = widthOf(keys + status) + 1 <= columns
  if (state.notice) text(frame, x, rows - 1, truncate(state.notice, columns), highlight)
  else if (sinceDock > 340) {
    const footer = { bg: ink, fg: fade(muted, reveal(340)) } as const
    text(frame, x, rows - 1, status && !fits ? `${status}   q quit` : keys, footer)
    if (fits && status) text(frame, x + columns - widthOf(status), rows - 1, status, footer)
  }
  if (!report.total) {
    text(frame, x, top + 3, `No usage in the last ${days} days`, heading)
    text(frame, x, top + 5, "Claude · Pi · Codex · OpenCode", subtle)
    text(frame, x, top + 6, "Try a longer period or refresh.", subtle)
    return
  }

  const active = report.daily.filter(d => d.total > 0).length
  const stats = [
    [columns >= 44 ? "Total tokens" : "Tokens", fmt(report.total)],
    ["Daily avg", fmt(report.total / days)],
    [columns >= 44 ? "Active days" : "Active", `${active}/${days}`],
  ]
  const leader = report.sources[0]
  if (columns >= 56) stats.push(["Top harness", leader.name])
  if (columns >= 84) stats.push(["Top model", truncate(report.models[0].name, Math.floor(columns / 5))])
  stats.forEach(([key, value], i) => {
    const alpha = reveal(-100 + i * 32)
    if (!alpha) return
    const left = x + Math.floor(i * columns / stats.length)
    text(frame, left, hero, key, { bg: ink, fg: fade(muted, alpha) })
    text(frame, left, hero + 1, value, { ...heading, fg: fade(i ? white : accent, alpha) })
  })

  if (sinceDock < 0) return
  const grow = phase(elapsed, 0, 750)
  const bars = state.intro ? phase(sinceDock, 180, 460) : grow
  if (bars < 1) frame.animate()
  else state.intro = false

  harnesses(frame, tools, report, state.intro ? 1 : grow, reveal(0))
  if (sinceDock >= 70) {
    chart(frame, history, report.daily, state.intro ? phase(sinceDock, 70, 380) : grow, state.day, reveal(70))
  }
  if (!wide) {
    list.y += toolRows + gap
    list.rows -= toolRows + gap
  }
  if (sinceDock >= 180) models(frame, list, state, report, bars)
}
