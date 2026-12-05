// Savings for DeepSeek usage recorded by OpenCode.
//
// OpenCode reports DeepSeek message cost using the off-peak rates from its
// model registry (verified against the pricing page and usage-log entries).
// DeepSeek bills peak requests at twice those rates. So for one message:
//
//   off-peak: spent = cost,          saved = cost,  peakExtra = 0
//   peak:     spent = cost * 2,      saved = 0,     peakExtra = cost
//
// Summing this gives the real estimated spend, the amount saved by off-peak
// requests, and the extra paid for requests that happened during peak.

import { OFFICIAL_PROVIDER_IDS } from "./provider.ts"
import { HOLIDAYS, isPeak } from "./tariff.ts"

export interface SavingsMessage {
  readonly id?: string
  readonly type: string
  readonly cost?: number
  readonly time?: { readonly created?: number }
  readonly model?: { readonly providerID?: string; readonly id?: string; readonly modelID?: string }
}

export interface SavingsStats {
  /** Estimated actual spend at DeepSeek rates. */
  readonly spent: number
  /** Amount saved because requests ran during off-peak. */
  readonly saved: number
  /** Extra paid because requests ran during peak. */
  readonly peakExtra: number
  /** Number of DeepSeek assistant/compaction messages counted. */
  readonly messages: number
}

const ZERO: SavingsStats = { spent: 0, saved: 0, peakExtra: 0, messages: 0 }

export const EMPTY_SAVINGS: SavingsStats = ZERO

export function applyStep(stats: SavingsStats, cost: number, peak: boolean): SavingsStats {
  if (!Number.isFinite(cost) || cost <= 0) return stats
  if (peak) {
    return {
      spent: stats.spent + cost * 2,
      saved: stats.saved,
      peakExtra: stats.peakExtra + cost,
      messages: stats.messages + 1,
    }
  }
  return {
    spent: stats.spent + cost,
    saved: stats.saved + cost,
    peakExtra: stats.peakExtra,
    messages: stats.messages + 1,
  }
}

export function calculateSavings(
  messages: readonly SavingsMessage[],
  officialProviders: ReadonlySet<string> = OFFICIAL_PROVIDER_IDS,
  holidays: ReadonlySet<string> = HOLIDAYS,
): SavingsStats {
  let stats = ZERO

  for (const message of messages) {
    if (!isCountedMessage(message, officialProviders)) continue

    const cost = message.cost
    const created = message.time?.created
    if (typeof cost !== "number" || !Number.isFinite(cost) || cost <= 0) continue
    if (typeof created !== "number" || !Number.isFinite(created)) continue

    stats = applyStep(stats, cost, isPeak(new Date(created), holidays))
  }

  return stats
}

function isCountedMessage(
  message: SavingsMessage,
  officialProviders: ReadonlySet<string>,
): boolean {
  if (message.type !== "assistant" && message.type !== "compaction") return false
  const providerID = message.model?.providerID
  return providerID !== undefined && officialProviders.has(providerID)
}

export function countedMessageIDs(
  messages: readonly SavingsMessage[],
  officialProviders: ReadonlySet<string> = OFFICIAL_PROVIDER_IDS,
): ReadonlySet<string> {
  const ids = new Set<string>()
  for (const message of messages) {
    if (!message.id || !isCountedMessage(message, officialProviders)) continue
    if (typeof message.cost !== "number" || !(message.cost > 0)) continue
    if (typeof message.time?.created !== "number") continue
    ids.add(message.id)
  }
  return ids
}

export interface ProviderUsage {
  readonly official: boolean
  readonly foreign: boolean
}

export function providerUsage(
  messages: readonly SavingsMessage[],
  officialProviders: ReadonlySet<string> = OFFICIAL_PROVIDER_IDS,
): ProviderUsage {
  let official = false
  let foreign = false

  for (const message of messages) {
    if (message.type !== "assistant" && message.type !== "compaction") continue
    if (typeof message.cost !== "number" || !(message.cost > 0)) continue
    const providerID = message.model?.providerID
    if (providerID !== undefined && officialProviders.has(providerID)) official = true
    else foreign = true
  }

  return { official, foreign }
}

export function formatUSD(amount: number): string {
  const absolute = Math.abs(amount)
  if (absolute > 0 && absolute < 0.0001) return "<$0.0001"
  const digits = absolute < 1 ? 4 : 2
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(amount)
}
