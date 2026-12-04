# opencode-deepseek-offpeak

**Know when DeepSeek is 50% cheaper — right in your OpenCode footer.**

An OpenCode CLI plugin that tracks DeepSeek's peak and off-peak pricing
windows. It shows the current tariff in the TUI footer, provides a
`/deepseek` command with the schedule, and toasts when the tariff changes.

DeepSeek charges peak rates on weekdays from 01:00-04:00 and 06:00-10:00 UTC.
Everything else is off-peak at half price, including full weekends and Chinese
public holidays.

Source: <https://api-docs.deepseek.com/quick_start/pricing>

## Features

- `DS OFF-PEAK -50% · peak in 2h 13m` and `DS PEAK · off-peak in 41m` in the
  prompt and home footers.
- `/deepseek` (alias `/offpeak`) opens a dialog with the current status, the
  next transition, today's windows, and the holiday data coverage.
- A toast when the tariff switches between peak and off-peak while the TUI is
  running.
- No network requests. The schedule and holiday list are local.

## Install

Clone or symlink this repository into the OpenCode plugins directory:

```sh
git clone https://github.com/Sapo534/opencode-deepseek-offpeak ~/.config/opencode/plugins/opencode-deepseek-offpeak
```

Or point OpenCode at the repository directly in `~/.config/opencode/opencode.jsonc`:

```jsonc
{
  "plugins": ["/absolute/path/to/opencode-deepseek-offpeak"]
}
```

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

- The plugin reports the pricing window; it does not calculate spend or savings.
- Notifications only fire while the TUI process is running.
- Prices themselves are not hardcoded; check the DeepSeek pricing page for
  current rates.

## License

MIT. See [LICENSE](./LICENSE).
