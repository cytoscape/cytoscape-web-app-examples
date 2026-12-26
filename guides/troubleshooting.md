# Troubleshooting & FAQ

Common issues and solutions for Cytoscape Web app developers.

If you work with a coding agent, paste the message you see to it, together with
the link to this page.

---

## Build & Configuration Errors

### "Cannot find module 'cyweb/…' or its corresponding type declarations"

The same error (TS2307) can name `virtual:cyweb-app-meta`.

**Cause:** TypeScript does not see the declarations of the `cyweb/*` modules, or
of the module your app's identity comes from. A project made by the scaffolder
is set up already.

**Fix:** Install both packages and list both in your `tsconfig.json`:

```bash
npm install --save-dev @cytoscape-web/api-types @cytoscape-web/app-runtime
```

```jsonc
{
  "include": ["src/**/*"],
  "compilerOptions": {
    "moduleResolution": "bundler",
    "types": ["@cytoscape-web/api-types", "@cytoscape-web/app-runtime/meta"]
  }
}
```

Listing them in `types` is what pulls in their ambient declarations: `cyweb/*`
from the first, `virtual:cyweb-app-meta` from the second. Do **not** set
`typeRoots`: the examples used to point it at `./node_modules/@types`, a
directory that does not exist in a workspace, and setting it suppresses the
default lookup that would have found the types. See any of the example apps'
`tsconfig.json` for a working reference.

### "Cannot find package 'cyweb/…'" in `npm test`

**Cause:** The `cyweb/*` modules exist only in a running host, and a test has
none. The generated test loads `src/index.ts` with every file it imports, and
one of them imports a `cyweb/*` hook. Usually that is the body of a dialog,
imported at the top of `src/menuActions.tsx`. The app builds, and works in the
host.

**Fix:** Load the component with `lazy`, as a panel is. The host shows a spinner
until it is there:

```tsx
import { lazy } from 'react'

const ExportForm = lazy(() => import('./components/ExportForm'))
```

Or do without the hook: pass the component the `apis` that `onClick` receives.

If the package is `cyweb/ApiTypes`, use `import type`, and write a value out as
the types spell it: `'nodeBackgroundColor'`, not
`VisualPropertyName.NodeBackgroundColor`. The imported value would fail in the
host too, if `mount()` used it: it is not loaded yet at that point.

### "Shared dependency "@emotion/styled" … is not installed locally"

**Harmless.** `npm run dev` and `npm run build` print it:

```
[Module Federation] Shared dependency "@emotion/styled" has import: false but is not installed locally.
  Named imports (e.g. import { ... } from '@emotion/styled') will not work in production builds.
  Install it as a devDependency to enable named export detection.
```

**Cause:** The package is installed: the scaffolder adds it. It has a default
export and no named ones. The federation plugin looks for named exports, finds
none, and reports the package as missing.

**Fix:** None is needed. The host provides the package when your app runs.

### "The bundle at … exports no AppConfig"

**Cause:** `src/index.ts` has no default export. A common way to get there is an
async bootstrap file, `import('./bootstrap')`: the usual fix for Webpack's "Shared
module is not available for eager consumption". These apps are built with Vite,
do not have that problem, and lose their default export to that fix.

**Fix:** `src/index.ts` is one line, and needs no bootstrap file:

```typescript
export { MyApp as default } from './MyApp'
```

### "The bundle declares the id … but the catalog lists …"

**Cause:** The federation container name, your `CyApp.id` and the id the host
registered are not the same string. The host refuses to load an app whose
`CyApp.id` does not match the id it registered. If several apps fail at once, the
message only counts them ("2 apps failed to load"); **Apps → Manage Apps...**
shows the reason for each.

**Fix:** They come from one place — the `cyweb` block in `package.json`:

```json
"cyweb": { "id": "myApp", "displayName": "My App", "port": 6001 }
```

`defineCyWebApp` uses `cyweb.id` as the federation name, your app reads it from
`virtual:cyweb-app-meta`, and the dev install manifest is generated from it. If
they disagree, something is not reading it:

- Does `src/MyApp.tsx` still hardcode `id: 'myApp'` instead of importing it?
- Did you install this app under an older id, before renaming it? Uninstall it
  in **Apps → Manage Apps...** and open the printed install link again — the host
  keeps what it installed, not what your dev server now serves.

### The app "loads" but nothing happens, and there is no error

**Cause:** the `cyweb` remote is missing `type: 'module'`. `defineCyWebApp` sets
it, so this happens only with a `federation()` block written by hand.

The host is a Vite build and emits an **ESM** `remoteEntry.js`. The plugin's
default remote type is `'var'` — a Webpack-style global — and against an ESM
entry that resolves **no exports at all**. The runtime finds no `init`/`get`,
the remote never registers, and nothing throws. This is the least legible
failure in the whole setup, which is why the build verifier checks for it.

**Fix:** use `defineCyWebApp`. If you must keep your own block, use the object
form, not the string shorthand:

```typescript
remotes: {
  cyweb: {
    type: 'module',          // ← without this it silently does nothing
    name: 'cyweb',
    entryGlobalName: 'cyweb',
    shareScope: 'default',
    entry: /* … */,
  },
}
```

`npm run build && npx cyweb-app verify` asserts this against the built output.

### "This app must be loaded by Cytoscape Web: window.__CYWEB_HOST__ is missing or invalid"

**Cause:** your production build is running against a host that does not
publish the host descriptor, or is not running inside a Cytoscape Web host at
all.

A production build deliberately compiles in a sentinel instead of a host URL,
so the runtime plugin throws this named error rather than silently attempting to
reach `localhost:5500` — which, on a deployed app, would mean the **end user's
own machine**.

**Check, in order:**

1. Is the app being opened inside a running Cytoscape Web page? A production
   `remoteEntry.js` cannot be loaded standalone.
2. Does that host publish the descriptor? In the browser console:
   `window.__CYWEB_HOST__` should be a frozen object with `name: 'cyweb'` and
   an absolute `remoteEntry` URL. A host predating this feature has no such
   global and cannot load Vite-built apps.
3. Are you still going through `defineCyWebApp`? It registers the runtime
   plugin for you, and a config that assembles `federation()` by hand without
   `runtimePlugins` leaves the resolver inert — identical symptom. `npx
   cyweb-app verify` asserts the resolver is present in the built output, which
   is the fastest way to tell.

---

## Runtime Errors

### "Failed to install app from …: Failed to fetch"

The browser refused the host's request to your dev server. **Two unrelated
causes produce this identical message**, so check the console first — it names
which one:

| Console says | Cause |
| --- | --- |
| `Permission was denied … loopback address space` | the local-network permission, below |
| `net::ERR_UNSAFE_PORT` | your dev server is on a port browsers refuse |

#### `net::ERR_UNSAFE_PORT` — the port

Browsers refuse to load `http://` from a set of ports whatever is listening;
`6000` (X11) is the one that catches people. **The host cannot fetch from such a
port either**, so the app never installs.

Change `cyweb.port` in your `package.json` to something outside that list —
`6001` and up are fine — and restart the dev server. `create-cytoscape-app`
0.3.0 and newer will not pick or accept one of these ports; earlier versions
defaulted to `6000`.

#### The local-network permission

This happens when the host is *not* on localhost — a shared host such as
`https://dev1.ndexbio.org/cytoscape` — and you have not granted, or have
previously blocked, permission for it to reach your machine. In the console:

```
Access to fetch at 'http://localhost:6001/cyweb-app.json' from origin
'https://dev1.ndexbio.org' has been blocked by CORS policy:
Permission was denied for this request to access the loopback address space.
```

**Fix:** allow it. On the first attempt the browser asks:

```
  dev1.ndexbio.org wants to
  🖥  Access other apps and services on this device
                              [ Block ]   [ Allow ]
```

**If no prompt appears, you have already answered it.** The decision is
remembered **per site, not per port**, and this host raises the same prompt for
its Cytoscape Desktop integration — so a Block clicked long ago, for an
unrelated reason, still applies. Reset it from the icon at the left of the
address bar, reload, and choose Allow.

No server header fixes this: the request is stopped before it is sent, so CORS
headers on your dev server have nothing to answer. See
[getting-started §5d](getting-started.md#5d-develop-against-a-shared-host).

### A shared host shows "Plugin unavailable" or "can't detect preamble"

You see one of these on a shared host such as
`https://dev1.ndexbio.org/cytoscape`, with your app served by `npm run dev` and
`@cytoscape-web/app-runtime` 0.4.1 or older:

| Message | When |
| --- | --- |
| `Plugin unavailable (myApp / right-panel)` in place of your panel | the first time the panel opens |
| `Could not load "My App". Could not fetch http://localhost:6001/remoteEntry.js (…)`, with `@vitejs/plugin-react can't detect preamble` or `Remote container initialization failed` in the brackets | when you install the app, if a file that your entry imports directly has JSX, such as a dialog body; or when you reload the host after opening a panel |

**Cause:** a shared host is a production build. What a Vite dev server serves for
JSX by default needs a setup script (the "preamble") and the development parts of
React, and only a host started with `npm run dev` has them. Your code is not at
fault, and allowing local-network access does not change it.

**Fix:** update the SDK. From 0.4.2, `npm run dev` compiles JSX for a production
page when the host is not on your machine:

```bash
npm install --save-dev "@cytoscape-web/app-runtime@^0.4.2"
npm ls @cytoscape-web/app-runtime     # 0.4.2 or newer
```

Then restart `npm run dev` and reload the host page.

To stay on an older version, set the same two options yourself. Both are needed:

```ts
// vite.config.ts
import { defineCyWebApp } from '@cytoscape-web/app-runtime/vite'

export default defineCyWebApp(import.meta.url, {
  vite: {
    server: { hmr: false },
    oxc: { jsx: { development: false } },
  },
})
```

**On `localhost`:** a production build of the host on your own machine, for
example one served with `vite preview`, shows the same messages with any version
of the SDK, which takes a host on `localhost` for a development one. Set the two
options there as well. If the host was started with `npm run dev`, "Plugin
unavailable" means what it says:
[your component threw](#panel-renders-but-shows-error-boundary-fallback).

### "Cannot assign to read only property '_status'"

**Cause:** A `React.lazy()` component was stored in an Immer-managed
Zustand store. Immer freezes the object, preventing React from updating
its internal `_status` property when the lazy component resolves.

**This is a host-side issue, not a plugin issue.** The host's
`AppResourceStore` does not use Immer (by design) to avoid this problem.

If you see this error:
1. Ensure you are using the latest version of the host
2. If you have a custom store that holds React components, do NOT use
   Immer middleware on that store

### "useAppContext() returned null"

**Cause:** Your component is rendering outside of `AppIdProvider`.

**When this happens:**
- Component rendered before the host wraps it in `AppIdProvider`
- Component used in a test without providing the context

**Fix:** Guard against null:

```typescript
const ctx = useAppContext()
if (!ctx) return <div>Loading...</div>
```

### Panel renders but shows error boundary fallback

**Cause:** Your component threw during rendering. The host wraps each
plugin resource in `PluginErrorBoundary`, so one broken component does
not crash the entire panel area.

**Fix:** Check the browser console for the error. The fallback shows
the `appId` and `slot` to help identify which component failed.

To provide a custom fallback:

```typescript
resources: [
  {
    slot: 'right-panel',
    id: 'MainPanel',
    component: MainPanel,
    errorFallback: ({ error, resetErrorBoundary }) => (
      <div>
        <p>Something went wrong: {error.message}</p>
        <button onClick={resetErrorBoundary}>Retry</button>
      </div>
    ),
  },
]
```

### Context menu items not appearing

**Possible causes:**

1. **App is disabled** — Items from disabled apps are removed automatically.
   Re-enable the app in **Apps → Manage Apps...**.

2. **Wrong targetTypes** — If you register with `targetTypes: ['node']`,
   the item only appears when right-clicking a node, not an edge or canvas.

3. **Empty label** — `addContextMenuItem` fails with `APP9` (invalid input) if
   the label is empty. Check the return value.

### Menu item registration fails with `APP9`

**Cause:** The entry passes a `component` (or `title`, `closeOnAction`,
`errorFallback`). Since api-types 1.0.0-beta.4 an `'apps-menu'` entry is plain
data — the host renders the row and closes the dropdown itself.

**Fix:** Replace the component with `label` and `onClick(apis)`. Move the
component's action into `onClick`; move any UI it rendered into
`apis.dialog.open({ title, render })` called from there:

```typescript
{
  slot: 'apps-menu',
  id: 'MyAction',
  label: 'My Action',
  onClick: (apis) => {
    doSomething(apis)
    // or, for UI: apis.dialog.open({ title: 'My Action', render: ({ close }) => <MyForm onDone={close} /> })
  },
}
```

There is no dropdown to close manually any more; the host does it after
`onClick` returns.

---

## Development Workflow

### `create-cytoscape-app` behaves like an older version

**Symptom:** the scaffolder does something the documentation says it no longer
does — offers a port the docs warn against, is missing a script, prompts where
it should not.

**Cause:** `npm create` may run a **cached copy** of the scaffolder without
checking the registry. This is npx's behaviour, not something this project
controls, and it means a developer who ran the tool once keeps getting that
version.

The tell is a line that is *absent*. On a fresh fetch npm prints:

```
npm warn exec The following package was not found and will be installed: create-cytoscape-app@<version>
```

No such line means it came from the cache.

**Check what you actually have:**

```bash
find ~/.npm/_npx -path '*create-cytoscape-app/package.json' \
  -exec node -p "require('{}').version" \;
npm view create-cytoscape-app version     # what the registry has
```

**Fixes**, either of which works:

```bash
npm create cytoscape-app@latest my-app      # name the tag
npm create cytoscape-app@<version> my-app   # or the exact version `npm view` printed
```

To clear it outright: `npx clear-npx-cache`, or `npm cache clean --force`.

`npm create --prefer-online cytoscape-app my-app` does **not** help, and the
reason is not that npm skips the registry. A bare initializer is resolved as
`create-cytoscape-app@*`; npm does fetch the current manifest (an
`npm http fetch GET … /create-cytoscape-app` line appears at `--loglevel=http`),
then checks the npx cache with that `*` range, which any cached version
satisfies — so the fresh result is discarded and the cached copy runs, without
the "will be installed" line. Measured on npm 11.19 with 0.4.0 cached and
0.4.1 published. `--prefer-online` only affects the fetch, which already
happens. Naming a tag makes npm compare the cached copy against the tag's
resolved tarball, and naming a version requires an exact match; both replace a
stale copy.

> **When comparing versions, watch the ports.** `pickPort` returns the first
> *free* port, so an occupied 6000 is skipped by every version — including ones
> without the blocked-port fix. Testing whether that fix works needs 6000 to be
> free, or the result means nothing.

### "Port … is already in use"

**Cause:** another program is listening on your app's port. Often it is the
development server of another app that you made. The port is fixed on purpose,
because Cytoscape Web looks for the app at that address.

**Fix:** stop the other server, or give this app a port of its own. The port is
`cyweb.port` in the app's `package.json`:

```json
"cyweb": {
  "id": "myApp",
  "displayName": "My App",
  "port": 6102
}
```

Then run `npm run dev` again, and open the new link that it prints.

**If the app was installed before you changed the port,** uninstall it first:
**Apps → Manage Apps...**, the menu at the right of the app, **Uninstall**. The
new link alone is not enough. Cytoscape Web answers that this version "is already
installed", and keeps looking for the app at the old port.

### How to switch between local and production host

**You do not.** This used to require a build flag and two hardcoded URLs; it
no longer does.

`vite dev` compiles in `http://localhost:5500/remoteEntry.js` as a developer
convenience, or the host you name in `CYWEB_DEV_HOST`. `vite build` compiles in a
sentinel that the host's published descriptor replaces at runtime. The same
production artifact therefore works against production, a staging host, or a
colleague's machine — switching hosts means loading the app from a different
host, not rebuilding it.

<details>
<summary>The old, removed approach</summary>

```javascript
const LOCAL_CYWEB = 'cyweb@http://localhost:5500/remoteEntry.js'
const PROD_CYWEB = 'cyweb@https://web.cytoscape.org/remoteEntry.js'

remotes: {
  cyweb: isProduction ? PROD_CYWEB : LOCAL_CYWEB,
},
```

It bound each artifact to one host deployment: the published build could only
ever be loaded by `web.cytoscape.org`.

</details>

### How to debug API results

All API functions return `ApiResult<T>`. Log the full result to see
error codes and messages:

```typescript
const result = apis.element.getNode(networkId, nodeId)
if (!result.success) {
  console.error('API error:', result.error)
  // { code: 'GL1', severity: 'error', message: 'Node xyz does not exist' }
}
```

[Error Codes](./architecture-overview.md#error-codes) says what the codes mean.

### Hot reload not working for plugin changes

**Expected.** HMR does not cross the federation boundary — that is a separate
plugin feature (`dev.remoteHmr`) which is off by default. Module Federation
remotes are loaded once, when the host page starts.

After changing your plugin code:

1. Your dev server rebuilds the changed module immediately
2. **Refresh the host page** — the host re-fetches `remoteEntry.js` on load

You never rebuild or restart the *host* for an app change, which is the part
that matters; only the page reload.

### `npm audit` reports a critical advisory in `vite`

**Cause:** A project made by `create-cytoscape-app` 0.4.5 or older has Vite
8.0.13. A request to its dev server can run code on your machine
([GHSA-p4f5-76q4-ffq7](https://github.com/advisories/GHSA-p4f5-76q4-ffq7)). The
server listens on `localhost`, so another machine cannot send one. A web page
can, if the browser lets its site reach your machine. Chrome asks you first, with
"access other apps and services on this device".

**Fix:** Update Vite together with the SDK:

```bash
npm install --save-dev "@cytoscape-web/app-runtime@^0.4.3" "vite@~8.3.8"
```

Do not update `vite` alone: `@cytoscape-web/app-runtime` 0.4.2 and older accept
only 8.0.13. npm then installs the new Vite with no more than a warning, and the
next `npm ci` fails with `ERESOLVE`.

Afterwards `npm audit` still lists `undici`, `adm-zip`, `ws` and others. They
come with the federation plugin, whose version has to match the host's. They are
build tools, and no part of the app you publish.

---

## FAQ

### Can I use MUI components in my plugin?

Yes. MUI is a shared singleton provided by the host. Import and use it
normally:

```typescript
import { Button, Typography } from '@mui/material'
```

Import from the **root barrel** as shown — never `@mui/material/Button`. A
subpath import misses the share key and bundles MUI into your app.

`@mui/material` belongs in `devDependencies` and `peerDependencies`, never
`dependencies`. `defineCyWebApp` already shares it, so there is nothing to add to
`vite.config.ts`.

### Can I use other UI libraries (e.g. Chakra UI)?

Yes, but they will be bundled into your plugin (not shared with the host).
This increases your bundle size. MUI is recommended for consistency with
the host UI.

### Can I access the host's Zustand stores directly?

The stores are exposed via `cyweb/NetworkStore`, `cyweb/TableStore`, etc.
However, these are **internal implementation details** and may change
without notice.

**Use the API hooks instead** (`cyweb/ElementApi`, `cyweb/NetworkApi`, etc.)
— they provide a stable, documented contract with `ApiResult<T>` error handling.

### What happens if the host is not running?

Your plugin dev server starts but cannot load shared modules. The browser
will show errors about missing remote containers. Start the host first:

```bash
cd cytoscape-web && npm run dev  # port 5500
```

### Can I publish my app to npm?

Apps are loaded via Module Federation at runtime, not installed via npm. For the
public site, submit yours to the App Store, which hosts it for you: see
[Submit it](./getting-started.md#submit-it).

For a Cytoscape Web that you or your institution runs, host the contents of
`dist/` on a static server (Netlify, S3, etc.) and have the URL of its
`remoteEntry.js` listed in that deployment's `apps.json`. The list belongs to
whoever runs the deployment, and from Cytoscape Web 1.1.1 every app in it is on
by default for every user.

### What TypeScript version should I use?

The one your project was created with (5.9). It does not have to match the
host's: `@cytoscape-web/api-types` is plain declaration files.

### How do I test my app without the host?

For unit tests, mock the `cyweb/*` imports with Vitest:

```typescript
import { vi } from 'vitest'

vi.mock('cyweb/AppIdContext', () => ({
  useAppContext: () => ({
    appId: 'test',
    apis: {
      element: { getNode: vi.fn() },
      // ... mock other APIs
    },
  }),
}))
```

For integration testing, run both the host and your plugin dev server.

---

## Next Steps

- [Getting Started](./getting-started.md) — Scaffold and run a new app
- [Architecture Overview](./architecture-overview.md) — Module Federation, type system, API layers
- [Resource Registration Patterns](./registration-patterns.md) — Panels, menus, context menus
- [App Lifecycle & Cleanup](./lifecycle-and-cleanup.md) — mount/unmount patterns
