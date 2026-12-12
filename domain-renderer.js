/* 規則性・操作・逆算：図（SVG）と表（DOM の table）を、同じ場面データ（domain-model.js）から描く。
 * renderFigure(scene, { step, revealed }) … 操作型は step（手順の記録 steps[] の何手目まで）で描く。並べ方型は revealed（①に答えたか）で描く。
 * renderTable(scene, mask, { highlightCol }) … mask の v＝見せる、h＝かくす、t＝今の問いの空欄（ア）。
 * 正答の計算は図の座標を使わない（座標は描画だけ）。色だけに意味を持たせず、形・線種・文字も使う。 */
(function (root) {
  'use strict';
  const PM = root.PatternModel;
  const W = 640, H = 260;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const f1 = v => Math.round(v * 10) / 10;
  // 負の数は「−」（U+2212）で見せる。数でないものはそのまま
  const num = v => (typeof v === 'number' && v < 0 ? '−' + (-v) : String(v));
  // 文字（変数）を数式の形（イタリック）で見せる：SVG では tspan、表では <i>
  const svgVar = s => `<tspan class="var">${esc(s)}</tspan>`;
  const htmlVar = s => `<i class="var">${esc(s)}</i>`;
  // 表の見出し：「n」「入れる数 x」のように、最後の1文字が文字（変数）なら数式の形にする
  function headHtml(s) {
    const m = /^(.*?)(^|[\s　])([a-z])$/.exec(String(s));
    return m ? esc(m[1] + m[2]) + htmlVar(m[3]) : esc(s);
  }
  function svg(id, title, desc, body, h) {
    const hh = h || H;
    return `<svg class="fig" viewBox="0 0 ${W} ${hh}" role="img" aria-labelledby="${id}-t ${id}-d" preserveAspectRatio="xMidYMid meet"><title id="${id}-t">${esc(title)}</title><desc id="${id}-d">${esc(desc)}</desc>${body}</svg>`;
  }
  const text = (x, y, s, cls, anchor) => `<text x="${f1(x)}" y="${f1(y)}" class="${cls || 'lb'}" text-anchor="${anchor || 'middle'}">${esc(s)}</text>`;
  // html はエスケープ済みの中身（tspan を含めてよい）
  const textHtml = (x, y, html, cls, anchor) => `<text x="${f1(x)}" y="${f1(y)}" class="${cls || 'lb'}" text-anchor="${anchor || 'middle'}">${html}</text>`;
  // 寸法の矢印（両はしに縦の線、まん中に文字）
  function dim(x1, x2, y, label) {
    return `<line x1="${f1(x1)}" y1="${y}" x2="${f1(x2)}" y2="${y}" class="dim"/><line x1="${f1(x1)}" y1="${y - 6}" x2="${f1(x1)}" y2="${y + 6}" class="dim"/><line x1="${f1(x2)}" y1="${y - 6}" x2="${f1(x2)}" y2="${y + 6}" class="dim"/>` + text((x1 + x2) / 2, y - 6, label, 'lb small');
  }

  /* ---------- 並べ方型 ---------- */
  function figSpacing(sc, st, id) {
    const p = sc.params, n = p.n1, f = sc.formula.f;
    let body = '';
    if (p.variant === 'posts') {
      const x0 = 60, x1 = 580, y = 150, gap = (x1 - x0) / (n - 1);
      body += `<line x1="20" y1="${y + 30}" x2="620" y2="${y + 30}" class="ln"/>`;
      for (let i = 0; i < n; i++) {
        const x = x0 + gap * i;
        body += `<rect x="${f1(x - 5)}" y="${y - 40}" width="10" height="70" class="post"/>` + text(x, y + 52, (i + 1) + '本目', 'lb small');
      }
      for (let i = 0; i + 1 < n; i++) body += dim(x0 + gap * i, x0 + gap * (i + 1), y - 58, p.d + ' m');
      if (st.revealed) body += dim(x0, x1, y + 80, `全体 ${f(n)} m`);
      return svg(id, `くいを ${n} 本打った図`, `くいが ${n} 本、${p.d} m おきに並んでいる。` + (st.revealed ? `全体の長さは ${f(n)} m。` : ''), body, st.revealed ? 250 : 220);
    }
    const unit = (540) / (p.w * n + p.g * (n - 1)), x0 = 50, y = 110;
    let x = x0;
    for (let i = 0; i < n; i++) {
      const w = p.w * unit;
      body += `<rect x="${f1(x)}" y="${y}" width="${f1(w)}" height="46" rx="6" class="chair"/>` + text(x + w / 2, y + 29, (i + 1) + '脚目', 'lb small');
      if (i === 0) body += dim(x, x + w, y - 14, p.w + ' cm');
      x += w;
      if (i + 1 < n) { const g = p.g * unit; if (i === 0) body += dim(x, x + g, y + 74, p.g + ' cm'); x += g; }
    }
    if (st.revealed) body += dim(x0, x, y + 120, `全体 ${f(n)} cm`);
    return svg(id, `長いすを ${n} 脚並べた図`, `長いす（横 ${p.w} cm）が ${n} 脚、${p.g} cm ずつあけて並んでいる。`, body, st.revealed ? 250 : 210);
  }

  function figPolygon(sc, st, id) {
    const p = sc.params, k = p.k, n = p.n1, cx = 320, cy = 135, R = 110;
    const V = [];
    for (let i = 0; i < k; i++) { const a = -Math.PI / 2 + 2 * Math.PI * i / k + (k === 4 ? Math.PI / 4 : 0); V.push({ x: cx + R * Math.cos(a), y: cy + R * Math.sin(a) }); }
    let body = `<polygon points="${V.map(v => f1(v.x) + ',' + f1(v.y)).join(' ')}" class="ln"/>`;
    for (let i = 0; i < k; i++) {
      const A = V[i], B = V[(i + 1) % k];
      for (let j = 1; j < n - 1; j++) { const t = j / (n - 1); body += `<circle cx="${f1(A.x + (B.x - A.x) * t)}" cy="${f1(A.y + (B.y - A.y) * t)}" r="8" class="stone"/>`; }
    }
    V.forEach(v => { body += `<circle cx="${f1(v.x)}" cy="${f1(v.y)}" r="10" class="stone vertex"/>`; });
    body += `<g class="legend"><circle cx="500" cy="222" r="9" class="stone vertex"/>${text(515, 227, '頂点の碁石', 'lb small', 'start')}<circle cx="500" cy="246" r="8" class="stone"/>${text(515, 251, '辺の途中の碁石', 'lb small', 'start')}</g>`;
    if (st.revealed) body += text(110, 240, `合計 ${sc.formula.f(n)} 個`, 'lb');
    return svg(id, `${sc.polyName}の辺に碁石を並べた図`, `${sc.polyName}の各辺に ${n} 個ずつ、頂点の碁石は黒、辺の途中の碁石は白で表している。`, body, 260);
  }

  function figTriangle(sc, st, id) {
    const tri = sc.triangle, rows = st.revealed ? 5 : 4, cw = 64, ch = 40, top = 14;
    const markA = st.markA !== false; // 「イ」は①の問いのときだけ出す
    let body = '';
    for (let r = 0; r < rows; r++) {
      const row = tri[r], y = top + r * (ch + 8), x0 = W / 2 - (row.length * cw) / 2;
      body += text(30, y + 26, (r + 1) + '段目', 'lb small', 'start');
      row.forEach((v, j) => {
        const x = x0 + j * cw, isEnd = j === 0 || j === row.length - 1;
        const hide = !st.revealed && r >= 2 && !isEnd;
        const isA = markA && r === 3 && j === 2;
        body += `<rect x="${f1(x + 3)}" y="${y}" width="${cw - 6}" height="${ch}" rx="6" class="cell${isEnd ? ' end' : ''}${isA ? ' target' : ''}"/>`;
        body += text(x + cw / 2, y + 26, hide ? (isA ? 'イ' : '□') : (isA && !st.revealed ? 'イ' : String(v)), hide ? 'lb muted' : 'lb');
        if (isA && st.revealed) body += text(x + cw - 6, y + 12, 'イ', 'lb tiny', 'end');
      });
    }
    const hh = top + rows * (ch + 8) + 4;
    return svg(id, '数の三角形', `1段目から${rows}段目までの数の三角形。両はしの数は決まっていて、内側はすぐ上の2つの数の和。` + (st.revealed ? '' : '3段目と4段目の内側はかくしてある。'), body, hh);
  }

  function figGrouping(sc, st, id) {
    const p = sc.params, k = p.k, N = p.n1, v = sc.q1;
    let body = '';
    if (!st.revealed) {
      const per = 20, r = 5, gap = 13;
      for (let i = 0; i < N; i++) { const x = 30 + (i % per) * 29, y = 20 + Math.floor(i / per) * gap * 2.1; body += `<circle cx="${x}" cy="${f1(y)}" r="${r + 3}" class="marble"/>`; }
      const hh = 20 + Math.ceil(N / per) * gap * 2.1 + 10;
      return svg(id, `おはじき ${N} 個`, `おはじきが ${N} 個ある。`, body, Math.max(120, hh));
    }
    let x = 20;
    for (let b = 0; b < v.box; b++) {
      body += `<rect x="${x}" y="30" width="120" height="110" rx="8" class="box"/>` + text(x + 60, 24, '箱（' + k + '袋）', 'lb small');
      for (let j = 0; j < k; j++) body += `<rect x="${x + 8 + (j % 4) * 27}" y="${42 + Math.floor(j / 4) * 32}" width="22" height="26" rx="8" class="bag"/>`;
      x += 135;
    }
    for (let b = 0; b < v.bag; b++) { body += `<rect x="${x}" y="70" width="34" height="44" rx="12" class="bag"/>` + text(x + 17, 98, k, 'lb small'); x += 42; }
    if (v.bag) body += text(x - 21 - (v.bag - 1) * 21, 62, '袋（' + k + '個）', 'lb small');
    x += 10;
    for (let i = 0; i < v.loose; i++) { body += `<circle cx="${x + 10 + (i % 3) * 20}" cy="${92 + Math.floor(i / 3) * 20}" r="8" class="marble"/>`; }
    if (v.loose) body += text(x + 30, 62, 'ばら', 'lb small');
    body += text(W / 2, 175, `おはじき ${N} 個 → 箱 ${v.box}、袋 ${v.bag}、ばら ${v.loose} 個`, 'lb');
    return svg(id, `おはじき ${N} 個をまとめた図`, `箱 ${v.box} 箱、箱に入っていない袋 ${v.bag} 袋、ばら ${v.loose} 個。`, body, 190);
  }

  /* ---------- 操作型 ---------- */
  function figMachine(sc, st, id) {
    const p = sc.params, k = st.step || 0, s = sc.steps[k];
    let body = `<rect x="200" y="20" width="240" height="120" rx="16" class="machine"/>` + text(320, 48, '覚えている数', 'lb small') + text(320, 112, String(s.memo), 'lb big');
    body += `<rect x="470" y="50" width="130" height="60" rx="10" class="display"/>` + text(535, 40, '表示', 'lb small') + text(535, 92, s.shown === null ? '―' : String(s.shown), 'lb on-dark');
    body += `<circle cx="110" cy="80" r="34" class="button"/>` + text(110, 86, 'ボタン', 'lb small');
    if (k === 0) body += text(320, 185, `はじめ：${p.s} を覚えている（まだ表示はない）`, 'lb small');
    else {
      body += text(320, 172, `${k}回目　(1) ${PM.TEMPLATES['T1-command-machine'].calcText(p, s.before)}＝${s.added}`, 'lb small');
      body += text(320, 198, `(2) ${s.added} を ${p.m} でわった余り → ${s.memo}　(3) ${s.shown} を表示`, 'lb small');
    }
    return svg(id, '数を覚える機械', k === 0 ? `はじめは ${p.s} を覚えている。` : `ボタンを ${k} 回押したとき、${s.shown} を覚えて表示している。`, body, 215);
  }

  function figCards(sc, st, id) {
    const p = sc.params, k = st.step || 0, steps = sc.steps, n = p.cards.length;
    const bw = 120, gap = (W - 40 - (n + 2) * 0) / (n + 1);
    let body = '';
    const xs = []; for (let i = 0; i <= n + 1; i++) xs.push(20 + i * (W - 40) / (n + 1));
    body += `<rect x="${f1(xs[0] - 6)}" y="60" width="70" height="50" rx="10" class="io"/>` + text(xs[0] + 29, 50, '入れる数', 'lb small') + text(xs[0] + 29, 93, num(p.x1), 'lb');
    p.cards.forEach((cd, i) => {
      const x = xs[i + 1] - 15;
      body += `<rect x="${f1(x)}" y="55" width="${bw - 20}" height="60" rx="10" class="card${k === i + 1 ? ' current' : ''}"/>` + text(x + (bw - 20) / 2, 92, root.PatternQuestions ? root.PatternQuestions.CARD_TEXT(cd) : cd.kind, 'lb small');
      body += `<line x1="${f1(x - 26)}" y1="85" x2="${f1(x - 4)}" y2="85" class="arrow"/>`;
      body += text(x + (bw - 20) / 2, 150, k >= i + 1 ? num(steps[i + 1].value) : '？', k >= i + 1 ? 'lb' : 'lb muted');
    });
    body += textHtml(W / 2, 190, k === 0 ? `${svgVar('x')}＝${esc(num(p.x1))} を入れる前` : esc(k === n ? `出てくる数は ${num(steps[n].value)}` : `${k}枚目のカードまで計算した`), 'lb small');
    return svg(id, '計算カードの機械', `カードは左から ${p.cards.length} 枚。x＝${num(p.x1)} を入れて ${k} 枚目まで計算したところ。`, body, 205);
  }

  function figSquareCut(sc, st, id) {
    const p = sc.params, k = st.step || 0, s = sc.steps[k], Wd = sc.W0;
    const scale = Math.min(480 / Wd, 170 / p.a), x0 = (W - Wd * scale) / 2, y0 = 28;
    let body = `<rect x="${f1(x0)}" y="${y0}" width="${f1(Wd * scale)}" height="${f1(p.a * scale)}" class="paper"/>`;
    body += text(x0 + Wd * scale / 2, y0 - 8, `横 ${Wd} cm`, 'lb small') + text(x0 - 8, y0 + p.a * scale / 2 + 5, `縦 ${p.a} cm`, 'lb small', 'end');
    s.squares.forEach((q, i) => {
      const x = x0 + q.x * scale, y = y0 + q.y * scale, w = q.s * scale;
      body += `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(w)}" class="sq${i === k - 1 ? ' current' : ''}"/>`;
      if (w >= 22) body += text(x + w / 2, y + w / 2 + 5, String(i + 1), 'lb small');
    });
    const msg = k === 0 ? `はじめ：縦 ${p.a} cm・横 ${Wd} cm の長方形` : (s.last ? `${k}個目：残りが1辺 ${s.side} cm の正方形になって終わり` : `${k}個目：1辺 ${s.side} cm の正方形を切り取った（残り 縦${s.restH}×横${s.restW}）`);
    body += text(W / 2, y0 + p.a * scale + 30, msg, 'lb small');
    return svg(id, '長方形から正方形を切り取る図', msg + '。切り取った正方形には番号を書いている。', body, y0 + p.a * scale + 44);
  }

  const FIG = {
    'T3-spacing': figSpacing, 'T4-polygon-stones': figPolygon, 'T5-number-triangle': figTriangle, 'T6-grouping': figGrouping,
    'T1-command-machine': figMachine, 'T2-calc-cards': figCards, 'T7-square-cut': figSquareCut
  };
  function renderFigure(sc, st, id) { return FIG[sc.templateId](sc, st || {}, id || 'fig'); }

  function renderTable(sc, mask, opts) {
    const o = opts || {}, t = sc.table;
    const headCells = sc.cols.map((c, j) => `<th scope="col"${o.highlightCol === j ? ' class="hl"' : ''}>${esc(num(c))}</th>`).join('');
    const body = t.rows.map((row, r) => `<tr><th scope="row">${esc(row.label)}</th>` + row.cells.map((v, c) => {
      const m = mask && mask[r] ? mask[r][c] : 'v';
      const hl = o.highlightCol === c ? ' hl' : '';
      if (m === 't') return `<td class="target${hl}"><span class="target-box">ア</span></td>`;
      if (m === 'h') return `<td class="hidden${hl}" aria-label="まだ分からない"></td>`;
      return `<td class="${hl.trim()}">${esc(num(v))}</td>`;
    }).join('') + '</tr>').join('');
    return `<table class="data-table"><thead><tr><th scope="col">${headHtml(t.head)}</th>${headCells}</tr></thead><tbody>${body}</tbody></table>`;
  }

  root.PatternRenderer = { renderFigure, renderTable };
})(typeof window !== 'undefined' ? window : globalThis);
