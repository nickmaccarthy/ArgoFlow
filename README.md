<h1 align="center">ArgoFlow</h1>

<p align="center">
  <strong>Workflows and Events inside Argo CD.</strong>
</p>

<p align="center">
  A read-only Argo CD UI extension for exploring Argo Workflows, Argo Events, DAGs, and verified event chains without leaving the Application view.
</p>

<p align="center">
  <img alt="Tested with Argo CD 2.13.4 and 3.4.7" src="https://img.shields.io/badge/Argo%20CD-2.13.4%20%7C%203.4.7-0dadea">
  <a href="LICENSE"><img alt="License: Apache 2.0" src="https://img.shields.io/badge/license-Apache--2.0-blue.svg"></a>
  <a href="https://github.com/nickmaccarthy/ArgoFlow/actions/workflows/ci-release.yml"><img alt="CI status" src="https://github.com/nickmaccarthy/ArgoFlow/actions/workflows/ci-release.yml/badge.svg"></a>
  <a href="https://github.com/nickmaccarthy/ArgoFlow/releases"><img alt="Latest release" src="https://img.shields.io/github/v/release/nickmaccarthy/ArgoFlow?display_name=tag"></a>
</p>

When a Workflow fails, open its Application in Argo CD. ArgoFlow shows the first recorded failure, its upstream dependencies and the time spent in each step. For event-driven runs, you can trace the evidence from EventSource through Sensor to Workflow and Pod.

**[Install the init image](#install-with-the-oci-init-image)** · [Compatibility](#compatibility) · [Troubleshooting](#troubleshooting) · [Changelog](CHANGELOG.md)

ArgoFlow uses the signed-in user's Argo CD access. It adds no backend, service account or CRDs. It does not submit, retry or delete Workflows.

## Screenshots

These examples come from the [v1.3.0 development build](https://github.com/nickmaccarthy/ArgoFlow/pull/23) on Argo CD 3.4.7. The v1.4.0 release changed distribution.

| Timeline in light mode | Timeline in dark mode |
| --- | --- |
| ![Node durations in light mode](docs/screenshots/theme-3.4.7-05-workflow-timeline-light.png) | ![Node durations in dark mode](docs/screenshots/theme-3.4.7-05-workflow-timeline-dark.png) |

[Workflow runs](docs/screenshots/theme-3.4.7-01-workflows-view-light.png) · [Events](docs/screenshots/theme-3.4.7-02-events-view-dark.png) · [DAG](docs/screenshots/theme-3.4.7-03-workflow-dag-light.png) · [Grid](docs/screenshots/theme-3.4.7-04-workflow-grid-deeplink-dark.png)

<details>
<summary>Earlier examples of event chains and large runs</summary>

![Verified event chain](assets/screenshots/argoflow-event-chain.png)

![Large Workflow grid](assets/screenshots/argoflow-workflow-runs.png)

![EventSource detail](assets/screenshots/argoflow-eventsource-detail.png)

</details>

## What it looks like

### Application views

| View | Purpose |
| --- | --- |
| **Workflows** | Browse bounded live Workflow runs, filter by status and lifecycle, and open the selected run. |
| **Events** | Review Event infrastructure, health evidence, verified chains, and paths needing more evidence. |

ArgoFlow reads up to **25 Workflow identities per page** from the Application tree, with up to six concurrent manifest requests. Filters apply to the current page. Clear filters and check adjacent pages before concluding a run is missing.

A visible page with active runs refreshes every **15 seconds**. Polling pauses while loading or hidden and stops on errors or unavailable access. Use **Refresh** to retry. Copy the browser URL to share the current filters, page or node view. Recipients still need access to that Application. Review the URL for sensitive search terms before sharing.

### Resource tabs

| Resource | ArgoFlow experience |
| --- | --- |
| `Workflow` | Failure summary, DAG, timeline, list, dense status grid, filters, and node details. |
| `WorkflowTemplate` | Entrypoint definition graph and verified related runs. |
| `CronWorkflow` | Schedule, template context, controller status, and active children. |
| `EventSource` | Named events, safe routing summary, controller conditions, and downstream chain. |
| `Sensor` | Dependencies, trigger targets, controller evidence, and resulting Workflows. |
| `EventBus` | Implementation, controller health, and related Event resources. |

## Troubleshoot a Workflow

Open a run and choose **Earliest recorded failure** to inspect the failed node. ArgoFlow compares finish times among matching Failed and Error nodes. It favors Pods on ties and sets aside attempts whose Retry parent succeeded. If no usable finish time exists, **Inspect failure** makes no claim about order. The highlighted path shows upstream dependencies, which may include successful steps. Timing alone cannot establish the cause.

- **DAG** shows retry counts and attempt numbers. Use **Boundaries** to collapse or expand nested templates. **Expand all** restores the full filtered graph.
- **Timeline** compares durations against one scale starting at the first timed node. Search and phase filters keep that scale. Running bars advance every second. Missing or reversed intervals have no bar. The view renders a small window of rows even above the 250-node DAG limit.
- **Pod logs** opens the Pod in Argo CD when the selected failure has a Pod link. **Copy diagnostics** copies whole-run counts, normalized phases, attempt count and failure duration when available. It excludes identifiers, messages, parameters, artifacts, links and logs.

### Optional recovery links

For an installation where one Workflows UI serves the Applications in view, set this in an operator-managed script on the Argo CD page before rendering ArgoFlow.

```js
window.argoFlowWorkflowsBaseUrl = 'https://workflows.example.org/argo';
```

Use the trusted HTTPS UI root, including any proxy prefix. Omit credentials, query strings and fragments. Leave it unset for deployments where namespace and name could resolve to the wrong cluster. **Open in Argo Workflows** appears on failed live rows and the run workspace. It opens the run in a separate tab where the operator can review and choose Retry or Resubmit under Workflows permissions. ArgoFlow sends no API request to that server.

## Theme support

ArgoFlow follows Argo CD’s light and dark layout classes, including changes while a view is open. The same phase colors apply to run badges, DAGs, timelines and grids. The compatibility jobs capture both themes for Workflows, Events, DAG, Grid and Timeline in their smoke evidence artifacts.

## Workflow ownership

**Verified** runs have a managed tree identity, an Application owner UID, or direct Argo CD tracking metadata (the `argocd.argoproj.io/tracking-id` annotation or existing `argocd.argoproj.io/instance` tracking label). Tracking IDs can include the Application namespace, for example `team-a_payments:argoproj.io/Workflow:payments/run-1`. An orphaned tree entry alone cannot verify ownership.

**Inferred** runs can match `app.kubernetes.io/part-of` or `app.kubernetes.io/instance` exactly to the Application name in its destination namespace. Template metadata in that namespace can also support inference. Conflicting Argo CD tracking blocks these fallbacks. Hover over the confidence label for the reason.

**Unresolved** runs are hidden by default. Labels never expand the set of resources fetched or establish a verified event chain.

## Verified event chains

For event chains, ArgoFlow draws an edge only when loaded configuration or controller metadata provides direct evidence.

```mermaid
flowchart LR
    ES[EventSource] --> D[Dependency]
    D --> S[Sensor]
    S --> T[Trigger]
    T --> W[Workflow]
    W --> P[Pod]
```

Every displayed edge is verified. Expected links that cannot be proven are omitted from the graph and shown under **Connections needing evidence**. Unknown never silently becomes healthy or failed.

The graph supports:

- Sensor-branch filtering
- Resource-type and status filtering
- Text search
- Zoom, pan, and fit-to-view
- Keyboard-selectable cards
- In-graph details that remain open during data refreshes
- Direct links back to Argo CD resources

## Architecture

ArgoFlow is a client-side Argo CD UI extension.

```mermaid
flowchart TB
    UI[ArgoFlow UI extension]
    API[Argo CD Application resource API]
    TREE[Application resource tree]
    CRDS[Workflow and Event manifests]

    UI --> TREE
    UI --> API
    API --> CRDS
```

- React comes from the Argo CD host and is not bundled.
- Reads use Argo CD's same-origin, Application-scoped resource API.
- Related Event reads use exact identities from the Application tree.
- No direct browser connection to Kubernetes or the Workflow Archive API.
- No service, controller, CRD, or database is added.

## Installation

Use **one** installation method per ArgoFlow deployment. The recommended [OCI init image](#install-with-the-oci-init-image) works with the existing Argo CD chart or a Kustomize overlay. The [archive installer](#install-from-a-github-release-archive) downloads from GitHub at Pod startup. You can also [build from source](#build-from-source).

### Requirements

- Argo CD `>=2.13.4, <3.5`
- Argo Workflows resources exposed in the Argo CD Application tree, including orphaned resources when AppProject orphaned-resource monitoring is enabled and `orphanedResources.ignore` does not exclude them
- Argo Events resources for Event views and event-chain correlation
- Node.js and npm when building from source

### Install with the OCI init image

Release images are published to [GHCR](https://github.com/nickmaccarthy/ArgoFlow/pkgs/container/argoflow) for Linux amd64 and arm64. The image contains the compiled JavaScript from the checksum-verified release archive. It runs as UID/GID 1000 and copies the bundle to `/tmp/extensions/extension-argoflow.js` before Argo CD starts. The node needs access to the registry to pull the image. The init container itself can run offline with a read-only root filesystem.

Choose the tag of a release that has an image. For production, verify the image as shown below and pin it as `ghcr.io/nickmaccarthy/argoflow@sha256:<verified-digest>`.

#### Argo CD Helm values

Merge these values into your existing Argo CD Helm release. Helm replaces lists, so append ArgoFlow to `server.initContainers` and retain any other entries. The chart creates and mounts the shared `extensions` volume when `server.extensions.enabled` is true.

```yaml
server:
  extensions:
    enabled: true
  initContainers:
    - name: extension-argoflow
      image: ghcr.io/nickmaccarthy/argoflow:v1.4.0
      securityContext:
        runAsNonRoot: true
        runAsUser: 1000
        runAsGroup: 1000
        readOnlyRootFilesystem: true
        allowPrivilegeEscalation: false
        capabilities:
          drop: [ALL]
        seccompProfile:
          type: RuntimeDefault
      volumeMounts:
        - name: extensions
          mountPath: /tmp/extensions
```

If you already use `extensionList` for other extensions, keep their entries and remove the ArgoFlow entry when switching to the image. See the [Argo CD Helm chart](https://github.com/argoproj/argo-helm/tree/main/charts/argo-cd) for the values supported by your version.

#### Kustomize

Save this strategic-merge patch as `argoflow-extension-patch.yaml` in your Argo CD overlay.

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: argocd-server
spec:
  template:
    spec:
      initContainers:
        - name: extension-argoflow
          image: ghcr.io/nickmaccarthy/argoflow:v1.4.0
          securityContext:
            runAsNonRoot: true
            runAsUser: 1000
            runAsGroup: 1000
            readOnlyRootFilesystem: true
            allowPrivilegeEscalation: false
            capabilities:
              drop: [ALL]
            seccompProfile:
              type: RuntimeDefault
          volumeMounts:
            - name: extensions
              mountPath: /tmp/extensions
      containers:
        - name: argocd-server
          volumeMounts:
            - name: extensions
              mountPath: /tmp/extensions
              readOnly: true
      volumes:
        - name: extensions
          emptyDir: {}
```

Add it to the overlay's `kustomization.yaml`.

```yaml
patches:
  - path: argoflow-extension-patch.yaml
```

If your Deployment or server container has a different name, adjust its corresponding `name` field. If you already mount a shared extensions volume, reuse it and keep the existing server mount settings.

#### Verify, upgrade or roll back

Apply the change through your usual Helm or GitOps workflow. Adjust the namespace and Deployment name for your release.

```bash
kubectl -n argocd rollout status deployment/argocd-server
kubectl -n argocd exec deployment/argocd-server -c argocd-server -- ls -l /tmp/extensions/
```

Expect one ArgoFlow bundle named `extension-argoflow.js`. Hard-refresh Argo CD, open an Application and check **Workflows** and **Events**. Other extensions can share this directory.

To upgrade, change the image reference and roll out the server again. To roll back, restore the previous digest or switch back to the previous installer if it predates v1.4.0. To uninstall, remove only the ArgoFlow init container or its patch. Keep volumes needed by other extensions.

#### Verify and mirror to Amazon ECR

Resolve the image tag to its index digest with Crane, verify the keyless Cosign signature against the main branch release workflow, then check both platforms’ release labels with jq. The image index also includes BuildKit SBOM and provenance attestations for each platform.

```bash
set -euo pipefail
tag=v1.4.0 # Set this to your release tag.
source_image=ghcr.io/nickmaccarthy/argoflow
digest="$(crane digest "$source_image:$tag")"
cosign verify "$source_image@$digest" \
  --certificate-identity https://github.com/nickmaccarthy/ArgoFlow/.github/workflows/ci-release.yml@refs/heads/main \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com
for platform in linux/amd64 linux/arm64; do
  crane config --platform "$platform" "$source_image@$digest" |
    jq -e --arg tag "$tag" '.config.Labels["org.opencontainers.image.version"] == $tag'
done
```

After verification, use the same digest when copying to an existing ECR repository. Crane copies the full index, including both platforms and the attached BuildKit attestations. The commands below verify the signature at GHCR before mirroring and check that ECR serves the same index digest.

```bash
region=us-east-1
registry=123456789012.dkr.ecr.us-east-1.amazonaws.com # Set your AWS account and region.
mirror="$registry/argoflow"
aws ecr get-login-password --region "$region" | crane auth login "$registry" --username AWS --password-stdin
crane copy "$source_image@$digest" "$mirror:$tag"
test "$(crane digest "$mirror:$tag")" = "$digest"
```

Use `$mirror@$digest` in the init container's image field and grant the cluster permission to pull from ECR.

### Install from a GitHub release archive

Remove the ArgoFlow image init container first. Keep other entries in `extensionList`. The installer needs outbound access to the release assets.

The Argo CD Helm chart also supports the Argo CD extension installer. Use the archive and checksum URLs for the same pinned release.

```yaml
server:
  extensions:
    enabled: true
    extensionList:
      - name: extension-argoflow
        env:
          - name: EXTENSION_NAME
            value: argoflow
          - name: EXTENSION_URL
            value: https://github.com/nickmaccarthy/ArgoFlow/releases/download/v1.4.0/extension.tar.gz
          - name: EXTENSION_CHECKSUM_URL
            value: https://github.com/nickmaccarthy/ArgoFlow/releases/download/v1.4.0/extension_checksums.txt
```

Apply the values through your existing Argo CD Helm release and wait for `argocd-server` to roll out. Change both URLs when upgrading or remove the entry to uninstall ArgoFlow.

### Build from source

Use Node.js 24 and npm as in CI. Local builds use the package version unless you supply `ARGOFLOW_VERSION`. Use a published bundle to reproduce a release.

```bash
git clone https://github.com/nickmaccarthy/ArgoFlow.git
cd ArgoFlow
npm ci
npm run check
```

The production bundle is written to:

```text
dist/extension-workflows.js
```

### Load the extension in Argo CD

Mount the built JavaScript file into every `argocd-server` Pod under `/tmp/extensions`. The deployed filename must begin with `extension` and end with `.js`:

```text
/tmp/extensions/extension-argoflow.js
```

Restart or roll out `argocd-server`, hard-refresh Argo CD, then open an Application. **Workflows** and **Events** appear beside the standard Application views; supported resources gain their own tabs.

See Argo CD's [UI extension documentation](https://argo-cd.readthedocs.io/en/stable/developer-guide/extensions/ui-extensions/) for the supported bundle-loading contract.

### Local development lab

The included installer expects the companion `local-k8s-cluster` repository at `../../../local-k8s-cluster`, or at `LOCAL_K8S_CLUSTER_DIR`:

```bash
npm run install:local
```

It builds the bundle, installs one versioned extension file, applies the Argo CD Helmfile release with the explicit `colima` context, and waits for `argocd-server` to roll out.

Rollback the local bundle with:

```bash
npm run uninstall:local
```

## Security model

ArgoFlow is intentionally read-only.

- No Workflow submission, retry, suspend, resume, terminate, or deletion.
- No Event submission or EventBus administration.
- No namespace-wide browser queries.
- No cross-Application aggregation.
- No logs, artifacts, secret values, or Workflow parameters displayed.
- Controller messages pass through bounded redaction before rendering.
- Authentication and authorization failures remain distinct from empty results.
- See [operational telemetry](#inspect-operational-telemetry) for the event schema and a local listener.

Event-chain loading is capped at 25 exact manifests and six concurrent workers. Graph rendering is capped at 100 cards, with a bounded list fallback. Workflow DAGs use a 250-node budget; larger Workflows open in scalable list/grid views.

See [ADR 0003](docs/adr/0003-phase-1c-scale-and-paging-boundary.md) for the server-side paging and archive boundary.

### Inspect operational telemetry

To diagnose a slow run list, run this listener in the Argo CD browser console, then open Workflows or change pages. Call `stopArgoFlow()` to remove it. Events are local to this window, with no built-in collection endpoint or replay.

```js
const stopArgoFlow = (() => {
  const type = 'argocd-workflows-extension:telemetry';
  function observe({detail}) {
    const {event, version, state, durationMs, rowCount, errorCount} = detail || {};
    console.table([{event, version, state, durationMs, rowCount, errorCount}]);
  }
  window.addEventListener(type, observe);
  return () => window.removeEventListener(type, observe);
})();
```

Every event includes `event` and `version`. Additional fields depend on the operation. Durations are milliseconds and counts are nonnegative numbers.

| Event | Fields to inspect |
| --- | --- |
| `extension.loaded` | Bundle version |
| `workflow.ready` | `feature`, `view`, `nodeCount` |
| `run-page.loaded`, `run-page.failed` | `source`, `state`, `durationMs`, and on load `pageSize`, `rowCount` |
| `event-resource.loaded`, `event-chain.query`, `event-chain.loaded` | `feature`, `state`, and when available `durationMs`, `readCount`, `errorCount`, `nodeCount` |
| `render.failed` | `feature`, `state` |

A partial page can still emit `run-page.loaded`. Check the state before interpreting a small row count. Other page scripts can dispatch events too. Validate fields before forwarding them to a collector.

## Compatibility

Supported contract: Argo CD `>=2.13.4, <3.5`.

The compatibility jobs install the init image into kind clusters and exercise the browser UI with these versions.

| Argo CD | Argo Workflows | Argo Events | Result |
| --- | --- | --- | --- |
| 2.13.4 | 3.7.4 | 1.9.11 | CI passed |
| 3.4.7 | 3.7.4 | 1.9.11 | CI passed |

Only the two versions listed above run in the compatibility matrix. Intermediate versions remain untested by these jobs.

## Development

See [CONTRIBUTING.md](CONTRIBUTING.md) for setup, checks and screenshot guidance. Follow [SECURITY.md](SECURITY.md) for sensitive reports.

## Roadmap

The [issue tracker](https://github.com/nickmaccarthy/ArgoFlow/issues) tracks proposals. **Server-side history and archive access are deferred** under [#5](https://github.com/nickmaccarthy/ArgoFlow/issues/5). The shipped extension has no archive provider. Choosing Archive without one shows an unavailable state. A proxy would need an enforceable Application ownership selector and authorization checks as described in [ADR 0003](docs/adr/0003-phase-1c-scale-and-paging-boundary.md). Inferred labels alone cannot provide this guarantee.

## Releases

[GitHub Releases](https://github.com/nickmaccarthy/ArgoFlow/releases) provide a versioned JavaScript bundle, `extension.tar.gz` and `extension_checksums.txt`. Starting with v1.4.0, the release workflow also publishes a signed [GHCR init image](https://github.com/nickmaccarthy/ArgoFlow/pkgs/container/argoflow). Use the version tag or verified index digest. A tag ending in `.sig` is a signature.

See the [changelog](CHANGELOG.md) and [v1.4.0 release evidence](docs/release-evidence-1.4.0.md) for the tested scope. Older release records, planning documents and mockups describe their original milestones.

## License

Copyright 2026 Nicholas MacCarthy. Licensed under the [Apache License 2.0](LICENSE).

## Troubleshooting

- **Init container fails:** check Pod events for image pull failures. For copy errors, confirm the shared volume is writable at `/tmp/extensions` in the init container and mounted in the server.
- **No ArgoFlow views:** hard-refresh the browser, confirm the `argocd-server` rollout completed, and verify exactly one enabled ArgoFlow bundle exists under `/tmp/extensions`.
- **A chain stops at Unknown:** open **Connections needing evidence** and inspect the named Sensor or trigger. ArgoFlow will not invent an edge without direct evidence.
- **Some resources are missing:** confirm they belong to the same Argo CD Application and that the current user can read them through Argo CD.
- **Large Workflow opens as a list:** expected above the 250-node DAG budget; use List, Grid or Timeline for bounded rendering.
- **Build fails:** run `npm ci`, then rerun `npm run check` and inspect the first failing gate.
