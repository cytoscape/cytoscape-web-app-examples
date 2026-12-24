import type { Plugin } from 'vite'

/**
 * Makes the dev server compile JSX the way a build does.
 *
 * For a session whose host is not on this machine. That host is taken for a
 * production build, as every deployed one is. If it is a development build
 * after all, such as a colleague's dev server, it runs this output just as
 * well.
 *
 * By default a Vite dev server writes JSX for a development page:
 *
 *  - Fast Refresh adds a check to every component file that throws "can't
 *    detect preamble" unless the PAGE has set the refresh globals. Only a page
 *    served by a dev server does, and here the page belongs to the host.
 *  - JSX becomes `jsxDEV()` calls. The host shares its React, and a production
 *    React does not implement that function.
 *
 * Either one breaks the app: a panel shows "Plugin unavailable", and from then
 * on the app does not load at all, because the federation plugin has noted that
 * it needs `react/jsx-dev-runtime`, which the host does not share.
 *
 * Both settings are needed. `hmr: false` is what turns Fast Refresh off: the
 * React plugin sets `oxc.jsx.refresh` itself, so setting that here would lose.
 * It leaves `jsxDEV()` in place.
 *
 * Not used for a local host, where it would take something away. There, once a
 * component has loaded, saving a file that is not a component reloads the page.
 *
 * A `config` hook rather than part of the generated config, so that it applies
 * after an app's own `vite` option. An `hmr` setting written for the local host
 * would otherwise bring the failure back.
 */
export const sharedHostJsx = (): Plugin => ({
  name: 'cyweb-shared-host-jsx',
  apply: 'serve',
  config: () => ({
    server: { hmr: false },
    oxc: { jsx: { development: false } },
  }),
})
