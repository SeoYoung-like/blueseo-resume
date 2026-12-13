// T030(Red) → T031(Green): 인쇄 배치 순수 함수(data-model §3·§4, FR-031·034·040·041, US5 AS2·3·6, US6 AS2·3).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SPACE_MAX, DEFAULT_BLOCK, step, storageKey, isValidSavedAt, parseStored, serialize, effectiveLayout,
} from '../../docs/assets/print-layout.js';

const IDS = ['profile', 'summary', 'exp-a', 'exp-b', 'proj-x', 'section-skills'];
const stored = (blocks, extra = {}) => JSON.stringify({ version: 1, savedAt: '2026-12-10T12:00:00.000Z', blocks, ...extra });

test('step: 0~24mm, 2mm 단위, 끝에서 정지', () => {
  assert.equal(step(0, +1), 2);
  assert.equal(step(24, +1), 24);
  assert.equal(step(0, -1), 0);
  assert.equal(step(8, -1), 6);
  let v = 0;
  const seen = [];
  for (let i = 0; i < 13; i += 1) { v = step(v, +1); seen.push(v); }
  assert.deepEqual(seen, [2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 24]);
  assert.equal(SPACE_MAX, 24);
});

test('storageKey: 사이트 루트 경로별 v1 키(baseurl + "/")', () => {
  assert.equal(storageKey('/blueseo-resume'), 'resume-print-layout:v1:/blueseo-resume/');
  assert.equal(storageKey(''), 'resume-print-layout:v1:/');
  assert.equal(storageKey('/blueseo-resume/'), 'resume-print-layout:v1:/blueseo-resume/');
  assert.equal(storageKey(undefined), 'resume-print-layout:v1:/');
});

test('parseStored: 키 없음 → 기본(상태 없음)', () => {
  assert.deepEqual(parseStored(null, IDS), { state: 'empty', savedAt: null, blocks: {} });
});

for (const [name, raw] of [
  ['비JSON', '{not json'],
  ['비객체(배열)', '[1,2]'],
  ['비객체(문자열 JSON)', '"text"'],
  ['version 2', JSON.stringify({ version: 2, savedAt: '2026-12-10T12:00:00.000Z', blocks: { 'exp-a': { spaceBeforeMm: 8, startNewPage: false } } })],
  ['blocks 배열', JSON.stringify({ version: 1, savedAt: '2026-12-10T12:00:00.000Z', blocks: [] })],
  ['blocks 없음', JSON.stringify({ version: 1, savedAt: '2026-12-10T12:00:00.000Z' })],
]) {
  test(`parseStored 전체 손상(${name}) → 기본 배치, 예외 없음`, () => {
    assert.deepEqual(parseStored(raw, IDS), { state: 'corrupt', savedAt: null, blocks: {} });
  });
}

for (const [name, value] of [
  ['25mm', { spaceBeforeMm: 25, startNewPage: false }],
  ['홀수 7mm', { spaceBeforeMm: 7, startNewPage: false }],
  ['문자열 "8"', { spaceBeforeMm: '8', startNewPage: false }],
  ['startNewPage "yes"', { spaceBeforeMm: 8, startNewPage: 'yes' }],
  ['음수 -2', { spaceBeforeMm: -2, startNewPage: false }],
  ['소수 2.5', { spaceBeforeMm: 2.5, startNewPage: false }],
  ['필드 누락', { spaceBeforeMm: 8 }],
  ['null', null],
]) {
  test(`parseStored 블록 단위 오류(${name}) → 그 블록만 기본값, 나머지 복원`, () => {
    const r = parseStored(stored({ 'exp-a': value, 'proj-x': { spaceBeforeMm: 0, startNewPage: true } }), IDS);
    assert.equal(r.state, 'restored');
    assert.deepEqual(r.blocks, { 'proj-x': { spaceBeforeMm: 0, startNewPage: true } });
    assert.equal(r.savedAt, '2026-12-10T12:00:00.000Z');
  });
}

test('parseStored: 현재 문서에 없는 ID는 무시', () => {
  const r = parseStored(stored({ 'exp-gone': { spaceBeforeMm: 8, startNewPage: false }, 'exp-b': { spaceBeforeMm: 24, startNewPage: true } }), IDS);
  assert.deepEqual(r.blocks, { 'exp-b': { spaceBeforeMm: 24, startNewPage: true } });
});

for (const [name, savedAt] of [
  ['누락', undefined],
  ['숫자', 1765368000000],
  ['임의 문자열', 'yesterday'],
  ['해석 가능하나 ISO 아님', 'Thu, 10 Dec 2026 12:00:00 GMT'],
  ['밀리초 없는 ISO', '2026-12-10T12:00:00Z'],
  ['존재하지 않는 날짜', '2026-02-30T12:00:00.000Z'],
  ['존재하지 않는 시각', '2026-12-10T24:00:00.000Z'],
]) {
  test(`parseStored savedAt ${name} → 유효 블록 복원 + savedAt null`, () => {
    const r = parseStored(stored({ 'exp-a': { spaceBeforeMm: 8, startNewPage: false } }, { savedAt }), IDS);
    assert.deepEqual(r, { state: 'restored', savedAt: null, blocks: { 'exp-a': { spaceBeforeMm: 8, startNewPage: false } } });
  });
}

test('isValidSavedAt: toISOString() 형식이면서 달력상 존재하는 시각만 참', () => {
  assert.equal(isValidSavedAt('2026-12-10T12:00:00.000Z'), true);
  assert.equal(isValidSavedAt('2028-02-29T23:59:59.999Z'), true);
  assert.equal(isValidSavedAt('2026-02-29T00:00:00.000Z'), false);
  assert.equal(isValidSavedAt('2026-12-10T12:00:00.000+09:00'), false);
  assert.equal(isValidSavedAt(null), false);
});

test('serialize: version 1·toISOString savedAt·현재 ID 순서·기본값/없는 ID/잘못된 값 제외·필드 순서 고정', () => {
  const now = new Date(Date.UTC(2026, 11, 10, 3, 4, 5, 6));
  const json = serialize({
    'proj-x': { startNewPage: true, spaceBeforeMm: 0 },
    'exp-gone': { spaceBeforeMm: 8, startNewPage: false },
    summary: { spaceBeforeMm: 0, startNewPage: false },
    'exp-a': { spaceBeforeMm: 8, startNewPage: false },
    'exp-b': { spaceBeforeMm: 9, startNewPage: false },
  }, IDS, now);
  assert.equal(json, '{"version":1,"savedAt":"2026-12-10T03:04:05.006Z","blocks":{"exp-a":{"spaceBeforeMm":8,"startNewPage":false},"proj-x":{"spaceBeforeMm":0,"startNewPage":true}}}');
  assert.deepEqual(parseStored(json, IDS).blocks, { 'exp-a': { spaceBeforeMm: 8, startNewPage: false }, 'proj-x': { spaceBeforeMm: 0, startNewPage: true } });
});

test('effectiveLayout: 첫 출력 블록의 새 페이지는 적용하지 않음(저장값 유지), 나머지는 그대로, 없으면 기본', () => {
  const blocks = { profile: { spaceBeforeMm: 4, startNewPage: true }, 'exp-b': { spaceBeforeMm: 0, startNewPage: true } };
  const out = effectiveLayout(IDS, blocks);
  assert.deepEqual(out[0], { id: 'profile', spaceBeforeMm: 4, startNewPage: false, breakIgnored: true });
  assert.deepEqual(out[3], { id: 'exp-b', spaceBeforeMm: 0, startNewPage: true, breakIgnored: false });
  assert.deepEqual(out[1], { id: 'summary', ...DEFAULT_BLOCK, breakIgnored: false });
  assert.deepEqual(blocks.profile, { spaceBeforeMm: 4, startNewPage: true }, '저장값은 바꾸지 않는다');
  assert.equal(out.length, IDS.length);
});
