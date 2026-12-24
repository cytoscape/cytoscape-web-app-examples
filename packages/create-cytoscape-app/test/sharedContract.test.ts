// The scaffolder and the runtime reader have to agree, and cannot import from
// each other.
//
// `create-cytoscape-app` does not depend on `@cytoscape-web/app-runtime` — it
// only writes a package.json that names it — so the SemVer grammar and the
// reserved-id list are copied here. A copy is a copy that drifts, so these tests
// read the normative artifact and fail when it does. Scaffolding a project that
// then fails its own first build is the failure being prevented.
//
// The slots in the generated smoke test are a copy too, of a type, which a test
// cannot import. Two of the five were in it, so a correct app failed its own
// `npm test`.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import {
  RESERVED_APP_IDS,
  SEMVER,
  TEMPLATES,
  validateSpec,
  warnSpec,
} from '../src/scaffold.js'

const artifact = JSON.parse(
  readFileSync(
    join(
      import.meta.dirname,
      '../../app-runtime/schema/cy-manifest-v1.predicates.json',
    ),
    'utf8',
  ),
) as {
  reservedIds: { values: string[] }
  version: { grammarPattern: string }
}

const corpus = JSON.parse(
  readFileSync(
    join(
      import.meta.dirname,
      '../../app-runtime/schema/corpus/semver-profile.json',
    ),
    'utf8',
  ),
) as {
  cases: {
    version: string
    grammarValid: boolean
    submissionProfileValid: boolean
  }[]
}

const specWith = (over: Record<string, unknown>) => ({
  targetDir: 'my-app',
  packageName: 'my-app',
  id: 'myApp',
  displayName: 'My App',
  description: 'x',
  version: '1.0.0',
  port: 6431, // 6000 is X11, and the scaffolder refuses browser-blocked ports
  template: 'panel' as const,
  ...over,
})

describe('SemVer grammar', () => {
  it('is byte-for-byte the pattern the predicate artifact defines', () => {
    expect(SEMVER.source).toBe(artifact.version.grammarPattern)
  })

  it.each(
    corpus.cases.map((c) => [c.version === '' ? '(empty)' : c.version, c]),
  )('agrees with the runtime reader on %s', (_label, testCase) => {
    expect(SEMVER.test(testCase.version)).toBe(testCase.grammarValid)
  })

  it('rejects a version the old looser pattern accepted', () => {
    // The previous regex allowed leading zeroes in a numeric prerelease
    // identifier, so `1.0.0-01` scaffolded and then failed the first build.
    expect(
      validateSpec(specWith({ version: '1.0.0-01' })).join('\n'),
    ).toContain('is not canonical SemVer')
  })
})

describe('reserved app ids', () => {
  it('is exactly the list the predicate artifact defines', () => {
    expect([...RESERVED_APP_IDS].sort()).toEqual(
      [...artifact.reservedIds.values].sort(),
    )
  })

  it.each(RESERVED_APP_IDS.map((id) => [id]))(
    'refuses to scaffold --id %s',
    (id) => {
      expect(validateSpec(specWith({ id })).join('\n')).toContain('is reserved')
    },
  )

  it('still accepts an ordinary id', () => {
    expect(validateSpec(specWith({}))).toEqual([])
  })
})

describe('the slots the smoke tests accept', () => {
  const read = (path: string): string =>
    readFileSync(join(import.meta.dirname, '../../..', path), 'utf8')
  const quoted = (list: string | undefined): string[] =>
    [...(list ?? '').matchAll(/'([^']+)'/g)].map((match) => match[1]).sort()

  const slots = quoted(
    /^type ResourceSlot = ([^;]+);/m.exec(
      read('node_modules/@cytoscape-web/api-types/dist/index.d.ts'),
    )?.[1],
  )

  it('reads them from api-types, or this file proves nothing', () => {
    expect(slots).toContain('right-panel')
  })

  // The example apps are not generated, but people copy project-template by
  // hand, and read the other two.
  it.each([
    ...TEMPLATES.map((t) => `packages/create-cytoscape-app/templates/${t}`),
    'project-template',
    'hello-world',
    'network-workflows',
  ])('are all of them in %s', (dir) => {
    const list = /const SLOTS: ResourceSlot\[\] = \[([^\]]+)\]/.exec(
      read(`${dir}/test/appConfig.test.ts`),
    )
    expect(quoted(list?.[1])).toEqual(slots)
  })
})

describe('the submission profile is a warning, never a refusal', () => {
  const profileCases = corpus.cases.filter(
    (c) => c.grammarValid && !c.submissionProfileValid,
  )

  it('has cases to check — otherwise this file proves nothing', () => {
    expect(profileCases.length).toBeGreaterThan(0)
  })

  it.each(
    profileCases.map(
      (c) => [c.version.slice(0, 40), c] as [string, (typeof profileCases)[0]],
    ),
  )('warns about %s without refusing to scaffold', (_label, testCase) => {
    const spec = specWith({ version: testCase.version })
    // Nothing to fix in the project itself: it builds and runs. The rule is
    // about a ZIP filename and a URL path segment, so it is said, not enforced.
    expect(validateSpec(spec)).toEqual([])
    expect(warnSpec(spec).join('\n')).toContain('App Store submission rejects')
  })

  it('says nothing about a version that satisfies the profile', () => {
    for (const testCase of corpus.cases.filter(
      (c) => c.submissionProfileValid,
    )) {
      expect(
        warnSpec(specWith({ version: testCase.version })),
        testCase.version,
      ).toEqual([])
    }
  })
})

describe('a prerelease identifier may contain hyphens', () => {
  it('does not warn about an alphanumeric identifier that ends in digits', () => {
    // `1.0.0-alpha-9007199254740992` has ONE prerelease identifier, and it is
    // alphanumeric. Splitting on every hyphen read the tail as a numeric
    // identifier and warned about a version the runtime profile accepts — the
    // scaffolder and the packager disagreeing about the same rule.
    expect(
      warnSpec(specWith({ version: '1.0.0-alpha-9007199254740992' })),
    ).toEqual([])
  })

  it('still warns when a numeric identifier really is too large', () => {
    expect(
      warnSpec(specWith({ version: '1.0.0-9007199254740992' })).join('\n'),
    ).toContain('MAX_SAFE_INTEGER')
    expect(
      warnSpec(specWith({ version: '9007199254740992.0.0' })).join('\n'),
    ).toContain('MAX_SAFE_INTEGER')
  })
})
