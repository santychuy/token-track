import { mkdir, writeFile } from "node:fs/promises"
import { homedir } from "node:os"
import { join } from "node:path"
import { createCanvas, ImageData } from "@napi-rs/canvas"
import { truncate, widthOf } from "tui"
import { accent, fmt, ink, muted, white } from "./charts.ts"
import { percent } from "./harnesses.ts"
import { markPixels, modelFamily } from "./labs.ts"
import type { Report } from "./usage.ts"

const dates = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })
const sans = '"Helvetica Neue", Arial, "DejaVu Sans", sans-serif'
const mono = 'Menlo, Consolas, "DejaVu Sans Mono", monospace'

export function modelCard({ daily, models, total }: Report) {
  const top = models.slice(0, 7)
  const card = createCanvas(1280, 250 + top.length * 68)
  const ctx = card.getContext("2d")
  ctx.fillStyle = ink
  ctx.fillRect(0, 0, card.width, card.height)
  ctx.textBaseline = "middle"
  function label(value: string, x: number, y: number, font: string, color: string, align: "left" | "right" = "left") {
    ctx.font = font
    ctx.fillStyle = color
    ctx.textAlign = align
    ctx.fillText(value, x, y)
  }

  ctx.fillStyle = accent
  for (const [i, h] of [12, 22, 34, 18, 26].entries()) ctx.fillRect(56 + i * 9, 73 - h, 6, h)
  label("Token Track", 112, 57, `bold 30px ${sans}`, white)
  const range = dates.formatRange(new Date(daily[0].date), new Date(daily.at(-1)!.date))
  label(`${daily.length} days   /   ${range}`, 1224, 57, `23px ${sans}`, muted, "right")
  const amount = fmt(total)
  label(amount, 54, 133, `bold 66px ${sans}`, accent)
  const end = ctx.measureText(amount).width + 74
  label("total tokens", end, 142, `29px ${sans}`, white)

  const header = `21px ${sans}`
  label(models.length > 7 ? `Top 7 of ${models.length} models` : `Models · ${models.length}`, 56, 207, header, muted)
  label("0%", 538, 207, header, muted)
  label("50%", 733, 207, header, muted)
  label("100%", 970, 207, header, muted, "right")
  label("Share", 1084, 207, header, muted, "right")
  label("Tokens", 1224, 207, header, muted, "right")
  ctx.fillStyle = "#2d3c51"
  ctx.fillRect(56, 233, 1168, 2)

  const logo = createCanvas(32, 32)
  top.forEach(({ name, total: tokens }, i) => {
    const y = 270 + i * 68
    const family = modelFamily(name)
    if (family) {
      const pixels = new Uint8ClampedArray(markPixels(family[1]))
      logo.getContext("2d").putImageData(new ImageData(pixels, 32, 32), 0, 0)
      ctx.drawImage(logo, 56, y - 16)
    }
    const font = `25px ${mono}`
    const title = widthOf(name) > 26 && name.includes("/") ? `…/${name.split("/").at(-1)}` : name
    label(truncate(title, 26), 108, y, font, white)
    const ratio = tokens / total
    ctx.fillStyle = "#2d3c51"
    ctx.fillRect(538, y - 6, 432, 12)
    ctx.fillStyle = accent
    ctx.fillRect(538, y - 6, 432 * ratio, 12)
    label(percent(ratio).replace(".0%", "%"), 1084, y, font, muted, "right")
    label(fmt(tokens), 1224, y, `bold ${font}`, white, "right")
  })
  return card
}

export async function exportModels(report: Report, save: boolean) {
  const card = modelCard(report)
  if (!save) {
    const { Clipboard } = await import("@napi-rs/clipboard")
    new Clipboard().setImage(card.width, card.height, card.data())
    return "Model image copied"
  }
  const folder = join(homedir(), "Pictures")
  const filename = `token-track-${report.daily.length}d-${Date.now()}.png`
  await mkdir(folder, { recursive: true })
  await writeFile(join(folder, filename), await card.encode("png"), { flag: "wx", mode: 0o600 })
  return `Saved ~/Pictures/${filename}`
}
