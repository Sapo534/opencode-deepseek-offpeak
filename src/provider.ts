// Which provider served a DeepSeek model.
//
// Only the official DeepSeek API should drive the pricing UI. A provider with
// the right ID but a proxy base URL is not official; a model named "deepseek"
// under OpenCode, OpenRouter, Ollama, etc. is third-party.

export const OFFICIAL_PROVIDER_ID = "deepseek"
export const OFFICIAL_PACKAGE = "@opencode/ai/providers/deepseek"
export const OFFICIAL_HOST = "api.deepseek.com"

export const OFFICIAL_PROVIDER_IDS: ReadonlySet<string> = new Set([OFFICIAL_PROVIDER_ID])

export interface ProviderLike {
  readonly id: string
  readonly name?: string
  readonly package?: string
  readonly canonical?: string
  readonly settings?: unknown
}

export interface ModelLike {
  readonly id: string
  readonly modelID?: string
  readonly name?: string
  readonly family?: string
  readonly providerID: string
  readonly canonical?: string
}

export type DeepSeekSource = "official" | "third-party" | "other"

function providerBaseURL(settings: unknown): string | undefined {
  if (!settings || typeof settings !== "object") return undefined
  const value = (settings as { baseURL?: unknown }).baseURL
  return typeof value === "string" ? value : undefined
}

function officialBaseURL(value: string | undefined): boolean {
  if (!value) return false
  try {
    return new URL(value.trim()).hostname.toLowerCase() === OFFICIAL_HOST
  } catch {
    return false
  }
}

export function isOfficialDeepSeekProvider(provider: ProviderLike | undefined): boolean {
  if (!provider || provider.id !== OFFICIAL_PROVIDER_ID) return false
  if (provider.canonical && provider.canonical !== OFFICIAL_PROVIDER_ID) return false

  const baseURL = providerBaseURL(provider.settings)
  if (baseURL) return officialBaseURL(baseURL)
  return provider.package === OFFICIAL_PACKAGE
}

export function isDeepSeekModel(model: ModelLike | undefined): boolean {
  if (!model) return false
  const text = [model.id, model.modelID, model.name, model.family, model.canonical]
    .filter((value): value is string => Boolean(value))
    .join(" ")
    .toLowerCase()
  return text.includes("deepseek")
}

export function classifyDeepSeek(
  model: ModelLike | undefined,
  provider: ProviderLike | undefined,
): DeepSeekSource {
  if (!model) return "other"
  if (isOfficialDeepSeekProvider(provider)) return "official"
  if (isDeepSeekModel(model)) return "third-party"
  return "other"
}

export function officialProviderIDs(providers: readonly ProviderLike[]): ReadonlySet<string> {
  return new Set(providers.filter(isOfficialDeepSeekProvider).map((provider) => provider.id))
}
