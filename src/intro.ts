import { createImage, drawImage, easeInOut, easeOut, lerp, text, updateImage, widthOf, type Frame, type Rect } from "tui"
import { accent, ink, muted } from "./charts.ts"
import { donutImage } from "./harnesses.ts"
import { transparentImage } from "./labs.ts"
import type { Report } from "./usage.ts"

const size = 192
const pixels = Buffer.alloc(size * size * 4)
const image = createImage(pixels, size, size)
const tau = 2 * Math.PI
const background = Buffer.from(ink.slice(1) + "ff", "hex")
let lastRender = -Infinity

// Spread the light over adjacent pixels so a moving point doesn't flicker between cells.
function light(x: number, y: number, color: number, power: number) {
  if (x < 0 || y < 0 || x >= size - 1 || y >= size - 1) return
  const u = x % 1, v = y % 1
  const start = (Math.floor(y) * size + Math.floor(x)) * 4
  for (let i = 0; i < 4; i++) {
    const at = start + ((i & 1) + (i >> 1) * size) * 4
    const weight = power * (i & 1 ? u : 1 - u) * (i >> 1 ? v : 1 - v)
    pixels[at] = Math.min(255, pixels[at] + (color >> 16) * weight)
    pixels[at + 1] = Math.min(255, pixels[at + 1] + ((color >> 8) & 255) * weight)
    pixels[at + 2] = Math.min(255, pixels[at + 2] + (color & 255) * weight)
  }
}

function glint(x: number, y: number, color: number, power: number) {
  for (let v = -10; v <= 10; v++) {
    for (let u = -10; u <= 10; u++) {
      const d = u * u + v * v
      const halo = 0.45 * Math.exp(-d / 28)
      const ray = u && v ? 0 : 1.8 * Math.exp(-d / 15)
      light(x + u, y + v, color, (halo + ray) * power)
    }
  }
  light(x, y, 0xffffff, 3 * power)
}

function orbit(time: number, flatten: number) {
  const t = time / 1000
  const tilt = (0.83 + 0.30 * Math.sin(t * 1.6)) * (1 - flatten)
  const roll = 0.72 * Math.sin(t * 1.1 - 1) * (1 - flatten)
  const ct = Math.cos(tilt), st = Math.sin(tilt), cr = Math.cos(roll), sr = Math.sin(roll)
  const radius = size / 2 * lerp(0.69 + 0.035 * Math.sin(t * 2), 1, flatten)
  const spin = t * 3.2 + 0.6
  const scatter = (1 - easeOut(Math.min(1, t / 0.54))) * (1 - flatten)
  pixels.fill(background)

  function project(x: number, y: number, z: number, color: number, power: number, comet = false) {
    const scale = radius / (1 - z * 0.28 * (1 - flatten))
    const px = size / 2 + (x * cr - y * sr) * scale
    const py = size / 2 + (x * sr + y * cr) * scale
    light(px, py, color, power)
    if (comet) glint(px, py, color, power * (0.7 + 0.4 * z))
  }

  // Twin comets draw tapered ribbons, shedding sparks as they pass the ring.
  for (const side of [1, -1]) {
    const color = side > 0 ? 0xff9a42 : 0x58baff
    for (let i = 0; i < 260; i++) {
      const tail = i / 260
      const a = spin - tail * 3.4
      const spread = i % 3 === 0 ? tail * 0.22 : 0
      const r = side * lerp(1.14 + spread * Math.sin(i * 7.1), 0.79, flatten)
      const height = side * (0.24 * Math.sin(a * 2) + spread * Math.cos(i * 4)) * (1 - flatten)
      const y = -Math.cos(a) * r
      const power = (1 - tail) ** 2 * (1 - flatten)
      project(Math.sin(a) * r, y * ct - height * st, y * st + height * ct, color, power * 1.5, i === 0)
    }
  }

  // Wind a luminous mesh around a torus, rotate it in 3D, then project through a perspective camera.
  for (let i = 0; i < 192; i++) {
    const a = tau * i / 192 + t * 0.55
    const ca = Math.cos(a), sa = Math.sin(a)
    const pulse = Math.cos(a - spin) ** 24
    for (let j = 0; j < 40; j++) {
      const b = tau * j / 40 + a * 3 - t * 2
      const cb = Math.cos(b), sb = Math.sin(b)
      // Fixed offsets let the same particles settle into place without random flicker.
      const tube = 0.21 + scatter * ((i * 31 + j * 17) % 53) / 130
      const r = 0.79 + tube * cb
      const x = sa * r, y = -ca * r * ct - tube * sb * st, z = -ca * r * st + tube * sb * ct
      const facing = sb * ct - ca * cb * st
      const color = j % 10 === 0 ? 0xffedc8 : j < 24 ? 0xff9947 : 0x65bdff
      const power = (0.21 + Math.max(0, facing)) * (1 + z * 0.8) * (1 + pulse * 1.7)
      project(x, y, z, color, power)
    }
  }
}

export const introDuration = 580

function render(time: number, progress: number, report?: Report) {
  const finish = easeInOut(Math.max(0, Math.min(1, (progress - 0.36) / 0.45)))
  if (report && finish === 1) return donutImage(report, 1)
  // Limit the animated image stream to about 30 fps over remote terminals.
  if (time > lastRender && time - lastRender < 30) return image
  lastRender = time
  orbit(time, easeInOut(Math.min(1, progress / 0.66)))
  if (report && finish) {
    const ring = donutImage(report, 1)
    for (let i = 0; i < size * size; i++) {
      const row = Math.floor(Math.floor(i / size) * ring.height / size)
      const src = (row * ring.width + Math.floor(i % size * ring.width / size)) * 4
      const alpha = ring.pixels[src + 3] / 255
      for (let c = 0; c < 3; c++) {
        const color = lerp(background[c], ring.pixels[src + c], alpha)
        pixels[i * 4 + c] = lerp(pixels[i * 4 + c], color, finish)
      }
    }
  }
  updateImage(image)
  return image
}

export function intro(frame: Frame, left: number, top: number, elapsed = 0, report?: Report, target?: Rect) {
  const { columns, rows } = frame.rect
  const aspect = frame.cellSize ? frame.cellSize.height / frame.cellSize.width : 2
  const diameter = Math.min(rows - 5, (columns - 2) / aspect, 22)
  const progress = elapsed / introDuration
  const travel = easeInOut(Math.max(0, (progress - 0.22) / 0.78))
  const lift = easeOut(Math.min(1, frame.time / 460))
  const height = Math.max(1, Math.round(lerp(diameter * (0.65 + 0.35 * lift), target?.rows ?? 1, travel)))
  const width = Math.min(columns, Math.round(height * aspect))
  const cx = lerp(columns / 2, target ? target.x + target.columns / 2 : columns / 2, travel)
  const cy = lerp((rows - 1) / 2, target ? target.y + target.rows / 2 : rows / 2, travel)
  const rect = { x: Math.round(cx - width / 2), y: Math.round(cy - height / 2), columns: width, rows: height }

  const scene = render(frame.time, progress, report)
  if (frame.graphics) transparentImage(frame, rect, scene)
  else drawImage(frame, rect, scene)

  const title = "Token Track"
  const status = "Reading local sessions…"
  const labelY = Math.max(0, Math.floor((rows - diameter) / 2) - 2)
  text(frame, Math.round(lerp((columns - title.length) / 2, left, travel)),
    Math.round(lerp(labelY, top, travel)), title, { bg: ink, fg: accent, bold: true })
  if (!report) text(frame, Math.floor((columns - widthOf(status)) / 2),
    Math.floor((rows + diameter) / 2) + 1, status, { bg: ink, fg: muted })
  frame.animate()
}
