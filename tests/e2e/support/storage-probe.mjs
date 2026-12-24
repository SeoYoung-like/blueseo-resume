// 브라우저 저장소 접근 "시도" 검출(R1-F-001, r5 FR-020: 기본 PDF 생성은 브라우저 저장소 값을 읽지 않는다).
// 읽기 실패를 흉내 내 숨기는 것이 아니라, 실제 생성기(scripts/build-pdf.mjs)가 쓰는 브라우저 컨텍스트에 기록 트랩을 심어
// 페이지 스크립트가 localStorage·sessionStorage에 닿는 순간(window 속성 접근, Storage 메서드·length) 자체를 센다.
// 트랩은 기본적으로 실제 저장소로 그대로 통과시킨다(block: true일 때만 접근 뒤 SecurityError를 던져 차단 환경을 모사한다).
// 기록에는 호출 위치(스크립트 URL)가 붙어 어느 스크립트가 접근했는지 알 수 있다.
const MARK = '__STORAGE_ACCESS__';

/** 페이지 안에서 가장 먼저 실행되는 트랩. Playwright addInitScript에 함수와 옵션으로 넘긴다. */
function installTrap(options) {
  const mark = options.mark;
  const note = (what) => {
    let where = '';
    try {
      where = String(new Error().stack || '').split('\n').slice(2, 4).map((l) => l.trim().replace(/^at\s+/, '')).join(' | ');
    } catch { /* 위치를 알 수 없어도 접근 사실은 남긴다 */ }
    console.debug(`${mark}${what} @ ${where}`);
  };
  for (const name of ['localStorage', 'sessionStorage']) {
    const desc = Object.getOwnPropertyDescriptor(window, name);
    if (!desc || !desc.get) continue;
    Object.defineProperty(window, name, {
      configurable: true,
      enumerable: desc.enumerable,
      get() {
        note(`window.${name}`);
        if (options.block) throw new DOMException('Storage is blocked', 'SecurityError');
        return desc.get.call(window);
      },
      set: desc.set,
    });
  }
  for (const method of ['getItem', 'setItem', 'removeItem', 'clear', 'key']) {
    const original = Storage.prototype[method];
    Object.defineProperty(Storage.prototype, method, {
      configurable: true,
      writable: true,
      value: function trapped(...args) { note(`Storage.${method}`); return original.apply(this, args); },
    });
  }
  const length = Object.getOwnPropertyDescriptor(Storage.prototype, 'length');
  Object.defineProperty(Storage.prototype, 'length', { configurable: true, get() { note('Storage.length'); return length.get.call(this); } });
}

/**
 * `browser.newContext()`가 만드는 모든 컨텍스트에 트랩을 심는 Browser 대리 객체와 기록을 돌려준다.
 * buildPdf({ browser: probe.browser })처럼 실제 생성 경로에 그대로 넘긴다.
 * @param {import('@playwright/test').Browser} browser
 * @param {{ block?: boolean, sandbox?: boolean }} [options] block: 접근 뒤 SecurityError를 던진다. sandbox: 문서를 `sandbox allow-scripts`로 열어 브라우저가 실제로 저장소를 막게 한다(모킹 없음).
 */
export function probeBrowser(browser, { block = false, sandbox = false } = {}) {
  const attempts = [];
  const states = [];
  const proxy = new Proxy(browser, {
    get(target, prop) {
      if (prop === 'newContext') {
        return async (...args) => {
          const context = await target.newContext(...args);
          context.on('console', (message) => {
            const text = message.text();
            if (text.startsWith(MARK)) attempts.push(text.slice(MARK.length));
          });
          await context.addInitScript(installTrap, { mark: MARK, block });
          if (sandbox) {
            // 고유 출처가 없는 문서가 되면 Chromium이 window.localStorage 접근 자체를 SecurityError로 막는다.
            // 글꼴(CORS)이 막히지 않도록 같은 서버 응답에 CORS 허용만 더한다.
            await context.route('**/*', async (route) => {
              const response = await route.fetch();
              await route.fulfill({
                response,
                headers: { ...response.headers(), 'content-security-policy': 'sandbox allow-scripts', 'access-control-allow-origin': '*' },
              });
            });
          }
          const close = context.close.bind(context);
          context.close = async (...closeArgs) => {
            try { states.push(await context.storageState()); } catch { /* 이미 닫힌 컨텍스트 */ }
            return close(...closeArgs);
          };
          return context;
        };
      }
      const value = Reflect.get(target, prop);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
  return { browser: proxy, attempts, states };
}

/** 컨텍스트 하나에 같은 트랩과 기록을 심는다(일반 화면 열기 대조용). */
export async function probeContext(context, { block = false } = {}) {
  const attempts = [];
  context.on('console', (message) => {
    const text = message.text();
    if (text.startsWith(MARK)) attempts.push(text.slice(MARK.length));
  });
  await context.addInitScript(installTrap, { mark: MARK, block });
  return attempts;
}
