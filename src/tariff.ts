// DeepSeek off-peak pricing windows.
//
// Source: https://api-docs.deepseek.com/quick_start/pricing
// Peak hours are 01:00-04:00 and 06:00-10:00 UTC, Monday through Friday,
// excluding Chinese public holidays. Everything else is off-peak, including
// full weekends and holidays. Off-peak rates are half of the peak rates.

export interface PeakWindow {
  /** Start minute of the UTC day, inclusive. */
  readonly start: number
  /** End minute of the UTC day, exclusive. */
  readonly end: number
}

export interface Transition {
  readonly at: Date
  /** Whether the tariff becomes peak at `at`. */
  readonly peak: boolean
}

export interface TariffStatus {
  readonly peak: boolean
  readonly next: Transition
}

export interface DayKind {
  readonly weekend: boolean
  readonly holiday: boolean
}

export const PEAK_WINDOWS: readonly PeakWindow[] = [
  { start: 60, end: 240 }, // 01:00-04:00 UTC
  { start: 360, end: 600 }, // 06:00-10:00 UTC
]

export const OFF_PEAK_DISCOUNT = 0.5
export const HOLIDAY_DATA_THROUGH = 2027

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE
const BEIJING_OFFSET = 8 * 60 * MINUTE

// Days off in mainland China, from the State Council notices for 2026 and
// 2027. Make-up working weekends stay weekends for DeepSeek pricing, because
// weekends are off-peak in full regardless.
const HOLIDAY_RANGES: readonly (readonly [string, string])[] = [
  // 2026
  ["2026-01-01", "2026-01-03"],
  ["2026-02-15", "2026-02-23"],
  ["2026-04-04", "2026-04-06"],
  ["2026-05-01", "2026-05-05"],
  ["2026-06-19", "2026-06-21"],
  ["2026-09-25", "2026-09-27"],
  ["2026-10-01", "2026-10-07"],
  // 2027
  ["2027-01-01", "2027-01-03"],
  ["2027-02-05", "2027-02-13"],
  ["2027-04-03", "2027-04-05"],
  ["2027-05-01", "2027-05-05"],
  ["2027-06-09", "2027-06-09"],
  ["2027-09-15", "2027-09-15"],
  ["2027-10-01", "2027-10-07"],
]

function pad(value: number): string {
  return String(value).padStart(2, "0")
}

function dateRange(start: string, end: string): string[] {
  const dates: string[] = []
  const last = Date.parse(`${end}T00:00:00Z`)
  for (let time = Date.parse(`${start}T00:00:00Z`); time <= last; time += DAY) {
    dates.push(new Date(time).toISOString().slice(0, 10))
  }
  return dates
}

export const HOLIDAYS: ReadonlySet<string> = new Set(
  HOLIDAY_RANGES.flatMap(([start, end]) => dateRange(start, end)),
)

/** Beijing calendar date (YYYY-MM-DD) for an instant. */
export function beijingDateKey(date: Date): string {
  const shifted = new Date(date.getTime() + BEIJING_OFFSET)
  return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}`
}

export function dayKind(date: Date, holidays: ReadonlySet<string> = HOLIDAYS): DayKind {
  const shifted = new Date(date.getTime() + BEIJING_OFFSET)
  const weekday = shifted.getUTCDay()
  return {
    weekend: weekday === 0 || weekday === 6,
    holiday: holidays.has(beijingDateKey(date)),
  }
}

export function isPeak(date: Date, holidays: ReadonlySet<string> = HOLIDAYS): boolean {
  const kind = dayKind(date, holidays)
  if (kind.weekend || kind.holiday) return false

  const minute = date.getUTCHours() * 60 + date.getUTCMinutes()
  return PEAK_WINDOWS.some((window) => minute >= window.start && minute < window.end)
}

/**
 * First minute after `date` whose tariff state differs from the current one.
 * Scanning is cheap and keeps the holiday/weekend rules in one place.
 */
export function nextTransition(date: Date, holidays: ReadonlySet<string> = HOLIDAYS): Transition {
  const current = isPeak(date, holidays)
  let time = Math.floor(date.getTime() / MINUTE) * MINUTE + MINUTE
  const limit = time + 21 * DAY

  while (time <= limit) {
    const candidate = new Date(time)
    if (isPeak(candidate, holidays) !== current) {
      return { at: candidate, peak: !current }
    }
    time += MINUTE
  }

  throw new Error("deepseek-offpeak: no tariff transition found within 21 days")
}

export function tariffStatus(date: Date, holidays: ReadonlySet<string> = HOLIDAYS): TariffStatus {
  return { peak: isPeak(date, holidays), next: nextTransition(date, holidays) }
}

export function formatDuration(milliseconds: number): string {
  const minutes = Math.max(0, Math.ceil(milliseconds / MINUTE))
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours === 0) return `${rest}m`
  if (rest === 0) return `${hours}h`
  return `${hours}h ${rest}m`
}

function clock(date: Date, timeZone: string | undefined, withDate: boolean): string {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    weekday: withDate ? "short" : undefined,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZoneName: "short",
  })
  return formatter.format(date).replace(",", "")
}

/** Short local clock label such as "04:00 GMT+3". */
export function formatClock(date: Date, timeZone?: string): string {
  return clock(date, timeZone, false)
}

/** Local clock label with a weekday, such as "Fri 04:00 GMT+3". */
export function formatClockWithDay(date: Date, timeZone?: string): string {
  return clock(date, timeZone, true)
}

export function formatFooter(date: Date, timeZone?: string): string {
  const status = tariffStatus(date)
  const remaining = formatDuration(status.next.at.getTime() - date.getTime())
  if (status.peak) return `DS PEAK · off-peak in ${remaining}`
  return `DS OFF-PEAK -50% · peak in ${remaining}`
}

function localMinutes(minutes: number, date: Date, timeZone?: string): string {
  const base = new Date(date)
  base.setUTCHours(0, 0, 0, 0)
  const moment = new Date(base.getTime() + minutes * MINUTE)
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(moment)
}

function utcWindowList(): string {
  return PEAK_WINDOWS.map((window) => {
    const start = `${pad(Math.floor(window.start / 60))}:${pad(window.start % 60)}`
    const end = `${pad(Math.floor(window.end / 60))}:${pad(window.end % 60)}`
    return `${start}-${end}`
  }).join(", ")
}

function localWindowList(date: Date, timeZone: string): string {
  return PEAK_WINDOWS.map(
    (window) => `${localMinutes(window.start, date, timeZone)}-${localMinutes(window.end, date, timeZone)}`,
  ).join(", ")
}

export function holidayDataStale(date: Date): boolean {
  return Number(beijingDateKey(date).slice(0, 4)) > HOLIDAY_DATA_THROUGH
}

export function formatDetails(date: Date, timeZone?: string): string {
  const status = tariffStatus(date)
  const kind = dayKind(date)
  const zone = timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone
  const remaining = formatDuration(status.next.at.getTime() - date.getTime())
  const nextLabel = formatClockWithDay(status.next.at, timeZone)
  const showLocalWindows = timeZone !== "UTC"

  const today = kind.weekend
    ? "off-peak all day (weekend)"
    : kind.holiday
      ? "off-peak all day (Chinese holiday)"
      : `peak ${showLocalWindows ? localWindowList(date, zone) : utcWindowList()}`

  const holidayNote = holidayDataStale(date)
    ? `Holiday data: ${HOLIDAY_DATA_THROUGH} only; update the plugin for ${beijingDateKey(date).slice(0, 4)}. Weekends are still correct.`
    : `Holiday data: 2026-${HOLIDAY_DATA_THROUGH}`

  return [
    `Now: ${status.peak ? "PEAK (full price)" : `OFF-PEAK (${OFF_PEAK_DISCOUNT * 100}% off)`}`,
    `Local: ${formatClock(date, timeZone)} (${zone}) · UTC: ${formatClock(date, "UTC")}`,
    `Next: ${status.next.peak ? "peak" : "off-peak"} in ${remaining} at ${nextLabel}`,
    "",
    `Today (${beijingDateKey(date)}): ${today}`,
    `Peak windows (UTC): ${utcWindowList()}`,
    showLocalWindows ? `Peak windows (${zone}): ${localWindowList(date, zone)}` : undefined,
    "Source: api-docs.deepseek.com/quick_start/pricing",
    holidayNote,
  ]
    .filter((line): line is string => line !== undefined)
    .join("\n")
}
