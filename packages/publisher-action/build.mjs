import { execFileSync } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { appendFile, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { packageDirectory } from '../packaging/package.mjs';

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
const {bytes, inventory} = await packageDirectory(folder(project, matches[0]), project);
const zip = join(await mkdtemp(join(env.RUNNER_TEMP, 'extensionbridge-')), 'extension.zip');
await writeFile(zip, bytes);
await writeFile(zip + '.json', JSON.stringify(inventory, null, 2));
await writeFile(zip + '.sha256', inventory.sha256 + '  extension.zip\n');
await appendFile(env.GITHUB_OUTPUT, 'zip=' + zip + '\n');
console.log('Validated ' + inventory.files.length + ' files for version ' + inventory.version);
