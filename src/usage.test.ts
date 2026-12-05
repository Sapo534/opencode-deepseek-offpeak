import assert from "node:assert/strict"
import test from "node:test"
import { contextUsage, type UsageMessage } from "./usage.ts"

function tokens(input: number, output: number, reasoning = 0, cacheRead = 0, cacheWrite = 0) {
  return { input, output, reasoning, cache: { read: cacheRead, write: cacheWrite } }
}

function assistant(id: string, usage = tokens(10, 5), model = "deepseek-flash"): UsageMessage {
  return {
    id,
    type: "assistant",
    model: { providerID: "deepseek", id: model },
    tokens: usage,
    time: { created: 0 },
  }
}

test("uses the last assistant with token usage", () => {
  const usage = contextUsage(
    [assistant("a", tokens(10, 5)), assistant("b", tokens(20, 7, 3, 100, 2))],
    [{ providerID: "deepseek", id: "deepseek-flash", limit: { context: 1000 } }],
  )
  assert.deepEqual(usage, { tokens: 132, percent: 13 })
})

test("ignores assistant messages without tokens", () => {
  const usage = contextUsage(
    [assistant("a", tokens(10, 5)), { id: "b", type: "assistant", model: { providerID: "deepseek", id: "deepseek-flash" } }],
    [{ providerID: "deepseek", id: "deepseek-flash", limit: { context: 100 } }],
  )
  assert.deepEqual(usage, { tokens: 15, percent: 15 })
})

test("only looks after the last completed compaction", () => {
  const usage = contextUsage(
    [
      assistant("old", tokens(900, 100)),
      { id: "c", type: "compaction", status: "completed" },
      assistant("new", tokens(20, 5)),
    ],
    [{ providerID: "deepseek", id: "deepseek-flash", limit: { context: 1000 } }],
  )
  assert.deepEqual(usage, { tokens: 25, percent: 3 })
})

test("stops at the revert boundary", () => {
  const usage = contextUsage(
    [assistant("a", tokens(10, 5)), assistant("b", tokens(20, 5)), assistant("c", tokens(30, 5))],
    [{ providerID: "deepseek", id: "deepseek-flash", limit: { context: 100 } }],
    "c",
  )
  assert.deepEqual(usage, { tokens: 25, percent: 25 })
})

test("returns undefined without usage, model limits, or a valid boundary", () => {
  assert.equal(contextUsage([], []), undefined)
  assert.equal(contextUsage([assistant("a", tokens(0, 0))], []), undefined)
  assert.equal(contextUsage([assistant("a")], undefined)?.percent, undefined)
  assert.equal(contextUsage([assistant("a")], undefined)?.tokens, 15)
  assert.equal(contextUsage([assistant("a")], [], "missing"), undefined)
})
