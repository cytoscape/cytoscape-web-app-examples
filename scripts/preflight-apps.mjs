// THE published-app contract: every app this repo publishes must actually load
// inside a running Cytoscape Web.
//
// ─── Why this exists, specifically ────────────────────────────────────────────
// On 8/5/2026 all published apps were broken in production and every existing
// check was green. GitHub Pages serves this repo with `build_type: legacy`,
// which runs the tree through Jekyll, and Jekyll drops every path segment
// beginning with `_`. Vite's Module Federation plugin names five chunks per app
// `_virtual_mf-*` — including the shared-scope import map that remoteEntry.js
// imports FIRST. So `remoteEntry.js` answered 200, `verify:federation` passed
// (it reads dist/, not the site), `preflight:host` passed (it checks the host,
// not the apps), and every app 404'd on its first transitive import.
//
// Nothing else in this repository looks at the two together. That gap is this
// script's entire reason to exist, and it dictates three properties:
//
//   1. It runs IN A REAL HOST PAGE, via a real dynamic `import()`. Fetching
//      remoteEntry.js and parsing it would have passed on 8/5. Only a browser
//      that follows the transitive imports sees a missing chunk.
//   2. It runs against the DEPLOYED site, not dist/ and not a local static
//      server. A plain static server serves `_virtual_mf-*` happily; the bug
//      lived exclusively in the serving layer, so a local check cannot find it.
//   3. It EXITS NON-ZERO, and `--selftest` proves it can — reproducing the
//      8/5 failure shape (a remoteEntry whose chunk 404s) against a synthetic
//      host, so the gate is known to work without needing a broken deployment.
//
// The manifest is the source of truth for WHAT should be loadable: every
// `published` app, every module in its `exposes`, and `federationName` as the
// id the loaded CyApp must report. That makes this a cross-check of the
// manifest against the artifacts as served, not just a smoke test.
//
// ─── The versions that the host shares ───────────────────────────────────────
// React, MUI and Emotion come from the host. An app brings no copy of them, and
// the federation runtime gives it the host's version without checking that
// against the range the app was built for. So a host that moves to another
// major can break every published app, and loading them does not show it. Tried
// with a host whose React called itself 19.0.0: the apps started, their panel
// modules loaded, and nothing was logged. This script compares the versions
// itself.
//
// Usage:
//   npm run preflight:apps -- <hostUrl> <appsBaseUrl>
//   npm run preflight:apps -- https://dev1.ndexbio.org/cytoscape \
//                             https://cytoscape.org/cytoscape-web-app-examples
//   npm run preflight:apps -- --selftest

import { chromium } from '@playwright/test'

import { publishedApps } from './manifest.mjs'

const DESCRIPTOR_TIMEOUT_MS = 30_000
const NAVIGATION_TIMEOUT_MS = 60_000

/** Synthetic origin for --selftest. Never actually reached over the network. */
const SELFTEST_HOST = 'https://selftest.invalid/host/'
const SELFTEST_APPS = 'https://selftest.invalid/apps'

const joinUrl = (base, path) => `${base.replace(/\/+$/, '')}/${path}`

/**
 * The scope name every app declares in its `remotes.cyweb.shareScope`. Not
 * configurable here on purpose: an app that used a different one would not
 * resolve the host's singletons, which is a defect this should surface rather
 * than accommodate.
 */
const SHARE_SCOPE = 'default'

/**
 * The versions that the host brings, by package: `{ react: ['18.3.1'], … }`.
 *
 * They come from the host's own federation instance. The share scope is the
 * wrong place to look: each app that starts adds the versions it was built with
 * to that scope, so it soon lists versions that the host does not have. The
 * host starts apps by itself, too.
 */
const readHostShares = (page, hostName) =>
  page.evaluate((hostName) => {
    const host = globalThis.__FEDERATION__?.__INSTANCES__?.find(
      (instance) => instance.name === hostName,
    )
    return Object.fromEntries(
      Object.entries(host?.options?.shared ?? {}).map(([name, records]) => [
        name,
        [records].flat().map((record) => record.version),
      ]),
    )
  }, hostName)

const VERSION = /^(\d+)\.(\d+)\.(\d+)$/
const CARET_RANGE = /^\^([1-9]\d*)\.(\d+)\.(\d+)$/

const toNumbers = (text, pattern) => pattern.exec(text)?.slice(1).map(Number)

/**
 * What is wrong with the host's version for an app that needs `range`, or
 * undefined when it fits.
 *
 * It reads caret ranges, alone or joined by `||`. The SDK writes no other kind
 * (`CYWEB_SHARED` in packages/app-runtime/src/vite/shared.ts). Anything else is
 * reported and not guessed at, because a wrong "it fits" would hide exactly
 * what this comparison is for.
 */
const versionProblem = (version, range) => {
  const have = toNumbers(version, VERSION)
  const accepted = String(range)
    .split('||')
    .map((part) => toNumbers(part.trim(), CARET_RANGE))
  if (have === undefined || accepted.includes(undefined)) {
    return `cannot compare the host's ${version} with ${range}`
  }
  const fits = accepted.some(
    ([major, minor, patch]) =>
      have[0] === major &&
      (have[1] > minor || (have[1] === minor && have[2] >= patch)),
  )
  return fits ? undefined : `the host has ${version}, the app needs ${range}`
}

/** Every package that the host cannot give an app as the app needs it. */
const sharedProblems = ({ needs, hasPanel }, hostShares) => {
  // A panel is a React component, so an app with a panel shares React. If its
  // record says otherwise, this script no longer reads the right place, and an
  // empty comparison would look like a pass.
  if (hasPanel && !needs.some(({ name }) => name === 'react')) {
    return ['it has a panel, but declares no shared React']
  }
  return needs.flatMap(({ name, range }) => {
    const versions = hostShares[name] ?? []
    if (versions.length === 0) {
      return [`${name}: the host does not share it, the app needs ${range}`]
    }
    return versions
      .map((version) => versionProblem(version, range))
      .filter((problem) => problem !== undefined)
      .map((problem) => `${name}: ${problem}`)
  })
}

/**
 * Loads one app the way the host does — `import()` → `init()` → `get()` — from
 * inside the host page, so the descriptor, the origin, CORS and every
 * transitive chunk fetch are the real ones.
 *
 * Runs entirely in the page: the dynamic import has to be evaluated by the
 * browser in that document's context for any of the above to mean anything.
 */
const loadApp = (page, { url, exposes, federationName, hostName }) =>
  page.evaluate(
    async ({ url, exposes, federationName, hostName, shareScope }) => {
      const problems = []

      // Status and MIME first. A 404 or a text/html error page produces a
      // baffling parse error from `import()` alone.
      let contentType = ''
      try {
        const res = await fetch(url)
        contentType = res.headers.get('content-type') ?? ''
        if (!res.ok) {
          return { ok: false, stage: 'fetch', detail: `HTTP ${res.status}` }
        }
        if (!/javascript|ecmascript/i.test(contentType)) {
          return {
            ok: false,
            stage: 'mime',
            detail: `served as "${contentType}", not JavaScript`,
          }
        }
      } catch (cause) {
        // Cross-origin failures land here rather than as a status code.
        return { ok: false, stage: 'fetch', detail: String(cause?.message) }
      }

      let mod
      try {
        mod = await import(/* @vite-ignore */ url)
      } catch (cause) {
        // THE 8/5 case: remoteEntry.js itself is fine, a chunk it imports is
        // not. The message names the missing module, so pass it through whole.
        return { ok: false, stage: 'import', detail: String(cause?.message) }
      }

      if (typeof mod.init !== 'function' || typeof mod.get !== 'function') {
        return {
          ok: false,
          stage: 'shape',
          detail: `not a Module Federation entry — exports: ${Object.keys(mod).join(', ') || '(none)'}`,
        }
      }

      // Init against the HOST's live share scope, so `shared` resolves to the
      // host's singletons exactly as it does in use.
      //
      // TWO levels, and the shape is not guessable — measured on a running
      // host. `__SHARE__` is keyed by federation INSTANCE name, and each
      // instance holds its scopes by scope name:
      //
      //   __FEDERATION__.__SHARE__.cyweb.default
      //     → { react, react-dom, react-dom/client, react/jsx-runtime,
      //         @mui/material, @emotion/react, @emotion/styled }
      //
      // `__SHARE__.default` does not exist, and `__SHARE__.cyweb` is the map of
      // scopes rather than the scope — passing either means init() never sees
      // the host's copies, which is invisible because init() accepts it.
      const scope =
        globalThis.__FEDERATION__?.__SHARE__?.[hostName]?.[shareScope]
      if (scope === undefined || Object.keys(scope).length === 0) {
        // Not a soft fallback: without the real scope this cannot tell an app
        // that reuses the host's React from one that bundles its own, and
        // saying so is better than reporting a pass that means less than it
        // appears to.
        return {
          ok: false,
          stage: 'scope',
          detail:
            `host published no share scope at ` +
            `__FEDERATION__.__SHARE__.${hostName}.${shareScope}`,
        }
      }

      try {
        await mod.init(scope)
      } catch (cause) {
        return { ok: false, stage: 'init', detail: String(cause?.message) }
      }

      // The ranges this app was built for, from the instance that init() made.
      const own = globalThis.__FEDERATION__.__INSTANCES__?.findLast(
        (instance) => instance.name === federationName,
      )
      const needs = Object.entries(own?.options?.shared ?? {}).flatMap(
        ([name, records]) =>
          [records].flat().map((record) => ({
            name,
            range: record.shareConfig?.requiredVersion,
          })),
      )

      // Every module the manifest says this app exposes.
      const loaded = []
      for (const name of exposes) {
        try {
          const factory = await mod.get(name)
          if (typeof factory !== 'function') {
            problems.push(`${name}: get() returned ${typeof factory}`)
            continue
          }
          loaded.push({ name, module: await factory() })
        } catch (cause) {
          problems.push(`${name}: ${cause?.message}`)
        }
      }

      const appConfig = loaded.find((x) => x.name === './AppConfig')?.module
      const cyApp = appConfig?.default ?? appConfig
      if (cyApp === undefined) {
        problems.push('./AppConfig did not yield a CyApp')
      } else if (cyApp.id !== federationName) {
        // The manifest and the artifact disagreeing means apps.json entries
        // built from the manifest would address the wrong app.
        problems.push(
          `id mismatch: manifest federationName "${federationName}" vs CyApp.id "${cyApp.id}"`,
        )
      }

      return {
        ok: problems.length === 0,
        stage: 'exposes',
        problems,
        contentType,
        id: cyApp?.id,
        version: cyApp?.version,
        apiVersion: cyApp?.apiVersion,
        resources: (cyApp?.resources ?? []).map((r) => `${r.slot}:${r.id}`),
        exposesLoaded: loaded.length,
        hasPanel: (cyApp?.resources ?? []).some((r) => Boolean(r.component)),
        needs,
      }
    },
    { url, exposes, federationName, hostName, shareScope: SHARE_SCOPE },
  )

/**
 * @returns {Promise<Map<string, string> | undefined>} 'pass' for each app, or
 *   the stage where it failed. Undefined when the host cannot run the check.
 */
const runContract = async (page, hostUrl, appsBase, apps) => {
  await page.goto(hostUrl, {
    timeout: NAVIGATION_TIMEOUT_MS,
    waitUntil: 'domcontentloaded',
  })

  try {
    await page.waitForFunction(
      () => globalThis.__CYWEB_HOST__ !== undefined,
      null,
      { timeout: DESCRIPTOR_TIMEOUT_MS },
    )
  } catch {
    console.log(`\n✗ ${hostUrl} publishes no window.__CYWEB_HOST__`)
    console.log(
      `  Run \`npm run preflight:host -- ${hostUrl}\` for the detail.`,
    )
    return undefined
  }

  const descriptor = await page.evaluate(() => globalThis.__CYWEB_HOST__)
  console.log(`\nPublished apps in ${appsBase}`)
  console.log(`  loaded by ${hostUrl}`)
  console.log(`  host remoteEntry ${descriptor.remoteEntry}`)

  // The descriptor names the host's federation instance. Its share scope lives
  // under the same name.
  const hostShares = await readHostShares(page, descriptor.name)
  if (Object.keys(hostShares).length === 0) {
    console.log(
      `\n✗ cannot read what the host shares: __FEDERATION__.__INSTANCES__ has ` +
        `no "${descriptor.name}" with shared packages`,
    )
    return undefined
  }
  const shares = Object.entries(hostShares).map(([name, v]) => `${name} ${v}`)
  console.log(`  host shares ${shares.join(', ')}\n`)

  const results = new Map()
  for (const app of apps) {
    const url = joinUrl(joinUrl(appsBase, app.publishPath), 'remoteEntry.js')
    const result = await loadApp(page, {
      url,
      exposes: app.exposes,
      federationName: app.federationName,
      hostName: descriptor.name,
    })

    // An app that did not get as far as init() has no `needs` to compare. When
    // both checks fail, the version is the likelier cause of the two.
    const mismatches =
      result.needs === undefined ? [] : sharedProblems(result, hostShares)
    if (mismatches.length > 0) {
      result.ok = false
      result.stage = 'shared'
      result.problems = [...mismatches, ...result.problems]
    }
    results.set(app.publishPath, result.ok ? 'pass' : result.stage)

    if (result.ok) {
      const v = result.version === undefined ? '' : ` v${result.version}`
      console.log(
        `  ✓ ${app.publishPath}${v}  api=${result.apiVersion}  ` +
          `${result.exposesLoaded}/${app.exposes.length} exposes  ` +
          (result.needs.length === 0
            ? 'shares nothing'
            : `${result.needs.length} shared versions fit`),
      )
      if (result.resources.length > 0) {
        console.log(`      ${result.resources.join(', ')}`)
      }
    } else {
      console.log(`  ✗ ${app.publishPath}  [${result.stage}]`)
      if (result.detail !== undefined) console.log(`      ${result.detail}`)
      for (const p of result.problems ?? []) console.log(`      ${p}`)
    }
  }

  const total = apps.length
  const failed = [...results.values()].filter((r) => r !== 'pass').length
  console.log(
    failed === 0
      ? `\n✓ contract passed — ${total} app(s) loaded`
      : `\n✗ contract FAILED — ${failed} of ${total} app(s) do not fit this host`,
  )
  if ([...results.values()].includes('shared')) {
    console.log(
      '  [shared]: the host does not share what the app was built for. See\n' +
        '  packages/app-runtime/src/vite/shared.ts for what has to change.',
    )
  }
  return results
}

/**
 * The synthetic apps, and what the contract has to say about each. Three of
 * them have to pass: a gate that turns everything down would get the others
 * right by accident.
 */
const SELFTEST_CASES = [
  // The 8/5 failure. Deliberately the SAME shape as the real bug rather than
  // something easier to fake: remoteEntry.js is valid JavaScript, served with
  // the right MIME type, answering 200 — and the chunk it imports is missing.
  // Every cheaper check passes that; only the in-browser import does not.
  { name: 'missing-chunk', expected: 'import' },

  { name: 'fits', expected: 'pass', needs: { react: '^18.3.1' } },
  { name: 'either', expected: 'pass', needs: { react: '^17.0.2 || ^18.3.1' } },
  { name: 'no-react', expected: 'pass', needs: {}, hasPanel: false },

  // What every published app becomes on the day the host moves to a new major.
  { name: 'other-major', expected: 'shared', needs: { react: '^17.0.2' } },
  { name: 'host-too-old', expected: 'shared', needs: { react: '^18.4.0' } },
  // This app adds its own MUI version to the share scope, as real ones do. That
  // must not count as something the host has. It needs nothing else, so that no
  // other package can be the reason why it is turned down.
  {
    name: 'not-in-host',
    expected: 'shared',
    needs: { '@mui/material': '^5.18.0' },
    hasPanel: false,
  },
  { name: 'odd-range', expected: 'shared', needs: { react: '>=18' } },
  { name: 'react-undeclared', expected: 'shared', needs: {} },
]

/** The host: a descriptor, a federation instance and a share scope. */
const SELFTEST_PAGE = `<!doctype html><meta charset=utf-8><script>
  window.__CYWEB_HOST__ = Object.freeze({
    name: 'cyweb',
    remoteEntry: '${SELFTEST_HOST}remoteEntry.js',
    apiVersion: '1.0',
  })
  const react = { version: '18.3.1', get: () => () => ({}), loaded: true }
  window.__FEDERATION__ = {
    __INSTANCES__: [{ name: 'cyweb', options: { shared: { react: [react] } } }],
    __SHARE__: { cyweb: { default: { react: { '18.3.1': react } } } },
  }
</script>`

/** A remoteEntry.js that does what the federation runtime does in init(). */
const selftestEntry = ({ name, needs, hasPanel = true }) => {
  if (needs === undefined) {
    return `import './assets/_virtual_mf-localSharedImportMap-gone.js'
            export const init = () => {}
            export const get = () => () => ({})`
  }
  const shared = Object.entries(needs).map(([pkg, requiredVersion]) => {
    const version = /\d+\.\d+\.\d+/.exec(requiredVersion)?.[0] ?? '18.3.1'
    return [pkg, [{ version, from: name, shareConfig: { requiredVersion } }]]
  })
  const resources = hasPanel
    ? [{ slot: 'right-panel', id: 'Panel', component: {} }]
    : []
  const app = { id: name, apiVersion: '1.0', resources }
  return `
    const shared = ${JSON.stringify(Object.fromEntries(shared))}
    export const init = (scope) => {
      const options = { shared }
      __FEDERATION__.__INSTANCES__.push({ name: '${name}', options })
      for (const [pkg, [record]] of Object.entries(shared)) {
        scope[pkg] = { ...scope[pkg], [record.version]: record }
      }
    }
    export const get = () => () => ({ default: ${JSON.stringify(app)} })`
}

/** Runs the contract against the synthetic host and apps, with no network. */
const selftest = async (page) => {
  await page.route('**/selftest.invalid/**', (route) => {
    const url = route.request().url()
    if (url === SELFTEST_HOST) {
      return route.fulfill({ contentType: 'text/html', body: SELFTEST_PAGE })
    }
    const app = SELFTEST_CASES.find(
      ({ name }) => url === `${SELFTEST_APPS}/${name}/remoteEntry.js`,
    )
    if (app !== undefined) {
      return route.fulfill({
        contentType: 'application/javascript',
        body: selftestEntry(app),
      })
    }
    // The Jekyll-shaped hole.
    return route.fulfill({ status: 404, body: 'Not Found' })
  })

  const apps = SELFTEST_CASES.map(({ name }) => ({
    publishPath: name,
    exposes: ['./AppConfig'],
    federationName: name,
  }))
  const results = await runContract(page, SELFTEST_HOST, SELFTEST_APPS, apps)

  const wrong = SELFTEST_CASES.filter(
    ({ name, expected }) => results?.get(name) !== expected,
  )
  if (wrong.length > 0) {
    console.log('\n✗ SELFTEST FAILED — the contract misjudged these apps:')
    for (const { name, expected } of wrong) {
      console.log(`  ${name}: ${results?.get(name)} instead of ${expected}`)
    }
    return false
  }
  console.log(
    `\n✓ selftest passed — ${apps.length} synthetic apps judged as expected, ` +
      'and the failures above are the ones it has to find',
  )
  return true
}

const main = async () => {
  const args = process.argv.slice(2)
  const isSelftest = args.includes('--selftest')
  const [hostUrl, appsBase] = args.filter((a) => !a.startsWith('--'))

  if (!isSelftest && (hostUrl === undefined || appsBase === undefined)) {
    console.error(
      'usage: npm run preflight:apps -- <hostUrl> <appsBaseUrl>\n' +
        '       npm run preflight:apps -- --selftest',
    )
    process.exit(1)
  }

  const browser = await chromium.launch()
  try {
    const page = await browser.newPage()
    if (isSelftest) {
      process.exitCode = (await selftest(page)) ? 0 : 1
      return
    }
    const results = await runContract(page, hostUrl, appsBase, publishedApps())
    const passed =
      results !== undefined && [...results.values()].every((r) => r === 'pass')
    process.exitCode = passed ? 0 : 1
  } finally {
    await browser.close()
  }
}

await main()
