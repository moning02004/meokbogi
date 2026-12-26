// 앱 업데이트 규칙 확인: npm test
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const src = readFileSync(new URL('../src/update.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { parseUpdateInfo, isNewer, shouldCheck, formatSize, apkName, CHECK_EVERY_MS } = await import(`data:text/javascript,${encodeURIComponent(js)}`);

const sha = 'a'.repeat(64);
const good = {
  versionCode: 42, version: '2026.12.27-42', sha256: sha.toUpperCase(), size: 31457280,
  url: 'https://github.com/o/r/releases/download/app-v2026.12.27-42/meokbogi-app-v2026.12.27-42.apk',
  notes: '첫 줄\n둘째 줄',
};

// version.json 읽기
const info = parseUpdateInfo(good);
assert.equal(info.versionCode, 42);
assert.equal(info.sha256, sha, 'sha256 는 소문자로');
assert.equal(info.notes, '첫 줄', '메모는 첫 줄만');
assert.equal(parseUpdateInfo({ ...good, versionCode: '42' }).versionCode, 42);
assert.equal(parseUpdateInfo({ ...good, version: '' }).version, '42');
assert.equal(parseUpdateInfo({ ...good, size: 'x' }).size, 0);
for (const bad of [
  null, 'x', [], {},
  { ...good, versionCode: 0 }, { ...good, versionCode: 1.5 }, { ...good, versionCode: 'abc' },
  { ...good, url: 'http://github.com/x.apk' }, { ...good, url: 'https://github.com/x.zip' }, { ...good, url: 'javascript:alert(1)//.apk' },
  { ...good, sha256: '' }, { ...good, sha256: 'z'.repeat(64) }, { ...good, sha256: 'a'.repeat(63) },
]) {
  assert.equal(parseUpdateInfo(bad), null, JSON.stringify(bad));
}

// 새 버전인가 (지금 번호는 안드로이드가 문자열로 준다)
assert.equal(isNewer(info, '41'), true);
assert.equal(isNewer(info, '42'), false);
assert.equal(isNewer(info, '100'), false);
assert.equal(isNewer(info, 41), true);
assert.equal(isNewer(info, null), false, '지금 번호를 모르면 묻지 않음');
assert.equal(isNewer(info, ''), false);
assert.equal(isNewer(info, 'abc'), false);
assert.equal(isNewer(null, '1'), false);

// 다시 확인할 때
assert.equal(shouldCheck(0, 1000), true);
assert.equal(shouldCheck(1000, 1000 + CHECK_EVERY_MS - 1), false);
assert.equal(shouldCheck(1000, 1000 + CHECK_EVERY_MS), true);
assert.equal(shouldCheck(5000, 1000), true, '시계가 뒤로 가면 다시');

assert.equal(formatSize(0), '');
assert.equal(formatSize(31457280), '30MB');
assert.equal(formatSize(5 * 1024 * 1024 + 300000), '5.3MB');
assert.equal(apkName(42), 'meokbogi-42.apk');

console.log('update ok');
