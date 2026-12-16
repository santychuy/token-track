export interface Usage {
  day: string
  source: string
  model: string
  input: number
  cacheRead: number
  cacheWrite: number
  output: number
}

export function localDay(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${date.getFullYear()}-${month}-${day}`
}

function counts() {
  return { total: 0, input: 0, cacheRead: 0, cacheWrite: 0, output: 0 }
}

type Counts = ReturnType<typeof counts>

function group(groups: Map<string, Counts>, name: string) {
  if (!groups.has(name)) groups.set(name, counts())
  return groups.get(name)!
}

function ranked(groups: Map<string, Counts>) {
  return Array.from(groups, ([name, values]) => ({ name, ...values }))
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name))
}

export function summarize(events: Usage[], days: number, now = new Date()) {
  const totals = counts()
  const models = new Map<string, Counts>()
  const sources = new Map<string, Counts>()
  const daily = new Map<string, number>()
  // Calendar days, not 24-hour intervals, across daylight saving changes.
  for (let i = days - 1; i >= 0; i--) {
    daily.set(localDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)), 0)
  }

  const positions = new Map(Array.from(daily.keys(), (date, i) => [date, i]))
  const history = new Map<string, number[]>()
  for (const event of events) {
    const previous = daily.get(event.day)
    if (previous === undefined) continue
    const total = event.input + event.cacheRead + event.cacheWrite + event.output
    daily.set(event.day, previous + total)
    if (!history.has(event.model)) history.set(event.model, Array(days).fill(0))
    history.get(event.model)![positions.get(event.day)!] += total
    for (const row of [totals, group(models, event.model), group(sources, event.source)]) {
      row.input += event.input
      row.output += event.output
      row.cacheRead += event.cacheRead
      row.cacheWrite += event.cacheWrite
      row.total += total
    }
  }
  return {
    ...totals,
    daily: Array.from(daily, ([date, total]) => ({ date, total })),
    models: ranked(models).map(row => ({ ...row, daily: history.get(row.name)! })),
    sources: ranked(sources),
  }
}

export type Report = ReturnType<typeof summarize>
