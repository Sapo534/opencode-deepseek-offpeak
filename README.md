# opencode-deepseek-offpeak

**Know when DeepSeek is 50% cheaper — right in your OpenCode footer.**

An OpenCode CLI plugin that tracks DeepSeek's peak and off-peak pricing
windows. When an official DeepSeek model is selected, it shows the current
tariff in the TUI footer and sidebar, provides a `/deepseek` command with the
schedule, and toasts when the tariff changes.

DeepSeek charges peak rates on weekdays from 01:00-04:00 and 06:00-10:00 UTC.
Everything else is off-peak at half price, including full weekends and Chinese
public holidays.

Source: <https://api-docs.deepseek.com/quick_start/pricing>

## Features

- `DS OFF-PEAK -50% · peak in 2h 13m` and `DS PEAK · off-peak in 41m` in the
  prompt and home footers when the selected model is the official DeepSeek
  provider.
- `/deepseek` (alias `/offpeak`) opens a dialog with the current status, the
  next transition, today's windows, and the holiday data coverage. With a
  third-party DeepSeek model it explains why the pricing window does not apply.
- A toast when the tariff switches between peak and off-peak while the TUI is
  running and an official DeepSeek model is active.
- A sidebar breakdown of DeepSeek base cost, peak surcharge, actual spend, and
  off-peak savings for the current chat. In chats where every costed request
  used the official DeepSeek provider it hides the built-in spent line; `Base`
  matches the built-in footer counter. Mixed chats show only the official
  DeepSeek portion and keep the built-in total.
- No external network requests. The schedule and holiday list are local.

## Install

Clone this repository into the OpenCode plugins directory:

```sh
git clone https://github.com/Sapo534/opencode-deepseek-offpeak ~/.config/opencode/plugins/opencode-deepseek-offpeak
```

Or point OpenCode at the repository directly. The server config loads the
plugin:

```jsonc
// ~/.config/opencode/opencode.jsonc
{
  "plugins": ["/absolute/path/to/opencode-deepseek-offpeak"]
}
```

The TUI config disables the built-in Context section, which this plugin replaces:

```json
// ~/.config/opencode/cli.json
{
  "plugins": ["-opencode.sidebar.context"]
}
```

Without the negative entry, Context is duplicated and the built-in spent line
stays visible.

Config changes are picked up without restarting OpenCode. Use `/reload` if the
plugin does not appear.

## Configuration

The plugin works without configuration. These environment variables are
optional:

| Variable | Default | Description |
| --- | --- | --- |
| `DEEPSEEK_OFFPEAK_TZ` | system timezone | IANA timezone for displayed times, for example `UTC` or `Europe/Moscow`. |
| `DEEPSEEK_OFFPEAK_FOOTER` | enabled | Set to `0` to hide the footer indicators. |
| `DEEPSEEK_OFFPEAK_NOTIFY` | enabled | Set to `0` to disable tariff-change toasts. |

## Supported providers

The pricing UI applies only to the official DeepSeek API:

- provider id `deepseek`, and
- a base URL whose host is `api.deepseek.com` (any path), or
- the official package `@opencode/ai/providers/deepseek` when no custom base URL
  is configured.

A provider with the right id but a proxy base URL is treated as non-official.
Third-party DeepSeek models are detected by their model id, name, or family:

- `opencode/deepseek-v4.1-flash-free`
- `openrouter/deepseek/...`
- `ollama/...`

When the selected model is not official, the footer status and tariff toasts
are hidden. `/deepseek` stays available and explains why the pricing window does
not apply.

## Savings in the sidebar

For the current chat the plugin adds a small block next to the usual session
information:

```
DeepSeek
Base       $0.4703
Peak extra $0.3291
Spent      $0.7994
Saved      $0.1412
```

- **Base** is OpenCode's own cost, calculated with off-peak rates. It matches the
  built-in footer counter (plus small auxiliary calls). Base and peak extra are
  shown only when the session had peak requests.
- **Peak extra** is the surcharge for requests that ran during peak.
- **Spent** is the estimated actual DeepSeek charge: `Base + Peak extra`.
- **Saved** is how much lower the bill is because some requests ran during
  off-peak.

OpenCode reports DeepSeek message cost using off-peak rates. The plugin
therefore treats an off-peak request as `cost` and a peak request as
`2 × cost`. Only assistant and compaction messages from the official DeepSeek
provider are counted; third-party DeepSeek models, title generation, and other
auxiliary usage are excluded. These are estimates, not an invoice. The built-in
OpenCode cost can differ because it also includes other models and auxiliary
calls.

For a root session the numbers include its subagent sessions, matching the
built-in cost total. When viewing a child session, only that child is counted.

The plugin replaces the built-in Context section (see the
`-opencode.sidebar.context` entry in `cli.json`). When every costed
assistant/compaction request in the chat used the official DeepSeek provider,
the built-in `$X spent` line is hidden and the DeepSeek block above becomes the
source of truth. Chats that mixed providers keep the built-in total and show
only the official DeepSeek portion in the block.

## Holiday data

Chinese public holidays are fully off-peak. The bundled list covers the
official State Council schedules for 2026 and 2027. After 2027 the plugin still
treats weekends as off-peak and reports in `/deepseek` that holiday data is
outdated, rather than silently guessing.

To add a year, extend `HOLIDAY_RANGES` in `src/tariff.ts` and update
`HOLIDAY_DATA_THROUGH`.

## Development

Requires Node.js 22.18 or newer for the built-in TypeScript test runner.

```sh
npm install
npm test
npm run typecheck
```

The plugin has no build step. OpenCode loads the TypeScript sources through the
exports in `package.json`.

## Limitations

- Savings cover the current chat (including subagents for a root session) and
  are estimates, not an invoice.
- Notifications only fire while the TUI process is running.
- Prices themselves are not hardcoded; check the DeepSeek pricing page for
  current rates.

## License

MIT. See [LICENSE](./LICENSE).
