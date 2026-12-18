# Publishing guide

This guide covers updates to an existing Chrome Web Store item. For a manual release without Google Cloud, follow [the ZIP instructions](../README.md#which-zip-do-i-upload). API submission requires an authorized Google Cloud project. You do not need to host an application there.

## Connect the store

1. In the [Developer Dashboard](https://chrome.google.com/webstore/devconsole), open the correct publisher and item. In an edit URL ending in `/devconsole/PUBLISHER_ID/ITEM_ID/edit`, copy the two IDs separately. The item ID is a 32-letter extension ID. Keep real values in GitHub settings.
2. In [Google Cloud](https://console.cloud.google.com/apis/library), select a dedicated project. Find **Chrome Web Store API** and enable it. Choose one authentication method below.
3. Copy [the complete example](../examples/extension.yml) into `.github/workflows/extension.yml`. Keep the build and publish jobs separate. Pin both uses of ExtensionBridge to the reviewed [v1.0.0 commit](https://github.com/lakshitha1629/ExtensionBridge/commit/78fc3b6c7cbb8e2616bf2aecd6cbc9480db05c2e) for production.
4. Under **Settings → Environments**, create `chrome-web-store`. Allow deployment from protected main only. Add reviewers if supported. Add the two variables below. Use one shared concurrency group per item to avoid simultaneous submissions.

| GitHub variable | Action input | Value |
| --- | --- | --- |
| `CWS_PUBLISHER_ID` | `publisher-id` | Publisher ID from the dashboard |
| `CWS_ITEM_ID` | `item-id` | Extension or theme ID |

If [environments are unavailable on your plan](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments), remove the `environment: chrome-web-store` line and use **Settings → Secrets and variables → Actions**. Prefer federation with a strict workflow condition. Repository secrets lack environment approval gates. Only grant workflow write access to trusted maintainers.

## Keyless federation

Choose this method for recurring releases. GitHub issues a short-lived identity token in the publishing job. Google exchanges it for service-account access. No downloaded private key is required.

1. In Google Cloud, enable **IAM**, **IAM Service Account Credentials** and **Security Token Service** APIs. In **IAM & Admin → Service Accounts**, create a dedicated service account without project-wide roles. Copy its email.
2. In Chrome’s publisher **Settings → Service account**, add the email. A publisher can link one service account and the grant covers all its items. Check for an existing account before making changes.
3. Under **IAM & Admin → Workload Identity Federation**, create a pool and an OpenID Connect provider. Set the issuer to `https://token.actions.githubusercontent.com`. For **Allowed audiences**, add the exact value of `CWS_WORKLOAD_IDENTITY_PROVIDER` below. ExtensionBridge v1 requests this audience without a URL prefix.
4. Map `google.subject` to `assertion.sub` and `attribute.repository_id` to `assertion.repository_id`. Set an attribute condition like the one below. Replace numeric IDs, owner, repository, workflow filename and branch. Get the IDs from the repository API fields `id` and `owner.id`.
5. On the service account, grant **Workload Identity User** (`roles/iam.workloadIdentityUser`) to the repository principal below. Use the pool project **number**, not its display name. Save the two GitHub variables.
6. In the example, add the permissions block directly under the publish job. Replace its final Action step with the federation step below. Remove all three OAuth inputs. Keep the download step.

Provider condition

```text
assertion.repository_owner_id == 'OWNER_ID' &&
assertion.repository_id == 'REPO_ID' &&
assertion.ref == 'refs/heads/main' &&
assertion.workflow_ref == 'OWNER/REPO/.github/workflows/extension.yml@refs/heads/main' &&
(assertion.event_name == 'workflow_dispatch' || assertion.event_name == 'push')
```

Service-account principal

```text
principalSet://iam.googleapis.com/projects/PROJECT_NUMBER/locations/global/workloadIdentityPools/POOL_ID/attribute.repository_id/REPO_ID
```

| GitHub variable | Value |
| --- | --- |
| `CWS_WORKLOAD_IDENTITY_PROVIDER` | `projects/PROJECT_NUMBER/locations/global/workloadIdentityPools/POOL_ID/providers/PROVIDER_ID` |
| `CWS_SERVICE_ACCOUNT` | Service account email linked to the publisher |

Publish job permissions

```yaml
permissions:
  contents: read
  actions: read
  id-token: write
```

Final step inside the publish job

```yaml
- uses: lakshitha1629/ExtensionBridge@78fc3b6c7cbb8e2616bf2aecd6cbc9480db05c2e
  with:
    mode: ${{ inputs.mode }}
    package: extension.zip
    publisher-id: ${{ vars.CWS_PUBLISHER_ID }}
    item-id: ${{ vars.CWS_ITEM_ID }}
    workload-provider: ${{ vars.CWS_WORKLOAD_IDENTITY_PROVIDER }}
    service-account: ${{ vars.CWS_SERVICE_ACCOUNT }}
```

See [Google’s federation guide](https://cloud.google.com/iam/docs/workload-identity-federation-with-deployment-pipelines), [GitHub OIDC claims](https://docs.github.com/en/actions/reference/security/oidc) and [Chrome Web Store service accounts](https://developer.chrome.com/docs/webstore/service-accounts).

## Google OAuth

The [complete workflow](../examples/extension.yml) uses this method by default. The Google account granting consent must have access to the publisher.

1. In Google Auth Platform, configure branding, audience and data access for the project. Add the publishing account as a test user if required. Use the scope `https://www.googleapis.com/auth/chromewebstore`.
2. Create a **Web application** OAuth client for the [OAuth Playground](https://developers.google.com/oauthplayground/). Add `https://developers.google.com/oauthplayground` as an authorized redirect URI.
3. Open Playground settings, select **Use your own OAuth credentials**, enter that client’s ID and secret, and request offline access. Authorize the scope above with the publisher account. Exchange the authorization code for tokens.
4. Save the following three values as GitHub **secrets**. Keep them out of workflow files, issues and logs. Use the refresh token, not the short-lived access token. External apps in testing can issue refresh tokens that expire after seven days. Review consent configuration before scheduling unattended releases.

| GitHub secret | Action input |
| --- | --- |
| `CWS_CLIENT_ID` | `client-id` |
| `CWS_CLIENT_SECRET` | `client-secret` |
| `CWS_REFRESH_TOKEN` | `refresh-token` |

Follow [Chrome’s API guide](https://developer.chrome.com/docs/webstore/using-api) and [Google’s refresh token guidance](https://developers.google.com/identity/protocols/oauth2#expiration). If credentials leak, revoke and replace them before continuing.

## Verify and release

1. Run **Actions → ExtensionBridge → Run workflow** on main with `dry-run`. Check the ZIP, version, inventory and requested permissions. For a local smoke test, extract the inner ZIP, open `chrome://extensions`, enable Developer mode and choose **Load unpacked** on the manifest folder.
2. Select `verify` and check for **ACCESS_VERIFIED**. This reads the item. It does not change a draft.
3. Choose `upload` to finish manually, `stage` to publish manually after review, or `submit` for standard publication after approval. Each run builds again. The publish job downloads the artifact from the same run.
4. Check the Action summary and the item’s **Status** in the Developer Dashboard. A successful submission can still be under review. If an upload times out, inspect the item before retrying. A draft may already exist.

## Automatic submission

The example only builds on pushes. After manual verification, you can opt in to automatic submission for **every push to main**. Protect main, review workflow changes and bump the packaged manifest version before release. Keep required reviewers if you want a final approval gate.

Make both changes in the [example workflow](../examples/extension.yml). Keep the existing push and manual triggers. Replace the publish job’s `if` condition with this one.

```yaml
if: github.ref == 'refs/heads/main' && (github.event_name == 'push' || (github.event_name == 'workflow_dispatch' && inputs.mode != 'dry-run'))
```

Replace only the publishing Action’s `mode` input. The build step must stay in dry-run mode.

```yaml
mode: ${{ github.event_name == 'push' && 'submit' || inputs.mode }}
```

Use `stage` in place of `submit` to hold approved updates for manual publication. Restore the original condition and mode to disable automation. A version at or below a known published or submitted version can return `VERSION_NOT_NEWER` without an upload. An active submission can block a new release.

## Runner and artifact checks

For private repositories, check the owner’s [Actions allowance](https://docs.github.com/en/actions/concepts/billing-and-usage) if a job fails before checkout. A trusted, disposable Linux runner can use a unique `runs-on` label. Give publishing its own clean runner. Never expose publishing credentials to untrusted code or pull requests.

To verify the downloaded package, extract the outer artifact first and run one command from the extracted directory. Compare the result to the build summary.

```powershell
Get-FileHash .\extension.zip -Algorithm SHA256
```

```sh
sha256sum -c extension.zip.sha256
```
