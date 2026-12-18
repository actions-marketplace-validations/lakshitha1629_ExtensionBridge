# Publish with GitHub Actions

1. Run the dry-run workflow on the deployment branch. Review the package inventory and checksum.
2. Create a dedicated GitHub environment for this item, such as chrome-web-store. All workflows targeting the same item in the repository should share this environment. Restrict deployments to protected branches or protected tags. Configure required reviewers where your GitHub plan supports them.
3. Add CWS_PUBLISHER_ID and CWS_ITEM_ID as environment variables. Keep target-specific values in GitHub settings.
4. Configure one of the authentication modes below. Test it with the action's verify mode, which fetches item status.
5. Use the separate publish job in the example workflow. Select upload for a draft, stage for deferred publication after review, or submit for standard review. Check the outcome in GitHub Actions and the Developer Dashboard.

## Workload Identity Federation

Enable IAM Credentials and Security Token Service in Google Cloud. Create a service account and link it to the Chrome Web Store publisher using the Developer Dashboard. For a GitHub OIDC provider, map the repository and ref claims and restrict the provider and service account binding to the selected repository and permitted refs or environment. Add CWS_SERVICE_ACCOUNT and CWS_WORKLOAD_IDENTITY_PROVIDER as environment variables. Grant the repository principal access to impersonate the service account using the Workload Identity User role.

For federation, replace the three OAuth inputs in the example with `workload-provider` and `service-account` mapped to the corresponding environment variables. Grant `id-token: write` to the publish job only. The action uses the GitHub OIDC token to obtain a short-lived service account access token scoped to Chrome Web Store. See [Google's GitHub federation guide](https://cloud.google.com/iam/docs/workload-identity-federation-with-deployment-pipelines) and [Chrome Web Store service accounts](https://developer.chrome.com/docs/webstore/service-accounts).

## Google OAuth

Use your own Google OAuth client and obtain a refresh token for the developer account with the Chrome Web Store write scope from a trusted OAuth flow. Save CWS_CLIENT_ID, CWS_CLIENT_SECRET, and CWS_REFRESH_TOKEN as encrypted GitHub environment secrets. Publisher-level authorization can cover other items in the same publisher account. Restrict access to the environment and review workflow changes that can use its secrets. Use reconnect and rotation if a credential is revoked.

## Upload and review behavior

The action compares manifest version against known published and submitted versions, polls status while an asynchronous upload is in progress, and reports the provider's submission state. When an upload or submission outcome is ambiguous, check the Developer Dashboard before retrying. A retry may be rejected when a draft already holds the same version. Follow the standard Chrome Web Store review process for extension and theme updates. See [Chrome Web Store API workflow](https://developer.chrome.com/docs/webstore/using-api).
