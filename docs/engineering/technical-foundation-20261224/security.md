# Dependency security

The fresh lockfile audit found **16 advisories** (one critical, six high, nine moderate),
rather than the older audit's 11. The final audit reports **zero**. `security.json` records
the observed before/after counts and affected advisories; no registry token or user data
is included. This is npm advisory coverage, not a whole-application penetration test.

| Package family | Targeted change | Compatibility evidence |
| --- | --- | --- |
| Next / Next ESLint plugin | 15.5.28 → 15.5.31 | Same major/minor; production builds, types, browser and hydration checks |
| PostCSS | 8.4.31 → 8.5.23 | Same major; real stylesheet compilation and visual/browser checks |
| body-parser | 2.3.0 → 2.4.0 | Same major; real Nest API integration |
| multer | 2.4.0 → 2.5.0 | Same major; application has no upload endpoint |
| cross-spawn | 7.0.6 → 7.1.2 | Same major; build/lint/test subprocesses |
| semver | 6.3.1 → 6.3.2; 7.8.5 → 7.8.6 | Patch updates; type/lint/build tooling |
| minimatch | 10.2.6 → 11.0.22 | Node 24 engine satisfied; named API used by TypeScript ESLint remains compatible; complete lint/types/build |

Overrides are constrained to the affected resolved versions in `pnpm-workspace.yaml`.
Unrelated runtime and developer packages are not blanket-updated. Windows-specific
cross-spawn advisories are patched, but Windows itself was not exercised locally.

The existing HostComponent hydration replay backport is retained and reapplied to
Next 15.5.31. Independent review inspected all four normal/experimental dev/prod
vendored renderers; regression tests exercise SSR node reuse and absence of recoverable
hydration errors. No mismatch suppression or error swallowing was introduced.
