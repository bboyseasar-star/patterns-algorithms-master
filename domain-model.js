/* 規則性・操作・逆算：場面の数学モデル（7種類）。
 * 各場面は params（seed から決めた整数だけ）→ build(params) で、表・手順の記録（steps）・式（formula）・素直なシミュレーション（simulate）を作る。
 * 問題文・図・正答・ヒント・解説は、すべてこのモデルから作る（questions.js・domain-renderer.js）。
 * 乱数は seed 付きの mulberry32（Math.random・eval・Function は使わない）。 */
(function (root) {
  'use strict';
  const RNG_VERSION = 'mulberry32-v1';

  /* ---------- 乱数・ハッシュ ---------- */
  // UTF-8 のバイト列（TextEncoder が無い環境でも同じ結果）
  function utf8(str) {
    const out = [];
    for (const ch of String(str)) {
      let c = ch.codePointAt(0);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
      else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return out;
  }
  // FNV-1a 32bit。各要素を UTF-8 文字列にし、長さ接頭辞付き（{byteLength}:{value}）で連結する（共通仕様 §7）
  function fnvParts(parts) {
    let h = 2166136261;
    for (const p of parts) {
      const s = typeof p === 'number' ? String(p >>> 0) : String(p);
      const bytes = utf8(utf8(s).length + ':' + s);
      for (const b of bytes) h = Math.imul(h ^ b, 16777619);
    }
    return h >>> 0;
  }
  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  const int = (r, lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  const pick = (r, a) => a[Math.floor(r() * a.length)];
  function canonical(v) {
    if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
    if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}';
    return JSON.stringify(v);
  }
  function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) { const t = a % b; a = b; b = t; } return a; }
  const mod = (x, m) => ((x % m) + m) % m;

  /* ---------- 1次式 f(n) = A n + B の LaTeX ---------- */
  function linLatex(A, B, v) {
    const head = A === 1 ? v : A === -1 ? '-' + v : A + v;
    if (B === 0) return head;
    return head + (B > 0 ? '+' + B : String(B));
  }
  // 係数の配列 [c0, c1, c2]（c_k は x^k の係数）→ LaTeX（次数の高い順）
  function polyLatex(coef, v) {
    let s = '';
    for (let k = coef.length - 1; k >= 0; k--) {
      const c = coef[k];
      if (!c) continue;
      const abs = Math.abs(c);
      const body = k === 0 ? String(abs) : (abs === 1 ? '' : String(abs)) + v + (k >= 2 ? '^{' + k + '}' : '');
      s += (c < 0 ? '-' : (s ? '+' : '')) + body;
    }
    return s || '0';
  }
  const polyEval = (coef, x) => coef.reduce((s, c, k) => s + c * Math.pow(x, k), 0);
  function polyMul(p, q) {
    const out = new Array(p.length + q.length - 1).fill(0);
    p.forEach((a, i) => q.forEach((b, j) => { out[i + j] += a * b; }));
    return out;
  }
  const polyAdd = (p, q) => { const n = Math.max(p.length, q.length), o = []; for (let i = 0; i < n; i++) o.push((p[i] || 0) + (q[i] || 0)); return o; };

  /* =====================================================================
   * 並べ方型（layout）
   * ===================================================================== */

  // 1次式で表せる並べ方（T3・T4・T5）に共通の、④⑤用の値
  function linearExtras(r, f, nMin, colMax) {
    const N = int(r, 30, 90);
    let K = int(r, 15, 60);
    if (K === N) K = N > 40 ? N - 7 : N + 7;
    return { N, K, V: f(K), colMax, nMin };
  }

  const T3 = {
    id: 'T3-spacing', type: 'layout',
    gen(r) {
      const variant = pick(r, ['posts', 'chairs']);
      const p = { variant };
      if (variant === 'posts') { p.d = pick(r, [2, 3, 4, 5, 6, 8]); }
      else { p.w = pick(r, [40, 45, 50, 60]); p.g = pick(r, [10, 15, 20, 25, 30]); }
      p.n1 = int(r, 4, 5); p.t2 = variant === 'posts' ? int(r, 7, 8) : int(r, 6, 7);
      const f = T3.formula(p);
      Object.assign(p, linearExtras(r, f.f, variant === 'posts' ? 2 : 1, variant === 'posts' ? 8 : 7));
      return p;
    },
    formula(p) {
      const A = p.variant === 'posts' ? p.d : p.w + p.g, B = p.variant === 'posts' ? -p.d : -p.g;
      return { A, B, f: n => A * n + B };
    },
    // 素直なシミュレーション：左から順に1つずつ置いて、端から端までの長さを測る
    simulate(p, n) {
      let x = 0, first = null, last = 0;
      for (let i = 0; i < n; i++) {
        if (i > 0) x += p.variant === 'posts' ? p.d : p.g;
        if (first === null) first = x;
        if (p.variant === 'posts') last = x;
        else { x += p.w; last = x; }
      }
      return last - first;
    },
    build(p) {
      const fm = T3.formula(p), cols = p.variant === 'posts' ? [2, 3, 4, 5, 6, 7, 8] : [1, 2, 3, 4, 5, 6, 7];
      return {
        cols,
        table: {
          head: p.variant === 'posts' ? 'くいの本数（本）' : '長いすの数（脚）',
          rows: [{ label: p.variant === 'posts' ? '1本目から最後のくいまでの長さ（m）' : '左はしから右はしまでの長さ（cm）', cells: cols.map(fm.f) }]
        },
        formula: fm
      };
    }
  };

  const POLY_NAMES = { 3: '正三角形', 4: '正方形', 5: '正五角形', 6: '正六角形', 7: '正七角形', 8: '正八角形' };
  const T4 = {
    id: 'T4-polygon-stones', type: 'layout',
    gen(r) {
      const p = { k: pick(r, [3, 4, 5, 6, 7, 8]), n1: int(r, 4, 5), t2: int(r, 7, 8) };
      Object.assign(p, linearExtras(r, T4.formula(p).f, 2, 8));
      return p;
    },
    formula(p) { return { A: p.k, B: -p.k, f: n => p.k * n - p.k }; },
    // 素直なシミュレーション：辺ごとに碁石の位置（辺の番号と、辺の上の何番目か）を作り、頂点の重なりをまとめて数える
    simulate(p, n) {
      const seen = new Set();
      for (let side = 0; side < p.k; side++) {
        for (let j = 0; j < n; j++) {
          // 辺 side の j 番目。j=0 は頂点 side、j=n-1 は頂点 side+1
          if (j === 0) seen.add('v' + side);
          else if (j === n - 1) seen.add('v' + ((side + 1) % p.k));
          else seen.add('e' + side + ':' + j);
        }
      }
      return seen.size;
    },
    build(p) {
      const fm = T4.formula(p), cols = [2, 3, 4, 5, 6, 7, 8];
      return { cols, table: { head: '1辺の碁石の数（個）', rows: [{ label: '碁石の合計（個）', cells: cols.map(fm.f) }] }, formula: fm, polyName: POLY_NAMES[p.k] };
    }
  };

  const T5 = {
    id: 'T5-number-triangle', type: 'layout',
    gen(r) {
      const a = int(r, 2, 6);
      let b = int(r, 1, 9);
      if (b === a) b = a === 9 ? 1 : a + 1;
      const p = { a, b, t2: int(r, 6, 7) };
      Object.assign(p, linearExtras(r, T5.formula(p).f, 1, 7));
      return p;
    },
    formula(p) { return { A: p.a, B: p.b - p.a, f: n => p.a * n + p.b - p.a }; },
    // 数の三角形の r 段目（1段目は [a, b]。r 段目は r+1 個）
    rows(p, upto) {
      const out = [[p.a, p.b]];
      for (let r = 2; r <= upto; r++) {
        const prev = out[out.length - 1], row = [p.a];
        for (let j = 0; j + 1 < prev.length; j++) row.push(prev[j] + prev[j + 1]);
        row.push(p.b);
        out.push(row);
      }
      return out;
    },
    simulate(p, n) { return T5.rows(p, n)[n - 1][1]; },
    build(p) {
      const fm = T5.formula(p), cols = [1, 2, 3, 4, 5, 6, 7];
      const tri = T5.rows(p, 5);
      return { cols, table: { head: '段', headSuffix: '段目', rows: [{ label: '左から2番目の数', cells: cols.map(fm.f) }] }, formula: fm, triangle: tri, q1: tri[3][2] };
    }
  };

  const T6 = {
    id: 'T6-grouping', type: 'layout',
    gen(r) {
      const k = pick(r, [3, 4, 5, 6, 7]), K2 = k * k;
      const mk = (pLo, pHi) => ({ p: int(r, pLo, pHi), q: int(r, 1, k - 1), r: int(r, 0, k - 1) });
      const toN = t => t.p * K2 + t.q * k + t.r;
      // ① の数（箱が1〜2できる数）。表は、くり上がり（箱が1つできる）前後の連続した5つの数 k²−2〜k²+2
      const n1 = toN(mk(1, 2));
      const cols = [K2 - 2, K2 - 1, K2, K2 + 1, K2 + 2];
      if (cols.indexOf(n1) >= 0) return null;
      // ② の空欄：左の2列（k²−2・k²−1）の同じ行と同じ値になる欄は選ばない（となりから答えを写せないように）
      const f6 = T6.formula({ k }).f, KEYS = ['box', 'bag', 'loose'], cand = [];
      for (let c = 2; c <= 4; c++) for (let rr = 0; rr < 3; rr++) {
        const a = f6(cols[c])[KEYS[rr]];
        if (a !== f6(cols[0])[KEYS[rr]] && a !== f6(cols[1])[KEYS[rr]]) cand.push([c, rr]);
      }
      if (!cand.length) return null;
      const [tCol, tRow] = pick(r, cand);
      // ④：③の式を使って、箱・袋・ばらの数から、はじめの個数（数え上げでは届かない数）を求める
      const big = mk(Math.max(5, Math.ceil(150 / K2)), Math.max(8, Math.ceil(400 / K2)));
      const N4 = toN(big), ask4 = 'total';
      // ⑤：1袋の個数を変えた場合（2以上9以下で全探索して1つ）
      let k5 = int(r, 3, 9);
      if (k5 === k) k5 = k === 9 ? 4 : k + 1;
      const t5 = { p: int(r, 1, 3), q: int(r, 1, k5 - 1), r: int(r, 0, k5 - 1) };
      const M = t5.p * k5 * k5 + t5.q * k5 + t5.r;
      const out = { k, n1, cols, tCol, tRow, N4, ask4, k5, p5: t5.p, q5: t5.q, r5: t5.r, M };
      if (T6.reverseK(out).length !== 1) return null;
      return out;
    },
    // 位取り：N = 箱×k² + 袋×k + ばら（袋 < k、ばら < k）
    formula(p) { return { f: (N, k) => { const kk = k || p.k; return { box: Math.floor(N / (kk * kk)), bag: Math.floor((N % (kk * kk)) / kk), loose: N % kk }; } }; },
    // 素直なシミュレーション：1個ずつ入れていく
    simulate(p, N, k) {
      const kk = k || p.k;
      let loose = 0, bag = 0, box = 0;
      for (let i = 0; i < N; i++) {
        loose++;
        if (loose === kk) { loose = 0; bag++; }
        if (bag === kk) { bag = 0; box++; }
      }
      return { box, bag, loose };
    },
    // ⑤ の全探索（1袋 2〜9個）
    reverseK(p) {
      const out = [];
      for (let kk = 2; kk <= 9; kk++) {
        if (p.q5 >= kk || p.r5 >= kk) continue;
        if (p.p5 * kk * kk + p.q5 * kk + p.r5 === p.M) out.push(kk);
      }
      return out;
    },
    build(p) {
      const fm = T6.formula(p);
      const vals = p.cols.map(N => fm.f(N));
      return {
        cols: p.cols,
        table: {
          head: 'おはじきの数（個）',
          rows: [
            { label: '箱の数（箱）', key: 'box', cells: vals.map(v => v.box) },
            { label: '箱に入っていない袋の数（袋）', key: 'bag', cells: vals.map(v => v.bag) },
            { label: 'ばらの数（個）', key: 'loose', cells: vals.map(v => v.loose) }
          ]
        },
        formula: fm, q1: fm.f(p.n1), q4: fm.f(p.N4)
      };
    }
  };

  /* =====================================================================
   * 操作型（operation）。steps[] が手順の記録（再生バー・図・表が同じ記録から描く）
   * ===================================================================== */

  // 数を覚える機械。op: 'lin'（p 倍して a をたす）| 'sq'（2乗して a をたす）。そのあと m でわった余りを覚えて表示する。
  // 'lin' は 1回目からくり返す。'sq' は、くり返しが始まる前の部分（過渡）がある場面だけを使う（できあがる場面の約2〜3割）。
  const T1_SQ_CANDIDATES = (() => {
    const out = [];
    for (let m = 5; m <= 12; m++) for (let a = 0; a < m; a++) for (let s = 2; s <= 15; s++) {
      const c = cycleOf(x => mod(x * x + a, m), s);
      if (c && c.c0 > 1 && c.L >= 3 && c.L <= 6 && c.c0 + 2 * c.L - 1 <= 9) out.push([m, a, s]);
    }
    return out;
  })();
  function cycleOf(step, s) {
    const seen = new Map();
    let x = step(s);
    for (let t = 1; t <= 400; t++) {
      if (seen.has(x)) { const c0 = seen.get(x); return { c0, L: t - c0 }; }
      seen.set(x, t);
      x = step(x);
    }
    return null;
  }
  const T1 = {
    id: 'T1-command-machine', type: 'operation',
    gen(r) {
      const op = r() < 0.135 ? 'sq' : 'lin';  // 再抽選のあとで、できあがる場面の約2〜3割が 'sq' になる
      let m, p, a, s;
      if (op === 'sq') { [m, a, s] = pick(r, T1_SQ_CANDIDATES); p = 1; }
      else { m = int(r, 5, 9); p = pick(r, [1, 1, 2, 3]); a = int(r, 1, m - 1); s = int(r, 2, 15); if (p >= m) return null; }
      const base = { op, m, p, a, s };
      const step = T1.stepFn(base);
      const xs = [s];
      for (let t = 1; t <= 200; t++) xs.push(step(xs[t - 1]));
      const cyc = T1.cycle(base);
      if (!cyc || cyc.L < 3 || cyc.L > 6) return null;
      if (op === 'sq' && cyc.c0 < 2) return null;
      // ③：周期の中の数 X（1〜9回目に2回以上出てくる）
      const cands = [];
      for (let t0 = Math.max(1, cyc.c0); t0 < cyc.c0 + cyc.L; t0++) if (t0 + cyc.L <= 9) cands.push(t0);
      if (!cands.length) return null;
      const t0 = pick(r, cands), X = xs[t0];
      for (let t = 1; t < t0; t++) if (xs[t] === X) return null;
      const t2 = int(r, 6, 9), N = int(r, 30, 120);
      // ⑤：はじめの数 1〜S、R 回押して Y。答えは 2〜3 個（合わなければ、この場面のまま数回引き直す）
      for (let tr = 0; tr < 12; tr++) {
        const R = int(r, op === 'sq' ? 1 : 2, op === 'sq' ? 2 : 3), S = int(r, op === 'sq' ? m + 1 : 2 * m, op === 'sq' ? 2 * m : 3 * m), s5 = int(r, 1, S);
        let y = s5; for (let i = 0; i < R; i++) y = step(y);
        const out = Object.assign({}, base, { t2, t0, X, N, R, S, Y: y });
        const all = T1.reverseAll(out);
        if (all.length >= 2 && all.length <= 3) return out;
      }
      return null;
    },
    raw(p, x) { return p.op === 'sq' ? x * x + p.a : p.p * x + p.a; },
    // (1) の文（場面の説明）と、(1) の計算の書き方（解説・図）
    opText(p) { return p.op === 'sq' ? (p.a ? `覚えている数を2乗して、${p.a} をたす` : '覚えている数を2乗する') : p.p === 1 ? `覚えている数に ${p.a} をたす` : `覚えている数を ${p.p} 倍して、${p.a} をたす`; },
    calcText(p, x) { return p.op === 'sq' ? `${x}×${x}` + (p.a ? '＋' + p.a : '') : (p.p === 1 ? '' : p.p + '×') + x + '＋' + p.a; },
    stepFn(p) { return x => mod(T1.raw(p, x), p.m); },
    // 周期：c0 回目から L 個の並びをくり返す（c0 ≥ 1。0回目＝はじめの数は表示しない）
    cycle(p) { return cycleOf(T1.stepFn(p), p.s); },
    // 高速計算（周期を使う）
    fast(p, N) {
      const cyc = T1.cycle(p), step = T1.stepFn(p);
      let x = p.s;
      if (N < cyc.c0) { for (let i = 0; i < N; i++) x = step(x); return x; }
      for (let i = 0; i < cyc.c0; i++) x = step(x); // c0 回目の表示
      const k = (N - cyc.c0) % cyc.L;
      for (let i = 0; i < k; i++) x = step(x);
      return x;
    },
    simulate(p, N, start) { const step = T1.stepFn(p); let x = start === undefined ? p.s : start; for (let i = 0; i < N; i++) x = step(x); return x; },
    reverseAll(p) { const out = []; for (let s = 1; s <= p.S; s++) if (T1.simulate(p, p.R, s) === p.Y) out.push(s); return out; },
    build(p) {
      const cols = [1, 2, 3, 4, 5, 6, 7, 8, 9];
      const step = T1.stepFn(p), steps = [{ t: 0, memo: p.s, shown: null }];
      let x = p.s;
      for (let t = 1; t <= 9; t++) {
        const added = T1.raw(p, x), next = mod(added, p.m);
        steps.push({ t, before: x, added, memo: next, shown: next });
        x = next;
      }
      const cyc = T1.cycle(p);
      const cycleVals = []; { let y = T1.simulate(p, cyc.c0); for (let i = 0; i < cyc.L; i++) { cycleVals.push(y); y = step(y); } }
      return { cols, steps, table: { head: 'ボタンを押した回数（回）', rows: [{ label: '表示される数', cells: cols.map(t => steps[t].shown) }] }, cycle: cyc, cycleVals };
    }
  };

  // 計算カード。kind: add（たす）・sub（ひく）・mul（倍）・sq（2乗）
  const CARD_SETS = [
    ['add', 'sq', 'sub'],  // (x+a)^2-b
    ['sub', 'sq', 'add'],  // (x-a)^2+b
    ['sq', 'add', 'mul'],  // c(x^2+a)
    ['sq', 'sub', 'mul'],  // c(x^2-a)
    ['mul', 'sq', 'sub']   // (cx)^2-b
  ];
  const T2 = {
    id: 'T2-calc-cards', type: 'operation',
    gen(r) {
      const set = int(r, 0, CARD_SETS.length - 1), kinds = CARD_SETS[set];
      const a = int(r, 1, 6), b = int(r, 2, 20), c = set === 4 ? int(r, 2, 3) : int(r, 2, 4);
      // 2乗の前の たす・ひく は a、2乗の後の たす・ひく は b、倍は c
      const sqAt = kinds.indexOf('sq');
      const cards = kinds.map((kd, i) => ({ kind: kd, v: kd === 'mul' ? c : kd === 'sq' ? 2 : (i < sqAt ? a : (kinds[sqAt + 1] === 'mul' || kinds[0] === 'sq' ? a : b)) }));
      // ④：2乗する前の数がきりのよい数（100以下）になる x を選ぶ（③の式をかっこの形で見ると計算が楽になる）
      let N;
      if (kinds[0] === 'add') N = pick(r, [40, 50, 60, 70, 80, 90, 100]) - a;
      else if (kinds[0] === 'sub') N = pick(r, [30, 40, 50, 60, 70, 80, 90, 100]) + a;
      else if (kinds[0] === 'mul') N = c === 2 ? pick(r, [30, 40, 50]) : 30;
      else N = pick(r, [30, 40, 50, 60, 70, 80, 90, 100]);
      const p = { set, cards, x1: int(r, 2, 3), N };
      const cols = [-2, -1, 0, 1, 2, 3, 4];
      // ② の空欄：①の答えと同じ値になる列は選ばない
      const tCand = cols.map((v, i) => i).filter(i => cols[i] !== p.x1 && cols[i] !== 0 && T2.simulate(p, cols[i]) !== T2.simulate(p, p.x1));
      if (!tCand.length) return null;
      p.tCol = pick(r, tCand);
      // ⑤：正の x0 から出てくる数 Y。x は整数（全探索で2つ）
      p.x5 = int(r, 3, 9);
      p.Y = T2.simulate(p, p.x5);
      const all = T2.reverseAll(p);
      if (all.length < 2 || all.length > 3) return null;
      return p;
    },
    apply(card, x) { return card.kind === 'add' ? x + card.v : card.kind === 'sub' ? x - card.v : card.kind === 'mul' ? x * card.v : x * x; },
    simulate(p, x, cards) { return (cards || p.cards).reduce((y, cd) => T2.apply(cd, y), x); },
    // 式（多項式の係数）
    poly(p) {
      let q = [0, 1];
      for (const cd of p.cards) {
        if (cd.kind === 'add') q = polyAdd(q, [cd.v]);
        else if (cd.kind === 'sub') q = polyAdd(q, [-cd.v]);
        else if (cd.kind === 'mul') q = q.map(v => v * cd.v);
        else q = polyMul(q, q);
      }
      while (q.length > 1 && q[q.length - 1] === 0) q.pop();
      return q;
    },
    reverseAll(p) { const out = []; for (let x = -1000; x <= 1000; x++) if (T2.simulate(p, x) === p.Y) out.push(x); return out; },
    build(p) {
      const cols = [-2, -1, 0, 1, 2, 3, 4];
      const steps = [{ k: 0, value: p.x1 }];
      let y = p.x1;
      p.cards.forEach((cd, i) => { y = T2.apply(cd, y); steps.push({ k: i + 1, value: y }); });
      const poly = T2.poly(p);
      return { cols, steps, poly, table: { head: '入れる数 x', rows: [{ label: '出てくる数', cells: cols.map(x => T2.simulate(p, x)) }] } };
    }
  };

  const T7 = {
    id: 'T7-square-cut', type: 'operation',
    gen(r) {
      const a = int(r, 4, 12), b = int(r, 1, a - 1);
      const c = T7.count(a, b);
      if (c < 2 || c > 7) return null;
      const p = { a, b, c, n0: 2, tCol: int(r, 3, 4), N: int(r, 30, 90) };
      p.K = int(r, 25, 60);
      if (p.K - c === p.N) p.K += 3;
      if (T7.reverseAll(p).length !== 1) return null;
      return p;
    },
    // 縦 h・横 w の長方形から、できるだけ大きい正方形を切り取ることをくり返す。最後に残った正方形も1個と数える
    cuts(h, w) {
      const out = [];
      let H = h, W = w, guard = 0;
      while (H > 0 && W > 0 && guard++ < 10000) {
        const s = Math.min(H, W);
        if (H === W) { out.push({ side: s, restH: 0, restW: 0, last: true }); break; }
        if (W > H) W -= s; else H -= s;
        out.push({ side: s, restH: H, restW: W, last: false });
      }
      return out;
    },
    count(h, w) { return T7.cuts(h, w).length; },
    width(p, n) { return p.a * n + p.b; },
    formula(p) { return { A: 1, B: p.c, f: n => n + p.c }; },
    simulate(p, n) { return T7.count(p.a, T7.width(p, n)); },
    reverseAll(p) { const out = []; for (let n = 1; n <= 300; n++) if (T7.simulate(p, n) === p.K) out.push(T7.width(p, n)); return out; },
    build(p) {
      const cols = [1, 2, 3, 4, 5];
      const W0 = T7.width(p, p.n0), cut = T7.cuts(p.a, W0);
      // 図のための位置（左上から。横長の長方形を縦 a・横 W0 として、切り取った正方形の x, y）
      let x0 = 0, y0 = 0, H = p.a, W = W0;
      const steps = [{ k: 0, h: p.a, w: W0, squares: [] }];
      const squares = [];
      for (const ct of cut) {
        const s = ct.side;
        squares.push({ x: x0, y: y0, s });
        if (!ct.last) { if (W > H) { x0 += s; W -= s; } else { y0 += s; H -= s; } }
        else { W = 0; H = 0; }
        steps.push({ k: squares.length, side: s, restH: ct.last ? 0 : H, restW: ct.last ? 0 : W, last: ct.last, squares: squares.slice() });
      }
      return {
        cols, W0, steps, formula: T7.formula(p),
        table: { head: 'n', rows: [{ label: '横の長さ（cm）', fixed: true, cells: cols.map(n => T7.width(p, n)) }, { label: '正方形の個数（個）', cells: cols.map(n => T7.simulate(p, n)) }] }
      };
    }
  };

  const TEMPLATES = { 'T3-spacing': T3, 'T4-polygon-stones': T4, 'T5-number-triangle': T5, 'T6-grouping': T6, 'T1-command-machine': T1, 'T2-calc-cards': T2, 'T7-square-cut': T7 };
  const LAYOUT_IDS = ['T3-spacing', 'T4-polygon-stones', 'T5-number-triangle', 'T6-grouping'];
  const OPERATION_IDS = ['T1-command-machine', 'T2-calc-cards', 'T7-square-cut'];

  root.PatternModel = {
    RNG_VERSION, TEMPLATES, LAYOUT_IDS, OPERATION_IDS,
    fnvParts, mulberry32, int, pick, canonical, gcd, mod, linLatex, polyLatex, polyEval
  };
})(typeof window !== 'undefined' ? window : globalThis);
