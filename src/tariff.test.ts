import assert from "node:assert/strict"
import test from "node:test"
import {
  HOLIDAYS,
  beijingDateKey,
  dayKind,
  formatDetails,
  formatDuration,
  formatFooter,
  holidayDataStale,
  isPeak,
  nextTransition,
  tariffStatus,
} from "./tariff.ts"

const utc = (value: string) => new Date(`${value}Z`)

test("peak windows are half-open and weekday-only", () => {
  // Friday, 4 December 2026.
  assert.equal(isPeak(utc("2026-12-04T00:59:00")), false)
  assert.equal(isPeak(utc("2026-12-04T01:00:00")), true)
  assert.equal(isPeak(utc("2026-12-04T03:59:59")), true)
  assert.equal(isPeak(utc("2026-12-04T04:00:00")), false)
  assert.equal(isPeak(utc("2026-12-04T05:59:00")), false)
  assert.equal(isPeak(utc("2026-12-04T06:00:00")), true)
  assert.equal(isPeak(utc("2026-12-04T10:00:00")), false)
})

test("weekends are off-peak in full", () => {
  // Saturday and Sunday, 5-6 December 2026.
  assert.equal(isPeak(utc("2026-12-05T02:00:00")), false)
  assert.equal(isPeak(utc("2026-12-06T07:00:00")), false)
})

test("Chinese public holidays are off-peak in full", () => {
  // National Day, Thursday 1 October 2026.
  assert.equal(isPeak(utc("2026-10-01T02:00:00")), false)
  // Spring Festival, Tuesday 9 February 2027.
  assert.equal(isPeak(utc("2027-02-09T07:00:00")), false)
  // First normal weekday after the 2027 Spring Festival.
  assert.equal(isPeak(utc("2027-02-15T02:00:00")), true)
})

test("holiday dates are keyed by Beijing time", () => {
  assert.equal(beijingDateKey(utc("2026-09-30T16:30:00")), "2026-10-01")
  assert.equal(dayKind(utc("2026-09-30T16:30:00")).holiday, true)
  // 2026-09-30 is Wednesday, 2026-10-01 is Thursday.
  assert.equal(dayKind(utc("2026-09-30T02:00:00")).holiday, false)
})

test("next transition handles each boundary", () => {
  assert.deepEqual(nextTransition(utc("2026-12-04T00:30:00")), {
    at: utc("2026-12-04T01:00:00"),
    peak: true,
  })
  assert.deepEqual(nextTransition(utc("2026-12-04T02:00:00")), {
    at: utc("2026-12-04T04:00:00"),
    peak: false,
  })
  assert.deepEqual(nextTransition(utc("2026-12-04T05:00:00")), {
    at: utc("2026-12-04T06:00:00"),
    peak: true,
  })
  assert.deepEqual(nextTransition(utc("2026-12-04T09:59:30")), {
    at: utc("2026-12-04T10:00:00"),
    peak: false,
  })
})

test("next transition skips weekends and holidays", () => {
  // Friday after the last peak window: next peak is Monday.
  assert.deepEqual(nextTransition(utc("2026-12-04T10:00:00")), {
    at: utc("2026-12-07T01:00:00"),
    peak: true,
  })
  // During National Day: next peak is 8 October.
  assert.deepEqual(nextTransition(utc("2026-10-01T02:00:00")), {
    at: utc("2026-10-08T01:00:00"),
    peak: true,
  })
})

test("status exposes the current window and the next transition", () => {
  const status = tariffStatus(utc("2026-12-04T02:00:00"))
  assert.equal(status.peak, true)
  assert.equal(status.next.peak, false)
  assert.equal(status.next.at.toISOString(), "2026-12-04T04:00:00.000Z")
})

test("durations are human readable", () => {
  assert.equal(formatDuration(30_000), "1m")
  assert.equal(formatDuration(60_000), "1m")
  assert.equal(formatDuration(3_600_000), "1h")
  assert.equal(formatDuration(7_980_000), "2h 13m")
})

test("footer and details render the current tariff", () => {
  const peak = utc("2026-12-04T02:30:00")
  assert.match(formatFooter(peak, "UTC"), /^DS PEAK · off-peak in 1h 30m$/)

  const offPeak = utc("2026-12-04T00:30:00")
  assert.match(formatFooter(offPeak, "UTC"), /^DS OFF-PEAK -50% · peak in 30m$/)

  const details = formatDetails(peak, "UTC")
  assert.match(details, /Now: PEAK \(full price\)/)
  assert.match(details, /Next: off-peak in 1h 30m at Fri 04:00 UTC/)
  assert.match(details, /Today \(2026-12-04\): peak 01:00-04:00, 06:00-10:00/)
})

test("holiday data reports its coverage", () => {
  assert.equal(holidayDataStale(utc("2027-12-31T12:00:00")), false)
  assert.equal(holidayDataStale(utc("2028-01-01T12:00:00")), true)
  assert.match(formatDetails(utc("2028-01-03T12:00:00"), "UTC"), /Holiday data: 2027 only/)
})

test("holiday set contains the full official ranges", () => {
  assert.equal(HOLIDAYS.has("2026-02-15"), true)
  assert.equal(HOLIDAYS.has("2026-02-23"), true)
  assert.equal(HOLIDAYS.has("2026-02-24"), false)
  assert.equal(HOLIDAYS.has("2027-02-13"), true)
  assert.equal(HOLIDAYS.has("2027-02-14"), false)
})
