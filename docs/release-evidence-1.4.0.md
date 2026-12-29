# ArgoFlow v1.4.0 release evidence

[Release](https://github.com/nickmaccarthy/ArgoFlow/releases/tag/v1.4.0) · [Source](https://github.com/nickmaccarthy/ArgoFlow/tree/v1.4.0) · [Release run](https://github.com/nickmaccarthy/ArgoFlow/actions/runs/52545774150) · [Image](https://github.com/users/nickmaccarthy/packages/container/argoflow/1866719048?tag=v1.4.0)

On 2026-12-29 the release workflow passed 150 tests and both compatibility jobs. The jobs used Argo CD 2.13.4 and 3.4.7 with Argo Workflows 3.7.4 and Argo Events 1.9.11.

| Check | Evidence |
| --- | --- |
| Offline install | CI ran the locally built image twice as UID 1000 with networking disabled, a read-only root and all capabilities dropped. The output matched the compiled JavaScript byte for byte. |
| Argo CD integration | Each kind cluster ran the init container with a shared volume. CI compared the server file with the build and ran the browser smoke suite. |
| Published image | The workflow verified the release archive checksum and checked the index for Linux amd64 and arm64. It pulled and ran the amd64 image offline by digest and compared the output with the extracted release file. |
| Signature | Cosign signed and verified the index digest before the workflow applied the version tag. |

## SHA-256 digests

| Artifact | SHA-256 |
| --- | --- |
| extension-argoflow-v1.4.0.js | `0f0b16e514e0a58331d08f8b00f981d30580fbcb94bf3d5faf70b26ac905ebf2` |
| extension.tar.gz | `2ceeb850a7f2b7b6824226a610d949b996828ae710eee741393075fc1835f058` |
| ghcr.io/nickmaccarthy/argoflow:v1.4.0 | `3ec28015adf56e7f03c8dc67d0148b7807b6c2b14177b0dcc44134de2f4eabd1` |

## Limits

This record covers CI. It does not establish arm64 runtime behavior, a Helm upgrade in an operator's cluster, or a private registry mirror. For your own deployment, follow the [rollout checks](../README.md#verify-upgrade-or-roll-back) and [signature verification steps](../README.md#verify-and-mirror-to-amazon-ecr).
