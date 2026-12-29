# Changelog

Stable releases are listed by UTC release date. [GitHub Releases](https://github.com/nickmaccarthy/ArgoFlow/releases) contains the full notes and downloadable assets.

## [v1.4.0](https://github.com/nickmaccarthy/ArgoFlow/releases/tag/v1.4.0) — 2026-12-29

- Install with a single OCI image reference in the existing Argo CD chart or Kustomize overlay. The non-root init container copies the bundle without network access after the image is pulled.
- Published signed Linux amd64 and arm64 images with build provenance and SBOMs. The archive installer remains available.
- See [installation instructions](README.md#installation) and [release evidence](docs/release-evidence-1.4.0.md).

## [v1.3.0](https://github.com/nickmaccarthy/ArgoFlow/releases/tag/v1.3.0) — 2026-12-29

- Follow Argo CD light and dark themes across Workflows and Events.
- Infer ownership from exact standard Application label matches in the destination namespace. Distinguish orphaned runs from managed resources and recognize namespace-qualified tracking IDs.

## [v1.2.0](https://github.com/nickmaccarthy/ArgoFlow/releases/tag/v1.2.0) — 2026-12-29

- Trace recorded failures and retries, collapse nested DAG boundaries and compare node durations on a filterable timeline.
- Added Pod navigation, a limited diagnostics copy action and optional recovery links to the Workflows UI.
- Restore state after external URL changes and keep page cursors scoped to their Application.

## [v1.1.0](https://github.com/nickmaccarthy/ArgoFlow/releases/tag/v1.1.0) — 2026-09-17

- Refresh visible active run pages automatically and restore filters and views from shared URLs.
- Discover orphaned Workflows supplied by Argo CD and use the release version in bundle telemetry.

## [v1.0.0](https://github.com/nickmaccarthy/ArgoFlow/releases/tag/v1.0.0) — 2026-08-21

- First public release with read-only Application views, Workflow DAGs and grids, resource tabs and verified event chains.
