// 인쇄 배치 순수 로직(Node·브라우저 공용 ES module, plan §3). DOM·localStorage에 직접 접근하지 않는다.
// T028: toPublicUrl — 기본 PDF(scripts/build-pdf.mjs)와 인쇄 편집 복사본이 같은 규칙으로 내부 링크를 공개 주소로 바꾼다(FR-021).
// T031: 편집기 저장본(data-model §4)과 블록 적용 규칙(§3). 편집기 DOM 연결은 print-editor.js.

/**
 * 링크 href를 공개 URL로 바꾼다. 페이지 URL 기준으로 해석한 뒤 페이지와 같은 origin(로컬 서버)이면
 * 공개 사이트 origin으로 옮기고 경로·쿼리·조각은 그대로 둔다. 외부 링크·mailto·tel은 해석한 그대로,
 * 해석할 수 없는 href는 받은 값 그대로 돌려준다.
 * @param {string} href 원본 href 속성 값
 * @param {string} pageUrl 링크가 있는 페이지의 URL
 * @param {string} publicBase 공개 사이트 주소(site.url + baseurl + '/')
 * @returns {string}
 */
export function toPublicUrl(href, pageUrl, publicBase) {
  let url;
  try {
    url = new URL(href, pageUrl);
  } catch {
    return href;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return href;
  if (url.origin !== new URL(pageUrl).origin) return url.href;
  return new URL(`${url.pathname}${url.search}${url.hash}`, new URL(publicBase).origin).href;
}

export const SPACE_MIN = 0;
export const SPACE_MAX = 24;
export const SPACE_STEP = 2;
export const STORAGE_PREFIX = 'resume-print-layout:v1:';
export const DEFAULT_BLOCK = Object.freeze({ spaceBeforeMm: 0, startNewPage: false });

/** 추가 앞 여백을 한 단계(2mm) 올리거나(+1) 내린다(-1). 0~24mm 끝에서 멈춘다. */
export function step(mm, direction) {
  const next = mm + Math.sign(direction) * SPACE_STEP;
  return Math.min(SPACE_MAX, Math.max(SPACE_MIN, next));
}

/** 사이트 루트 경로별 저장 키: 접두사 + baseurl + '/'. 사용자 사이트(baseurl 없음)는 '/'. */
export function storageKey(baseurl) {
  const root = String(baseurl ?? '').replace(/\/+$/, '');
  return `${STORAGE_PREFIX}${root}/`;
}

/** toISOString() 형식이고 그 값으로 왕복했을 때 같은(달력상 존재하는) 시각인지. */
export function isValidSavedAt(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.valueOf()) && date.toISOString() === value;
}

/** 저장된 블록 값 하나가 형식에 맞는지: 0~24 짝수 정수와 불리언. */
export function isValidBlock(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    && Number.isInteger(value.spaceBeforeMm) && value.spaceBeforeMm >= SPACE_MIN && value.spaceBeforeMm <= SPACE_MAX
    && value.spaceBeforeMm % SPACE_STEP === 0 && typeof value.startNewPage === 'boolean';
}

const plainBlock = (value) => ({ spaceBeforeMm: value.spaceBeforeMm, startNewPage: value.startNewPage });

/**
 * 저장본 문자열을 현재 문서의 블록 ID에 맞춰 읽는다. 예외를 던지지 않는다.
 * - 키 없음(null): state 'empty'. 전체 형식 손상: state 'corrupt'(기본 배치).
 * - 블록 단위 오류와 현재 문서에 없는 ID는 건너뛴다(그 블록은 기본값). savedAt이 유효하지 않으면 null.
 * @param {string | null} raw localStorage 값
 * @param {string[]} ids 현재 문서(복사본)의 블록 ID, DOM 순서
 * @returns {{ state: 'empty' | 'corrupt' | 'restored', savedAt: string | null, blocks: Record<string, { spaceBeforeMm: number, startNewPage: boolean }> }}
 */
export function parseStored(raw, ids) {
  if (raw === null || raw === undefined) return { state: 'empty', savedAt: null, blocks: {} };
  const corrupt = { state: 'corrupt', savedAt: null, blocks: {} };
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return corrupt;
  }
  if (data === null || typeof data !== 'object' || Array.isArray(data) || data.version !== 1) return corrupt;
  const stored = data.blocks;
  if (stored === null || typeof stored !== 'object' || Array.isArray(stored)) return corrupt;
  const blocks = {};
  for (const id of ids) {
    if (Object.hasOwn(stored, id) && isValidBlock(stored[id])) blocks[id] = plainBlock(stored[id]);
  }
  return { state: 'restored', savedAt: isValidSavedAt(data.savedAt) ? data.savedAt : null, blocks };
}

/**
 * 저장본 JSON. 현재 문서 ID 순서로, 형식에 맞고 기본값이 아닌 블록만 넣는다. savedAt은 toISOString()만 쓴다.
 * @param {Record<string, { spaceBeforeMm: number, startNewPage: boolean }>} blocks
 * @param {string[]} ids
 * @param {Date} [now]
 */
export function serialize(blocks, ids, now = new Date()) {
  const out = {};
  for (const id of ids) {
    const value = blocks[id];
    if (!isValidBlock(value) || (value.spaceBeforeMm === 0 && value.startNewPage === false)) continue;
    out[id] = plainBlock(value);
  }
  return JSON.stringify({ version: 1, savedAt: now.toISOString(), blocks: out });
}

/**
 * 출력에 적용할 블록별 값. 첫 출력 블록(DOM 순서 첫째)에는 새 페이지를 적용하지 않고 breakIgnored로 알린다.
 * 입력 저장값은 바꾸지 않는다.
 * @param {string[]} ids
 * @param {Record<string, { spaceBeforeMm: number, startNewPage: boolean }>} blocks
 */
export function effectiveLayout(ids, blocks) {
  return ids.map((id, index) => {
    const value = isValidBlock(blocks[id]) ? blocks[id] : DEFAULT_BLOCK;
    const ignored = index === 0 && value.startNewPage;
    return { id, spaceBeforeMm: value.spaceBeforeMm, startNewPage: ignored ? false : value.startNewPage, breakIgnored: ignored };
  });
}
