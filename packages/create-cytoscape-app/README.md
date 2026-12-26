# create-cytoscape-app

Makes a new app for [Cytoscape Web](https://web.cytoscape.org): a small project
that already works, for you or your coding agent to change.

## With a coding agent

This is the way we recommend. You do not install or run this package yourself.
Make an empty folder, start a coding agent in it, such as Claude Code or Codex,
and paste this prompt. Keep the first two lines, and replace the others with what
your app should do:

```
Read https://cytoscape.org/cytoscape-web-app-examples/llms.txt
and build a Cytoscape Web app.
Add a panel where I can paste gene symbols.
Select and color the matching nodes.
Show how many matched and which were not found.
```

The agent runs this package, writes and checks the app, and gives you a link that
installs it.
[Build an App with a Coding Agent](https://github.com/cytoscape/cytoscape-web-app-examples/blob/main/guides/build-with-an-agent.md)
goes through each step.

## By hand

You need Node.js 24 or newer.

```bash
npm create cytoscape-app my-app
cd my-app
npm run dev                       # prints the link that installs it into a host
```

[Getting Started](https://github.com/cytoscape/cytoscape-web-app-examples/blob/main/guides/getting-started.md)
continues from there.

> `npm create` may run a **cached** copy of this package rather than fetching
> the current one, so a version you ran before is what you keep getting. Name
> the tag — `npm create cytoscape-app@latest my-app` — or clear the cache with
> `npx clear-npx-cache`. (`--prefer-online` does not help: npm resolves the
> bare name as `create-cytoscape-app@*`, and any cached version satisfies `*`,
> so the manifest it fetches is discarded.)

> **Developer Preview**, published at `0.x`. Read
> [Developer Preview](#developer-preview) before you build anything you intend
> to ship — the limits are about what a Cytoscape Web app is trusted with, not
> about this tool's polish.

## Non-interactive

Every question has a flag, and `--yes` never asks. This is a requirement rather
than a convenience: a coding agent often runs this package, and a question without
a flag would stop it.

```bash
npm create cytoscape-app my-app -- \
  --yes --id degreeColorizer --display-name "Degree Colorizer" \
  --template panel --port 6001
```

| Flag | Default |
| --- | --- |
| *(positional)* | the target directory — must be missing, or empty and not a symlink |
| `--id` | from the directory name, camelCased. A JavaScript identifier: it is the Module Federation container name, and the host rejects anything else |
| `--package-name` | the directory name |
| `--display-name` | from `--id` |
| `--description` | a placeholder |
| `--version` | `0.1.0` |
| `--port` | the first usable port from 6000 — free, unclaimed by the examples or the host, and not one browsers refuse (6000 itself is X11) |
| `--template` | `panel` |
| `--pm` | `npm`, or `pnpm` |
| `--no-install` | skip dependency installation |
| `--yes`, `-y` | accept every default; never ask |

Directory name, package name, display name and app id are **four different
things**. Set them separately, or let each default from the one before.

Everything is validated **before anything is written** — a malformed id, a
non-canonical version, an occupied port, an unknown flag, a non-empty or
symlinked target. All problems are reported at once, and nothing is created.

## Templates

| `--template` | What you get |
| --- | --- |
| `panel` | A right-panel component. The usual starting point |
| `menu` | An item in the Apps dropdown |
| `context-menu` | A panel plus a right-click action on nodes |
| `non-react` | No UI at all — an app driven entirely by lifecycle hooks and host events |
| `full` | All of the above together |

They are copied out of the example apps in
[cytoscape-web-app-examples](https://github.com/cytoscape/cytoscape-web-app-examples),
which are built, verified and loaded into a real host on every CI run, so a
template cannot quietly rot into something that no longer works.

## What you get

```
my-app/
├── package.json          ← your identity, written once, in the `cyweb` block
├── vite.config.ts        ← three lines
├── src/MyApp.tsx         ← the CyApp the host loads
├── src/components/       ← your UI
├── test/                 ← a smoke test that runs with no browser and no host
├── AGENTS.md             ← context for coding agents
├── CLAUDE.md             ← one line, which gives Claude Code the same context
└── README.md
```

To change the app later, start your agent in this folder and say what to change.

The checks are `npm run typecheck`, `npm test`, `npm run build` and
`npm run verify`. The last one reads the build, and says whether a host can load
it.

`npm run dev` serves an app manifest and prints a `?installApp=` link. Opening it
installs the app into a Cytoscape Web running on your machine, the host —
**nothing in the host repository is edited.**

**No Cytoscape Web on your machine?** Use the shared development host. Your app
is still served from your machine:

```bash
npx cross-env CYWEB_DEV_HOST=https://dev1.ndexbio.org/cytoscape npm run dev
```

The browser asks once whether the site may "access other apps and services on
this device". That is your dev server: click **Allow**.

## Developer Preview

The tooling is published at `0.x` while the host-side security work is
outstanding. An app runs inside Cytoscape Web with the host's full privileges —
no sandbox, no signature verification — so what "Preview" marks is a property of
the platform, not the maturity of this generator.

**An app runs in the host's own browser context** — same origin, DOM, storage and
network identity, with no sandbox and no signature verification. An app can read
the user's credentials. Install only apps you trust, and understand that
publishing one asks the same of your users.

There is no dist-tag gate: `npm create cytoscape-app` installs the current
release. The `0.x` version and this section are how the Preview status is
carried.

## License

MIT
