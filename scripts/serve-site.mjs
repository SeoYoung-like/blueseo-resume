// 빌드된 정적 사이트(_site)를 GitHub Pages와 같은 접두사(/blueseo-resume/) 아래에서 서빙한다.
// 로컬 확인·PDF 생성·E2E 전용 개발 서버다. 기본 주소는 loopback(127.0.0.1)이다.
//
//   node scripts/serve-site.mjs --root _site --prefix /blueseo-resume/ --port 4173 [--host 127.0.0.1]
//
// 규칙: 접두사 밖 요청은 404, 디렉터리는 index.html, 끝 슬래시 없는 디렉터리는 301,
// 루트 밖으로 나가는 경로(.., 인코딩된 구분자, 링크)는 403, 읽기(GET/HEAD) 외 메서드는 405.
import http from 'node:http';
import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULTS = Object.freeze({ root: '_site', prefix: '/blueseo-resume/', host: '127.0.0.1', port: 4173 });

const TEXT = '; charset=utf-8';
export const MIME_TYPES = Object.freeze({
  '.html': `text/html${TEXT}`,
  '.css': `text/css${TEXT}`,
  '.js': `text/javascript${TEXT}`,
  '.mjs': `text/javascript${TEXT}`,
  '.json': `application/json${TEXT}`,
  '.txt': `text/plain${TEXT}`,
  '.xml': `application/xml${TEXT}`,
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.pdf': 'application/pdf',
});

// 접두사는 URL 경로 조각(영문·숫자·._~-)만 허용한다. Git Bash는 `/blueseo-resume/` 인자를
// `C:/Program Files/Git/blueseo-resume/`처럼 바꾸므로, 이런 값은 조용히 404만 내지 않고 거부한다.
export function normalizePrefix(prefix) {
  const trimmed = String(prefix ?? '').replace(/^\/+|\/+$/g, '');
  if (trimmed && !trimmed.split('/').every((seg) => /^[A-Za-z0-9._~-]+$/.test(seg))) {
    throw new Error(
      `잘못된 접두사: ${prefix} (URL 경로만 허용. Git Bash에서는 MSYS_NO_PATHCONV=1을 앞에 붙이거나 --prefix blueseo-resume/ 형태로 쓴다)`,
    );
  }
  return trimmed ? `/${trimmed}/` : '/';
}

function send(res, status, message, headers = {}) {
  res.writeHead(status, { 'content-type': `text/plain${TEXT}`, 'cache-control': 'no-store', ...headers });
  res.end(res.req.method === 'HEAD' ? undefined : `${status} ${message}\n`);
}

function isInside(root, target) {
  const rel = path.relative(root, target);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

async function statOrNull(p) {
  try {
    return await stat(p);
  } catch {
    return null;
  }
}

export function createSiteServer({ root = DEFAULTS.root, prefix = DEFAULTS.prefix } = {}) {
  const rootDir = path.resolve(root);
  const base = normalizePrefix(prefix);
  const realRootPromise = realpath(rootDir);

  async function handle(req, res) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return send(res, 405, 'Method Not Allowed', { allow: 'GET, HEAD' });
    }
    const raw = req.url ?? '/';
    const q = raw.indexOf('?');
    const rawPath = q === -1 ? raw : raw.slice(0, q);
    const search = q === -1 ? '' : raw.slice(q);

    if (base !== '/' && rawPath === base.slice(0, -1)) {
      return send(res, 301, 'Moved Permanently', { location: base + search });
    }
    if (!rawPath.startsWith(base)) return send(res, 404, 'Not Found');

    let rel;
    try {
      rel = decodeURIComponent(rawPath.slice(base.length));
    } catch {
      return send(res, 400, 'Bad Request');
    }
    if (rel.includes('\0')) return send(res, 400, 'Bad Request');

    // 디코드한 경로를 루트 기준으로 해석한 뒤 루트 안인지 확인한다(.., %2f, %5c 모두 여기서 걸린다).
    const target = path.resolve(rootDir, '.' + path.sep + rel);
    if (!isInside(rootDir, target)) return send(res, 403, 'Forbidden');

    let file = target;
    let info = await statOrNull(file);
    if (!info) return send(res, 404, 'Not Found');

    // 링크(심볼릭 링크·junction)를 따라간 실제 위치도 루트 안이어야 한다.
    // 디렉터리 이동(301)·index.html 선택보다 먼저 확인해 루트 밖 디렉터리 링크를 드러내지 않는다.
    const realRoot = await realRootPromise;
    if (!isInside(realRoot, await realpath(target))) return send(res, 403, 'Forbidden');

    if (info.isDirectory()) {
      if (!rawPath.endsWith('/')) {
        return send(res, 301, 'Moved Permanently', { location: rawPath + '/' + search });
      }
      file = path.join(file, 'index.html');
      info = await statOrNull(file);
    }
    if (!info?.isFile()) return send(res, 404, 'Not Found');

    // 선택한 파일(index.html 포함) 자체가 링크일 수 있으므로 실제 위치를 다시 확인한다.
    const realFile = await realpath(file);
    if (!isInside(realRoot, realFile)) return send(res, 403, 'Forbidden');

    const type = MIME_TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream';
    res.writeHead(200, { 'content-type': type, 'content-length': info.size, 'cache-control': 'no-store' });
    if (req.method === 'HEAD') return res.end();
    createReadStream(realFile)
      .on('error', () => res.destroy())
      .pipe(res);
  }

  return http.createServer((req, res) => {
    handle(req, res).catch(() => {
      if (!res.headersSent) send(res, 500, 'Internal Server Error');
      else res.destroy();
    });
  });
}

export function parseArgs(argv) {
  const opts = { ...DEFAULTS };
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    const value = argv[i + 1];
    if (!['--root', '--prefix', '--port', '--host'].includes(key) || value === undefined) {
      throw new Error(`알 수 없는 인자 또는 값 없음: ${key}`);
    }
    opts[key.slice(2)] = key === '--port' ? Number(value) : value;
    i += 1;
  }
  if (!Number.isInteger(opts.port) || opts.port < 0 || opts.port > 65535) {
    throw new Error(`잘못된 포트: ${opts.port}`);
  }
  opts.prefix = normalizePrefix(opts.prefix);
  return opts;
}

async function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`${err.message}\n사용법: node scripts/serve-site.mjs --root _site --prefix /blueseo-resume/ --port 4173 [--host 127.0.0.1]`);
    process.exit(2);
  }
  const rootInfo = await statOrNull(path.resolve(opts.root));
  if (!rootInfo?.isDirectory()) {
    console.error(`사이트 루트가 없음: ${path.resolve(opts.root)}`);
    process.exit(1);
  }
  const server = createSiteServer(opts);
  server.on('error', (err) => {
    console.error(`서버 시작 실패: ${err.message}`);
    process.exit(1);
  });
  server.listen(opts.port, opts.host, () => {
    const { port } = server.address();
    const host = opts.host.includes(':') ? `[${opts.host}]` : opts.host;
    console.log(`Serving ${path.resolve(opts.root)} at http://${host}:${port}${normalizePrefix(opts.prefix)}`);
  });
  const stop = () => server.close(() => process.exit(0));
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
