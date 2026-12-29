# Contributing to ArgoFlow

Use [issues](https://github.com/nickmaccarthy/ArgoFlow/issues) for bugs and proposals. Include the ArgoFlow version, Argo CD version, installation method, expected result and a minimal sanitized reproduction. For sensitive findings, follow [SECURITY.md](SECURITY.md).

## Local checks

Use Node.js 24 and npm. From the repository root, run

```bash
npm ci
npm run check
```

The checks cover TypeScript, the production bundle and its version, dependency licenses, the deterministic large fixture and Node tests. Some tests need a local loopback listener. To check documentation alone, run `node --test test/documentation.test.mjs`.

## Pull requests

- Keep reads bounded and scoped to the selected Application. Preserve unknown, stale, permission-limited and partial states. Add a regression test for changed behavior.
- Update operator guidance in the same PR. Follow the [documentation rule](.agents/rule). Add screenshots only from a sanitized fixture or approved environment. Record the build and Argo CD version.
- Use Conventional Commits. A `fix` generally triggers a patch and a `feat` a minor release. Use `docs` for documentation-only changes.
- CI installs the init image on both pinned Argo CD versions. For a UI failure, inspect the compatibility job and its smoke evidence artifact. The port-forward supervisor can restart the transport but does not retry assertions.

## Releases

On main, semantic-release publishes after both compatibility jobs pass. The release version comes from the commit history. The checked-in package version is only the local build default. The image job verifies the archive, checks both platforms, runs amd64 offline, signs the index and verifies its signature before tagging.

If a stable GitHub Release exists but its image tag is absent, a maintainer can run **CI and release** on main with that release tag. The workflow refuses to replace an existing image tag. Verify the resulting tag, digest and signature before recommending the image.
