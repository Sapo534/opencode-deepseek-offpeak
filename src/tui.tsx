import { Plugin, usePlugin } from "@opencode/plugin/tui"
import { Show, createEffect, createMemo, createSignal, onCleanup } from "solid-js"
import {
  applyStep,
  calculateSavings,
  countedMessageIDs,
  formatUSD,
  providerUsage,
  type SavingsMessage,
} from "./savings.ts"
import { classifyDeepSeek, officialProviderIDs } from "./provider.ts"
import { contextUsage } from "./usage.ts"
import {
  formatClock,
  formatDetails,
  formatFooter,
  isPeak,
  tariffStatus,
} from "./tariff.ts"

const TICK_MS = 30_000
const money = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
})

interface StepInfo {
  readonly providerID?: string
  readonly started: number
}

function SidebarSummary(props: { sessionID: string }) {
  const context = usePlugin()
  const [history, setHistory] = createSignal<readonly SavingsMessage[]>([])
  const [liveSteps, setLiveSteps] = createSignal<
    ReadonlyMap<string, { cost: number; peak: boolean; providerID?: string }>
  >(new Map())

  let startedSteps = new Map<string, StepInfo>()
  let loadToken = 0

  const seed = (messages: readonly SavingsMessage[]) => {
    setHistory(messages)
  }

  const session = createMemo(() => context.data.session.get(props.sessionID))
  const sessionIDs = createMemo(
    () => {
      const info = session()
      if (!info || info.parentID) return [props.sessionID]
      const family = context.data.session.family(props.sessionID)
      return family.length > 0 ? [...family] : [props.sessionID]
    },
    undefined,
    {
      equals: (left, right) =>
        left.length === right.length && left.every((id, index) => id === right[index]),
    },
  )
  const messageList = createMemo(() => context.data.session.message.list(props.sessionID))
  const sessionCost = createMemo(() => context.data.session.cost(props.sessionID))
  const usage = createMemo(() =>
    contextUsage(
      messageList() ?? [],
      context.data.location.model.list(session()?.location),
      session()?.revert?.messageID,
    ),
  )
  const providers = createMemo(() => context.data.location.provider.list(session()?.location) ?? [])
  const officialProviders = createMemo(() => officialProviderIDs(providers()))
  const historyStats = createMemo(() => calculateSavings(history(), officialProviders()))
  const historyUsage = createMemo(() => providerUsage(history(), officialProviders()))
  const seeded = createMemo(() => countedMessageIDs(history(), officialProviders()))

  const fetchSession = async (sessionID: string): Promise<SavingsMessage[]> => {
    const messages: SavingsMessage[] = []
    let cursor: string | undefined

    // message.list is paginated; session.context only contains the messages
    // after the last compaction, which would lose earlier savings.
    for (let page = 0; page < 200; page += 1) {
      const response = await context.client.message.list({
        sessionID,
        limit: 200,
        ...(cursor ? { cursor } : { order: "asc" }),
      })
      messages.push(...response.data)
      cursor = response.cursor.next ?? undefined
      if (!cursor) break
    }

    return messages
  }

  const fetchMessages = async (sessionIDs: readonly string[]): Promise<SavingsMessage[]> => {
    const pages = await Promise.allSettled(sessionIDs.map(fetchSession))
    return pages.flatMap((result) => (result.status === "fulfilled" ? result.value : []))
  }

  const loadContext = (sessionIDs: readonly string[], reset: boolean) => {
    const token = ++loadToken
    if (reset) {
      startedSteps = new Map()
      setHistory([])
      setLiveSteps(new Map())
    }
    void fetchMessages(sessionIDs).then(
      (messages) => {
        if (token !== loadToken) return
        seed(messages)
      },
      () => {},
    )
  }

  // Root chats include subagent sessions, matching the built-in cost total.
  createEffect(() => {
    loadContext(sessionIDs(), true)
  })

  const hideBuiltinCost = createMemo(() => {
    const base = historyUsage()
    const counted = seeded()
    let official = base.official
    let foreign = base.foreign

    for (const [id, step] of liveSteps()) {
      if (counted.has(id)) continue
      if (step.providerID !== undefined && officialProviders().has(step.providerID)) official = true
      else foreign = true
    }

    return official && !foreign
  })

  const stopStarted = context.data.on("session.step.started", (event) => {
    if (!sessionIDs().includes(event.data.sessionID)) return
    startedSteps.set(event.data.assistantMessageID, {
      providerID: event.data.model.providerID,
      started: event.data.started,
    })
  })

  const stopEnded = context.data.on("session.step.ended", (event) => {
    if (!sessionIDs().includes(event.data.sessionID)) return
    const id = event.data.assistantMessageID
    const info = startedSteps.get(id)
    startedSteps.delete(id)
    if (seeded().has(id)) return

    const providerID =
      info?.providerID ?? context.data.session.get(event.data.sessionID)?.model?.providerID
    const cost = event.data.cost
    if (!(cost > 0)) return

    const peak = isPeak(new Date(info?.started ?? event.created))
    setLiveSteps((previous) => new Map(previous).set(id, { cost, peak, providerID }))
  })

  const stopCompaction = context.data.on("session.compaction.ended", (event) => {
    if (!sessionIDs().includes(event.data.sessionID)) return
    // Compaction adds a costed message, including third-party ones, so refresh
    // the history rather than trying to merge the result into live state.
    loadContext(sessionIDs(), false)
  })

  onCleanup(() => {
    stopStarted()
    stopEnded()
    stopCompaction()
    loadToken += 1
  })

  const stats = createMemo(() => {
    let total = historyStats()
    const counted = seeded()
    for (const [id, step] of liveSteps()) {
      if (counted.has(id)) continue
      if (step.providerID === undefined || !officialProviders().has(step.providerID)) continue
      total = applyStep(total, step.cost, step.peak)
    }
    return total
  })

  return (
    <Show when={usage() || sessionCost() > 0 || stats().messages > 0}>
      <box flexDirection="column">
        <Show when={usage() || sessionCost() > 0}>
          <box flexDirection="column">
            <text fg={context.theme.text.base}>
              <b>Context</b>
            </text>
            <Show when={usage()}>
              {(value) => (
                <>
                  <text fg={context.theme.text.muted}>{value().tokens.toLocaleString()} tokens</text>
                  <Show when={value().percent !== undefined}>
                    <text fg={context.theme.text.muted}>{value().percent}% used</text>
                  </Show>
                </>
              )}
            </Show>
            <Show when={sessionCost() > 0 && !hideBuiltinCost()}>
              <text fg={context.theme.text.muted}>{money.format(sessionCost())} spent</text>
            </Show>
          </box>
        </Show>

        <Show when={stats().messages > 0}>
          <box
            flexDirection="column"
            marginTop={usage() || sessionCost() > 0 ? 1 : 0}
          >
            <text fg={context.theme.text.muted}>DeepSeek</text>
            <Show when={stats().peakExtra > 0}>
              <text fg={context.theme.text.base}>
                Base {formatUSD(stats().spent - stats().peakExtra)}
              </text>
              <text fg={context.theme.text.feedback.warning.base}>
                Peak extra {formatUSD(stats().peakExtra)}
              </text>
            </Show>
            <text fg={context.theme.text.base}>Spent {formatUSD(stats().spent)}</text>
            <text fg={context.theme.text.feedback.success.base}>Saved {formatUSD(stats().saved)}</text>
          </box>
        </Show>
      </box>
    </Show>
  )
}

export default Plugin.define({
  id: "deepseek-offpeak.tui",
  setup(context) {
    const timeZone = process.env.DEEPSEEK_OFFPEAK_TZ || undefined
    const showFooter = process.env.DEEPSEEK_OFFPEAK_FOOTER !== "0"
    const notify = process.env.DEEPSEEK_OFFPEAK_NOTIFY !== "0"

    const selectedModel = () => {
      const current = context.ui.model.current()
      if (!current) return undefined
      const info = (context.data.location.model.list(context.location) ?? []).find(
        (model) => model.providerID === current.providerID && model.id === current.modelID,
      )
      return {
        id: current.modelID,
        providerID: current.providerID,
        name: info?.name,
        family: info?.family,
        canonical: info?.canonical,
      }
    }
    const selectedProvider = () => {
      const model = selectedModel()
      if (!model) return undefined
      return (context.data.location.provider.list(context.location) ?? []).find(
        (provider) => provider.id === model.providerID,
      )
    }
    const selectedSource = () => classifyDeepSeek(selectedModel(), selectedProvider())
    const officialModel = () => selectedSource() === "official"

    const [now, setNow] = createSignal(new Date())
    let peak = isPeak(now())

    const tick = () => {
      const next = new Date()
      const nextPeak = isPeak(next)
      if (nextPeak !== peak) {
        peak = nextPeak
        if (notify && officialModel()) {
          const at = tariffStatus(next).next.at
          context.ui.toast.show({
            title: "DeepSeek pricing",
            message: nextPeak
              ? `peak started - full price until ${formatClock(at, timeZone)}`
              : `off-peak started - 50% off until ${formatClock(at, timeZone)}`,
            variant: nextPeak ? "warning" : "success",
            duration: 6000,
          })
        }
      }
      setNow(next)
    }

    const timer = setInterval(tick, TICK_MS)

    const status = () => {
      if (!officialModel()) return null
      const date = now()
      const active = isPeak(date)
      return (
        <text fg={active ? context.theme.text.feedback.warning.base : context.theme.text.feedback.success.base}>
          {formatFooter(date, timeZone)}
        </text>
      )
    }

    const disposers: Array<() => void> = []
    if (showFooter) {
      disposers.push(context.ui.slot({ append: "prompt.footer.status", render: status }))
      disposers.push(context.ui.slot({ append: "home.footer.status", render: status }))
    }

    disposers.push(
      context.ui.slot({
        prepend: "sidebar.content",
        render: ({ sessionID }) => <SidebarSummary sessionID={sessionID} />,
      }),
    )

    context.keymap.layer(() => ({
      mode: "global",
      commands: [
        {
          id: "deepseek-offpeak.show",
          title: "DeepSeek pricing window",
          description: "Show the current DeepSeek peak/off-peak window",
          group: "DeepSeek",
          palette: true,
          slash: { name: "deepseek", aliases: ["offpeak"] },
          run: async () => {
            const source = selectedSource()
            if (source !== "official") {
              const model = selectedModel()
              const provider = selectedProvider()
              const name = provider?.name ?? model?.providerID ?? "unknown"
              await context.ui.dialog.alert({
                title: "DeepSeek pricing",
                message:
                  source === "third-party"
                    ? `This DeepSeek model is served by ${name}, not the official DeepSeek API. Pricing windows do not apply.`
                    : "Current model is not an official DeepSeek model. Select deepseek/deepseek-flash or deepseek/deepseek-v4-pro.",
              })
              return
            }
            await context.ui.dialog.alert({
              title: "DeepSeek pricing window",
              message: formatDetails(new Date(), timeZone),
            })
          },
        },
      ],
    }))

    return () => {
      clearInterval(timer)
      for (const dispose of disposers) dispose()
    }
  },
})
