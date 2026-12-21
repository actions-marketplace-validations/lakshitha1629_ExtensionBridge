import { execFileSync } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { appendFile, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { packageDirectory } from '../packaging/package.mjs';
import { checkVersion } from './version.mjs';

const env = process.env;
function folder(parent, name) {
  const dir = resolve(parent, name);
  if ((dir !== parent && !dir.startsWith(parent + sep)) || realpathSync(dir) !== dir)
    throw new Error('Choose a directory within the project without symlinks.');
  return dir;
}

const project = folder(realpathSync(env.GITHUB_WORKSPACE), env.PROJECT || '.');
const has = name => existsSync(join(project, name));
const pkg = has('package.json') ? JSON.parse(await readFile(join(project, 'package.json'), 'utf8')) : {};
const readManifest = async dir => JSON.parse(await readFile(join(project, dir, 'manifest.json'), 'utf8'));
const prefix = env.VERSION_TAG_PREFIX;
let expected;
if (prefix) {
  const git = (...args) => execFileSync('git', args, { cwd: project, encoding: 'utf8' }).trim();
  if (git('rev-parse', '--is-shallow-repository') !== 'false')
    throw new Error('Version tracking requires actions/checkout with fetch-depth: 0.');
  const sources = ['.', 'public'].filter(dir => has(join(dir, 'manifest.json')));
  if (sources.length > 1) throw new Error('Multiple source manifests. Select a single working-directory.');
  const manifest = sources.length ? await readManifest(sources[0]) : undefined;
  const result = checkVersion(pkg.version, manifest?.version, prefix, git('tag', '--list').split('\n'));
  expected = result.version;
  if (result.skip) {
    const message = 'VERSION_NOT_NEWER: ' + expected + ' is already covered by ' + result.latest + '. No ZIP created.';
    console.log(message);
    await appendFile(env.GITHUB_OUTPUT, 'state=VERSION_NOT_NEWER\nversion=' + expected + '\n');
    if (env.GITHUB_STEP_SUMMARY) await appendFile(env.GITHUB_STEP_SUMMARY, message + '\n');
    process.exit(0);
  }
}
const script = env.SCRIPT === 'auto' ? (pkg.scripts?.build ? 'build' : 'none') : env.SCRIPT;
const run = (bin, args) => execFileSync(bin, args, { cwd: project, stdio: 'inherit' });
if (script !== 'none') {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9:_-]*$/.test(script) || !Object.hasOwn(pkg.scripts || {}, script))
    throw new Error('Expected a package.json script name.');
  const npm = has('package-lock.json') || has('npm-shrinkwrap.json');
  const pnpm = has('pnpm-lock.yaml');
  if (npm === pnpm || has('yarn.lock')) throw new Error('Choose one npm or pnpm lockfile, or build separately and set build-command to none.');
  if (pnpm) {
    const version = /^pnpm@(\d+\.\d+\.\d+)(?:\+.*)?$/.exec(pkg.packageManager || '')?.[1] || '10.28.2';
    const args = ['exec', '--yes', '--package=pnpm@' + version, '--', 'pnpm'];
    run('npm', [...args, 'install', '--frozen-lockfile']);
    run('npm', [...args, 'run', script]);
  } else {
    run('npm', ['ci']);
    run('npm', ['run', script]);
  }
}
const candidates = script === 'none' ? ['.', 'public'] : ['dist', '.output/chrome-mv3', 'build/chrome-mv3-prod', 'build'];
const matches = env.OUTPUT === 'auto' ? candidates.filter(dir => has(join(dir, 'manifest.json'))) : [env.OUTPUT];
if (matches.length !== 1) throw new Error('Set output-directory to the folder containing manifest.json.');
const output = folder(project, matches[0]);
if (expected && (await readManifest(matches[0])).version !== expected)
  throw new Error('Built manifest version differs from the requested version.');
const {bytes, inventory} = await packageDirectory(output, project);
const zip = join(await mkdtemp(join(env.RUNNER_TEMP, 'extensionbridge-')), 'extension.zip');
await writeFile(zip, bytes);
await writeFile(zip + '.json', JSON.stringify(inventory, null, 2));
await writeFile(zip + '.sha256', inventory.sha256 + '  extension.zip\n');
await appendFile(env.GITHUB_OUTPUT, 'zip=' + zip + '\n');
console.log('Validated ' + inventory.files.length + ' files for version ' + inventory.version);
