# Developing Apps for _[Cytoscape Web](https://github.com/cytoscape/cytoscape-web/)_

> ## ⚠️ Developer Preview
>
> The SDK and scaffolder are published at **`0.x`**. An app runs inside
> Cytoscape Web with **the host's full privileges — no sandbox, no signature
> verification**, so nothing here is ready to carry production work. That is a
> property of the platform today, not of this tooling.
>
> **An app runs inside Cytoscape Web with the host's full privileges** — same
> origin, DOM, storage and network identity. There is no sandbox and no
> signature verification, and an app can read the user's credentials. Install
> only apps you trust, and understand that asking someone to install yours asks
> the same of them.
>
> The API may change before `1.0`. What is missing before it can be called ready
> is host-side: app isolation, a capability API, and artifact integrity.

Reference implementations and documentation for building apps for
[Cytoscape Web](https://web.cytoscape.org).

- Targets Cytoscape Web **App API 1.0** ([`@cytoscape-web/api-types`](https://www.npmjs.com/package/@cytoscape-web/api-types))
- [Live examples](https://cytoscape.org/cytoscape-web-app-examples/)
- [`create-cytoscape-app`](https://www.npmjs.com/package/create-cytoscape-app) · [`@cytoscape-web/app-runtime`](https://www.npmjs.com/package/@cytoscape-web/app-runtime)

## Introduction

This repository is for third-party developers who want to build apps for
[Cytoscape Web](https://web.cytoscape.org).

You do not need to change the host source code. Your app is loaded by the host
through Module Federation (Vite). Apps can add:

- panel components in the right-side **App Panel**
- menu items in the **Apps** dropdown
- context menu actions for right-click workflows

> **Building a service app instead?** Cytoscape Web also supports *service
> apps*: web services that receive network or table data from Cytoscape Web and
> return a result for it to apply. They are not built with this repository; see
> the [service app specification](<https://github.com/cytoscape/cytoscape-web/wiki/Specification-for-Service-App-in-Cytoscape-Web-(draft-v2)>).

## Building with an AI assistant

Most apps are now written with a coding agent. Point it at the
[**cookbook**](cookbook/README.md): one file per task, such as "color nodes by a
numeric column" or "add nodes to a network". Each recipe is a function to copy
into your app, with a header that says what it changes and what not to do.

Every recipe compiles against the published API types, and has passed a case
in a running Cytoscape Web 1.1.0 and 1.1.1. Start at
[Using a recipe](cookbook/USING-RECIPES.md).

An agent that reads from the web can start at
[`llms.txt`](https://cytoscape.org/cytoscape-web-app-examples/llms.txt), an
index of every recipe with a link to each one. It also says how to scaffold a
new app without prompts, which checks to run, and how to hand over the install
link, so a prompt needs only its URL and what the app should do.
[`llms-full.txt`](https://cytoscape.org/cytoscape-web-app-examples/llms-full.txt)
puts the full text of "Using a recipe", the wiring files and every recipe in
one file. Every link in both files points to the commit they were generated
from.

A project made with `npm create cytoscape-app` already points its agent there.
Its `AGENTS.md` names `llms.txt`, so the agent finds the recipes without a copy
of this repository. That section arrived in `create-cytoscape-app` 0.4.3; in a
project made with an earlier version, add the `llms.txt` link to its
`AGENTS.md` yourself.

---

## Quick Start

```bash
npm create cytoscape-app my-app
cd my-app
npm run dev
```

The dev server prints the link that installs your app into a running local host:

```
  Cytoscape Web app myApp — http://localhost:6001

  Install it into http://localhost:5500/:
  http://localhost:5500/?installApp=http://localhost:6001/cyweb-app.json
```

Start a host (`npm run dev` in a [cytoscape-web](https://github.com/cytoscape/cytoscape-web)
checkout), open that link, and confirm the install. The app is on as soon as you
confirm; **Apps → Manage Apps...** lists it, with a switch to turn it off.

**Or skip the host checkout** and develop against the shared staging host, with
your app still on `localhost`. This works for an app without JSX, such as the
`menu` and `non-react` templates:

```bash
CYWEB_DEV_HOST=https://dev1.ndexbio.org/cytoscape npm run dev
```

The printed link then points at dev1. Your browser asks once for permission to
reach your own machine — click **Allow**; see
[getting-started §5d](guides/getting-started.md#5d-develop-against-a-shared-host)
for what that prompt says and what to do if you have already dismissed it.

> **Needs `@cytoscape-web/app-runtime` 0.2.0 or newer.** `0.1.0` ignores the
> variable *silently* — the banner still names `localhost:5500` and the app
> still loads the local host, which is the only tell.

> **Panels, and dialogs written in JSX, need a local host for now.** dev1 is a
> production build of the host, and React components served by `npm run dev` do
> not run in it: a panel shows "Plugin unavailable". A built and deployed app is
> not affected.
> [What you see, and why](guides/troubleshooting.md#a-shared-host-shows-plugin-unavailable-or-cant-detect-preamble).

**Nothing in the host repository is edited.** Your dev server serves a one-entry
app manifest at `/cyweb-app.json`, generated from your `package.json` on every
request, and the host has accepted `?installApp=` all along.

> **If it behaves like an older version, it probably is one.** `npm create` can
> run a cached copy of the scaffolder without checking the registry, so anyone
> who ran it before keeps that one. `npm create cytoscape-app@latest my-app`
> names the tag explicitly —
> [how to tell, and how to clear it](guides/troubleshooting.md#create-cytoscape-app-behaves-like-an-older-version).

> **Your app does not hot-reload inside the host.** Vite's HMR does not cross the
> federation boundary — that is a separate feature (`dev.remoteHmr`), off by
> default. Your dev server rebuilds the changed module immediately; reload the
> host page to pick it up.

### Working on this repository instead

If you want to run the four example apps rather than build your own:

```bash
git clone https://github.com/cytoscape/cytoscape-web.git
git clone https://github.com/cytoscape/cytoscape-web-app-examples.git

cd cytoscape-web-app-examples && npm install && npm run dev   # all four apps
cd ../cytoscape-web          && npm install && npm run dev    # the host, :5500
```

Then open `http://localhost:5500`. The dev server reads
`src/assets/apps.local.json`, which already lists them. What happens next
depends on the host's version:

- **Cytoscape Web 1.1.1 and later** turn all four on by themselves, except one
  you turned off earlier in this workspace: turn it back on under
  **Apps → Manage Apps...**. An app whose dev server is not running is
  reported when the host starts ("apps failed to load") and marked *failed*
  there: start its dev server and reload the page, or turn the app off.
- **Cytoscape Web 1.1.0** starts them off: enable one under
  **Apps → Manage Apps...**.

### Publishing to the public Cytoscape Web site

Through the [Cytoscape App Store](https://apps.cytoscape.org/apps/platform/web/).
Build the archive first:

```bash
npm run build:zip     # writes <appId>-<version>.zip
```

Then open <https://apps.cytoscape.org/submit/select_platform>, choose
**Cytoscape Web - Bundle**, sign in with a Google account and upload the zip.
The Store reviews a submission before publishing it, and hosts the files itself,
so you need no server of your own. A published listing has an **Install in
Cytoscape Web** button, which opens <https://web.cytoscape.org> and asks the user
to confirm.

**A review is not a sandbox.** An app from the Store runs with the host's full
privileges, like any other; the banner at the top applies to it too.

What to fill in before you submit:
[getting-started §5b](guides/getting-started.md#5b-package-for-the-app-store).

---

## Build Your First App

```bash
npm create cytoscape-app my-app
cd my-app
```

That is the whole setup — it installs dependencies and leaves a project that
builds, verifies and tests as it stands. Add `--yes` with `--id`, `--port` and
`--template` to skip the prompts entirely; every prompt has a flag, so an agent
can drive it without a terminal.

> Prefer to start from a worked example? `cp -r project-template my-app` still
> works and gives you the same shape by hand.

Then two things:

**1. Your identity, in `package.json`.** Written once, and read from there by
the build, by the app config, and by the install manifest:

```json
{
  "name": "@you/my-app",
  "version": "0.1.0",
  "description": "What your app does — shown in Manage Apps",
  "cyweb": { "id": "myApp", "displayName": "My App", "port": 6001 }
}
```

`cyweb.id` is the Module Federation container name, the `CyApp.id` and the id
the host registers, all at the same time.

**2. Your app, in `src/`.** Replace the panel and menu components, and adjust
`resources` in `src/MyApp.tsx`. `vite.config.ts` is three lines and needs no
edits.

Then `npm run dev`. It prints the link that installs your app into a running
local host:

```
  Cytoscape Web app myApp — http://localhost:6001

  Install it into http://localhost:5500/:
  http://localhost:5500/?installApp=http://localhost:6001/cyweb-app.json
```

**Nothing in the host repository is edited.** The dev server serves a one-entry
manifest at `/cyweb-app.json`, generated from your `package.json` on each
request, and the host has accepted `?installApp=` all along.

See [project-template/README.md](project-template/README.md) for details.

---

## App Entry Point

Every app exports one `CyAppWithLifecycle` object:

```typescript
import { lazy } from 'react'
import { CyAppWithLifecycle } from 'cyweb/ApiTypes'
// Identity, from the `cyweb` block and the standard fields in package.json.
// Do NOT `import packageJson from '../package.json'` — that pulls the whole
// file, devDependencies included, into your browser bundle to read one string.
// `cyweb-app verify` fails a build that does.
import { description, displayName, id, version } from 'virtual:cyweb-app-meta'

export const MyApp: CyAppWithLifecycle = {
  // Written once, in package.json:
  //   "cyweb": { "id": "myApp", "displayName": "My App", "port": 6001 }
  // `id` is the Module Federation container name, this CyApp's id and the id
  // the host registers, all at the same time.
  id,
  name: displayName,
  description,
  version,
  apiVersion: '1.0',

  // Declarative resource registration — panels and menu items
  resources: [
    {
      slot: 'right-panel',
      id: 'MyPanel',
      title: 'My Panel',
      component: lazy(() => import('./components/MyPanel')),
    },
    // An 'apps-menu' entry is plain data: the host renders the row and
    // closes the dropdown itself. Put any UI behind it in a dialog opened
    // from onClick via apis.dialog.open({ title, render }).
    {
      slot: 'apps-menu',
      id: 'MyMenuItem',
      label: 'My Action',
      onClick: (apis) => {
        apis.network.createNetworkFromEdgeList({ name: 'Example', edgeList: [['A', 'B']] })
      },
    },
  ],

  // Context menus and event listeners — registered in mount()
  mount(context) {
    context.apis.contextMenu.addContextMenuItem({
      label: 'My App: Log Node Info',
      targetTypes: ['node'],
      handler: (ctx) => {
        const result = context.apis.element.getNode(ctx.networkId, ctx.id!)
        if (result.success) console.info('Node:', result.data)
      },
    })
  },
  unmount() {
    /* clean up event listeners only — context menus are auto-cleaned */
  },
}
```

---

## Documentation Map

### Developer Guides

| Guide                                                    | Topics                                      |
| -------------------------------------------------------- | ------------------------------------------- |
| [Getting Started](guides/getting-started.md)             | Scaffold, configure, register, run          |
| [Architecture Overview](guides/architecture-overview.md) | Module Federation, type system, API layers  |
| [Registration Patterns](guides/registration-patterns.md) | Panels, menus, context menus, upsert, batch |
| [Lifecycle & Cleanup](guides/lifecycle-and-cleanup.md)   | mount/unmount, auto-cleanup, re-enable      |
| [Troubleshooting](guides/troubleshooting.md)             | Build errors, runtime errors, FAQ           |
| [Cookbook](cookbook/README.md)                           | One recipe per task, verified in a host     |

### API Reference

| Resource                                                                                                                                                                                  | Description                                                                                |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| [**App API Reference**](https://github.com/cytoscape/cytoscape-web/blob/v1.1.1/src/app-api/api_docs/Api.md)                                                                               | Complete reference for all domain APIs, ResourceApi, Event Bus, error codes, and lifecycle |
| [`@cytoscape-web/api-types`](https://www.npmjs.com/package/@cytoscape-web/api-types) ([README](https://github.com/cytoscape/cytoscape-web/blob/development/packages/api-types/README.md)) | TypeScript types package — install for IDE support                                         |
| [CHANGELOG](https://github.com/cytoscape/cytoscape-web/blob/development/packages/api-types/CHANGELOG.md)                                                                                  | Version history for the types package                                                      |

The reference is linked at the 1.1.1 release. The same file on the host's
`development` branch already describes methods that no released host has.

### Specifications (Advanced)

| Spec                                                                                                                                                                                       | Scope                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------- |
| [App API Specification](https://github.com/cytoscape/cytoscape-web/blob/development/docs/design/module-federation/specifications/app-api-specification.md)                                 | Full 2000-line spec for all 10 domain APIs            |
| [Resource Registration Specification](https://github.com/cytoscape/cytoscape-web/blob/development/docs/design/module-federation/specifications/app-resource-registration-specification.md) | Slot model, lifecycle, cleanup, error boundaries      |
| [Registration Minimal App Example](https://github.com/cytoscape/cytoscape-web/blob/development/docs/design/module-federation/examples/app-resource-registration-minimal-app.md)            | End-to-end code walkthrough of all registration paths |

---

## Available APIs

All API methods return `ApiResult<T>`. Always check `result.success` before reading `result.data`.

| API                | Import                 | Purpose                                                              |
| ------------------ | ---------------------- | -------------------------------------------------------------------- |
| **WorkspaceApi**   | `cyweb/WorkspaceApi`   | Current network ID, workspace info, switch network                   |
| **ElementApi**     | `cyweb/ElementApi`     | Create/delete nodes and edges, graph traversal queries               |
| **NetworkApi**     | `cyweb/NetworkApi`     | Create/delete networks, import CX2                                   |
| **SelectionApi**   | `cyweb/SelectionApi`   | Read and mutate the current selection                                |
| **ViewportApi**    | `cyweb/ViewportApi`    | Fit the view to the network, read and write node positions           |
| **TableApi**       | `cyweb/TableApi`       | Read and write node/edge attribute tables                            |
| **VisualStyleApi** | `cyweb/VisualStyleApi` | Set defaults, bypasses, and mappings                                 |
| **LayoutApi**      | `cyweb/LayoutApi`      | Run layout algorithms                                                |
| **ExportApi**      | `cyweb/ExportApi`      | Export network as CX2                                                |
| **PanelApi**       | `cyweb/PanelApi`       | Open a side pane and select a tab in it (`panel.open`)               |
| **ScopedApi**      | `cyweb/ScopedApi`      | The domain APIs bound to one network (`useScopedApi(networkId?)`)    |
| **AppDataApi**     | `cyweb/AppDataApi`     | Per-app key/value storage keyed to a network                         |
| **EventBus**       | `cyweb/EventBus`       | Subscribe to host events (`useCyWebEvent`)                           |
| **AppIdContext**   | `cyweb/AppIdContext`   | Per-app context (`useAppContext`): the app's own `apis`              |
| **ApiTypes**       | `cyweb/ApiTypes`       | TypeScript types for all of the above                                |

### Available Events

| Event               | Fires when                                                                 |
| ------------------- | -------------------------------------------------------------------------- |
| `network:created`   | A new network is added to the workspace                                    |
| `network:deleted`   | A network is removed                                                       |
| `network:changed`   | Nodes or edges are added to or removed from an existing network            |
| `network:switched`  | The current network changes — its data may not be loaded yet              |
| `network:loaded`    | A network's tables and view are readable; re-read data that failed on the switch |
| `selection:changed` | Node or edge selection changes                                             |
| `layout:started`    | A layout algorithm begins                                                  |
| `layout:completed`  | A layout algorithm finishes successfully                                   |
| `style:changed`     | A visual style property changes                                            |
| `style:switched`    | A network's active named style changes                                     |
| `data:changed`      | Node or edge attribute data changes                                        |

### Non-React Access

Outside React components, the same APIs are available via `window.CyWebApi`:

```javascript
const api = await window.CyWebApi.whenReady() // resolves at once if already ready
const result = api.workspace.getCurrentNetworkId()
// ...
```

`window.CyWebApi` exists before the host has finished starting, so await
`whenReady()` rather than calling it directly. Prefer it to the one-shot
`cywebapi:ready` event, which a listener added after startup never receives.

> Note: `window.CyWebApi` has no `resource`, `dialog` or `appData`, and its
> `contextMenu`, `nodeGraphics` and `panel` are anonymous: not tied to an app,
> so nothing they register is removed when an app is disabled. Use the per-app
> `apis` instead — `context.apis` in `mount()`, or `useAppContext()?.apis` in a
> component.

---

## Example Apps

| Example                                    | Best for                                              | Details                                |
| ------------------------------------------ | ----------------------------------------------------- | -------------------------------------- |
| [project-template/](project-template/)     | Your first app — panel, menu action, and context menu | [README](project-template/README.md)   |
| [hello-world/](hello-world/)               | Full API coverage — 13 examples covering all APIs     | [README](hello-world/README.md)        |
| [network-statistics/](network-statistics/) | **Non-React** — graph traversal, event-driven logging | [README](network-statistics/README.md) |
| [network-workflows/](network-workflows/)   | CX2 import, Jupyter integration, menu workflows       | [README](network-workflows/README.md)  |

Recommended reading order: project-template → hello-world → network-statistics → network-workflows

---

## Type Setup

Install the types package for IDE support:

```bash
npm install --save-dev @cytoscape-web/api-types @cytoscape-web/app-runtime
```

Reference both packages' bundled declarations from your `tsconfig.json` so
TypeScript resolves the `cyweb/*` ambient modules and `virtual:cyweb-app-meta`:

```json
{
  "include": ["src/**/*"],
  "compilerOptions": {
    "moduleResolution": "bundler",
    "types": ["@cytoscape-web/api-types", "@cytoscape-web/app-runtime/meta"]
  }
}
```

> Listing them in `types` is what pulls in the ambient `cyweb/*` and
> `virtual:cyweb-app-meta` declarations — the same mechanism `vite/client` uses. Do **not** set `typeRoots`: the example apps used to point it
> at `./node_modules/@types`, a directory that does not exist in a workspace,
> and setting it suppresses the default lookup that actually finds the types.
> See any of the example apps' `tsconfig.json` for a working reference.

---

## Development Commands

```bash
npm run dev                     # run all workspaces concurrently
npm run dev:hello-world         # run one app
npm run dev:network-statistics
npm run dev:network-workflows
npm run dev:project-template
npm run build                   # build all workspaces
npm run deploy                  # build and copy each workspace's dist/ into docs/
```

### Verification

```bash
npm run verify:federation       # the built dist/ has the right federation shape
npm run preflight:host -- <hostUrl>              # the host publishes a usable descriptor
npm run preflight:apps -- <hostUrl> <appsBase>   # the PUBLISHED apps load in that host
```

The three cover different layers, and the gap between the first two is why the
third exists. `verify:federation` reads `dist/`, `preflight:host` reads the
host — so a fault in the **serving layer** between them is invisible to both. That is not
hypothetical: GitHub Pages ran this repo's `docs/` through Jekyll, which drops
`_`-prefixed paths, and silently 404'd the `_virtual_mf-*` chunk every app
imports first while both other checks stayed green.

`preflight:apps` loads each published app through a real dynamic `import()`
inside a real host page, so transitive chunk fetches, CORS and MIME are the real
ones. `-- --selftest` proves it can still fail.

---

## Deprecated APIs

Older examples used direct store imports. They still work, but new apps should
use the App API hooks instead — they return `ApiResult<T>` and provide a
stable, documented contract. See
[Architecture Overview &rarr; Host Exposes Reference](guides/architecture-overview.md#host-exposes-reference)
for the full list of legacy `cyweb/*Store` exposes.

| Deprecated pattern  | Recommended replacement |
| ------------------- | ----------------------- |
| `useNetworkStore`   | `useNetworkApi`         |
| `useTableStore`     | `useTableApi`           |
| `useWorkspaceStore` | `useWorkspaceApi`       |
