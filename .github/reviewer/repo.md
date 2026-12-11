# specifica — the risk map

**The only part of the reviewer that is about this repository.** `rules.md` beside it is review craft
and is identical in every repo that adopts this; rewrite this file when this repo's risks change.

## Depth follows blast radius, not line count

| path | a mistake costs | how to review |
|---|---|---|
| `packages/format/` (parse/serialize) | every host and tool that reads `.specifica/` — a wire change silently corrupts specs | **deep** on round-trip fidelity: byte-exact spec.md, no whitespace/id drift |
| `packages/store/` (StorageAdapter types) | contract every storage backend implements | **deep** on type changes — blocking if semver-breaking without consumers updated |
| `.specifica/` (the format's own spec, dogfooded) | the convention drifts from its own description | normal; flag spec changes not reflected in `principles.md`/`spec.md`/`mvp/` |
| `packages/*/test/*`, `*.test.*` | whether regressions ship before consumers notice | normal; flag tests that would pass with the fix reverted |
| `.github/workflows/` | whether untested packages ship or agents merge without review | **REQUEST_CHANGES, owner** |
| `package.json` workspaces / lockfile | supply chain and publish surface (packages must stay private until techspec says so) | normal; flag publish, postinstall, or registry changes |

## What ships broken here, specifically

From this repo's design and cross-repo contracts:

- **Format round-trip drift.** A parse/serialize change that rewrites whitespace, block order, or
  requirement ids without an explicit version bump breaks specifica-app's kit and ControlDeck
  vendoring silently — blocking.
- **Frontmatter edge cases.** BOM, CRLF, and empty-title handling have all been real bugs (#15, #17);
  any parser change needs a test with the exact bytes that broke before.
- **Store contract widening.** A new required adapter method strands every existing backend;
  additive-optional is fine, required is blocking without a migration.
- **Publishing the private packages.** No npm publish or public registry surface until techspec says so.

## Who decides

- Format wire changes affecting specifica-app kit or ControlDeck vendoring: **owner** (Eyal / surface owner).
- Package publishing: **owner** — not agent-merge alone.
- Workflow and reviewer configuration: **owner**.
