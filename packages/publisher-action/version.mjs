import { compareVersions, versionParts } from '../packaging/package.mjs';

export function checkVersion(packageVersion, manifestVersion, prefix, tags) {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_/-]*$/.test(prefix) || prefix.includes('//'))
    throw new Error('Use a plain tag prefix such as extensionbridge/v.');
  const version = manifestVersion ?? packageVersion;
  versionParts(version);
  if (packageVersion !== undefined && packageVersion !== version)
    throw new Error('package.json and manifest.json versions must match.');
  let latest;
  for (const tag of tags) {
    if (!tag.startsWith(prefix)) continue;
    const candidate = tag.slice(prefix.length);
    versionParts(candidate);
    if (!latest || compareVersions(candidate, latest) > 0) latest = candidate;
  }
  return { version, latest, skip: Boolean(latest && compareVersions(version, latest) <= 0) };
}
