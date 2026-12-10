---
name: run-blender-skills-site
description: Build, run, and drive the Blender Skills website (Next.js static site in site/). Use when asked to start the site, build it, screenshot its pages, check the mobile menu, or confirm a page change works in a real browser.
---

The Blender Skills website is a Next.js 14 app with `output: 'export'`
(pure static HTML, no API). Start the dev server, then drive it with
`.claude/skills/run-blender-skills-site/driver.mjs`, a headless-Chromium
driver that reads commands from stdin and saves screenshots.

All paths below are relative to `site/` in the Claude-Editor repo.

## Prerequisites

Node 22 and npm (preinstalled at `/opt/node22`). Playwright with Chromium is
preinstalled globally at `/opt/node-tools/node_modules/playwright`; the driver
finds it there, so nothing is added to `package.json`. No `apt-get` needed.

## Setup

```bash
npm ci
```

## Build

```bash
npm run build      # also type-checks and lints; writes the static site to out/
npx tsc --noEmit   # type-check alone, faster
```

## Run (agent path)

Start the dev server and wait for the port:

```bash
(npm run dev > /tmp/dev.log 2>&1 &)
timeout 60 bash -c 'until curl -sf http://localhost:3000 >/dev/null; do sleep 1; done' && echo UP
```

Run the built-in end-to-end check (home, navbar links to Getting Started and
Skills Guide, anchored sections on /skills, mobile menu open and close, zero
console or network errors). It exits non-zero on any FAIL:

```bash
SHOT_DIR=/tmp/shots node .claude/skills/run-blender-skills-site/driver.mjs <<'X'
smoke
X
```

Screenshots land in `/tmp/shots/` (`home.png`, `getting-started.png`,
`skills.png`, `mobile-menu.png`). Open them with the Read tool and look.

For a specific change, script your own steps:

```bash
BASE_URL=http://localhost:3000 SHOT_DIR=/tmp/shots node .claude/skills/run-blender-skills-site/driver.mjs <<'X'
nav /does-not-exist/
errors
quit
X
```

| command | what it does |
|---|---|
| `nav <path or url>` | go to a page; paths join `BASE_URL` |
| `wait <selector>` | wait up to 15s for a Playwright selector, e.g. `text=Skills Guide` |
| `click <selector>` / `fill <selector> <text>` / `press <key>` | interact |
| `viewport <w> <h>` | resize, e.g. `390 844` for the mobile layout (menu button shows below `md`) |
| `text <selector>` / `count <selector>` | read the page |
| `ss [name]` | full-page screenshot to `$SHOT_DIR/<name>.png` |
| `errors` | console errors, page errors, failed requests and 4xx/5xx from the site so far |
| `smoke` | the built-in check above |
| `quit` | close the browser |

Stop the dev server by its port:

```bash
fuser -k 3000/tcp
```

### Checking the production build

`npm start` does not work for this site (see Gotchas). Serve `out/` instead
and point the driver at it:

```bash
npm run build
(python3 -m http.server 4000 --directory out > /tmp/static.log 2>&1 &)
timeout 20 bash -c 'until curl -sf http://localhost:4000 >/dev/null; do sleep 1; done'
BASE_URL=http://localhost:4000 SHOT_DIR=/tmp/shots-static node .claude/skills/run-blender-skills-site/driver.mjs <<'X'
smoke
X
fuser -k 4000/tcp
```

## Run (human path)

`npm run dev`, then open http://localhost:3000. Ctrl-C to stop.

## Test

There is no test suite. `npm run build` (types and lint) plus the driver's
`smoke` is the check.

## Gotchas

- **`npm start` fails** with `Could not find a production build in the '.next'
  directory` even right after `npm run build`, because `output: 'export'` in
  `next.config.js` writes to `out/` instead. Serve `out/` statically.
- **`lsof -ti:3000` finds nothing** while `next dev` is clearly serving, so the
  usual `lsof ... | xargs kill` leaves the server running and the next
  `npm start` or `npm run dev` hits `EADDRINUSE`. Use `fuser -k 3000/tcp`.
- **`trailingSlash: true`**: every route ends in `/` (`/skills/`). Wait for
  URLs with `**/skills/`, not `**/skills`.
- **Page titles are all `Blender Skills`**; assert on the `h1` instead of the
  title to know which page you are on.
- **`import 'playwright'` fails from an ES module** here because it lives only
  in the global `/opt/node-tools` tree; the driver uses `createRequire` with
  that path as a fallback. Keep that if you copy the driver.
- **The build needs the network.** `src/app/layout.tsx` loads Inter through
  `next/font/google`, which downloads it at build time. With the proxy env vars
  stripped (e.g. under `env -i`) the build fails with ``Failed to fetch `Inter`
  from Google Fonts``. Run it from a normal shell.
- **Playwright can't find Chromium** (`Executable doesn't exist at
  /root/.cache/ms-playwright/...`) when `PLAYWRIGHT_BROWSERS_PATH` is unset. The
  driver now defaults it to `/opt/pw-browsers`.
- The build prints `metadataBase property ... is not set` warnings; they are
  harmless.

## Troubleshooting

- **``Failed to fetch `Inter` from Google Fonts``** during `npm run build`: no
  network or proxy in that shell. Build from a shell that has the proxy env.

- **`Error: listen EADDRINUSE: address already in use 0.0.0.0:3000`**: an old
  dev server is still up. `fuser -k 3000/tcp`, then start again.
- **`Error: Could not find a production build in the '.next' directory`** from
  `npm start`: expected; use the static `out/` path above.
