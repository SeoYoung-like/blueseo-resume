// 시험 전용: GitHub Actions 식의 작은 부분집합 평가기(T050). 워크플로 조건을 문자열 비교가 아니라 이벤트별 값으로 확인한다.
// 지원: 문자열('…', '' 이스케이프)·true/false/null·숫자, 문맥 경로(a.b.c, a['b-c']), ==, !=, !, &&, ||, 괄호, format().
// 의미: &&·||는 피연산자 값을 돌려준다(GitHub 문서와 같음). 문자열 비교는 대소문자 무시. 지원하지 않는 구문은 예외.
// https://docs.github.com/en/actions/reference/workflows-and-actions/expressions

function tokenize(src) {
  const tokens = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i += 1; continue; }
    if (c === "'") {
      let j = i + 1;
      let value = '';
      for (;;) {
        if (j >= src.length) throw new Error(`닫히지 않은 문자열: ${src}`);
        if (src[j] === "'" && src[j + 1] === "'") { value += "'"; j += 2; continue; }
        if (src[j] === "'") break;
        value += src[j]; j += 1;
      }
      tokens.push({ t: 'str', v: value });
      i = j + 1;
      continue;
    }
    const two = src.slice(i, i + 2);
    if (['==', '!=', '&&', '||'].includes(two)) { tokens.push({ t: 'op', v: two }); i += 2; continue; }
    if ('!().,[]'.includes(c)) { tokens.push({ t: 'op', v: c }); i += 1; continue; }
    const m = /^[A-Za-z_][A-Za-z0-9_-]*|^\d+(\.\d+)?/.exec(src.slice(i));
    if (!m) throw new Error(`지원하지 않는 문자 ${c}: ${src}`);
    tokens.push(/^\d/.test(m[0]) ? { t: 'num', v: Number(m[0]) } : { t: 'id', v: m[0] });
    i += m[0].length;
  }
  return tokens;
}

const truthy = (v) => !(v === false || v === null || v === undefined || v === 0 || v === '' || Number.isNaN(v));
const eq = (a, b) => (typeof a === 'string' && typeof b === 'string' ? a.toLowerCase() === b.toLowerCase() : a === b);

export function evaluate(expr, ctx) {
  const tokens = tokenize(expr);
  let k = 0;
  const peek = (v) => tokens[k] && tokens[k].t === 'op' && tokens[k].v === v;
  const take = (v) => {
    if (!peek(v)) throw new Error(`기대 ${v}: ${expr}`);
    k += 1;
  };
  const or = () => {
    let v = and();
    while (peek('||')) { k += 1; const r = and(); v = truthy(v) ? v : r; }
    return v;
  };
  const and = () => {
    let v = not();
    while (peek('&&')) { k += 1; const r = not(); v = truthy(v) ? r : v; }
    return v;
  };
  const not = () => {
    if (peek('!')) { k += 1; return !truthy(not()); }
    return cmp();
  };
  const cmp = () => {
    const l = primary();
    if (peek('==')) { k += 1; return eq(l, primary()); }
    if (peek('!=')) { k += 1; return !eq(l, primary()); }
    return l;
  };
  const primary = () => {
    const tok = tokens[k];
    if (!tok) throw new Error(`식이 끝남: ${expr}`);
    if (tok.t === 'op' && tok.v === '(') { k += 1; const v = or(); take(')'); return v; }
    k += 1;
    if (tok.t === 'str' || tok.t === 'num') return tok.v;
    if (tok.t !== 'id') throw new Error(`예상하지 못한 ${tok.v}: ${expr}`);
    if (tok.v === 'true') return true;
    if (tok.v === 'false') return false;
    if (tok.v === 'null') return null;
    if (peek('(')) {
      k += 1;
      const args = [];
      while (!peek(')')) { args.push(or()); if (peek(',')) k += 1; }
      take(')');
      if (tok.v === 'format') return String(args[0]).replace(/\{(\d+)\}/g, (_, n) => String(args[Number(n) + 1]));
      throw new Error(`지원하지 않는 함수 ${tok.v}(): ${expr}`);
    }
    let v = ctx[tok.v];
    for (;;) {
      if (peek('.')) { k += 1; const id = tokens[k]; k += 1; v = v?.[id.v]; continue; }
      if (peek('[')) { k += 1; const key = or(); take(']'); v = v?.[key]; continue; }
      break;
    }
    return v ?? null;
  };
  const value = or();
  if (k !== tokens.length) throw new Error(`남은 구문: ${expr}`);
  return value;
}

/** `${{ … }}`로 감싼 값 또는 맨 식(if:)을 평가한다. 문자열 안 여러 `${{ }}`는 각각 문자열로 치환한다. */
export function evalField(value, ctx) {
  const s = String(value).trim();
  const whole = /^\$\{\{([\s\S]*)\}\}$/.exec(s);
  if (whole && !whole[1].includes('}}')) return evaluate(whole[1], ctx);
  if (s.includes('${{')) return s.replace(/\$\{\{([\s\S]*?)\}\}/g, (_, e) => String(evaluate(e, ctx)));
  return evaluate(s, ctx);
}
