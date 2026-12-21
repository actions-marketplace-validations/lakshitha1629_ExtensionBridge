# ExtensionBridge

Build, validate and package Chrome extensions and themes in GitHub Actions. Download a store-ready ZIP or submit an update to an existing Chrome Web Store listing. Your workflow runs in your repository, with no separate dashboard or server to install.

[Documentation](https://lakshitha1629.github.io/ExtensionBridge/) · [GitHub Marketplace](https://github.com/marketplace/actions/extensionbridge) · [Full workflow](examples/extension.yml) · [Publishing guide](docs/publishing.md)

## Choose a release path

| Goal | What to set up | Result |
| --- | --- | --- |
| Test a build | Dry run below | ZIP, file list and SHA-256 |
| Upload by hand | Dry run and Chrome Developer Dashboard access | You control upload and submission |
| Publish from GitHub | [API setup](docs/publishing.md#connect-the-store) and a manual workflow | Choose verify, upload, stage or submit per run |
| Submit on push | API setup and the [automatic trigger](docs/publishing.md#automatic-submission) | Each eligible push to main can submit an update |

## First dry run

1. In your extension repository, open **Add file → Create new file**. Name it `.github/workflows/extension.yml`.
2. Paste the workflow below and commit it to the default branch. It works with public or private repositories that allow GitHub Actions. No Google credentials are needed.
3. Open **Actions → ExtensionBridge → Run workflow**, select the branch to build and start the run. If the button is missing, check that the workflow is on the default branch and you have write access.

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

Look for **PACKAGE_READY** in the job summary. Check the version, file count and SHA-256. The store is unchanged.

## Which ZIP do I upload?

**Upload `extension.zip` from inside the GitHub download.** The outer archive contains three files. Uploading it directly causes Chrome’s “No manifest found in package” error.

```text
extensionbridge.zip             GitHub download — extract once
├── extension.zip               Upload this file
│   ├── manifest.json           Must be at the ZIP root
│   └── …                       Extension assets
├── extension.zip.json          File inventory
└── extension.zip.sha256        Checksum for extension.zip
```

1. Open the successful run and download **Artifacts → extensionbridge**. Extract the outer ZIP once.
2. Check the inventory for unintended files. Open the inner ZIP to confirm that `manifest.json` is at the top level. Compare the inner ZIP checksum with the job summary. The GitHub artifact digest covers the outer download.
3. For manual release, open the [Developer Dashboard](https://chrome.google.com/webstore/devconsole), select the item and choose **Package → Upload new package**. Select the inner ZIP, review the changes and choose **Submit for review**. See [Google’s update guide](https://developer.chrome.com/docs/webstore/update).

For automatic publishing, the download step in the [complete workflow](examples/extension.yml) extracts the GitHub artifact and passes `package: extension.zip` to the Action.

## Configure the build

Use an Ubuntu runner. For an npm or pnpm build, commit one matching lockfile in the project folder. ExtensionBridge installs locked dependencies and runs the selected package script. For a static extension or theme, point it at the folder containing the manifest.

```yaml
- uses: lakshitha1629/ExtensionBridge@v1
  with:
    working-directory: apps/browser
    build-command: build
    output-directory: dist
    artifact-name: browser-build
```

| Input | Default | How to use it |
| --- | --- | --- |
| `working-directory` | `.` | Project directory relative to the checkout |
| `build-command` | `auto` | Runs the build script if present. Supply a script name such as `build:chrome`, or `none` to skip install and build. |
| `output-directory` | `auto` | Manifest folder relative to the project. Set it explicitly if several folders match. |
| `artifact-name` | `extensionbridge` | Use a unique name per matrix job. Match it in the download step. |
| `package` | empty | Path to an existing ZIP. Skips building and artifact creation. |
| `mode` | `dry-run` | Controls the operation described below. |

After a build, detection checks `dist`, `.output/chrome-mv3`, `build/chrome-mv3-prod` and `build`. Without a build, it checks the project root and `public`. For other toolchains, build in a previous step and set `build-command: none` with an explicit output folder. Only include files intended for distribution.

## Skip versions already packaged

Use the [version tracking workflow](https://github.com/lakshitha1629/ExtensionBridge/blob/main/examples/track-versions.yml) instead of the quick start for one ZIP per version. This example uses the main branch of the Action. Pin a reviewed commit containing this feature before production use. The original v1.0.0 release predates tracking.

1. Use a full checkout with `fetch-depth: 0`. Set `version-tag-prefix: extensionbridge/v` on the build step. Give each project its own prefix and matching tag path in the record job.
2. For an existing package, tag its original commit once with a name such as `extensionbridge/v1.2.3`. Without matching tags, the first build is allowed.
3. Increase the numeric manifest version and the version in `package.json` together. The Action checks the root or public manifest when present, then verifies the built manifest before packaging.
4. After artifact upload, a separate job records the version with a Git tag. Only that job needs write access. Keep the workflow serialized and protect release tags.

An equal or lower version returns `VERSION_NOT_NEWER` without building or uploading a ZIP. Gate downstream jobs on `PACKAGE_READY`. Tags track package creation, not store approval. They outlive temporary artifacts, so retain a copy of each ZIP. For manual verification or rebuilding an expired artifact, run the original quick start without the prefix.

## Publish from GitHub

1. Create the initial listing through the Developer Dashboard. Increase the numeric `version` in the packaged manifest for each update.
2. Replace the quick start with the [complete workflow](examples/extension.yml). Adjust `main` if needed. Its default push behavior is a dry run.
3. Enable the Chrome Web Store API in Google Cloud. Configure `publisher-id` and `item-id`. Choose [keyless federation](docs/publishing.md#keyless-federation) with `workload-provider` and `service-account`, or [Google OAuth](docs/publishing.md#google-oauth) with `client-id`, `client-secret` and `refresh-token`.
4. Run the workflow on main with **verify** first. After **ACCESS_VERIFIED**, choose one release mode for the new version. For hands-off releases, follow [automatic submission](docs/publishing.md#automatic-submission).

| Mode | Effect |
| --- | --- |
| `dry-run` | Validates the package without calling Google |
| `verify` | Reads the item status. Does not prove write access. |
| `upload` | Uploads a new draft for manual follow-up |
| `stage` | Uploads and submits for review. You publish after approval. |
| `submit` | Uploads and submits for standard review and publication |

**Each write mode uploads the ZIP.** Choose one of upload, stage or submit. If you already uploaded a draft, finish it in the dashboard instead of uploading the same version again. Google controls review and approval.

Outputs are `state`, `version` and `sha256`. The ZIP limit is 128 MiB. Build artifacts request seven days of retention. Repository readers can download artifacts. Keep private builds in private repositories.

## Troubleshooting

| Symptom | Next step |
| --- | --- |
| No manifest found | Extract the outer download once. Check the root of the inner ZIP. |
| Missing or multiple manifests | Set `output-directory` to the exact folder containing the finished manifest. |
| Run blocked before checkout | Check the repository owner’s included compute and budget. A trusted [self-hosted runner](https://docs.github.com/en/actions/hosting-your-own-runners) is another option. |
| Store returns 401 or 403 | Check the API, publisher account, scope and selected authentication method. |
| VERSION_NOT_NEWER | Increase the manifest version beyond published and submitted versions, then rebuild. |
| Upload result unclear | Inspect the draft and review status in the dashboard before retrying. |

The dry run has been exercised on GitHub Actions. Store writes have been tested with mocked responses. See the [publishing checklist](docs/publishing.md) before your first live submission.

[Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [MIT license](LICENSE)
