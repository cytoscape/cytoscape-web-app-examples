# Architecture Overview

This document explains how Cytoscape Web apps connect to the host, and lists the
APIs and events an app can use. It is reference material, for people who write or
review app code and for their coding agents. To build an app without writing the
code, see [Build an App with a Coding Agent](./build-with-an-agent.md).

---

## Module Federation

Cytoscape Web uses **Module Federation** (both sides build with Vite) to load
plugins at runtime without rebuilding the host. The host exposes shared modules; plugins consume
them via the `cyweb/` import prefix.

```
┌─────────────────────────────┐     ┌─────────────────────────┐
│  Host (cyweb, port 5500)    │     │  Plugin (myApp, port X) │
│                             │     │                         │
│  remoteEntry.js ◄───────────┼─────┤  remoteEntry.js         │
│                             │     │                         │
│  Shared: React, MUI, etc.   │────►│  Consumed at runtime    │
│                             │     │                         │
│  exposes:                   │     │  exposes:               │
│    cyweb/ElementApi          │     │    ./AppConfig          │
│    cyweb/NetworkApi          │     │                         │
│    cyweb/AppIdContext        │     │  remotes:               │
│    cyweb/EventBus            │     │    cyweb → host URL     │
│    ...                      │     │                         │
└─────────────────────────────┘     └─────────────────────────┘
```

### Shared Singletons

Five packages are provided by the host as shared singletons: `react`,
`react-dom`, `@mui/material`, `@emotion/react` and `@emotion/styled`.
`defineCyWebApp` declares all five for you, with `singleton: true` **and
`import: false`**; you add nothing to `vite.config.ts`.

`import: false` is what makes your app bundle no copy at all. Without it the
plugin emits a local fallback for each package — and those fallbacks are
*statically* imported by your exposed module, so they are downloaded and parsed
on every load even when the host's instance is the one actually used. Measured
on `project-template`: 92 kB of browser JavaScript with `import: false`,
**800 kB without**, of which MUI alone is 674 kB.

Both Emotion packages matter as much as MUI. MUI is built on Emotion, so an app
that shares MUI but not Emotion gets a second Emotion cache — duplicated styles
and a panel that ignores the host's theme.

> **Import from the root barrel.** `import { Box } from '@mui/material'`, never
> `import Box from '@mui/material/Box'`. Share keys are matched exactly, and
> MUI subpaths are not in the plugin's known-subpath list, so a subpath import
> bundles MUI into your app instead of resolving the host's. React works either
> way, which is exactly why this defect hides, so the build fails when it finds
> MUI in your bundle.

### App Discovery

The host discovers apps from a **manifest**: a JSON array of entries, each
naming an app and the `remoteEntry.js` to load it from.

```json
[
  {
    "id": "myApp",
    "name": "My App (display name)",
    "url": "http://localhost:6001/remoteEntry.js",
    "version": "0.1.0"
  }
]
```

There are three ways the host gets one, and **none of them requires editing a
file in the host repository**:

| Route | When |
| --- | --- |
| `?installApp=<manifestUrl>` deep link | Development: your dev server serves this manifest at `/cyweb-app.json`, generated from your `package.json` per request, and prints the link on startup. The App Store too: its **Install in Cytoscape Web** button opens the same kind of link |
| **Apps → Manage Apps... → Install from URL** | The same thing by hand, one app at a time |
| **Apps → Manage Apps... → Manifest Source** | Point the host at a catalog of several apps |

A deployment can also ship an `apps.json` of its own. That list belongs to
whoever runs the deployment, and from Cytoscape Web 1.1.1 every app in it is on
by default for every user. You do not ask to be added to the public site's list:
your app gets there through the
[App Store](./getting-started.md#5b-package-for-the-app-store).

`id` is the unique identifier, and it has to match the Module Federation
container name and your `CyApp.id`. You do not keep those in step by hand:
`defineCyWebApp` reads all three from the `cyweb` block in `package.json`, and
so does the generated manifest.

### How your app finds the host

Your app imports `cyweb/*`, so its Module Federation runtime needs the host's
`remoteEntry.js` URL. That URL is **not compiled into your build**.

The host knows its own entry URL exactly — its base comes from its
`config.json` — so it publishes it at boot:

```js
Object.defineProperty(window, '__CYWEB_HOST__', {
  value: Object.freeze({
    name: 'cyweb',
    remoteEntry: 'https://<host>/remoteEntry.js',
    apiVersion: '1.0',
  }),
  writable: false,
  configurable: false,
})
```

The property flags are part of the contract, not decoration: a plain assignment
would freeze the *value* while leaving `window.__CYWEB_HOST__` itself writable
and configurable, and this repository's `npm run preflight:host` checks all
three. Immutability is promised because the federation runtime caches a remote's
`Module` against the `remoteInfo` it was created with — a descriptor that changed
after a remote had loaded could not reach that remote anyway, so the host says so
rather than implying an update path that does not exist.

The Module Federation runtime plugin that `defineCyWebApp` registers for you —
it lives in `@cytoscape-web/app-runtime`, not in your sources — reads that
during the runtime's `beforeInit` hook and substitutes it before any remote
resolves. A production
build compiles in a **sentinel** (`cyweb:__CYWEB_HOST_REQUIRED__`) rather than
a URL, so if the descriptor is missing the app throws a named error instead of
quietly trying to reach a `localhost` address on the end user's machine.

The consequence worth knowing: **one build of your app works against any
Cytoscape Web deployment** — production, a staging instance, or a colleague's
local host. You do not rebuild per target.

---

## API Layers

The host provides two API layers with different scopes:

### 1. `window.CyWebApi` — Global API (CyWebApiType)

Available everywhere — browser console, browser extensions, non-React code.

```typescript
interface CyWebApiType {
  element: ElementApi
  network: NetworkApi
  selection: SelectionApi
  viewport: ViewportApi
  table: TableApi
  visualStyle: VisualStyleApi
  layout: LayoutApi
  export: ExportApi
  workspace: WorkspaceApi
  contextMenu: ContextMenuApi    // anonymous — no appId tracking
  nodeGraphics: NodeGraphicsApi  // anonymous — no appId tracking
  panel: PanelApi                // anonymous — no preference for your own tab
}
```

- Does **NOT** include `resource`, `dialog` or `appData`: those exist only per app
- `contextMenu`, `nodeGraphics` and `panel` are anonymous. Nothing registered through
  them is removed when your app is disabled, and `panel.open` may select another app's
  tab when tab ids collide
- Await `window.CyWebApi.whenReady()` before using it: the object exists before the host
  has finished starting

### 2. `AppContext.apis` — Per-App API (AppContextApis)

Available inside `mount()` and plugin React components via `useAppContext()`.

```typescript
interface AppContextApis extends CyWebApiType {
  readonly resource: ResourceApi          // per-app resource registration
  readonly contextMenu: ContextMenuApi    // per-app, removed on disable
  readonly nodeGraphics: NodeGraphicsApi  // per-app, removed on disable
  readonly appData: AppDataApi            // per-app storage, KEPT on disable
  readonly dialog: DialogApi              // per-app, closed on disable
  readonly panel: PanelApi                // prefers your own tab on id collisions
}
```

- These six domains are **owner-bound**: each is replaced with an implementation bound
  to your app's ID (`buildPerAppApis` in the host)
- `resource` is bound to your app's ID — you cannot register resources
  under another app
- `contextMenu` items and `nodeGraphics` hooks carry your app's ID and are removed
  automatically when your app is disabled; open dialogs are closed
- `appData` entries are deliberately **not** removed on disable — call `appData.remove()`
  to discard them
- Use these through `context.apis` or `useAppContext()?.apis`, never through
  `window.CyWebApi`: the types are the same, so the compiler cannot tell you

### When to Use Which

| Scenario | Use |
|----------|-----|
| Inside a React component | `useAppContext()?.apis` (it is `null` outside the host) |
| Inside `mount()` / `unmount()` | `context.apis` (from mount parameter) |
| Browser console debugging | `window.CyWebApi` |
| Browser extension / non-React | `window.CyWebApi` |

---

## Type System

### @cytoscape-web/api-types

All public types are published as an npm package:

```bash
npm install --save-dev @cytoscape-web/api-types
```

This provides:
- **API interfaces** — `ElementApi`, `NetworkApi`, `ResourceApi`, etc.
- **Data types** — `IdType`, `CyNetwork`, `Table`, `NetworkView`, etc.
- **Result types** — `ApiResult<T>`, `ApiError`
- **App types** — `CyApp`, `CyAppWithLifecycle`, `AppContext`, `AppContextApis`
- **MF declarations** — TypeScript module declarations for `cyweb/*` imports

### ApiResult<T> — Discriminated Union

All API functions return `ApiResult<T>`, never throw:

```typescript
type ApiResult<T = void> = ApiSuccess<T> | ApiFailure

// Check with .success flag (discriminated union)
const result = apis.element.getNode(networkId, nodeId)
if (result.success) {
  console.log(result.data.attributes, result.data.position)
} else {
  console.error(result.error.code, result.error.message)
}
```

### Error Codes

`result.error` is `{ code, severity, message }`. The code is a short string; the
message says what went wrong in words. The ones you are most likely to meet:

| `code` | Name in the host | Meaning |
|--------|------------------|---------|
| `APP1` | `AppCodes.NETWORK_NOT_FOUND` | No network with that id |
| `APP2` | `AppCodes.NO_CURRENT_NETWORK` | No network is open |
| `APP3` | `AppCodes.OPERATION_FAILED` | An unexpected error inside the host |
| `APP9` | `AppCodes.INVALID_INPUT` | A bad argument, such as an empty label |
| `GL1` | `ElementCodes.NODE_NOT_FOUND` | No node with that id |
| `GL2` | `ElementCodes.EDGE_NOT_FOUND` | No edge with that id |
| `AC6` | `TableCodes.COLUMN_ALREADY_EXISTS` | The table already has that column |

```typescript
const result = apis.element.getNode(networkId, nodeId)
if (!result.success && result.error.code === 'GL1') {
  // the node was deleted in the meantime
}
```

The host's [error code reference](https://github.com/cytoscape/cytoscape-web/blob/v1.1.1/src/app-api/api_docs/ErrorCodes.md)
lists every code and the methods that return it.

> **Compare with the string.** `cyweb/ApiTypes` also has the names as values
> (`AppCodes`, `ElementCodes`, `TableCodes`, `StyleCodes`), and helpers such as
> `isOk()`. Those load from the running host, so reading one in `mount()` can
> throw: it may not have arrived yet. Importing one in a file that loads together
> with `src/index.ts` also makes a generated project's `npm test` fail with
> "Cannot find package 'cyweb/ApiTypes'". `import type` has neither problem.

---

## Event Bus

The host dispatches DOM `CustomEvent`s for app-level state changes.
Subscribe in components with `useCyWebEvent` or in `mount()` with
`window.addEventListener`.

### Available Events

| Event | Payload | Fired When |
|-------|---------|------------|
| `network:created` | `{ networkId }` | A new network is created |
| `network:deleted` | `{ networkId }` | A network is deleted |
| `network:changed` | `{ networkId, addedNodeIds, removedNodeIds, addedEdgeIds, removedEdgeIds }` | Nodes or edges are added to or removed from an existing network |
| `network:switched` | `{ networkId, previousId }` | Active network changes — its data may not be loaded yet |
| `network:loaded` | `{ networkId }` | A network's tables and view are readable; re-read data that failed on the switch |
| `selection:changed` | `{ networkId, selectedNodes, selectedEdges }` | Selection updates |
| `layout:started` | `{ networkId, algorithm }` | Layout begins |
| `layout:completed` | `{ networkId, algorithm }` | Layout finishes successfully (a failure fires no event) |
| `style:changed` | `{ networkId, property }` | Visual style changes |
| `style:assigned` | `{ networkId, styleId, previousStyleId }` | A network is given another style. On Cytoscape Web 1.1.1 and earlier this event is named `style:switched` |
| `data:changed` | `{ networkId, tableType, rowIds, addedColumns, removedColumns }` | Node/edge data modified |

### Usage in Components (Recommended)

```typescript
import { useCyWebEvent } from 'cyweb/EventBus'

function MyComponent() {
  useCyWebEvent('network:switched', (detail) => {
    console.log('Switched to network:', detail.networkId)
  })
}
```

### Usage in mount() (for app-scoped listeners)

```typescript
mount(context: AppContext) {
  const handler = (e: Event) => {
    const { networkId } = (e as CustomEvent).detail
    console.log('Network switched:', networkId)
  }
  window.addEventListener('network:switched', handler)
  // Store handler reference for cleanup in unmount()
}
```

---

## Host Exposes Reference

These modules are available via the `cyweb/` prefix:

| Module | Import Example | Description |
|--------|---------------|-------------|
| `cyweb/ApiTypes` | `import type { IdType } from 'cyweb/ApiTypes'` | All public types |
| `cyweb/ElementApi` | `import { useElementApi } from 'cyweb/ElementApi'` | Node/edge CRUD + graph traversal |
| `cyweb/NetworkApi` | `import { useNetworkApi } from 'cyweb/NetworkApi'` | Network operations |
| `cyweb/SelectionApi` | `import { useSelectionApi } from 'cyweb/SelectionApi'` | Selection state |
| `cyweb/ViewportApi` | `import { useViewportApi } from 'cyweb/ViewportApi'` | Fit the view, read and write node positions |
| `cyweb/TableApi` | `import { useTableApi } from 'cyweb/TableApi'` | Node/edge table data |
| `cyweb/VisualStyleApi` | `import { useVisualStyleApi } from 'cyweb/VisualStyleApi'` | Visual mappings |
| `cyweb/LayoutApi` | `import { useLayoutApi } from 'cyweb/LayoutApi'` | Layout algorithms |
| `cyweb/ExportApi` | `import { useExportApi } from 'cyweb/ExportApi'` | CX2 export (there is no image export) |
| `cyweb/WorkspaceApi` | `import { useWorkspaceApi } from 'cyweb/WorkspaceApi'` | Workspace state |
| `cyweb/PanelApi` | `import { usePanelApi } from 'cyweb/PanelApi'` | Open a side pane and select a tab in it |
| `cyweb/ScopedApi` | `import { useScopedApi } from 'cyweb/ScopedApi'` | The domain APIs bound to one network |
| `cyweb/AppDataApi` | `import { useAppDataApi } from 'cyweb/AppDataApi'` | Per-app key/value storage keyed to a network |
| `cyweb/AppIdContext` | `import { useAppContext } from 'cyweb/AppIdContext'` | Per-app context: the app's own `apis` |
| `cyweb/EventBus` | `import { useCyWebEvent } from 'cyweb/EventBus'` | Event subscriptions |

> **Legacy exposes** (`cyweb/NetworkStore`, `cyweb/TableStore`, etc.) are
> internal Zustand stores. Prefer the API hooks above — they return
> `ApiResult<T>` and provide a stable, documented contract. In older code,
> replace `useNetworkStore` with `useNetworkApi`, `useTableStore` with
> `useTableApi`, and `useWorkspaceStore` with `useWorkspaceApi`.

### Full Reference

| Document | Covers |
|----------|--------|
| [App API reference](https://github.com/cytoscape/cytoscape-web/blob/v1.1.1/src/app-api/api_docs/Api.md) | Every method and event, error codes, and the lifecycle |
| [`@cytoscape-web/api-types`](https://www.npmjs.com/package/@cytoscape-web/api-types) ([changelog](https://github.com/cytoscape/cytoscape-web/blob/development/packages/api-types/CHANGELOG.md)) | The TypeScript declarations |
| [App API specification](https://github.com/cytoscape/cytoscape-web/blob/development/docs/design/module-federation/specifications/app-api-specification.md) | The design of the domain APIs |
| [Resource registration specification](https://github.com/cytoscape/cytoscape-web/blob/development/docs/design/module-federation/specifications/app-resource-registration-specification.md) ([minimal app](https://github.com/cytoscape/cytoscape-web/blob/development/docs/design/module-federation/examples/app-resource-registration-minimal-app.md)) | Slots, lifecycle, cleanup and error boundaries |

The reference is linked at the 1.1.1 release. The same file on the host's
`development` branch already describes methods that no released host has.

---

## Next Steps

- [Getting Started](./getting-started.md) — Scaffold and run a new app
- [Resource Registration Patterns](./registration-patterns.md) — Panels, menus, context menus
- [App Lifecycle & Cleanup](./lifecycle-and-cleanup.md) — mount/unmount patterns
- [Troubleshooting & FAQ](./troubleshooting.md) — Common issues and solutions
