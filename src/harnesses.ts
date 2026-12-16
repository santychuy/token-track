import { createImage, drawImage, easeOut, inset, paint, text, updateImage, widthOf, type Frame, type Rect } from "tui"
import { accent, fade, fmt, ink, muted, panel, white } from "./charts.ts"
import { mark, transparentImage } from "./labs.ts"
import type { Report } from "./usage.ts"

export const percent = (ratio: number) => ratio < 0.001 ? "<0.1%" : `${(ratio * 100).toFixed(1)}%`
const slices = ["#ffbb75", "#77ccff", "#cba4ff", "#62dcc3"] as const
const size = 112
const pixels = Buffer.alloc(size * size * 4)
const ring = createImage(pixels, size, size)
let previous = ""

export function donutImage(report: Report, progress: number) {
  let sum = 0
  const ends = report.sources.map(s => (sum += s.total / report.total))
  const key = `${ends}:${progress}`
  if (previous !== key) {
    const rgb = slices.map(hex => parseInt(hex.slice(1), 16))
    for (let i = 0; i < size * size; i++) {
      const x = i % size - (size - 1) / 2
      const y = Math.floor(i / size) - (size - 1) / 2
      const r = Math.hypot(x, y)
      const alpha = Math.round(255 * Math.max(0, Math.min(1, size / 2 - r, r - size * 0.29)))
      if (!alpha) continue
      const angle = (Math.atan2(x, -y) / (2 * Math.PI) + 1) % 1
      const color = angle < progress ? rgb[ends.findIndex(end => angle < end)] : 0x293a50
      pixels.writeUInt32BE(color * 256 + alpha, i * 4)
    }
    updateImage(ring)
    previous = key
  }
  return ring
}

const legendGap = 2

export function donutRect(frame: Frame, rect: Rect) {
  const { x, y, columns, rows } = inset(rect, [0, 1])
  if (rows < 5) return
  const aspect = frame.cellSize ? frame.cellSize.height / frame.cellSize.width : 2
  // Leave a blank row above and below the ring, and 20 columns for the legend.
  const diameter = Math.min(rows - 3, Math.floor((columns - 20 - legendGap) / aspect))
  if (diameter < 1) return
  return { x, y: y + 1 + Math.floor((rows - 1 - diameter) / 2), columns: Math.round(diameter * aspect), rows: diameter }
}

function compact(frame: Frame, rect: Rect, report: Report, opacity: number) {
  const cols = Math.ceil(report.sources.length / 2)
  const width = Math.floor(rect.columns / cols)
  report.sources.forEach(({ name, total }, i) => {
    const x = rect.x + (i % cols) * width
    const y = rect.y + Math.floor(i / cols)
    const label = name === "Claude Code" && width < 21 ? "Claude" : name
    const amount = fmt(total)
    const icon = width >= widthOf(label + amount) + 5 && mark(frame, x, y, name, opacity)
    text(frame, x + (icon ? 3 : 0), y, `${i ? "" : "★"}${label} ${amount}`, { bg: ink, fg: fade(i ? muted : accent, opacity) })
  })
}

export function harnesses(frame: Frame, rect: Rect, report: Report, progress: number, opacity: number) {
  if (rect.rows === 2) return compact(frame, rect, report, opacity)
  const bg = fade(panel, opacity)
  paint(frame, rect, { bg })
  const { x, y, columns, rows } = inset(rect, [0, 1])
  text(frame, x, y, "Harnesses", { bg, fg: fade(white, opacity), bold: true })
  let left = x
  const slot = donutRect(frame, rect)
  if (slot) {
    const image = donutImage(report, easeOut(progress))
    if (frame.graphics) transparentImage(frame, slot, image)
    else drawImage(frame, slot, image)
    left += slot.columns + legendGap
  }
  const gap = Math.min(3, Math.floor((rows - 1) / report.sources.length))
  const padding = Math.min(3, Math.floor((rows - 1 - gap * report.sources.length) / 2))
  report.sources.forEach(({ name, total }, i) => {
    const top = y + 1 + padding + i * gap
    const ratio = total / report.total
    const accent = slices[i]
    const label = name === "Claude Code" && x + columns - left < 23 ? "Claude" : name
    const style = { bg, fg: fade(accent, opacity) }
    text(frame, left, top, !i ? "★" : "●", style)
    const icon = mark(frame, left + 2, top, name, opacity)
    text(frame, left + (icon ? 5 : 2), top, label, style)
    const amount = fmt(total)
    const value = gap >= 2 ? percent(ratio) : amount
    text(frame, x + columns - widthOf(value), top, value, { bg, fg: fade(white, opacity) })
    if (gap >= 2) {
      text(frame, left + (icon ? 5 : 2), top + 1, `${amount} tokens`, { bg, fg: fade(muted, opacity) })
    }
  })
}
