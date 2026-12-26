# project-template

A small, complete Cytoscape Web app with a panel, a menu action, and a context
menu item. The templates of `create-cytoscape-app` are made from this directory,
so a new app starts with the same files.

**To build an app of your own, do not start here.** Give a coding agent one
prompt, as in [Build an App with a Coding Agent](../guides/build-with-an-agent.md).
To write it by hand, run `npm create cytoscape-app my-app` and follow
[Getting Started](../guides/getting-started.md). Both fill in your app's name and
port for you.

| Field | Value |
|---|---|
| Federation name | `template` |
| Dev server port | `5555` |
| Entry point | `template@http://localhost:5555/remoteEntry.js` |

---

## Run it

From the root of this repository, once the packages are built
([Run the example apps](../CONTRIBUTING.md#run-the-example-apps)):

```bash
npm run dev:project-template
```

The dev server prints a link that installs the app into a local host. Start the
host from your [cytoscape-web](https://github.com/cytoscape/cytoscape-web)
checkout (`npm run dev` there), open the link, and click **Install**.
**Apps → Manage Apps...** lists the app, with a switch to turn it off.

**You do not edit anything in the host repository.** The dev server describes the
app at `/cyweb-app.json`, generated from `package.json` on every request, so it
cannot go stale when you change the port or the version.

---

## File structure

```text
project-template/
├── src/
│   ├── index.ts                  ← re-exports app config as default
│   ├── TemplateApp.tsx           ← app config: resources and lifecycle
│   ├── contextMenus.ts           ← context menu registration (Graph Traversal example)
│   ├── menuActions.ts            ← apps-menu action (NetworkApi example)
│   └── components/
│       └── TemplatePanel.tsx     ← right-panel component (WorkspaceApi example)
├── vite.config.ts                ← three lines: defineCyWebApp(import.meta.url)
├── index.html                    ← remote-only stub (Vite needs an HTML entry)
├── test/appConfig.test.ts        ← identity, and the shape of what ./AppConfig exports
├── tsconfig.json                 ← app sources (skipLibCheck: false)
├── tsconfig.node.json            ← vite.config.ts
├── tsconfig.test.json            ← test/
└── package.json
```

---

## What each file demonstrates

| File | Pattern |
|---|---|
| `TemplateApp.tsx` | Declarative `resources[]`, `mount()` delegates to `contextMenus.ts` |
| `contextMenus.ts` | `getConnectedNodes()` + `additiveSelect()` — Graph Traversal + Selection APIs |
| `TemplatePanel.tsx` | `useWorkspaceApi()` + `ApiResult<T>` pattern, MUI shared singletons |
| `menuActions.ts`       | `apis.network.createNetworkFromEdgeList()` from `onClick(apis)`      |
| `vite.config.ts` | One call. The federation block, the runtime host resolution and the bundled-shared gate all come from `@cytoscape-web/app-runtime` |
| `package.json` (`cyweb` block) | The app's identity, written once and read by the build, the app config and the dev install manifest |

---

## Context menus

Right-click a node to see **"Template: Select Neighbors"** — it uses
`getConnectedNodes()` to find adjacent nodes, then `additiveSelect()` to
highlight them. The registration lives in `src/contextMenus.ts`.

To add more items, create a new function in `contextMenus.ts` and call it
from `mount()`. Items are auto-cleaned when the app is disabled.

---

## If you copy it by hand

The copy goes outside this repository. From its root:

```bash
cp -r project-template ../my-app
cd ../my-app
npm install
```

This gives you the same shape as the scaffolder. You then change these yourself.

### 1. `package.json`

```json
{
  "name": "@you/my-app",
  "version": "0.1.0",
  "description": "What your app does — shown in Manage Apps",
  "cyweb": {
    "id": "myApp",
    "displayName": "My App",
    "port": 6001
  }
}
```

That is your app's whole identity, and it is written **once**. `cyweb.id` is the
Module Federation container name, the `CyApp.id` and the id the host registers,
all at the same time — before this block those were three separate strings that
had to be kept in agreement by hand.

Pick a port nothing else uses, and not `6000`: browsers block it. The examples
occupy 2222, 3333, 5555 and 7001, and the host takes 5500.

### 2. `vite.config.ts`

Nothing. It is three lines and it reads the block above:

```ts
import { defineCyWebApp } from '@cytoscape-web/app-runtime/vite'

export default defineCyWebApp(import.meta.url)
```

The federation wiring lives in `@cytoscape-web/app-runtime`, because four parts
of it are load-bearing and each fails in a way that is hard to read — an ESM
remote type, a production entry that is a sentinel rather than a URL, the
runtime plugin that resolves the host, and five shared singletons that must
match the host exactly. The comments in the file say what each one does.

Need a plugin, an alias or a `define`? Pass `{ vite: { … } }`; it is merged
last. Touching a field the SDK owns fails the build and names the path.

### 3. `src/TemplateApp.tsx`

- `resources` → add or remove panels and menu items
- `mount()` → customize the context menu item, or add more (edge, canvas)
- `unmount()` → clean up any event listeners you registered

Identity is already handled: `id`, `displayName`, `version` and `description`
arrive from `virtual:cyweb-app-meta`, which the build fills in from
`package.json`. Do not import `package.json` directly — that pulls the whole
file, `devDependencies` included, into your browser bundle to read one string.

### 4. `src/components/` and `src/menuActions.ts`

- `components/TemplatePanel.tsx` → replace with your panel UI
- `menuActions.ts` → replace with your menu action

---

## Verifying a build

```bash
npm run build && npx cyweb-app verify
```

Checks the built output against the federation contract: the ESM remote shape,
the production sentinel, the registered runtime plugin, the shared singletons,
and two artifact-hygiene rules — that `package.json` did not end up in your
bundle, and that build-machine paths stayed out of your chunks.

It reads this directory only, so it keeps working after you copy the app out of
this repository.

---

## Building for production

```bash
npm run build
```

There is no production/development flag any more. The build ships a **sentinel**
instead of a host URL, and the running host supplies its own address at load
time via `window.__CYWEB_HOST__` — so the same artifact works against
production, a staging host, or a colleague's `localhost:5500`.

Verify the output before publishing:

```bash
npx cyweb-app verify
```

## Submitting to the App Store

```bash
npm run build:zip
```

writes **`<appId>-<version>.zip`** next to `package.json` — for this template,
`template-1.0.0.zip`. To submit it, open
<https://apps.cytoscape.org/submit/select_platform>, choose **Cytoscape Web -
Bundle**, sign in with a Google account and upload that file. The Store reviews a
submission before publishing it, and hosts the files itself.

**`npm run build` does not write it**; the zip is opt-in, so ordinary builds do
not leave archives lying around.

The archive holds the browser publish set, not the whole of `dist/`:

| Excluded | Why |
| --- | --- |
| `mf-manifest.json` | embeds absolute build-machine paths — your home directory and username |
| `mf-stats.json` | build metadata; nothing fetches it at runtime |
| `remoteEntry.ssr.js`, `ssrEntryLoader-*`, `module-runner-*` | Node-only code, unreachable in a browser |
| `index.html`, source maps | the host never loads them, and a Store origin should not serve developer HTML |

The list is an **allowlist**, applied after a set of named denies: if a future
plugin version emits a file class it does not name, the build fails rather than
uploading it. Classifying the new class is the fix; the failure is deliberate.

### `cy-manifest.json`

The archive also carries a generated `cy-manifest.json` at its root, holding
this app's identity and publication metadata so the Store does not have to ask
for them by hand. It is derived from `package.json` — never edit it, and never
commit one. `npx cyweb-app manifest` prints the same bytes without building an
archive.

Fill these in before submitting. None is needed to build or run, and packaging
warns about each one it does not find:

| `package.json` | Becomes |
| --- | --- |
| `author` | the author name — a display name only, never an email |
| `license` | the licence |
| `repository` | the source link; the object form's `directory` is kept for monorepos |
| `homepage` | the project's own page |
| `cyweb.compatibleHostVersions` | the host versions this app declares itself compatible with |

The Store does not show these fields yet (checked in December 2026): the text on
a listing is written at the Store.

---

## Further reading

- [hello-world/](../hello-world/) — full reference app with 13 examples covering
  all APIs
- [guides/](../guides/) — App Developer Guide (getting started, architecture,
  registration patterns, lifecycle, troubleshooting)
- [@cytoscape-web/api-types](https://www.npmjs.com/package/@cytoscape-web/api-types) —
  TypeScript types for all host APIs
