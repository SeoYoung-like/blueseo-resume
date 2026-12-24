// 공개 URL 변환(FR-021). 기본 PDF 생성(build-pdf.mjs)과 검증(verify-pdf.mjs)이 같은 규칙으로 내부 링크를 공개 주소로 바꾼다.
// r5에서 인쇄 편집기 모듈(docs/assets/print-layout.js)과 분리했다. 동작은 그대로다.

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
