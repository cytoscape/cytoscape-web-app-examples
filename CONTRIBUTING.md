# Contributing

This page is for work on this repository: the example apps, the cookbook, the
guides, and the two npm packages. To build an app of your own you need none of
it. See the [README](README.md).

[CLAUDE.md](CLAUDE.md) describes the repository in more detail than this page, for
coding agents. Claude Code reads it by itself. Tell any other agent to read it.

## Run the example apps

You need Node.js 24 or newer, and a checkout of the host,
[cytoscape-web](https://github.com/cytoscape/cytoscape-web), next to this one:

```bash
git clone https://github.com/cytoscape/cytoscape-web.git
git clone https://github.com/cytoscape/cytoscape-web-app-examples.git

# Terminal 1: the four apps
cd cytoscape-web-app-examples
npm install
npm run build:sdk       # once, and after a change in packages/
npm run dev

# Terminal 2: the host, on port 5500
cd cytoscape-web
npm install
npm run dev
```

Without `build:sdk` the dev servers stop with "Cannot find module
'…/app-runtime/dist/vite/index.js'": the apps use the packages in this
repository, and those have to be built first.

Then open `http://localhost:5500`. The host's dev server reads its
`src/assets/apps.local.json`, which already lists the four apps. What happens next
depends on the host's version:

- **Cytoscape Web 1.1.1 and later** turn all four on by themselves, except one
  that you turned off earlier in this workspace: turn it back on under
  **Apps → Manage Apps...**. An app whose dev server is not running is reported
  when the host starts ("apps failed to load") and marked *failed* there: start
  its dev server and reload the page, or turn the app off.
- **Cytoscape Web 1.1.0** starts them off: enable one under
  **Apps → Manage Apps...**.

Reload the host's page after you change an app. There is no hot reload inside the
host.

## Commands

```bash
npm run dev                     # run all four apps
npm run dev:hello-world         # run one app
npm run dev:network-statistics
npm run dev:network-workflows
npm run dev:project-template
npm run build                   # build the packages and the apps
npm run deploy                  # build, then copy each app's dist/ into docs/
```

GitHub Pages serves `docs/` from the `main` branch, as it is committed.

## Checks

After `npm install` and `npm run build:sdk`:

```bash
npm run typecheck
npm test
npm run manifest:validate       # apps.manifest.json agrees with the apps
npm run check:imports           # no import that would bundle a second copy of MUI
npm run build                   # again after each change: the next check reads dist/
npm run verify:federation       # the built dist/ has the right federation shape
```

Two more read what is deployed, not what is built. They open a browser:

```bash
npx playwright install chromium                  # once
npm run preflight:host -- <hostUrl>              # the host publishes a usable descriptor
npm run preflight:apps -- <hostUrl> <appsBase>   # the published apps load in that host
```

`verify:federation` reads `dist/` and `preflight:host` reads the host, so neither
sees a fault in how the apps are served. That has happened: GitHub Pages ran
`docs/` through Jekyll, which drops every path that starts with `_`, and the
`_virtual_mf-*` file that each app imports first answered 404 while both checks
passed. `preflight:apps` loads each published app with a real `import()` inside a
real host page. Add `--selftest` to see that it can still fail.

## Change the cookbook or a guide

`docs/llms.txt` and `docs/llms-full.txt` are generated, and every link in them
names the last commit that changed `cookbook/` or `guides/`. A change to either
folder therefore takes two commits:

1. Commit your change.
2. Run `node scripts/cookbook-index.mjs --llms`, and commit the two files on their
   own.

`cookbook/README.md` is generated as well: edit the recipes' headers or
`scripts/cookbook-index.mjs`, then run `node scripts/cookbook-index.mjs`.
[Writing a recipe](cookbook/WRITING-RECIPES.md) has the rules for recipes.

## Pull requests

- Open them against `development`.
- **Merge with a merge commit, never a squash.** A squash replaces the commit that
  `docs/llms*.txt` name, and CI fails.
- What visitors see on GitHub, on the Pages site and in `llms.txt` comes from
  `main`. It changes when `development` is merged there.

## Release the npm packages

`create-cytoscape-app` and `@cytoscape-web/app-runtime` are published by the
[Release packages](.github/workflows/release-packages.yml) workflow, not from a
workstation:

1. Raise the version in the package's `package.json` and in `package-lock.json`,
   and merge the change. If new apps need this version of `app-runtime`, raise
   `SDK_VERSION` in `packages/create-cytoscape-app/src/scaffold.ts` in the same
   change, and release both packages. A new minor version always needs it: `^0.4.3`
   does not admit 0.5.0, and `npm test` fails until the two agree.
2. Run the workflow with `dry_run` on. It says which versions it would publish.
3. Run it again with `dry_run` off. Each run waits for a maintainer to approve the
   `release` environment.

The files that a new app starts with come from `create-cytoscape-app`, and so do
its `README.md`, `AGENTS.md` and `CLAUDE.md`. A change to them reaches users only
with a release.
