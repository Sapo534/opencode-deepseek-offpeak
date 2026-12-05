// Context usage, mirroring the built-in OpenCode sidebar section. The built-in
// plugin is disabled so this plugin can hide its "spent" line for sessions that
// only used DeepSeek.

import type { SavingsMessage } from "./savings.ts"

export interface TokenUsage {
  readonly input: number
  readonly output: number
  readonly reasoning: number
  readonly cache: { readonly read: number; readonly write: number }
}

export interface UsageMessage extends SavingsMessage {
  readonly status?: string
  readonly tokens?: TokenUsage
}

export interface UsageModel {
  readonly providerID: string
  readonly id: string
  readonly limit?: { readonly context?: number }
}

export interface ContextUsage {
  readonly tokens: number
  readonly percent?: number
}

function lastIndex<T>(items: readonly T[], predicate: (item: T, index: number) => boolean): number {
  for (let index = items.length - 1; index >= 0; index -= 1) {
    if (predicate(items[index], index)) return index
  }
  return -1
}

export function contextUsage(
  messages: readonly UsageMessage[],
  models: readonly UsageModel[] | undefined,
  boundary?: string,
): ContextUsage | undefined {
  const boundaryIndex = boundary ? messages.findIndex((message) => message.id === boundary) : -1
  if (boundary && boundaryIndex === -1) return undefined

  const end = boundaryIndex === -1 ? messages.length : boundaryIndex
  const compactionIndex = lastIndex(
    messages,
    (message, index) =>
      message.type === "compaction" && message.status === "completed" && index < end,
  )

  const last = messages[
    lastIndex(
      messages,
      (message, index) =>
        message.type === "assistant" &&
        message.tokens !== undefined &&
        index > compactionIndex &&
        index < end,
    )
  ]

  if (!last?.tokens || !last.model) return undefined

  const { input, output, reasoning, cache } = last.tokens
  const tokens = input + output + reasoning + cache.read + cache.write
  if (tokens <= 0) return undefined

  const model = models?.find(
    (item) => item.providerID === last.model?.providerID && item.id === last.model?.id,
  )
  return {
    tokens,
    percent: model?.limit?.context ? Math.round((tokens / model.limit.context) * 100) : undefined,
  }
}
