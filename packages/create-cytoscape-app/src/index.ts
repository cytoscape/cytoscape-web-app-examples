#!/usr/bin/env node

/**
 * `npm create cytoscape-app my-app`
 *
 * Every prompt has a flag equivalent, and `--yes` accepts every default without
 * asking. That is a hard requirement rather than a convenience: a large share of
 * the people this exists for are driving it through an LLM, and an interactive
 * prompt with no flag makes the whole path unusable to them.
 */

import { spawnSync } from 'node:child_process'
import { createInterface } from 'node:readline/promises'

import { isInteractive } from './interactive.js'
import { basename, resolve } from 'node:path'

import {
  SHARED_HOST_URL,
  TEMPLATES,
  type PackageManager,
  type ScaffoldSpec,
  type Template,
  displayNameFromId,
  idFromDirectory,
  installCommand,
  isPortFree,
  pickPort,
  scaffold,
  validateSpec,
  warnSpec,
} from './scaffold.js'

const USAGE = `create-cytoscape-app — scaffold a Cytoscape Web app

  npm create cytoscape-app <directory> [options]

Options
  --id <name>             Module Federation container name and CyApp.id.
                          A JavaScript identifier. Default: from the directory
  --package-name <name>   npm package name.        Default: the directory name
  --display-name <text>   Shown in Manage Apps.    Default: from --id
  --description <text>    One line, shown with it. Default: a placeholder
  --version <semver>      Default: 0.1.0
  --port <number>         Dev server port. Default: the first usable one from
                          6000 — browsers refuse some ports (6000 is X11)
  --template <name>       ${TEMPLATES.join(' | ')}
                          Default: panel
  --pm <npm|pnpm>         Package manager for the install. Default: npm
  --no-install            Skip dependency installation
  --yes, -y               Accept every default; never prompt
  --help, -h              This text

Directory name, package name, display name and app id are four different
things. Set them separately or let them default from one another.
`

const KNOWN_FLAGS = new Set([
  '--id',
  '--package-name',
  '--display-name',
  '--description',
  '--version',
  '--port',
  '--template',
  '--pm',
  '--no-install',
  '--yes',
  '-y',
  '--help',
  '-h',
])

const die = (message: string): never => {
  process.stderr.write(`${message}\n`)
  process.exit(1)
}

const argv = process.argv.slice(2)

if (argv.includes('--help') || argv.includes('-h')) {
  process.stdout.write(USAGE)
  process.exit(0)
}

// Unknown flags are rejected, not ignored. A misspelled --prot would otherwise
// scaffold silently onto a port the developer did not choose.
const unknown = argv.filter((a) => a.startsWith('-') && !KNOWN_FLAGS.has(a))
if (unknown.length > 0) {
  die(`create-cytoscape-app: unknown option ${unknown.join(', ')}\n\n${USAGE}`)
}

const valueFlags = new Set([
  '--id',
  '--package-name',
  '--display-name',
  '--description',
  '--version',
  '--port',
  '--template',
  '--pm',
])
const flag = (name: string): string | undefined => {
  const i = argv.indexOf(name)
  return i === -1 ? undefined : argv[i + 1]
}
const positionals = argv.filter(
  (a, i) => !a.startsWith('-') && !(i > 0 && valueFlags.has(argv[i - 1])),
)

const yes = argv.includes('--yes') || argv.includes('-y')
const noInstall = argv.includes('--no-install')
const pmFlag = flag('--pm') ?? 'npm'
const pm: PackageManager =
  pmFlag === 'npm' || pmFlag === 'pnpm'
    ? pmFlag
    : die(`create-cytoscape-app: --pm must be npm or pnpm`)

// Interactive only when someone is actually there to answer.
//
// `--yes` is the explicit way in. The TTY check is the one that matters in
// practice: the Quick Start is a three-line block, and pasting it fed `cd
// my-app` and `npm run dev` to the prompts as ANSWERS, then exited 13 on an
// unsettled await with stdin exhausted. The reporter of that read it as the
// package not being installed, which is exactly how illegible it was
// (issue #6). Prompting into a pipe cannot work; taking the defaults can.
const interactive = isInteractive(yes)
if (!yes && !interactive) {
  process.stderr.write(
    'create-cytoscape-app: stdin is not a terminal — using defaults. ' +
      'Pass --id, --port and --template to choose them explicitly.\n',
  )
}
const rl = interactive
  ? createInterface({ input: process.stdin, output: process.stdout })
  : undefined
const ask = async (question: string, fallback: string): Promise<string> => {
  if (rl === undefined) return fallback
  const answer = (await rl.question(`${question} (${fallback}) `)).trim()
  return answer === '' ? fallback : answer
}

const targetDir = positionals[0] ?? (await ask('Directory', 'my-cytoscape-app'))
const defaultId = idFromDirectory(targetDir)

const id = flag('--id') ?? (await ask('App id (JavaScript identifier)', defaultId))
const packageName =
  flag('--package-name') ?? (await ask('Package name', basename(resolve(targetDir))))
const displayName =
  flag('--display-name') ?? (await ask('Display name', displayNameFromId(id)))
const description =
  flag('--description') ??
  (await ask('Description', `A Cytoscape Web app`))
const version = flag('--version') ?? (await ask('Version', '0.1.0'))
const template = (flag('--template') ?? (await ask(`Template (${TEMPLATES.join('|')})`, 'panel'))) as Template

const portFlag = flag('--port')
const port =
  portFlag === undefined
    ? Number(await ask('Dev server port', String(await pickPort())))
    : Number(portFlag)

rl?.close()

const spec: ScaffoldSpec = {
  targetDir,
  packageName,
  id,
  displayName,
  description,
  version,
  port,
  template,
}

// ── Validate EVERYTHING before touching the filesystem ─────────────────────
const problems = validateSpec(spec)
if (Number.isInteger(port) && port >= 1024 && port <= 65535 && !(await isPortFree(port))) {
  problems.push(
    `--port ${port} is already in use. The dev server binds it with strictPort, ` +
      `so it would fail to start rather than quietly move`,
  )
}
if (problems.length > 0) {
  process.stderr.write(
    `create-cytoscape-app: ${problems.length} problem(s), nothing was written:\n` +
      problems.map((p) => `  ✗ ${p}\n`).join(''),
  )
  process.exit(1)
}

// Warnings, not problems: stderr, and the project is still written. A warning
// that exited non-zero would be a failure with a friendly message.
for (const warning of warnSpec(spec)) {
  process.stderr.write(`create-cytoscape-app: ${warning}\n`)
}

const files = scaffold(spec)
process.stdout.write(`\nCreated ${resolve(targetDir)} — ${files.length} files\n`)

if (!noInstall) {
  process.stdout.write(`\nInstalling with ${pm}…\n`)
  const { command, args, shell } = installCommand(pm)
  const { status, error } = spawnSync(command, args, {
    cwd: resolve(targetDir),
    stdio: 'inherit',
    shell,
  })
  if (status !== 0) {
    // `error` is set when the package manager could not be started at all;
    // otherwise it ran, and its own output says what went wrong.
    process.stderr.write(
      `\n${pm} install failed${error ? ` to start (${error.message})` : ''}. ` +
        `The project is written; run it again yourself.\n`,
    )
    process.exit(1)
  }
}

process.stdout.write(`
Next:

  cd ${targetDir}${noInstall ? `\n  ${pm} install` : ''}

Start your coding agent there, and say what the app should do. AGENTS.md tells it
how a Cytoscape Web app works.

By hand:

  ${pm} run dev

The dev server prints a link that installs this app into a Cytoscape Web running
on your machine. Nothing in the cytoscape-web repository needs editing.

No Cytoscape Web on your machine? Use the shared development host:

  npx cross-env CYWEB_DEV_HOST=${SHARED_HOST_URL} ${pm} run dev
`)
