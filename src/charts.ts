import { createCanvas, createImage, drawCanvas, drawMeter, easeOut, inset, paint, text, updateImage, widthOf, type Canvas, type Frame, type Image, type Rect } from "tui"
import { transparentImage } from "./labs.ts"
import type { Report } from "./usage.ts"

export const ink = "#0c111b"
export const panel = "#151f2e"
export const white = "#eff5ff"
export const muted = "#9badc4"
export const accent = "#ffbb75"
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumSignificantDigits: 3 })
export const fmt = (n: number) => compact.format(n)
const months = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ")
function label(day: string) {
  return `${months[Number(day.slice(5, 7)) - 1]} ${Number(day.slice(8))}`
}

type Daily = Report["daily"]
export function peakIndex(daily: Daily) {
  return daily.reduce((best, day, i) => day.total > daily[best].total ? i : best, 0)
}

function blend(from: number, to: number, amount: number) {
  if (amount >= 1) return to
  return [16, 8, 0].reduce((rgb, shift) => {
    const a = (from >> shift) & 255
    const b = (to >> shift) & 255
    return rgb * 256 + Math.round(a + (b - a) * amount)
  }, 0)
}

const background = parseInt(ink.slice(1), 16)
export function fade(color: `#${string}`, opacity: number): `#${string}` {
  if (opacity >= 1) return color
  const rgb = blend(background, parseInt(color.slice(1), 16), opacity)
  return `#${rgb.toString(16).padStart(6, "0")}`
}

function ceiling(value: number) {
  const unit = 10 ** Math.floor(Math.log10(value))
  return Math.ceil(value / unit) * unit
}

const plotImage = createImage(new Uint8Array(), 0, 0)
const barsImage = createImage(new Uint8Array(), 0, 0)

function drawPixels(frame: Frame, rect: Rect, canvas: Canvas, image: Image) {
  const pixels = canvas.pixels()
  const rgba = Buffer.alloc(pixels.length * 4)
  pixels.forEach((rgb, i) => rgba.writeUInt32BE(rgb * 256 + 255, i * 4))
  updateImage(image, rgba, canvas.width, canvas.height)
  transparentImage(frame, rect, image)
}

export function modelBars(frame: Frame, rect: Rect, shares: number[], opacity: number) {
  const { x, y, columns, rows } = rect
  if (columns < 4 || !rows) return
  const ticks = columns >= 36 ? [25, 50, 75] : columns >= 15 ? [50] : []
  if (columns >= 8) {
    const style = { bg: ink, fg: fade(muted, opacity) } as const
    text(frame, x, y - 1, "0%", style)
    for (const tick of ticks) text(frame, x + Math.floor(columns * tick / 100) - 1, y - 1, `${tick}%`, style)
    text(frame, x + columns - 4, y - 1, "100%", style)
  }

  if (!frame.graphics) {
    shares.forEach((share, i) => drawMeter(frame, { x, y: y + i, columns, rows: 1 }, share, {
      style: { bg: ink, fg: fade(accent, opacity) }, track: { bg: ink, fg: fade("#34445a", opacity) },
    }))
    return
  }

  // One image keeps the bars separated vertically while preserving sub-cell widths.
  const aspect = frame.cellSize ? frame.cellSize.height / frame.cellSize.width : 2
  const canvas = createCanvas("blocks")
  canvas.resize(Math.round(columns * 16 / aspect), rows * 8)
  canvas.clear(background)
  const track = blend(background, 0x2d3c51, opacity)
  const fill = blend(background, 0xffbb75, opacity)
  const guide = blend(background, 0x52647b, opacity)
  shares.forEach((share, i) => {
    const top = i * 16 + 6
    for (const tick of ticks) canvas.rect(Math.round(canvas.width * tick / 100), top - 1, 1, 6, guide)
    const width = canvas.width * share
    canvas.rect(0, top, canvas.width, 4, track)
    canvas.rect(0, top, Math.floor(width), 4, fill)
    // Blend the fractional last pixel so tiny shares don't disappear or round up to a whole pixel.
    const fraction = width % 1
    if (fraction) {
      const edge = blend(track, fill, fraction)
      canvas.rect(Math.floor(width), top, 1, 4, edge)
    }
  })
  drawPixels(frame, rect, canvas, barsImage)
}

function timeline(frame: Frame, rect: Rect, daily: Daily, index: number, highest: number, progress: number, opacity: number) {
  const bg = fade(panel, opacity)
  const axis = { bg, fg: fade(muted, opacity) }
  const { x, y, columns, rows } = rect
  const max = ceiling(highest)
  const markerRow = rows >= 8
  const height = rows - (markerRow ? 3 : 2)
  const left = x + 6
  const width = columns - 6
  const plot = { x: left, y: y + 1, columns: width, rows: height }
  // Never merge adjacent dates. Use sub-cell pixels, or pan a text-only viewport.
  const dense = frame.graphics && daily.length > width
  const start = dense ? 0 : Math.max(0, Math.min(index - Math.floor(width / 2), daily.length - width))
  const visible = dense ? daily : daily.slice(start, start + width)
  const canvas = createCanvas("blocks")
  if (dense) {
    // Kitty preserves the image's aspect ratio. A block canvas has two pixels per row.
    const aspect = frame.cellSize ? frame.cellSize.height / frame.cellSize.width : 2
    const pixelsWide = daily.length * 3
    canvas.resize(pixelsWide, Math.round(pixelsWide * height * aspect / width / 2))
  } else canvas.resize(width, height)
  canvas.clear(blend(background, 0x151f2e, opacity))
  const guide = blend(background, 0x455870, opacity)
  const active = blend(background, 0xffbb75, opacity)
  const bar = blend(background, 0xa56d50, opacity)
  const bottom = canvas.height - 1
  const middle = Math.floor(height / 2)
  const ticks = height >= 5 ? [0, middle, height - 1] : [0, height - 1]
  for (const row of ticks) {
    const tick = row === 0 ? max : row === height - 1 ? 0 : max / 2
    const amount = fmt(tick)
    text(frame, left - 1 - widthOf(amount), plot.y + row, amount, axis)
    const line = Math.round(bottom * (1 - tick / max))
    for (let i = 0; i < canvas.width; i += 2) canvas.set(i, line, guide)
  }

  const stride = canvas.width / visible.length
  const column = (i: number) => Math.floor((i + 0.5) * stride)
  const cursor = column(index - start)
  const size = Math.max(1, Math.round(stride * 0.65))
  for (const [i, { total }] of visible.entries()) {
    if (!total || !progress) continue
    const col = column(i)
    const pixels = Math.max(1, Math.round(canvas.height * total / max * easeOut(progress)))
    canvas.rect(col - Math.floor(size / 2), canvas.height - pixels, size, pixels,
      col === cursor ? active : bar)
  }
  if (!daily[index].total) canvas.set(cursor, bottom, active)
  if (dense) drawPixels(frame, plot, canvas, plotImage)
  else drawCanvas(frame, plot, canvas)

  const axisY = y + rows - 1
  const marker = Math.floor(cursor * width / canvas.width)
  for (const i of [0, visible.length - 1, Math.floor(visible.length / 2)]) {
    const date = label(visible[i].date)
    const center = column(i) * width / canvas.width
    const from = Math.max(0, Math.min(width - widthOf(date), Math.floor(center - widthOf(date) / 2)))
    text(frame, left + from, axisY, date, axis)
  }
  if (markerRow) text(frame, left + marker, axisY - 1, "▲", { bg, fg: fade(accent, opacity), bold: true })
}

export function chart(frame: Frame, rect: Rect, daily: Daily, progress: number, day?: number, opacity = 1) {
  const bg = fade(panel, opacity)
  paint(frame, rect, { bg })
  const inner = inset(rect, [0, 1])
  const { x, y, columns } = inner
  const peak = peakIndex(daily)
  const index = day ?? peak
  const focus = daily[index]
  const prefix = day === undefined && columns >= 36 ? "Peak " : ""
  const highlight = `${prefix}${label(focus.date)} · ${fmt(focus.total)}`
  text(frame, x, y, "Daily tokens", { bg, fg: fade(white, opacity), bold: true })
  text(frame, x + columns - widthOf(highlight), y, highlight, { bg, fg: fade(accent, opacity), bold: true })
  timeline(frame, inner, daily, index, daily[peak].total, progress, opacity)
}
