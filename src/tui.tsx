import { Plugin } from "@opencode/plugin/tui"
import { createSignal } from "solid-js"
import {
  formatClock,
  formatDetails,
  formatFooter,
  isPeak,
  tariffStatus,
} from "./tariff.ts"

const TICK_MS = 30_000

export default Plugin.define({
  id: "deepseek-offpeak.tui",
  setup(context) {
    const timeZone = process.env.DEEPSEEK_OFFPEAK_TZ || undefined
    const showFooter = process.env.DEEPSEEK_OFFPEAK_FOOTER !== "0"
    const notify = process.env.DEEPSEEK_OFFPEAK_NOTIFY !== "0"

    const [now, setNow] = createSignal(new Date())
    let peak = isPeak(now())

    const tick = () => {
      const next = new Date()
      const nextPeak = isPeak(next)
      if (nextPeak !== peak) {
        peak = nextPeak
        if (notify) {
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
