// Builds templates/ OUT of the working example apps.
//
// The templates are not authored here. project-template and network-statistics
// are built, verified and loaded into a real host on every CI run; a template
// copied from them cannot quietly rot into something that no longer works,
// which is exactly what a hand-maintained second copy does.
//
// What IS authored here is the per-variant app file: `panel`, `menu` and
// `context-menu` are the full template with resources removed, and expressing
// "the same file minus one entry" as a source transform would be more fragile
// than writing four short files. The drift risk that leaves is covered where it
// belongs — the acceptance test scaffolds all five, builds them, and runs
// `cyweb-app verify` on the result.
//
// Identity is NOT substituted anywhere. Since the apps read id, displayName,
// version and description from virtual:cyweb-app-meta, the only per-app value
// left is package.json, which the scaffolder writes rather than copies. That is
// the payoff of moving identity into one place: template generation became a
// file copy.

import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const PKG_ROOT = fileURLToPath(new URL('..', import.meta.url))
const REPO_ROOT = fileURLToPath(new URL('../../..', import.meta.url))
const OUT = join(PKG_ROOT, 'templates')

const REACT_SRC = join(REPO_ROOT, 'project-template')
const NON_REACT_SRC = join(REPO_ROOT, 'network-statistics')

/** Copied byte-for-byte into every React variant. */
const REACT_SHARED = [
  'index.html',
  'vite.config.ts',
  'tsconfig.json',
  'tsconfig.node.json',
  'tsconfig.test.json',
]

const rename = (source, replacements) => {
  let text = readFileSync(source, 'utf8')
  for (const [from, to] of replacements) text = text.replaceAll(from, to)
  return text
}

const write = (variant, rel, body) => {
  const target = join(OUT, variant, rel)
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, body)
}

const copy = (variant, rel, source) => {
  const target = join(OUT, variant, rel)
  mkdirSync(dirname(target), { recursive: true })
  cpSync(source, target)
}

// ── The app file, per variant ───────────────────────────────────────────────
// One import block and one lifecycle shape, so the variants differ only in what
// they declare. Every TODO the template used to carry is gone: the things they
// pointed at (id, name, description) now live in package.json, and a generated
// project should not ship instructions to edit something the generator already
// filled in.

const appHeader = ({
  lazy,
}) => `${lazy ? "import { lazy } from 'react'\n\n" : ''}import { AppContext, CyAppWithLifecycle } from 'cyweb/ApiTypes'
// This app's identity, from the \`cyweb\` block and the standard fields in
// package.json — the one place it is written. The build supplies it here.
//
// Do NOT \`import packageJson from '../package.json'\`: that pulls the whole
// file, devDependencies and all, into your browser bundle to read one string.
import { description, displayName, id, version } from 'virtual:cyweb-app-meta'
`

const PANEL_RESOURCE = `    {
      slot: 'right-panel',
      id: 'MyPanel',
      title: 'My App',
      component: lazy(() => import('./components/MyPanel')),
    },`

// An 'apps-menu' entry is plain data: the host renders the row from \`label\`
// and closes the dropdown itself after calling \`onClick(apis)\`. There is no
// component behind it — see src/menuActions.ts, copied from project-template.
const MENU_RESOURCE = `    {
      slot: 'apps-menu',
      id: 'MyMenuItem',
      label: 'My Action',
      onClick: createExampleNetwork,
    },`

const buildAppFile = ({ resources, contextMenu, menu, components }) => {
  let imports = appHeader({ lazy: components.length > 0 })
  if (contextMenu)
    imports += `\nimport { registerSelectNeighbors } from './contextMenus'`
  if (menu) imports += `\nimport { createExampleNetwork } from './menuActions'`
  if (contextMenu || menu) imports += '\n'

  const mountBody = contextMenu
    ? `    // Context menu items are registered here because their handlers need
    // context.apis. The host auto-cleans them when the app is disabled, so
    // unmount() does not have to.
    registerSelectNeighbors(context)`
    : `    // Register context menus or event listeners here. Anything you add to
    // window must be removed again in unmount().`

  const unusedContext = contextMenu ? 'context' : '_context'

  return `${imports}
export const MyApp: CyAppWithLifecycle = {
  // Change these in package.json, not here.
  id,
  name: displayName,
  description,
  version,
  apiVersion: '1.0',

  // Panels and menu items are declared, not registered: the host renders them
  // for you, and cleans them up when the app is disabled.
  resources: [
${resources.join('\n')}
  ],

  mount(${unusedContext}: AppContext): void {
${mountBody}
  },

  unmount(): void {
    // Only manual cleanup belongs here. Resources and context menu items are
    // cleaned up by the host.
  },
}
`
}

// ── The smoke test, the same for every variant ──────────────────────────────
// No literals: it asserts the app agrees with its own package.json rather than
// with values copied into the test, so renaming the app cannot make it fail.
// Nor a resource count, which the first panel or menu item an agent or a
// developer adds would break (found in the cookbook's agent acceptance test).
//
// The slots are a list, copied from the published types. It once held two of
// the five, and a correct app failed its own test. sharedContract.test.ts now
// compares the two.

const SMOKE_TEST = `// Smoke test: this app still exports a CyApp the host can load.
//
// It reaches the config through src/index.ts — the exact module the host loads
// as \`./AppConfig\` — so a broken re-export fails here rather than in a browser.
//
// There is no host here. If src/index.ts, or a file it imports, imports a
// cyweb/* hook, every test fails with "Cannot find package 'cyweb/...'". Load
// the component that uses the hook with lazy(() => import(...)): the host takes
// a lazy component for a panel and in a dialog.

import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { buildInstallManifest, readAppMeta } from '@cytoscape-web/app-runtime/vite'
import type { ResourceSlot } from 'cyweb/ApiTypes'

// Every slot in the api-types version this project pins. The host drops a
// resource with any other slot, and only its log says so. When you move to
// api-types with more slots, add them here.
const SLOTS: ResourceSlot[] = [
  'right-panel',
  'apps-menu',
  'layout-algorithm',
  'search-bar',
  'modal-launcher',
]

// fileURLToPath, not \`.pathname\`: that keeps escapes such as %20, and on
// Windows a slash before the drive letter.
const root = fileURLToPath(new URL('..', import.meta.url))

describe('app config', () => {
  it('matches the identity declared in package.json', async () => {
    const meta = readAppMeta(root)
    const { default: app } = await import('../src/index')

    expect(app.id).toBe(meta.id)
    expect(app.name).toBe(meta.displayName)
    expect(app.version).toBe(meta.version)
  })

  it('declares only resources the host can render', async () => {
    // No count: adding a panel or a menu item must not fail this test.
    const { default: app } = await import('../src/index')
    const resources = app.resources ?? []

    for (const { slot } of resources) expect(SLOTS).toContain(slot)
    // Ids are unique per slot. The host keeps one resource per slot and id,
    // so a second one with the same pair silently replaces the first.
    const keys = resources.map((r) => \`\${r.slot}/\${r.id}\`)
    const repeated = keys.filter((key, i) => keys.indexOf(key) !== i)
    expect(repeated).toEqual([])
  })

  it('gives the same identity to the dev install manifest', async () => {
    // The manifest the dev server serves at /cyweb-app.json is what the host
    // reads when you open the printed install link.
    const meta = readAppMeta(root)
    const { default: app } = await import('../src/index')
    const entry = buildInstallManifest(meta, \`http://localhost:\${meta.port}\`)[0]

    expect(entry.id).toBe(app.id)
    expect(entry.url).toBe(\`http://localhost:\${meta.port}/remoteEntry.js\`)
  })
})
`

// The cookbook's index for agents, served from this repository's GitHub Pages
// (scripts/cookbook-index.mjs writes it to docs/). A generated project has no
// checkout of this repository, so this URL is how its agent finds the recipes.
// It went into the template only once Pages served it (cookbook design §4.8).
const COOKBOOK_LLMS_URL = 'https://cytoscape.org/cytoscape-web-app-examples/llms.txt'

const AGENTS_MD = `# AGENTS.md

Context for coding agents working in this app. Everything below is true of any
Cytoscape Web app; add what is particular to this one.

## What this is

A Cytoscape Web app, loaded into the host at runtime through Module Federation.
It is not a standalone page: \`index.html\` exists only because a Vite build needs
an HTML entry, and the host never loads it.

## Recipes

Before you write code that calls a \`cyweb/*\` API, look for a recipe in the
Cytoscape Web App Cookbook:

${COOKBOOK_LLMS_URL}

It lists each recipe under the words people use for the task, and links its
source. Each recipe compiles against the published API types and passed a case
in a running Cytoscape Web. Read "Using a recipe", linked at the top, first.
The API reference and the developer guides are linked at the end.
\`llms-full.txt\`, next to it, holds the full text of every recipe.

The header of \`llms.txt\` names the \`@cytoscape-web/api-types\` version the recipes
were checked against. If this project's \`package.json\` pins a different one,
check each call against the installed types.

## See it running

The dev server keeps running and prints an install link. The user opens the link
and confirms. If Cytoscape Web answers on \`http://localhost:5500\` (started with
\`npm run dev\` in a checkout of https://github.com/cytoscape/cytoscape-web), the
app installs into that one:

\`\`\`bash
npm run dev
\`\`\`

If not, use the shared development host. The user then needs no Cytoscape Web of
their own:

\`\`\`bash
npx cross-env CYWEB_DEV_HOST=https://dev1.ndexbio.org/cytoscape npm run dev
\`\`\`

There, the browser asks whether dev1.ndexbio.org may "access other apps and
services on this device". That is this dev server: tell the user to click
**Allow**. After **Block**, the install fails with "Failed to fetch" until they
reset the permission, from the icon at the left of the address bar.

After a change, reload the host's page: there is no hot reload inside the host.
https://web.cytoscape.org does not install an app from localhost.

- **The server usually stops with your session.** When the user comes back and
  the app does not load, start the server again and ask them to reload the page.
  The app is still installed.
- **"Port … is already in use"** usually means that another app's server is
  running. Give this app another \`cyweb.port\` in \`package.json\`. If it was
  installed before, the user first uninstalls it under **Apps → Manage Apps...**:
  the host keeps the address of an installed app.
- **The warning that \`@emotion/styled\` "is not installed locally" is harmless.**
  The host provides the package. Leave the dependencies as they are.

## Hand it over

The user may be a researcher who does not write code. Run the commands yourself,
and say in plain words what changed and how to try it:

1. Open the install link and click **Install**. If the app is installed already,
   reload the page instead.
2. Open a network. **Data → Open Sample Networks** has a few.
3. Go to the feature. A panel is on the right side, which is closed at first and
   after each reload: the small arrow at the top right of the network opens it.
   An \`apps-menu\` entry is under **Apps**.

Then say what you checked, and what you did not. The checks below do not open the
app in Cytoscape Web. If you did not try it there, say so, and give the user one
thing to try, with the result they should see.

## Trust boundary — say this out loud before you publish

This app runs in the HOST's browser context: same origin, DOM, storage and
network identity. There is no sandbox, no capability restriction and no
signature verification. An app can read the user's credentials.

That cuts both ways. Install only apps you trust — and understand that asking
someone to install YOURS asks the same of them.

## Rules that are not obvious

- **Every \`cyweb/*\` API returns \`ApiResult<T>\`.** Check \`result.success\` before
  reading \`result.data\`; the API never throws across the boundary.
- **Identity lives in \`package.json\`**, in the \`cyweb\` block, and reaches the code
  through \`virtual:cyweb-app-meta\`. Never \`import packageJson from
  '../package.json'\` — that bundles the whole file into the browser.
- **Do not edit \`vite.config.ts\` beyond the options \`defineCyWebApp\` takes.** The
  federation wiring it sets up fails in ways that are hard to read, and the
  config owns those fields; touching one fails the build with the path named.
- **Import MUI from the root barrel** — \`import { Box } from '@mui/material'\`,
  never \`'@mui/material/Box'\`. The subpath form bundles a second copy of MUI
  instead of using the host's, and the build gate will stop you.
- **Panels and menu items are declared** in \`resources\`, not registered by hand.
  A panel is a component — use \`lazy(() => import(...))\` so it loads on demand.
  An \`apps-menu\` entry is plain data: \`label\` plus \`onClick(apis)\`, no
  component. The host renders the row itself and rejects a \`component\` there
  with APP9; put any UI behind it in \`apis.dialog.open(...)\`. The other slots
  are \`layout-algorithm\`, \`search-bar\` and \`modal-launcher\`.
- **Load a component that uses a \`cyweb/*\` hook with \`lazy\`,** in a dialog as in
  a panel. Those modules exist only in a running host, so with a plain import
  \`npm test\` fails: "Cannot find package 'cyweb/...'". A dialog can also do
  without the hook: pass it the \`apis\` that \`onClick\` received.
- **\`unmount()\` cleans up only what you added manually** — event listeners,
  timers. Resources and context menu items are the host's to clean up.

## Checks

\`\`\`bash
npm run typecheck
npm test
npm run build && npx cyweb-app verify
\`\`\`

## Package it for the App Store

\`npm run build:zip\` checks the build, and writes \`<id>-<version>.zip\` next to
\`package.json\`. It names each publication field that \`package.json\` lacks, such
as \`author\`, \`license\` and \`repository\`. Ask the user for them; do not make them
up.

Submitting is the user's step, because it takes their account. At
https://apps.cytoscape.org/submit/select_platform they choose **Cytoscape Web -
Bundle**, sign in with a Google account and upload the zip.
`

// Claude Code does not read AGENTS.md when a folder above the project has a
// CLAUDE.md, and versions before 2.1.277 never do. This one line imports it, so
// every agent gets the same text and there is one copy to keep.
const CLAUDE_MD = '@AGENTS.md\n'

// ── Variants ───────────────────────────────────────────────────────────────

const VARIANTS = {
  panel: {
    resources: [PANEL_RESOURCE],
    contextMenu: false,
    menu: false,
    components: ['MyPanel'],
  },
  menu: {
    resources: [MENU_RESOURCE],
    contextMenu: false,
    menu: true,
    components: [],
  },
  'context-menu': {
    resources: [PANEL_RESOURCE],
    contextMenu: true,
    menu: false,
    components: ['MyPanel'],
  },
  full: {
    resources: [PANEL_RESOURCE, MENU_RESOURCE],
    contextMenu: true,
    menu: true,
    components: ['MyPanel'],
  },
}

const COMPONENT_SOURCE = {
  MyPanel: 'TemplatePanel.tsx',
}

rmSync(OUT, { recursive: true, force: true })

for (const [variant, spec] of Object.entries(VARIANTS)) {
  for (const file of REACT_SHARED) copy(variant, file, join(REACT_SRC, file))

  write(variant, 'src/index.ts', "export { MyApp as default } from './MyApp'\n")
  write(variant, 'src/MyApp.tsx', buildAppFile(spec))
  write(variant, 'test/appConfig.test.ts', SMOKE_TEST)
  write(variant, 'AGENTS.md', AGENTS_MD)
  write(variant, 'CLAUDE.md', CLAUDE_MD)

  for (const component of spec.components) {
    write(
      variant,
      `src/components/${component}.tsx`,
      rename(join(REACT_SRC, 'src/components', COMPONENT_SOURCE[component]), [
        ['TemplatePanel', 'MyPanel'],
      ]),
    )
  }
  if (spec.contextMenu)
    copy(variant, 'src/contextMenus.ts', join(REACT_SRC, 'src/contextMenus.ts'))
  if (spec.menu)
    copy(variant, 'src/menuActions.ts', join(REACT_SRC, 'src/menuActions.ts'))
}

// ── non-react ──────────────────────────────────────────────────────────────
// A whole working app rather than a trimmed one: it is the example that proves
// a Cytoscape Web app does not have to render anything, and cutting it down
// would leave a template that demonstrates nothing.
for (const file of [
  'index.html',
  'vite.config.ts',
  'tsconfig.json',
  'tsconfig.node.json',
  'tsconfig.test.json',
]) {
  copy('non-react', file, join(NON_REACT_SRC, file))
}
copy('non-react', 'src/statistics.ts', join(NON_REACT_SRC, 'src/statistics.ts'))
write(
  'non-react',
  'src/index.ts',
  "export { MyApp as default } from './MyApp'\n",
)
write(
  'non-react',
  'src/MyApp.ts',
  rename(join(NON_REACT_SRC, 'src/NetworkStatisticsApp.ts'), [
    ['NetworkStatisticsApp', 'MyApp'],
  ]),
)
write('non-react', 'test/appConfig.test.ts', SMOKE_TEST)
write('non-react', 'AGENTS.md', AGENTS_MD)
write('non-react', 'CLAUDE.md', CLAUDE_MD)

console.log(
  `sync-templates: wrote ${Object.keys(VARIANTS).length + 1} templates to templates/`,
)
