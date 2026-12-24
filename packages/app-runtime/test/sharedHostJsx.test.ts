// What the dev server makes of a component file, for each kind of host.
//
// Asked of a real Vite dev server rather than of the config object, because the
// config is not the answer. The React plugin sets `oxc.jsx.refresh` itself and
// takes it back only when it sees HMR off, so a setting that reads correctly in
// the config can still produce code a production host cannot run.

import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'

import { createServer, mergeConfig } from 'vite'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { DEV_HOST_ENV } from '../src/vite/devHost.js'
import { type CyWebAppOptions, defineCyWebApp } from '../src/vite/index.js'

const DEV1 = 'https://dev1.ndexbio.org/cytoscape'

/** What Fast Refresh adds, and what a page not served by Vite fails on. */
const FAST_REFRESH = /\$Refresh(Reg|Sig)\$|preamble|@react-refresh/

let root: string

const write = (path: string, content: string): void => {
  const file = join(root, path)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, content)
}

beforeEach(() => {
  // Vite resolves the file it is asked for, and refuses one that is then
  // outside the root. macOS keeps its temporary directory behind a symlink, and
  // a Windows runner names it `RUNNER~1`, which only the native call expands.
  root = realpathSync.native(mkdtempSync(join(tmpdir(), 'cyweb-jsx-')))

  write(
    'package.json',
    JSON.stringify({
      name: '@example/my-app',
      version: '1.0.0',
      cyweb: { id: 'myApp', displayName: 'My App', port: 6431 },
    }),
  )
  write('src/index.ts', 'export default {}\n')
  // A hook, because Fast Refresh adds more to a component that uses one.
  write(
    'src/Panel.tsx',
    `import { useState } from 'react'

export const Panel = () => {
  const [count] = useState(0)
  return <p>{count}</p>
}
`,
  )

  // Stands in for React, which only has to resolve: nothing here is run.
  write(
    'node_modules/react/package.json',
    JSON.stringify({ name: 'react', version: '18.3.1', type: 'module' }),
  )
  write('node_modules/react/index.js', 'export const useState = () => []\n')
  write('node_modules/react/jsx-runtime.js', 'export const jsx = () => null\n')
  write(
    'node_modules/react/jsx-dev-runtime.js',
    'export const jsxDEV = () => null\n',
  )

  // Blank counts as unset. Otherwise a variable left in the shell would decide
  // what these tests test.
  vi.stubEnv(DEV_HOST_ENV, '')
})

afterEach(() => {
  vi.unstubAllEnvs()
  // Retried, because Windows can hold on to a file a moment after its last use.
  rmSync(root, { recursive: true, force: true, maxRetries: 5 })
})

/** What a dev session with these options serves for `src/Panel.tsx`. */
const servedPanel = async (options: CyWebAppOptions = {}): Promise<string> => {
  const configFileUrl = pathToFileURL(join(root, 'vite.config.ts')).href
  const app = defineCyWebApp(configFileUrl, options)
  const config = await app({ command: 'serve', mode: 'development' })

  const server = await createServer(
    mergeConfig(config, {
      root,
      configFile: false,
      logLevel: 'silent',
      // No port, socket or watcher: the server only transforms one file.
      server: { middlewareMode: true, ws: false, watch: null },
      // Pre-bundling is not under test, and closing a server that is still
      // looking for dependencies can hang.
      optimizeDeps: { noDiscovery: true },
    }),
  )
  try {
    const { client } = server.environments
    return (await client.transformRequest('/src/Panel.tsx'))?.code ?? ''
  } finally {
    await server.close()
  }
}

describe('JSX from the dev server — a host on this machine', () => {
  // The property that matters most: a session with a local host is compiled as
  // it was before this existed. Fast Refresh is also what loads Vite's client,
  // which reloads the page when a file that is not a component is saved.
  it.each([
    ['the default host', {}],
    ['a loopback address', { devHostPageUrl: 'http://127.0.0.1:4000' }],
  ])('is compiled for a development page: %s', async (_label, options) => {
    const code = await servedPanel(options)
    expect(code).toContain('jsxDEV')
    expect(code).toMatch(FAST_REFRESH)
  })
})

describe('JSX from the dev server — a host elsewhere', () => {
  const expectProductionJsx = (code: string): void => {
    // First, so that an empty answer cannot pass for a clean one.
    expect(code).toMatch(/\b_?jsx\("p"/)
    expect(code).not.toMatch(/jsxDEV|jsx-dev-runtime/)
    expect(code).not.toMatch(FAST_REFRESH)
  }

  it('is compiled for a production page: named by the variable', async () => {
    vi.stubEnv(DEV_HOST_ENV, DEV1)
    expectProductionJsx(await servedPanel())
  })

  it('is compiled for a production page: named by the config', async () => {
    expectProductionJsx(await servedPanel({ devHostPageUrl: DEV1 }))
  })

  // An app may tune HMR for its local host. Left in place, that would turn Fast
  // Refresh back on for a page that cannot run it.
  it.each([
    ['on', true],
    ['configured', { overlay: false }],
  ])("overrides an app's own HMR setting: %s", async (_label, hmr) => {
    const options = { devHostPageUrl: DEV1, vite: { server: { hmr } } }
    expectProductionJsx(await servedPanel(options))
  })
})
