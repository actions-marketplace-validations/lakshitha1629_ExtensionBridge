import { expect, it } from 'vitest';
import { checkVersion } from '../packages/publisher-action/version.mjs';

const history = ['v8', 'pkg/v1.10.0', 'pkg/v1.9.9', 'other/v2'];
it('skips equal, zero-padded and older versions using numeric ordering', () => {
  for (const value of ['1.10.0', '1.10', '1.10.0.0', '1.9.10']) {
    expect(checkVersion(value, value, 'pkg/v', history)).toMatchObject({ latest: '1.10.0', skip: true });
  }
});
it('allows the first package, newer versions and manifest-only projects', () => {
  expect(checkVersion(undefined, '1', 'new/v', history).skip).toBe(false);
  expect(checkVersion('1.10.1', undefined, 'pkg/v', history).skip).toBe(false);
});
it('rejects conflicting sources and malformed release tags', () => {
  expect(() => checkVersion('1.2', '1.3', 'pkg/v', history)).toThrow('must match');
  expect(() => checkVersion('1.2', '1.2', 'pkg/v', ['pkg/vbad'])).toThrow();
});
