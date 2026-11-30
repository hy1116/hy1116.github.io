/* 다리 놓기(하시) 핵심 로직: 퍼즐 만들기 · 논리만으로 풀리는지 검사하는 풀이기 · 공유 코드 · 힌트
 * 브라우저와 Node 테스트에서 모두 사용한다.
 *
 * 규칙
 *  - 섬(숫자)끼리 가로·세로 직선으로 다리를 놓는다. 한 쌍 사이에는 다리가 0~2개.
 *  - 섬의 숫자 = 그 섬에 이어진 다리 수.
 *  - 다리끼리 엇갈리면 안 되고, 다리는 섬을 건너뛰지 못한다.
 *  - 모든 섬이 다리로 하나로 이어져야 한다. */
'use strict';

const LEVELS = {
  '쉬움': { R: 7, C: 7, K: 11, deep: 0 },      // 기본 규칙만으로 풀림
  '보통': { R: 9, C: 9, K: 18, deep: 1 },      // 가끔 '이렇게 두면 모순' 추론이 필요
  '어려움': { R: 11, C: 11, K: 27, deep: 2 },  // 그런 추론이 여러 번 필요
  '전문가': { R: 13, C: 13, K: 30, deep: 2, want: 5 },   // 그런 추론이 아주 많이 필요
};

/* 값 집합: 비트 1=0개, 2=1개, 4=2개 가능 */
const ALL = 7;
const lo = (m) => (m & 1 ? 0 : m & 2 ? 1 : 2);
const hi = (m) => (m & 4 ? 2 : m & 2 ? 1 : 0);
const only = (v) => 1 << v;
const fixed = (m) => m === 1 || m === 2 || m === 4;

/* 판 구조: 섬 목록, 후보 다리(서로 보이는 가장 가까운 섬끼리), 엇갈리는 다리 쌍
 * P = { R, C, num: 칸마다 0 또는 섬 숫자 } */
function structure(P) {
  if (P._s) return P._s;
  const { R, C, num } = P, isl = [], at = new Int16Array(R * C).fill(-1);
  for (let i = 0; i < R * C; i++) if (num[i]) { at[i] = isl.length; isl.push(i); }
  const edges = [], inc = isl.map(() => []);
  for (let a = 0; a < isl.length; a++) {
    const r = Math.floor(isl[a] / C), c = isl[a] % C;
    for (const [dr, dc, h] of [[0, 1, true], [1, 0, false]]) {
      const cells = [];
      for (let rr = r + dr, cc = c + dc; rr < R && cc < C; rr += dr, cc += dc) {
        const j = rr * C + cc;
        if (at[j] >= 0) {
          if (cells.length) {                      // 딱 붙은 섬끼리는 다리를 못 놓는다
            const e = edges.length;
            edges.push({ a, b: at[j], h, cells });
            inc[a].push(e); inc[at[j]].push(e);
          }
          break;
        }
        cells.push(j);
      }
    }
  }
  const crosses = edges.map(() => []), cellEdge = new Map();
  edges.forEach((e, k) => e.cells.forEach((j) => {
    const o = cellEdge.get(j);
    if (o !== undefined && edges[o].h !== e.h) { crosses[k].push(o); crosses[o].push(k); }
    cellEdge.set(j, k);
  }));
  P._s = { isl, at, edges, inc, crosses };
  return P._s;
}

/* 섬 규칙: 다른 다리들로 만들 수 있는 합을 모두 따져서 각 다리에 가능한 값만 남긴다 */
function islandPass(P, S, m, a, changed) {
  const need = P.num[S.isl[a]], es = S.inc[a];
  for (const e of es) {
    let sums = 1;                                  // 비트 k = 다른 다리 합 k 가능
    for (const f of es) {
      if (f === e) continue;
      let nx = 0;
      for (let v = 0; v <= 2; v++) if (m[f] & (1 << v)) nx |= sums << v;
      sums = nx;
    }
    let keep = 0;
    for (let v = 0; v <= 2; v++) if (m[e] & (1 << v) && need - v >= 0 && sums & (1 << (need - v))) keep |= 1 << v;
    if (!keep) return false;
    if (keep !== m[e]) { m[e] = keep; changed.v = true; }
  }
  return true;
}

/* 확정되는 값을 채운다. 모순이면 false. conn=false 면 '모두 이어져야 함' 규칙은 안 쓴다 (힌트 단계 구분용) */
function propagate(P, m, conn = true) {
  const S = structure(P), N = S.isl.length, E = S.edges.length;
  const changed = { v: true };
  while (changed.v) {
    changed.v = false;
    // 엇갈림: 다리가 있는 자리를 가로지르는 다리는 0
    for (let e = 0; e < E; e++) {
      if (!m[e]) return false;
      if (lo(m[e]) > 0) for (const f of S.crosses[e]) {
        if (!(m[f] & 1)) return false;
        if (m[f] !== 1) { m[f] = 1; changed.v = true; }
      }
    }
    for (let a = 0; a < N; a++) if (!islandPass(P, S, m, a, changed)) return false;
    if (changed.v || !conn || N < 2) continue;

    // 연결 1) 놓을 수 있는 다리를 다 놓아도 끊겨 있으면 모순
    // 연결 2) 그 그래프에서 끊으면 갈라지는 다리(브리지)는 적어도 1개
    const adj = S.isl.map(() => []);
    for (let e = 0; e < E; e++) if (hi(m[e]) > 0) { adj[S.edges[e].a].push(e); adj[S.edges[e].b].push(e); }
    const disc = new Int32Array(N).fill(-1), low = new Int32Array(N);
    let time = 0, seen = 0;
    const must = [];
    const dfs = (u, pe) => {                       // 섬 수가 적어서 재귀로 충분
      disc[u] = low[u] = time++; seen++;
      for (const e of adj[u]) {
        if (e === pe) continue;
        const w = S.edges[e].a === u ? S.edges[e].b : S.edges[e].a;
        if (disc[w] < 0) { dfs(w, e); low[u] = Math.min(low[u], low[w]); if (low[w] > disc[u]) must.push(e); }
        else low[u] = Math.min(low[u], disc[w]);
      }
    };
    dfs(0, -1);
    if (seen < N) return false;
    for (const e of must) if (m[e] & 1) { m[e] &= 6; changed.v = true; }
    if (changed.v) continue;

    // 연결 3) 이 값을 놓으면 섬 무리가 다 채워져 닫히는데 전체가 아니면, 그 값은 안 됨 (1-1, 2=2 금지 등)
    const comp = components(S, m);
    for (let e = 0; e < E; e++) {
      if (fixed(m[e])) continue;
      for (let v = 1; v <= 2; v++) {
        if (!(m[e] & (1 << v)) || v <= lo(m[e])) continue;
        if (closesOff(P, S, m, comp, e, v)) { m[e] &= ~(1 << v); changed.v = true; if (!m[e]) return false; }
      }
    }
  }
  return true;
}

/* 확정된(최소 1개) 다리로 묶인 무리 번호 */
function components(S, m) {
  const N = S.isl.length, id = new Int32Array(N).fill(-1);
  let k = 0;
  for (let s = 0; s < N; s++) {
    if (id[s] >= 0) continue;
    const st = [s]; id[s] = k;
    while (st.length) {
      const u = st.pop();
      for (const e of S.inc[u]) {
        if (lo(m[e]) === 0) continue;
        const w = S.edges[e].a === u ? S.edges[e].b : S.edges[e].a;
        if (id[w] < 0) { id[w] = k; st.push(w); }
      }
    }
    k++;
  }
  return id;
}
function closesOff(P, S, m, comp, e, v) {
  const { a, b } = S.edges[e], N = S.isl.length;
  const ca = comp[a], cb = comp[b];
  let size = 0;
  for (let u = 0; u < N; u++) {
    if (comp[u] !== ca && comp[u] !== cb) continue;
    size++;
    let s = 0;
    for (const f of S.inc[u]) s += f === e ? v : lo(m[f]);
    if (s !== P.num[S.isl[u]]) return false;
  }
  return size < N;
}

/* 논리로 풀기. deep > 0 이면 '이 다리를 이렇게 두면 모순' 한 단계 추론도 쓴다.
 * 결과 { m, solved, deepUsed } — 확실한 추론만 쓰므로 끝까지 풀리면 정답은 하나뿐이다. */
function solve(P, deep = 2) {
  const S = structure(P), m = new Uint8Array(S.edges.length).fill(ALL);
  let deepUsed = 0;
  if (!propagate(P, m)) return { m, solved: false, deepUsed };
  while (!m.every(fixed)) {
    if (!deep) return { m, solved: false, deepUsed };
    let progress = false;
    for (let e = 0; e < m.length && !progress; e++) {
      if (fixed(m[e])) continue;
      for (let v = 0; v <= 2; v++) {
        if (!(m[e] & (1 << v))) continue;
        const t = m.slice(); t[e] = only(v);
        if (!propagate(P, t)) {
          m[e] &= ~(1 << v);
          if (!propagate(P, m)) return { m, solved: false, deepUsed };
          deepUsed++; progress = true;
          break;
        }
      }
    }
    if (!progress) return { m, solved: false, deepUsed };
  }
  return { m, solved: isSolved(P, Array.from(m, lo)), deepUsed };
}

/* 완성 판정: cnt = 후보 다리마다 놓인 개수 */
function isSolved(P, cnt) {
  const S = structure(P), N = S.isl.length;
  const sum = new Array(N).fill(0);
  for (let e = 0; e < cnt.length; e++) {
    if (!cnt[e]) continue;
    if (S.crosses[e].some((f) => cnt[f])) return false;
    sum[S.edges[e].a] += cnt[e]; sum[S.edges[e].b] += cnt[e];
  }
  if (sum.some((s, a) => s !== P.num[S.isl[a]])) return false;
  return groups(S, cnt).count === 1;
}
/* 놓인 다리로 이어진 무리 { id, count } */
function groups(S, cnt) {
  const N = S.isl.length, id = new Int32Array(N).fill(-1);
  let k = 0;
  for (let s = 0; s < N; s++) {
    if (id[s] >= 0) continue;
    const st = [s]; id[s] = k;
    while (st.length) {
      const u = st.pop();
      for (const e of S.inc[u]) {
        if (!cnt[e]) continue;
        const w = S.edges[e].a === u ? S.edges[e].b : S.edges[e].a;
        if (id[w] < 0) { id[w] = k; st.push(w); }
      }
    }
    k++;
  }
  return { id, count: k };
}

/* 퍼즐 만들기: 섬 하나에서 시작해 다리를 뻗어 새 섬을 하나씩 붙이고(→ 항상 다 이어짐),
 * 가끔 이미 보이는 섬끼리도 다리를 놓아 고리를 만든다. 다리 수로 숫자를 정한 뒤
 * 난이도에 맞는 추론만으로 끝까지 풀리는 퍼즐이 나올 때까지 다시 만든다. */
function generatePuzzle(R, C, K, deep, rand = Math.random, maxTries = 3000, want = null) {
  const n = R * C, ri = (k) => Math.floor(rand() * k);
  const DIRS = [[0, 1], [1, 0], [0, -1], [-1, 0]];
  let best = null;
  for (let tries = 1; tries <= maxTries; tries++) {
    const num = new Uint8Array(n), occ = new Uint8Array(n), isl = [];
    const bridges = [];                            // [p, q, v]
    const free = (j) => !num[j] && !occ[j];
    const lonelySpot = (j) => {                    // 다른 섬과 상하좌우로 붙지 않는 자리
      const r = Math.floor(j / C), c = j % C;
      return DIRS.every(([dr, dc]) => { const rr = r + dr, cc = c + dc; return rr < 0 || rr >= R || cc < 0 || cc >= C || !num[rr * C + cc]; });
    };
    const first = ri(n);
    num[first] = 1; isl.push(first);
    let fails = 0;
    while (isl.length < K && fails < 400) {
      const p = isl[ri(isl.length)], [dr, dc] = DIRS[ri(4)], r = Math.floor(p / C), c = p % C;
      const len = 2 + ri(Math.max(R, C) - 2);
      const path = [];
      let ok = true, q = -1;
      for (let k = 1; k <= len; k++) {
        const rr = r + dr * k, cc = c + dc * k;
        if (rr < 0 || rr >= R || cc < 0 || cc >= C) { ok = false; break; }
        const j = rr * C + cc;
        if (!free(j)) { ok = false; break; }
        if (k === len) q = j; else path.push(j);
      }
      if (!ok || !lonelySpot(q)) { fails++; continue; }
      num[q] = 1; isl.push(q);
      for (const j of path) occ[j] = 1;
      bridges.push([p, q, rand() < 0.35 ? 2 : 1]);
      fails = 0;
    }
    if (isl.length < K) continue;
    // 고리 만들기: 서로 보이고 아직 다리 없는 섬 쌍에 가끔 다리
    const P0 = { R, C, num };
    const S0 = structure(P0);
    const has = new Set(bridges.map(([p, q]) => Math.min(p, q) + ',' + Math.max(p, q)));
    for (const e of S0.edges) {
      const p = S0.isl[e.a], q = S0.isl[e.b];
      if (has.has(Math.min(p, q) + ',' + Math.max(p, q)) || rand() >= 0.3) continue;
      if (e.cells.some((j) => occ[j])) continue;
      e.cells.forEach((j) => { occ[j] = 1; });
      bridges.push([p, q, rand() < 0.3 ? 2 : 1]);
    }
    const nums = new Uint8Array(n);
    for (const [p, q, v] of bridges) { nums[p] += v; nums[q] += v; }
    const P = { R, C, num: nums };
    const res = solve(P, deep);
    if (!res.solved) continue;
    const wantDeep = want ?? (deep >= 2 ? 3 : deep);
    const out = { R, C, num: Array.from(nums), solution: Array.from(res.m, lo), tries, deepUsed: res.deepUsed };
    if (res.deepUsed >= wantDeep) return out;
    if (!best || res.deepUsed > best.deepUsed) best = out;    // 어려운 조건을 못 채우면 가장 어려운 것
  }
  return best;
}

/* ───────── 시드 난수 (오늘의 퍼즐: 같은 날짜 → 모든 기기에서 같은 퍼즐) ─────────
 * 주의: generatePuzzle 의 난수 사용 순서를 바꾸면 같은 날짜의 퍼즐이 달라진다. */
function seedRandom(seed) {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {                                  // mulberry32
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function levelPuzzle(level, seed = null) {
  const L = LEVELS[level];
  return generatePuzzle(L.R, L.C, L.K, L.deep, seed ? seedRandom(seed) : Math.random, 3000, L.want);
}

/* ───────── 공유 링크용 퍼즐 코드 ─────────
 * 예) "9x9.b3c2a1…" — 숫자는 섬, 글자 a~z 는 빈 칸 1~26개.
 * 받는 쪽에서 풀이기로 다시 풀어서 정답이 하나뿐인지 확인한다. */
function encodePuzzle(P) {
  let s = '', gap = 0;
  const flush = () => { while (gap > 0) { const k = Math.min(gap, 26); s += String.fromCharCode(96 + k); gap -= k; } };
  for (let i = 0; i < P.R * P.C; i++) {
    if (P.num[i]) { flush(); s += P.num[i]; } else gap++;
  }
  flush();
  return `${P.R}x${P.C}.${s}`;
}

function decodePuzzle(code) {
  const m = /^(\d{1,2})x(\d{1,2})\.([1-8a-z]{1,200})$/.exec(String(code || ''));
  if (!m) return null;
  const R = Number(m[1]), C = Number(m[2]), n = R * C;
  const level = Object.keys(LEVELS).find((k) => LEVELS[k].R === R && LEVELS[k].C === C);
  if (!level) return null;
  const num = new Uint8Array(n);
  let i = 0;
  for (const ch of m[3]) {
    if (ch >= '1' && ch <= '8') { if (i >= n) return null; num[i++] = Number(ch); } else i += ch.charCodeAt(0) - 96;
  }
  if (i !== n) return null;
  const P = { R, C, num };
  if (structure(P).isl.length < 2) return null;
  const res = solve(P, 2);
  if (!res.solved) return null;                   // 풀리지 않거나 답이 여러 개인 퍼즐
  return { level, R, C, num: Array.from(num), solution: Array.from(res.m, lo) };
}

/* 힌트: 지금 판(cnt)에서 논리로 확정되는 다리 하나와 이유.
 * 정답보다 많이 놓인 다리가 있으면 그것부터 알려 준다. 결과 { e, v, why, island?, wrong? } 또는 null */
function hint(P, cnt, solution) {
  const S = structure(P), E = S.edges.length;
  const word = (v) => (v === 2 ? '두 개' : '하나');

  // 0) 틀린 다리 (정답보다 많음)
  for (let e = 0; e < E; e++)
    if (cnt[e] > solution[e])
      return { e, v: solution[e], wrong: true, why: solution[e] ? `이 다리는 ${word(solution[e])}만 있어야 해요` : '여기엔 다리가 없어야 해요' };

  const start = () => Array.from(cnt, (c) => ALL & ~((1 << c) - 1));   // 이미 놓은 만큼은 최소
  const firstNew = (m) => {
    for (let e = 0; e < E; e++) if (lo(m[e]) > cnt[e]) return e;
    return -1;
  };

  // 1) 섬 하나만 보고 알 수 있는 다리
  for (let a = 0; a < S.isl.length; a++) {
    const m = Uint8Array.from(start());
    for (let e = 0; e < E; e++) if (cnt[e]) for (const f of S.crosses[e]) m[f] = 1;
    if (!islandPass(P, S, m, a, { v: false })) continue;
    for (const e of S.inc[a]) {
      if (lo(m[e]) <= cnt[e]) continue;
      const need = P.num[S.isl[a]], ways = S.inc[a].filter((f) => hi(m[f]) > 0).length;
      const why = lo(m[e]) === 2 && hi(m[e]) === 2
        ? `${need} 섬은 갈 수 있는 곳이 ${ways}군데뿐이라 여기는 다리 두 개예요`
        : `${need} 섬은 갈 수 있는 곳이 ${ways}군데뿐이라 여기에 적어도 ${word(lo(m[e]))}는 있어야 해요`;
      return { e, v: cnt[e] + 1, island: a, why };
    }
  }
  // 2) 이웃 섬들까지 차근차근 따지면 확정되는 다리
  let m = Uint8Array.from(start());
  if (propagate(P, m, false)) {
    const e = firstNew(m);
    if (e >= 0) return { e, v: cnt[e] + 1, why: '주변 섬들의 숫자를 차근차근 따져 보면 여기는 다리가 있어야 해요' };
  }
  // 3) 모두 이어져야 한다는 규칙으로 확정되는 다리
  m = Uint8Array.from(start());
  if (propagate(P, m, true)) {
    const e = firstNew(m);
    if (e >= 0) return { e, v: cnt[e] + 1, why: '여기를 잇지 않으면 섬들이 따로 떨어진 무리가 돼요' };
    // 4) '이렇게 두면 모순'
    for (let e = 0; e < E; e++) {
      if (fixed(m[e])) continue;
      for (let v = 0; v <= 2; v++) {
        if (!(m[e] & (1 << v))) continue;
        const t = m.slice(); t[e] = only(v);
        if (!propagate(P, t) && v === lo(m[e]) && solution[e] > cnt[e])
          return { e, v: cnt[e] + 1, why: `여기에 다리가 ${v ? word(v) + '뿐이면' : '없으면'} 앞뒤가 안 맞아요` };
      }
    }
  }
  // 5) 그래도 없으면 정답
  for (let e = 0; e < E; e++) if (solution[e] > cnt[e]) return { e, v: cnt[e] + 1, why: '여기는 다리가 더 필요해요' };
  return null;
}

if (typeof module !== 'undefined') {
  module.exports = { LEVELS, structure, propagate, solve, isSolved, groups, generatePuzzle,
    seedRandom, levelPuzzle, encodePuzzle, decodePuzzle, hint, lo, hi };
}
