import assert from "node:assert/strict"
import test from "node:test"
import {
  classifyDeepSeek,
  isDeepSeekModel,
  isOfficialDeepSeekProvider,
  officialProviderIDs,
  type ModelLike,
  type ProviderLike,
} from "./provider.ts"

const provider = (overrides: Partial<ProviderLike> = {}): ProviderLike => ({
  id: "deepseek",
  name: "DeepSeek",
  package: "@opencode/ai/providers/deepseek",
  settings: { baseURL: "https://api.deepseek.com" },
  ...overrides,
})

const model = (overrides: Partial<ModelLike> = {}): ModelLike => ({
  id: "deepseek-flash",
  providerID: "deepseek",
  name: "DeepSeek V4.1 Flash",
  ...overrides,
})

test("official DeepSeek API is recognized", () => {
  assert.equal(isOfficialDeepSeekProvider(provider()), true)
  assert.equal(
    isOfficialDeepSeekProvider(provider({ settings: { baseURL: "https://api.deepseek.com/anthropic" } })),
    true,
  )
})

test("a custom proxy URL is not official", () => {
  assert.equal(isOfficialDeepSeekProvider(provider({ settings: { baseURL: "https://proxy.example/v1" } })), false)
  assert.equal(
    classifyDeepSeek(model(), provider({ settings: { baseURL: "https://proxy.example/v1" } })),
    "third-party",
  )
  assert.equal(isOfficialDeepSeekProvider(provider({ settings: undefined })), true)
})

test("official ID without official package or URL fails closed", () => {
  assert.equal(isOfficialDeepSeekProvider(provider({ package: "custom", settings: undefined })), false)
  assert.equal(isOfficialDeepSeekProvider(provider({ id: "my-deepseek" })), false)
})

test("third-party DeepSeek models are detected", () => {
  assert.equal(
    classifyDeepSeek(
      model({ id: "deepseek-v4.1-flash-free", providerID: "opencode", name: "DeepSeek V4.1 Flash Free" }),
      { id: "opencode", name: "OpenCode" },
    ),
    "third-party",
  )
  assert.equal(
    classifyDeepSeek(
      model({ id: "deepseek/deepseek-chat", providerID: "openrouter", name: "DeepSeek Chat" }),
      { id: "openrouter", name: "OpenRouter" },
    ),
    "third-party",
  )
  assert.equal(isDeepSeekModel(model({ id: "some-model", name: "DeepSeek V4" })), true)
})

test("non-DeepSeek models are other", () => {
  assert.equal(
    classifyDeepSeek(
      model({ id: "claude-sonnet", providerID: "anthropic", name: "Claude Sonnet" }),
      { id: "anthropic", name: "Anthropic" },
    ),
    "other",
  )
  assert.equal(classifyDeepSeek(undefined, undefined), "other")
})

test("official provider set only contains strict official IDs", () => {
  assert.deepEqual(
    [...officialProviderIDs([
      provider(),
      provider({ id: "deepseek-proxy", settings: { baseURL: "https://proxy.example" } }),
      { id: "opencode", name: "OpenCode" },
    ])],
    ["deepseek"],
  )
})
