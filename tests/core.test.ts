import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { chromeStore, parseItemReference } from '../packages/chrome-webstore/client.ts';
import { deploy } from '../packages/publisher-action/deploy.ts';
import { compareVersions, inspectZip, packageDirectory, versionParts } from '../packages/packaging/package.mjs';

const publicItem = 'abcdefghijklmnopabcdefghijklmnop';
const storeItem = { itemId: publicItem };
const theme = () => packageDirectory(resolve('tests/fixtures/theme'));

describe('package validation', () => {
  it('validates Chrome version bounds and compares zero-padded components', () => {
    expect(versionParts('1.65535.0')).toEqual([1, 65535, 0]);
    for (const value of ['0.0', '1.01', '1.65536', '1.2.3.4.5']) expect(() => versionParts(value)).toThrow();
    expect(compareVersions('1.2', '1.2.0')).toBe(0);
    expect(compareVersions('1.10', '1.2')).toBe(1);
  });
  it('packages both fixture types without nondeterministic timestamps', async () => {
    const [a, b, extension] = await Promise.all([theme(), theme(), packageDirectory(resolve('tests/fixtures/extension'))]);
    expect(a.bytes.equals(b.bytes)).toBe(true);
    const broken = Buffer.from(b.bytes);
    broken[45] ^= 2;
    expect(() => inspectZip(broken)).toThrow();
    expect(a.inventory).toMatchObject({ kind: 'theme', files: ['manifest.json'] });
    expect(extension.inventory.files).toEqual(['manifest.json', 'popup.html', 'worker.js']);
  });
  it('excludes private inputs and validates directly referenced assets', async () => {
    const folder = await mkdtemp(resolve('tests/.package-'));
    try {
      await mkdir(resolve(folder, '.git'));
      await writeFile(resolve(folder, '.git/config'), 'private');
      await writeFile(resolve(folder, '.env'), 'private');
      await writeFile(resolve(folder, 'manifest.json'), '{"name":"Sample","version":"1","manifest_version":3,"action":{"default_popup":"popup.html"}}');
      await expect(packageDirectory(folder)).rejects.toThrow('Missing manifest asset');
      await writeFile(resolve(folder, 'popup.html'), '<p>Sample</p>');
      expect((await packageDirectory(folder)).inventory.files).toEqual(['manifest.json', 'popup.html']);
      await writeFile(resolve(folder, 'invalid.txt'), '-----BEGIN RSA PRIVATE KEY-----');
      await expect(packageDirectory(folder)).rejects.toThrow('private key');
    } finally { await rm(folder, { recursive: true, force: true }); }
  });
});

describe('Chrome Web Store action', () => {
  it('parses dashboard references and rejects lookalike hosts', () => {
    expect(parseItemReference('https://chrome.google.com/webstore/devconsole/demo/' + publicItem + '/edit'))
      .toEqual({ publisher: 'demo', item: publicItem });
    expect(() => parseItemReference('https://chrome.google.com.invalid/detail/' + publicItem)).toThrow();
  });
  it('uses v2 upload paths without network calls in dry-run', async () => {
    const { bytes } = await theme();
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(storeItem)).mockResolvedValueOnce(Response.json({ uploadState: 'IN_PROGRESS' }))
      .mockResolvedValueOnce(Response.json({ ...storeItem, lastAsyncUploadState: 'SUCCEEDED' }))
      .mockResolvedValueOnce(Response.json({ state: 'PENDING_REVIEW' }));
    const store = () => chromeStore('demo', publicItem, async () => 'test-token', fetcher);
    expect((await deploy('dry-run', bytes, store)).state).toBe('PACKAGE_READY');
    expect(fetcher).not.toHaveBeenCalled();
    expect((await deploy('stage', bytes, store, async () => {})).state).toBe('PENDING_REVIEW');
    expect(fetcher.mock.calls.map(call => [call[1]?.method, new URL(String(call[0])).pathname])).toEqual([
      ['GET', '/v2/publishers/demo/items/' + publicItem + ':fetchStatus'],
      ['POST', '/upload/v2/publishers/demo/items/' + publicItem + ':upload'],
      ['GET', '/v2/publishers/demo/items/' + publicItem + ':fetchStatus'],
      ['POST', '/v2/publishers/demo/items/' + publicItem + ':publish'],
    ]);
    expect(JSON.parse(String(fetcher.mock.calls[3][1]?.body)).publishType).toBe('STAGED_PUBLISH');
  });
  it('skips duplicate versions and stops on ambiguous upload failure', async () => {
    const { bytes } = await theme();
    const versioned = { ...storeItem, publishedItemRevisionStatus: { distributionChannels: [{ crxVersion: '1.2.3.0' }] } };
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json(versioned))
      .mockResolvedValueOnce(Response.json(storeItem)).mockRejectedValueOnce(new Error('network lost'));
    const store = () => chromeStore('demo', publicItem, async () => 'test-token', fetcher);
    expect((await deploy('submit', bytes, store)).state).toBe('VERSION_NOT_NEWER');
    expect(fetcher).toHaveBeenCalledTimes(1);
    await expect(deploy('submit', bytes, store)).rejects.toThrow('network lost');
    expect(fetcher).toHaveBeenCalledTimes(3);
  });
});
