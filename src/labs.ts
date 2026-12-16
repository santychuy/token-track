import { inflateSync } from "node:zlib"
import { createImage, drawImage, text, type Frame, type Image, type Rect, type StyleInput } from "tui"
import marks from "./marks.json" with { type: "json" }

type Lab = keyof typeof marks
const families: [RegExp, Lab, string][] = [
  [/^claude/, "Anthropic", "AN"],
  [/^(gpt|chatgpt|codex|o[134](?:-|$))/, "OpenAI", "OA"],
  [/^gem(ini|ma)/, "Google", "G"],
  [/^grok/, "xAI", "xA"],
  [/^qwen/, "Alibaba", "AL"],
  [/^glm/, "Z.ai", "ZA"],
  [/^deepseek/, "DeepSeek", "DS"],
  [/^(mistral|mixtral|codestral|devstral)/, "Mistral", "MI"],
  [/^llama/, "Meta", "ME"],
  [/^kimi/, "Moonshot", "MS"],
]
const images = new Map<string, Image>()

export function transparentImage(frame: Frame, rect: Rect, image: Image) {
  const { cells, styles } = frame
  const start = rect.y * cells.columns + rect.x
  const bg = styles.backgrounds[cells.styles[start]]
  drawImage(frame, rect, image)
  // tui 0.5.2 gives Kitty placeholders the terminal default background. Keep their image ID.
  const style = styles.colors(styles.foregrounds[cells.styles[start]], bg)
  for (let i = 0; i < rect.rows; i++) {
    const offset = start + i * cells.columns
    cells.styles.fill(style, offset, offset + rect.columns)
  }
}

export function markPixels(key: Lab) {
  return inflateSync(Buffer.from(marks[key], "base64"))
}

export function mark(frame: Frame, x: number, y: number, name: string, opacity: number) {
  if (!frame.graphics || !Object.hasOwn(marks, name)) return false
  // Reuse the same small set of fade frames across rows from the same lab.
  const step = Math.round(opacity * 8)
  const key = `${name}:${step}`
  if (!images.has(key)) {
    const pixels = markPixels(name as Lab)
    if (step < 8) {
      for (let i = 3; i < pixels.length; i += 4) pixels[i] = Math.round(pixels[i] * step / 8)
    }
    images.set(key, createImage(pixels, 32, 32))
  }
  transparentImage(frame, { x, y, columns: 2, rows: 1 }, images.get(key)!)
  return true
}

export function modelFamily(model: string) {
  // A routing prefix (e.g. openrouter/google/) isn't necessarily the model's lab.
  const family = model.split("/").at(-1)!.toLowerCase()
  return families.find(([pattern]) => pattern.test(family))
}

export function labMark(frame: Frame, x: number, y: number, model: string, style: StyleInput, opacity: number) {
  const match = modelFamily(model)
  if (!match) return
  const [, lab, initials] = match
  if (!mark(frame, x, y, lab, opacity)) text(frame, x, y, initials, style)
}
