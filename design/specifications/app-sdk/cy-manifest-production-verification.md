# Verification plan — `cy-manifest.json` on the production App Store

> Drafted 2026-12-15. The App Store now serves Cytoscape Web apps in production at
> <https://apps.cytoscape.org/apps/platform/web/>. This plan checks the production Store
> against Gate 2 of [cy-manifest-checklist.md](cy-manifest-checklist.md) ("Store
> adoption"), which is where Issue #8 closes. Gate 2 is the Store's and the host's work,
> not this repository's. This plan gathers the evidence that can be gathered from
> outside, and §3 names, for each Gate 2 item, the evidence only the Store or the host
> can supply.
>
> _Design: [cy-manifest.md](cy-manifest.md) §8.2, §11. Baseline:
> [cy-manifest-phase0-baseline.md](cy-manifest-phase0-baseline.md) §5 (the stage
> submission of 2026-08-28)._

## 1. What production serves today (observed 2026-12-15)

The web platform page lists four apps. Three have a Cytoscape Web artifact under
`https://apps.cytoscape.org/web/{slug}/{version}/`. The fourth, MCODE, is listed with a
desktop download.

| Slug / version | Catalog `id` | `cy-manifest.json` served | Its `generator` | Conforms to v1 |
| --- | --- | --- | --- | --- |
| `happ/0.1.1` | `hApp` | yes | `@cytoscape-web/app-runtime@0.4.0` | yes |
| `networkanalyzer/1.0.0` | `networkAnalyzer` | yes | `@cytoscape-web/app-runtime@0.4.0-next.1` | yes (preview identity) |
| `multiscalepathwayviewer/0.1.0` | `multiscalePathwayViewer` | yes | none | **no**: no `formatVersion`, `type`, `entry` or `generator` |

The install link (`/download/install/{slug}/{version}?platform=web`) goes to
`https://web.cytoscape.org/?installApp=<catalog manifest.json URL>`.

### What already meets the contract

- **Canonical id.** Every catalog `id` equals `cy-manifest.id`. The URL slug is still
  the lowercased name, but the slug is only a path. The id the host registers is the
  exact identifier. On stage (2026-08-28) the catalog id was derived from the display
  name, and the app could not load. That defect is gone in production.
- **Name.** The catalog `name` equals `cy-manifest.name` for all three.
- **Layout.** `/web/{slug}/{version}/` holds `manifest.json` (a one-element
  `AppCatalogEntry[]`) and `remoteEntry.js`. `mf-manifest.json` is not served.
  `Access-Control-Allow-Origin: *` is set, and HTTP redirects to HTTPS.

### What does not meet it yet

| Observation | Gate 2 item |
| --- | --- |
| The catalog `description`, `license` and `tags` are empty for all three, although `cy-manifest.json` carries them (NetworkAnalyzer: a description, `MIT`, one tag). The catalog `author` comes from elsewhere: NetworkAnalyzer's `cy-manifest.author` is "Cytoscape Consortium", but its catalog `author` is a person's name. The manifest's metadata is not read, which was the point of Issue #8 | §11.5: the catalog projection copies `author`, `description`, `license` and `tags` where present |
| The submitted `cy-manifest.json` is served as is, beside the generated catalog entry | "The submitted manifest is never republished" |
| A `cy-manifest.json` with no `formatVersion`, `type`, `entry` or `generator` was accepted and published. That archive also published `index.html` | "Validated against the pinned schema and predicate artifact" |
| `Cache-Control: no-cache, no-store, must-revalidate` on versioned files. No `X-Content-Type-Options` or `Cross-Origin-Resource-Policy`. `Content-Type: application/javascript`. Unchanged since stage | "Immutable versioned URLs … the full response matrix" (the Store chose this caching on stage; confirm it is deliberate) |
| Directory listing, and whether any unreviewed artifact is reachable: results are reported to the Store team directly, not here (V0-4) | "No unreviewed artifact gets a public URL" |

## 2. The verification steps

Steps run from least to most intrusive. V0 and V1 read only what is public. V2 and V3
submit to the Store and need the maintainer, and V3 also needs the Store team's consent.

### V0 — Passive audit of every published web app (script, read-only)

For each app on `/apps/platform/web/`:

1. Fetch the catalog `manifest.json`, and whatever is public at `cy-manifest.json`. The
   public catalog is all V0 can rely on. A compliant Store never republishes the
   submitted `cy-manifest.json` (§11.4), and a known-field-only projection is optional,
   so a 404 there is the expected answer, not a gap. Today the submitted file is served
   as is, which is itself the §1 finding.
2. When a source manifest is public, validate it with the SDK's own schema and
   predicates (`packages/app-runtime/schema/`), by `$id` and digest from `ledger.json`,
   and compare it with the catalog field by field: `id` and `name` must be equal, and
   §11.5 says which other fields the catalog copies. When none is public, record the
   source comparison as **unverified from outside**. The source for the reference app
   is V2's own archive; for anyone else's app, only the Store's retained record can
   supply it.
3. Probe the version root for the members the packager denies: `index.html`,
   `mf-manifest.json`, `mf-stats.json`, `remoteEntry.ssr.js` and `*.map`. Record the
   response headers of `manifest.json`, `remoteEntry.js` and one chunk.
4. Check that no path under `/web/` lists a directory, and that nothing outside a
   published `{slug}/{version}/` answers. Report any finding here **privately to the
   Store team, not in a public issue**.

Output: a table like §1, dated, kept beside this file.

### V1 — Load every published app in the production host (script, read-only)

Extend `scripts/preflight-apps.mjs` with a mode that takes catalog `manifest.json` URLs
instead of this repository's `apps.manifest.json`. In a real `https://web.cytoscape.org`
page, initialized against the host's own `window.__CYWEB_HOST__` and the real
`__FEDERATION__.__SHARE__.cyweb.default` scope, for each app:

- the remote loads through a real `import()`, transitive chunks included;
- `./AppConfig` has a **`default` export** that is an object with a non-empty string `id`
  and `name`, and a present canonical `version` (§11.9). No fallback to the module
  object: the existing preflight's `appConfig.default ?? appConfig` must not be used here,
  because the host requires `module.default`;
- `AppConfig.default.id` equals the catalog `id`, and `AppConfig.default.version` the
  catalog `version`, as exact strings;
- against the source manifest, where V0 or V2 has one: `id` and `version` equal
  `cy-manifest.id` and `cy-manifest.version`, and the catalog `name` equals
  `cy-manifest.name`, which is authoritative (§11.9). Without one, those comparisons
  are recorded as unverified.

`--selftest` must still fail on a broken app, and on a module with no `default` export.
This checks the shape and the identity from outside; Gate 2's "Exact identity" item also
needs the Store to run the same check before publication, which only the Store can show.

### V2 — One reference submission (maintainer)

Repeats the stage baseline of 2026-08-28 against production. It also closes the open
Phase 4 item, "The current Store still accepts the archive".

1. Scaffold outside this repository with the released `create-cytoscape-app@0.4.4`. Fill
   in `author`, `license`, `repository`, `homepage`, `keywords` and `description` in
   `package.json`. Run `npm run build:zip`. Record the archive's size, member list and
   SHA-256.
2. Submit it through the production form. Note every field the form still asks for that
   `cy-manifest.json` already holds.
3. After publication, run V0 and V1 on it. Expected: the catalog id is the `cyweb.id`;
   the served `remoteEntry.js` hashes the same as the local one; the app installs from
   the listing's link and loads.
4. Submit version `0.1.1` of the same id. Expected: a new versioned path; `0.1.0` is
   unchanged; the id stays owned by the same publisher.

Use an id that marks it as a test, and agree with the Store team beforehand how it is
withdrawn afterwards.

### V3 — Rejection cases (maintainer, with the Store team's consent; stage preferred)

Each archive differs from V2's in one way. Each must be rejected before anything gets a
public URL, with a message that names the cause:

| Case | Expected |
| --- | --- |
| No `cy-manifest.json` | rejected, or the Store's documented fallback |
| `cy-manifest.id` differs from `AppConfig.default.id` | rejected |
| Reserved id (`constructor`) | rejected |
| Version with build metadata (`1.0.0+a`) | rejected |
| Unknown `formatVersion` (`2`) | rejected |
| A manifest over 16,384 UTF-8 octets, or with a BOM | rejected |
| An unknown extra property (`x-note`) | accepted, audit-warned, not republished |
| Another publisher's existing id | rejected |

Run these on stage unless the Store team says production is the only faithful
environment. A rejection that publishes anything is itself a finding.

## 3. Gate 2, item by item: who owns it and what evidence would check it

V0–V3 observe the Store and the host from outside. Several Gate 2 items are about how
the Store or the host works inside, and those need evidence from their owners. An item
stays **unverified** until its evidence is supplied; passing V0–V3 does not check it.

| Gate 2 item | Owner | Evidence from this plan | Evidence still needed from the owner |
| --- | --- | --- | --- |
| `cy-manifest.id` is the canonical id; reserved list; ids immutable and owned by a publisher | Store | V0-2, V1 (id); V2-4 (same id, new version); V3 (reserved id, another publisher's id) | That no production path derives an id from the name |
| Raw-byte validation before the schema | Store | V3 (oversized, BOM) | The rest of the list in §11.2: duplicate members, trailing data, nesting bound, UTF-8 checks |
| Validated against the pinned schema and predicates, never renormalized | Store | V0-2 (today: a non-conforming manifest was published); V3 (`formatVersion: 2`, build metadata) | The pinned `$id`s and digests the Store uses |
| Unknown properties inert and audit-warned; never republished; projection known-field-only | Store | V0-1 (today: republished); V3 (`x-note`) | The audit warning, and the retention policy for the private source |
| Ingestion state machine; isolated, deny-by-default browser verification; create-only publication | Store | V0-4 (whether unreviewed artifacts are reachable; reported privately) | The state machine and the verifier's isolation, as documented and demonstrated by the Store |
| Exact identity, checked by the Store before publication | Store | V1 (from outside, after publication); V3 (id mismatch rejected) | The Store's own check, against the real share scope |
| Two pinned endpoints, or a same-origin verifier plus a staged-CDN suite | Store | none | The endpoint design and its test suite |
| Immutable versioned URLs, cookie-less origin, no redirects, response matrix | Store | V0-3 (headers today); V2-4 (old version unchanged) | Whether the caching policy is deliberate; the response matrix tested in browsers |
| Versioned publication profile requiring an author name and an HTTPS homepage | Store | V2-2 (what the form still asks) | The published profile |
| Default-catalog origin gate; production rejects non-production origins | host | none | The host change and its tests at install, activation, reactivation and startup |
| Catalog handoff deployed | host | V2-3 (the listing's install link) | The generated global catalog, the origin allowlists, and an E2E run |
| Compatibility enforced at every activation and startup | host | none | The pinned `node-semver` version and prerelease policy, and their tests |
| Revocation, and ZIP versus GitHub-build authority | Store and host | none | The written policy |

## 4. What closes Issue #8

Issue #8 closes when every row in §3 is checked, on the evidence named there, and the
Store team agrees with the result. If V0–V3 pass but the catalog still does not copy the
manifest's metadata (§11.5), the issue stays open: retyping it is the cost the issue
describes.

## 5. What to send the Store team first

- §1's findings, as a comment on #11 (public), **except** anything from V0-4, which goes
  to the Store team directly.
- §3's last column, as the list of evidence the gate needs from the Store and the host.
- The open notice from Phase 8 of the checklist: the stable identities to pin, with their
  `$id`s and digests from `ledger.json`.
- A request for consent and a window for V2 and V3.
