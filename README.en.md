# Focus Island · dsh-focus-island

[简体中文](README.md) | **English**

A DeepSeek Harness (DSH) web UI plugin that adds a Dynamic-Island-style timer and status panel in the upper-right corner.

Focus Island measures the time you spend in a visible, focused conversation window while you are not typing and the draft is empty. Typing in the composer or keeping a non-empty draft pauses the timer; clearing it resumes from the frozen value. Sending a message starts a fresh round. When the configured budget expires, the island reminds you how long you have been sitting in the conversation window.

The plugin has no build framework or runtime npm dependencies. Its Client half is loaded through the official `__ModuleLoader__` and registers one overlay in `shell.overlay`; it does not modify DSH-owned DOM nodes.

## Features

### Focus timer

| Feature | Behavior |
|---|---|
| Counted time | Runs while the page is visible, the window has focus, no typing burst is active and the draft is empty. Model generation does not pause it. |
| Reminder interval | 1–180 minutes; 25 minutes by default. The number field accepts any whole number from 1 to 180, with ± controls in 5-minute steps and presets of 5/15/30/45/60/180 minutes. |
| Reminder | At the deadline, the expanded card shows the time spent in the conversation window, with a warm status color and a one-shot pulse. |
| Skip | Requires two steps: arm the action, then confirm. The confirmation explicitly states that the time still counts. A skipped round remains stopped until the next message is sent. |
| Send resets | Enter (without Shift) in the composer or the main Send button resets the timer. Sending also clears the local typing/draft pause flags, so an empty composer starts counting immediately. |
| Auto-repeat | An ignored reminder can start a new round after a configurable delay (0–10 minutes; default 2; 0 disables it). Interacting with the island acknowledges the reminder. |
| Pause conditions | A hidden page or an unfocused window pauses the timer. Typing in the composer (a 2.5-second burst after each keydown/input) or a non-empty draft also pauses it with reason `typing` / `draft`; clearing the draft and letting the burst end resumes from the frozen value. |
| Persistence | Preferences and timer snapshots are stored locally. A **reload inside the same run** resumes the stored round, including a finished or skipped one; **closing the app and opening it again** is a cold start, which counts from zero instead of reopening yesterday's reminder card (decided by the page-session marker in `sessionStorage`: a reload keeps it, closing the app loses it; where that storage is unavailable the 5-second heartbeat `pulseAt` decides, and older than two minutes means a new run). |
| Notifications | Desktop notifications and a synthesized Web Audio chime are independently configurable and enabled by default. |
| Strict mode | When enabled, the deadline displays a full-screen mask with the official pixel whale and the running or pending sessions. It does not offer ordinary skip, collapse, or auto-repeat actions. The two explicit exits either keep strict mode enabled or turn it off; both restart a five-minute round. Typing or holding a draft in the composer, a pending question or approval, and a press on the masked composer/question area automatically yield the screen; the mask never answers, clears or sends anything for you. |

### Strict mode

Enable **Settings → Appearance & more → Strict mode**. It is off by default because it covers the entire page.

At the deadline, the mask shows the official whale artwork and each running or waiting session with its own elapsed time. If no session is active, it shows an idle timer instead of inventing a conversation row. The whale atlas is vendored byte-for-byte from `@deepseek-ai/dsh-client-ui-brand-official` and embedded into the client bundle so the mask does not depend on a separately mounted asset route.

The mask has two exits:

- **Skip this round** dismisses the mask, starts a five-minute round, and leaves strict mode enabled.
- **Turn strict mode off** dismisses the mask, starts a five-minute round, and disables strict mode.

A strict mask is always the topmost surface. The official live CUA window preview (`app-cast`) is portalled to the page body at `z-index: 65`, while the island's `shell.overlay` lives in the frame's own `z-index: 20` stacking context — no child `z-index` can paint over the preview. The mask therefore uses the browser **top layer** (native Popover API: `popover="manual"` + `showPopover()`), which sits above every stacking context, portal and z-index, including the CUA preview. Runtimes without the Popover API fall back to fixed positioning with the maximum `z-index`.

A question, approval request or the composer itself must remain reachable. If a session becomes pending, the user types or already has a non-empty draft, or presses where the composer / question card is under the mask, the mask yields through the same five-minute restart path (strict mode stays on). Pending is taken from the official `useSessionStatus.pendingInteraction`; the visible official `[data-question-key]` / `[data-approval-key]` card is an additional direct fallback. It never answers, clears, sends or skips anything for you.

### Appearance

- Collapsed mode uses a capsule with a status ring, countdown, local clock, and four compact resource bars.
- Expanded mode shows the countdown, actions, machine resource gauges, and settings.
- Three collapsed-size presets are available: Compact, Standard, and Large (Standard is the default at 1.2×).
- The surface follows DSH semantic theme tokens and supports light and dark themes.
- The island has its own Chinese/English language switch; it does not change the language of the surrounding DSH application.
- `prefers-reduced-motion` is respected. The UI does not rely on a permanent decorative animation.

### Positioning beside the official Environment panel

The island normally sits below the conversation header and follows the right sidebar width. The official session panel — the floating panel whose first section is **Environment** — occupies that same top-right corner. While it is visible, the island is placed **12 px below the panel's measured bottom**; if an expanded island would not fit in the viewport below it, the island moves to the **left of the panel** with the same 12 px gap. Panel growth is followed through a `ResizeObserver`, and closing the panel returns the island to its original header position immediately. Only the official `[data-chat-aside]` and `[data-session-panel]` markers are observed; the plugin does not read the panel's inner nodes and does not poll.

### Performance and footprint

- **No permanent intervals.** The old build ran two unconditional `setInterval`s (1 s tick, 5 s localStorage write). Timed work now comes from one deadline-driven scheduler: it wakes at the next displayed whole second while counting, at the exact auto-repeat deadline when finished, and not at all while paused, skipped or under the strict mask (focus, visibility, key and click events re-arm it). A hidden tab holds no timers and resumes from `visibilitychange`. Idle states keep only one 60 s heartbeat so the `pulseAt` fallback stays fresh when `sessionStorage` is unavailable.
- **Persistence rides the same pulses.** At most one write every 5 s while counting, an immediate write on phase / duration / skip-confirmation changes and on send. The separate 5 s writer is gone.
- **Strict-mode pixel whale.** Dots are no longer drawn with one `beginPath` + `arc` + `fill` per cell. Coverage (green channel) is quantised into **32 alpha buckets**; each frame builds one path and one fill per bucket — about 2.3k `fill` calls become **≤32**, with dot centres and radii still computed cell-by-cell from the red channel (alpha error ≤ half a step, about 1.6%). Canvas size, device pixel ratio and ink are cached per resize / cycle instead of calling `getComputedStyle` or reading `clientWidth` every frame; same-size `ResizeObserver` callbacks bail out; the rAF loop pauses when hidden and re-arms on return.
- **Widget.** The core's complete frozen state is used directly instead of copying 20 fields each second; the session list and the static `<style>` subtree are memoised.
- **Resource sampling.** `nvidia-smi` starts only when a page actually polls the resource route (zero spawns when no page is open or the readout is off), and GPU refreshes every **30 seconds** instead of 15. CPU/memory remain at most once per second per request; polling pauses while the page is hidden.
- **Measured** in headless Chromium on Windows 11 at dpr 1 and 2 over a 20 s simulated rAF run of the same 137-frame official atlas, 3 runs before/after: total whale rAF callback time went from **254–307 ms to 201–222 ms** at dpr 1 and from **271–316 ms to 205–231 ms** at dpr 2 (about **25–30% less**); fills per dot frame went from ≈2290 to ≤32. Raw numbers and method are in [docs/VERIFY.md](docs/VERIFY.md) §23.

### Machine resource monitor (optional Host half)

- CPU and memory are sampled through Node's `os` APIs.
- NVIDIA GPU utilization and temperature are read through `nvidia-smi` when available.
- The page polls the same-origin `/dsh-focus-island/resources` route every **5 seconds**.
- Host CPU/memory samples are refreshed at most every **1 second**; GPU data is refreshed every **30 seconds** because spawning `nvidia-smi` is comparatively expensive (and only on demand from a polling page).
- The figures describe the whole machine, not the current conversation or remote model inference.

## Installation

Install the bundle from the repository (the repo declares `dsh.bundle`, so `dsh plugin add` works directly):

```sh
dsh plugin --profile <profile> add RSLN-creator/dsh-focus-island
```

Or, for a local checkout, through the DSH profile bundle manager. For example, on Windows:

```text
plugin_manager { action: "install_bundle", target: "D:\\path\\to\\dsh-focus-island" }
```

The Client half takes effect after a page refresh. The optional Host resource route is registered when the bundle is loaded. If the Host half does not appear after installation, toggle the bundle off and on using the profile's bundle manager; a full DSH restart should not be necessary.

To remove the bundle:

```text
plugin_manager { action: "remove_bundle", target: "dsh-focus-island" }
```

## Development

| File | Responsibility |
|---|---|
| `package.json` | DSH bundle and Client manifest |
| `cordis.patch.yml` | Cordis registration patch |
| `build.mjs` | Concatenates the seven Client source modules into `lib/client.js` |
| `lib/core.js` | Pure focus-timer state machine; no DOM or host APIs |
| `lib/notify.js` | Desktop notifications and synthesized sound |
| `lib/whale-atlas.js` | Generated embedded whale-atlas data URL |
| `lib/whale.js` | Strict-mode whale renderer |
| `lib/widget.js` | React UI and styling |
| `lib/monitor-client.js` | Same-origin resource poller |
| `lib/client-main.js` | Presence detection, persistence, layout tracking, and overlay registration |
| `lib/host-monitor.js` | Optional Host CPU/GPU/memory sampler and HTTP route |
| `lib/index.js` | Host entry point; failure to load the optional Host half does not disable the timer |

After changing any `lib/*.js` source file, regenerate the bundle and verify it:

```sh
node build.mjs
node build.mjs --check
```

The atlas source can be regenerated from the vendored WebP with:

```sh
node build-atlas.mjs
```

## Verification

The checks use Node directly and do not require a build framework:

```sh
node verify/core.test.mjs
node verify/monitor.test.mjs
node verify/widget-smoke.mjs
node verify/whale.test.mjs
node verify/notify-smoke.mjs
node verify/auto-repeat-smoke.mjs
node verify/strict-smoke.mjs
node verify/integration-smoke.mjs
node verify/render-smoke.mjs
node verify/mutation.mjs
node audit-tokens.mjs
node build.mjs --check
```

`render-smoke.mjs` requires a local Chromium or Edge executable and `playwright-core`. When no supported browser is available, it prints an explicit skip reason; a skipped browser test is not a passing rendering test. It can also save light- and dark-theme screenshots with `--screenshots <directory>`.

## How timing works

Elapsed time is derived from timestamps rather than incremented once per timer callback. Delayed browser timers therefore do not accumulate clock drift. The page being hidden or the window losing focus freezes the counted segment; typing or a non-empty draft freezes it as well (`typing` / `draft`), and it resumes automatically when the draft is empty and the typing burst has ended. Model generation does not pause it. Sending a message resets the round and clears the local input-pause flags; a post-send DOM re-check pauses again if the composer really still holds text. Refreshing restores the saved snapshot and re-anchors an active timer, without charging offline time.

## Notifications and sound

At the deadline, the plugin can send a browser `Notification` and play a short synthesized sound using Web Audio. The two settings are independent. The first user gesture may request notification permission when notifications are enabled. The sound is generated at runtime; no audio file is bundled. In Electron desktop mode, the operating system notification may be silent, so the plugin's own chime is used for audio feedback.

## Privacy and limitations

- Preferences and timer state are stored in the browser's `localStorage`.
- The plugin does not send usage or resource data to a remote service. Resource samples are collected by the local Host half and returned through a same-origin route.
- Per-conversation CPU/GPU utilization is not available: model inference runs remotely, and the local process can only report machine-level resources.
- GPU utilization and temperature require an NVIDIA GPU and an accessible `nvidia-smi`. Missing readings are displayed as unavailable.
- “Model is generating” is a DOM-based heuristic because the official client does not expose a streaming-state event to this overlay. It affects only the status indicator, not timer accounting.
- Session titles and running/pending status are read from the official session hooks. Per-session elapsed time is measured from the observed running/pending transition and persisted locally; it is not the official turn timeline.
- Browser throttling can delay visual updates in background tabs, but timestamp-based accounting prevents the timer from drifting.

## Third-party assets and acknowledgements

- The pixel-whale atlas and code phrases come from `@deepseek-ai/dsh-client-ui-brand-official` (MIT). The vendored WebP is unchanged.
- The notification and sound implementation was informed by `@dingyi222666/dsh-session-notification` (BSD-3-Clause).

## License

MIT
