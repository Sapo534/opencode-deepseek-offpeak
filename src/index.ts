import { Plugin } from "@opencode/plugin"

// The TUI part in tui.tsx does the actual work. This server part only gives the
// local plugin a stable identity so the TUI loads its part.
export default Plugin.define({
  id: "deepseek-offpeak",
  setup() {},
})
