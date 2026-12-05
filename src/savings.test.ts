import assert from "node:assert/strict"
import test from "node:test"
import {
  EMPTY_SAVINGS,
  applyStep,
  calculateSavings,
  formatUSD,
  providerUsage,
  type SavingsMessage,
} from "./savings.ts"

const utc = (value: string) => new Date(`${value}Z`).getTime()

function message(overrides: Partial<SavingsMessage> = {}): SavingsMessage {
  return {
    type: "assistant",
    cost: 0.01,
    time: { created: utc("2026-12-04T00:30:00") },
    model: { providerID: "deepseek", modelID: "deepseek-flash" },
    ...overrides,
  }
}

function assertMoney(actual: number, expected: number) {
  assert.ok(Math.abs(actual - expected) < 1e-12, `${actual} != ${expected}`)
}

test("off-peak requests save the full off-peak cost", () => {
  const stats = calculateSavings([message()])
  assert.deepEqual(stats, { spent: 0.01, saved: 0.01, peakExtra: 0, messages: 1 })
})

test("peak requests double the real spend and add a surcharge", () => {
  const stats = calculateSavings([message({ time: { created: utc("2026-12-04T02:30:00") } })])
  assert.deepEqual(stats, { spent: 0.02, saved: 0, peakExtra: 0.01, messages: 1 })
})

test("mixed messages sum spent, saved, and peak extra independently", () => {
  const stats = calculateSavings([
    message(),
    message({ time: { created: utc("2026-12-04T02:30:00") } }),
    message({ cost: 0.005, time: { created: utc("2026-12-05T02:30:00") } }),
  ])
  assertMoney(stats.spent, 0.035)
  assertMoney(stats.saved, 0.015)
  assertMoney(stats.peakExtra, 0.01)
  assert.equal(stats.messages, 3)
})

test("weekends and Chinese holidays are off-peak", () => {
  const stats = calculateSavings([
    message({ time: { created: utc("2026-12-05T02:30:00") } }),
    message({ time: { created: utc("2026-10-01T02:30:00") } }),
  ])
  assert.equal(stats.saved, 0.02)
  assert.equal(stats.peakExtra, 0)
})

test("compaction messages count too", () => {
  const stats = calculateSavings([
    message({ type: "compaction", time: { created: utc("2026-12-04T00:30:00") } }),
  ])
  assert.equal(stats.saved, 0.01)
  assert.equal(stats.messages, 1)
})

test("other providers and incomplete messages are ignored", () => {
  const stats = calculateSavings([
    message({ model: { providerID: "anthropic", modelID: "claude" } }),
    message({ type: "user" }),
    message({ cost: undefined }),
    message({ time: undefined }),
    message({ time: { created: Number.NaN } }),
    message({ cost: 0 }),
  ])
  assert.deepEqual(stats, { spent: 0, saved: 0, peakExtra: 0, messages: 0 })
})

test("applyStep updates running totals", () => {
  const offPeak = applyStep(EMPTY_SAVINGS, 0.01, false)
  assert.deepEqual(offPeak, { spent: 0.01, saved: 0.01, peakExtra: 0, messages: 1 })

  const peak = applyStep(offPeak, 0.01, true)
  assertMoney(peak.spent, 0.03)
  assertMoney(peak.saved, 0.01)
  assertMoney(peak.peakExtra, 0.01)
  assert.equal(peak.messages, 2)
  assert.deepEqual(offPeak, { spent: 0.01, saved: 0.01, peakExtra: 0, messages: 1 })
})

test("provider usage distinguishes official DeepSeek chats", () => {
  assert.deepEqual(providerUsage([message(), message({ type: "compaction" })]), {
    official: true,
    foreign: false,
  })
  assert.deepEqual(providerUsage([message(), message({ model: { providerID: "anthropic" } })]), {
    official: true,
    foreign: true,
  })
  assert.deepEqual(providerUsage([message({ model: { providerID: "anthropic" } })]), {
    official: false,
    foreign: true,
  })
  assert.deepEqual(providerUsage([message({ cost: 0 }), message({ type: "user" })]), {
    official: false,
    foreign: false,
  })
})

test("third-party DeepSeek models are excluded from savings", () => {
  const stats = calculateSavings([
    message({ model: { providerID: "opencode", id: "deepseek-v4.1-flash-free" } }),
    message({ model: { providerID: "deepseek", id: "deepseek-flash" } }),
  ])
  assert.equal(stats.messages, 1)
  assert.equal(stats.saved, 0.01)
})

test("custom official provider sets are honored", () => {
  const stats = calculateSavings(
    [
      message({ model: { providerID: "opencode", id: "deepseek-v4.1-flash-free" } }),
      message({ model: { providerID: "deepseek", id: "deepseek-flash" } }),
    ],
    new Set(["opencode"]),
  )
  assert.equal(stats.messages, 1)
  assert.equal(stats.saved, 0.01)
})

test("USD formatting keeps useful precision for small amounts", () => {
  assert.equal(formatUSD(0), "$0.0000")
  assert.equal(formatUSD(0.012345), "$0.0123")
  assert.equal(formatUSD(0.00001), "<$0.0001")
  assert.equal(formatUSD(1.5), "$1.50")
})
