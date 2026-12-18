# ExtensionBridge

Build, validate and package Chrome extensions and themes in GitHub Actions. Use the same Action to send a reviewed ZIP to an existing Chrome Web Store listing.

## Start with a dry run

Add this file as `.github/workflows/extension.yml` on your default branch. No store credentials are needed.

```yaml
name: ExtensionBridge
on:
  workflow_dispatch:
permissions:
  contents: read
jobs:
  package:
    runs-on: ubuntu-latest
    timeout-minutes: 20
    steps:
      - uses: actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683
        with:
          persist-credentials: false
      - uses: lakshitha1629/ExtensionBridge@v1
```

Open **Actions → ExtensionBridge → Run workflow**. Check the version and SHA-256 in the job summary. Download the **extensionbridge** artifact and extract it to find `extension.zip`, the file inventory and checksum. Review the inventory before sharing. Repository readers can access artifacts for up to seven days.

## Configure the build

| Input | Default | Behavior |
| --- | --- | --- |
| `working-directory` | `.` | Project folder in the checkout |
| `build-command` | `auto` | Runs the package's build script when present. Use another script name or `none` to skip installation and build. |
| `output-directory` | `auto` | Folder containing manifest.json, relative to the project |
| `artifact-name` | `extensionbridge` | Choose a unique name per matrix job |
| `package` | empty | Validate an existing ZIP instead of building and storing an artifact |
| `mode` | `dry-run` | Choose a store operation only in a separate job |

Use an Ubuntu runner. Builds require a single npm or pnpm lockfile in the project folder. Automatic detection checks `dist`, `.output/chrome-mv3`, `build/chrome-mv3-prod` and `build`. Without a build, it checks the project root and `public`. Set an explicit output folder when multiple manifests match. For other toolchains, build first and use `build-command: none`.

## Publish when ready

Copy the [complete workflow](examples/extension.yml) for automatic dry runs on main and a manual mode selector. Follow the [credential setup guide](docs/publishing.md). Pin the Action to a reviewed full commit SHA for production. Keep publishing secrets out of the build job.

| Mode | Result |
| --- | --- |
| `dry-run` | Validates locally on the runner without contacting the store |
| `verify` | Reads the item's status using Google credentials |
| `upload` | Uploads a new ZIP as a draft |
| `stage` | Uploads and submits for review with deferred publication |
| `submit` | Uploads and submits for standard review and publication |

Outputs are `state`, `version` and `sha256`. The package limit is 128 MiB. Store operations are covered by mocked tests. Check the Developer Dashboard before retrying a failed upload.

[Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [MIT license](LICENSE)
