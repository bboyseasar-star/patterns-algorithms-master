/* 規則性・操作・逆算：問題文・正答・ヒント・解説・表の見せ方を、domain-model.js の同じ場面データ（generatedParams）から作る。
 * 1セット＝場面1（並べ方型）5問＋場面2（操作型）5問＝10問。後の問いには、前の問いの正しい値を問題文に書いて渡す。
 * 乱数は seed 付きの mulberry32（Math.random・eval・Function は使わない）。採点は NyushiCore（共通部品）を包む gradeAnswer。 */
(function (root) {
  'use strict';
  const PM = root.PatternModel;
  const COURSE_ID = 'patterns-algorithms';
  const SCHEMA_VERSION = 2;
  const RNG_VERSION = PM.RNG_VERSION;
  const MAX_RETRY = 50;
  const T = PM.TEMPLATES;
  const tex = s => '\\(' + s + '\\)';
  const U = u => (u ? `（${u}）` : '');                       // 単位が無いときはかっこを付けない
  const sgn = v => (v < 0 ? '−' + (-v) : String(v));         // 解説の負の数は「−」で書く
  const NO = ['①', '②', '③', '④', '⑤'];
  const CHECKPOINT = ['具体例', '表', '式', '大きな数', '逆算'];
  const SUBSKILL = {
    'T3-spacing': ['pattern.table_sequence', 'pattern.table_sequence', 'pattern.generalize', 'pattern.generalize', 'pattern.reverse'],
    'T4-polygon-stones': ['pattern.recursive_layout', 'pattern.recursive_layout', 'pattern.generalize', 'pattern.generalize', 'pattern.reverse'],
    'T5-number-triangle': ['pattern.recursive_layout', 'pattern.recursive_layout', 'pattern.generalize', 'pattern.generalize', 'pattern.reverse'],
    'T6-grouping': ['pattern.base_grouping', 'pattern.table_sequence', 'pattern.base_grouping', 'pattern.base_grouping', 'pattern.reverse'],
    'T1-command-machine': ['pattern.command', 'pattern.algorithm_order', 'pattern.remainder_cycle', 'pattern.remainder_cycle', 'pattern.reverse'],
    'T2-calc-cards': ['pattern.algorithm_order', 'pattern.algorithm_order', 'pattern.generalize', 'pattern.generalize', 'pattern.reverse'],
    'T7-square-cut': ['pattern.euclidean_gcd', 'pattern.table_sequence', 'pattern.generalize', 'pattern.generalize', 'pattern.reverse']
  };
  const COVERAGE_GROUP_MAP = {
    'pattern.execute': ['pattern.command', 'pattern.algorithm_order', 'pattern.euclidean_gcd'],
    'pattern.represent': ['pattern.table_sequence', 'pattern.recursive_layout', 'pattern.base_grouping'],
    'pattern.generalize': ['pattern.remainder_cycle', 'pattern.generalize'],
    'pattern.reverse': ['pattern.reverse']
  };
  function coverageOf(tag) { for (const g in COVERAGE_GROUP_MAP) if (COVERAGE_GROUP_MAP[g].indexOf(tag) >= 0) return g; return null; }
  const CODE_MSG = {
    ORDER: 'PATTERN-ORDER', STATE: 'PATTERN-STATE', INDEX: 'PATTERN-INDEX', CYCLE: 'PATTERN-CYCLE', GENERAL: 'PATTERN-GENERAL', REVERSE: 'PATTERN-REVERSE'
  };

  /* ---------- 表の見せ方（v＝見せる、h＝かくす、t＝今の問いの空欄「ア」） ---------- */
  function mask(rows, cols, showFn, target) {
    const out = [];
    for (let r = 0; r < rows; r++) {
      const row = [];
      for (let c = 0; c < cols; c++) row.push(target && target[0] === r && target[1] === c ? 't' : (showFn(r, c) ? 'v' : 'h'));
      out.push(row);
    }
    return out;
  }
  const all = () => true;
  const colsIn = list => (r, c) => list.indexOf(c) >= 0;
  const upTo = n => (r, c) => c <= n;
  const range = (a, b) => { const o = []; for (let i = a; i <= b; i++) o.push(i); return o; };

  // 1問のデータを組み立てる（共通の項目）
  function Qn(o) {
    return Object.assign({ units: [], label: '', unitAfter: '', diag: [], replayBefore: null, replayAfter: null }, o);
  }

  /* =====================================================================
   * 並べ方型（T3・T4・T5 は 1次式 f(n)=An+B。表から式、式から大きな数・逆算）
   * ===================================================================== */
  function linearQuestions(sc, cfg) {
    const p = sc.params, fm = sc.formula, f = fm.f, cols = sc.cols, R = sc.table.rows.length, C = cols.length;
    const exprLatex = PM.linLatex(fm.A, fm.B, 'n');
    const idx = n => cols.indexOf(n);
    const atN = cfg.atN || (n => `${cfg.nName}が ${n} のとき`);
    const perStep = cfg.perStep || `${cfg.nName}が1ふえるごとに`;
    const qs = [];
    // ①
    qs.push(Qn(Object.assign({
      kind: 'int', answer: cfg.q1Answer, units: cfg.units1, unitAfter: cfg.unit1,
      maskBefore: mask(R, C, colsIn(cfg.q1ShowBefore)), maskAfter: mask(R, C, colsIn(cfg.q1ShowAfter))
    }, cfg.q1)));
    // ②
    const ti = idx(p.t2);
    qs.push(Qn({
      kind: 'int', answer: f(p.t2), units: cfg.unitsV, unitAfter: cfg.unitV,
      prompt: `表の${tex('\\boxed{\\text{ア}}')}にあてはまる数を求めなさい。`,
      hints: [cfg.q2h1, `となりあう2つの列で、値がいくつずつ変わっているかを調べよう。${atN(p.t2 - 1)}の値から考えよう。`],
      solution: `${perStep}、値は ${fm.A} ずつふえます。${atN(p.t2 - 1)}は ${f(p.t2 - 1)} なので、ア＝${f(p.t2 - 1)}＋${fm.A}＝<b>${f(p.t2)}</b>${U(cfg.unitV)}。`,
      point: '表では、となりどうしの差（ふえ方）を見つけよう。',
      diag: [{ value: f(p.t2) + fm.A, code: 'INDEX', message: '1つ右の列の値になっていないかな。アの列の番号を確かめよう。' }, { value: f(p.t2) - fm.A, code: 'INDEX', message: '1つ左の列の値になっていないかな。アの列の番号を確かめよう。' }],
      maskBefore: mask(R, C, upTo(ti - 1), [0, ti]), maskAfter: mask(R, C, upTo(ti))
    }));
    // ③
    qs.push(Qn({
      kind: 'expr', answer: exprLatex, vars: ['n'], label: cfg.exprLabel, unitAfter: cfg.exprUnit,
      prompt: `${cfg.nWhen}、${cfg.valueName}を、${tex('n')} を使った式で表しなさい。`,
      hints: [`${tex('n=' + cols[0])}、${tex('n=' + cols[1])} を式に入れたとき、表の値と同じになるか確かめながら考えよう。`, cfg.q3h2],
      solution: cfg.q3sol + `<br>確かめ：${tex('n=' + cols[0])} のとき ${f(cols[0])}、${tex('n=' + cols[1])} のとき ${f(cols[1])} で、表と合います。答え ${tex(exprLatex)}`,
      point: '式ができたら、表の値を入れて確かめよう。',
      diag: cfg.q3diag || [],
      maskBefore: mask(R, C, all), maskAfter: mask(R, C, all)
    }));
    // ④
    qs.push(Qn({
      kind: 'int', answer: f(p.N), units: cfg.unitsV, unitAfter: cfg.unitV,
      prompt: `${cfg.nWhenNum(p.N)}、${cfg.valueName}を求めなさい。<br><small>（③より、${cfg.valueName}は ${tex(exprLatex)} と表せます）</small>`,
      hints: ['表を ' + p.N + ' までのばすのはたいへん。③の式を使おう。', `③の式の ${tex('n')} に ${p.N} を代入しよう。`],
      solution: `③の式 ${tex(exprLatex)} に ${tex('n=' + p.N)} を代入して、${fm.A}×${p.N}${fm.B >= 0 ? '＋' + fm.B : '−' + (-fm.B)}＝<b>${f(p.N)}</b>${U(cfg.unitV)}。`,
      point: '大きな数は、数え上げずに式に代入して求めよう。',
      diag: cfg.q4diag ? cfg.q4diag(p.N) : [],
      maskBefore: mask(R, C, all), maskAfter: mask(R, C, all)
    }));
    // ⑤
    qs.push(Qn({
      kind: 'int', answer: p.K, units: cfg.units5, unitAfter: cfg.unit5,
      prompt: cfg.q5prompt(p.V) + `<br><small>（③より、${cfg.valueName}は ${tex(exprLatex)} と表せます）</small>`,
      hints: [`③の式の値が ${p.V} になる ${tex('n')} を考えよう。`, `${tex(exprLatex + '=' + p.V)} という方程式をつくって解こう。`],
      solution: `${tex(exprLatex + '=' + p.V)} を解くと、${tex(fm.A + 'n=' + (p.V - fm.B))}、${tex('n=' + p.K)}。答え <b>${p.K}</b>${U(cfg.unit5)}。` + (cfg.q5extra ? '<br>' + cfg.q5extra : ''),
      point: '逆算は、式の値が分かっているときの方程式として解こう。',
      diag: (cfg.q5diag || []).concat([{ value: p.K + 1, code: 'INDEX', message: '1つ大きくなっていないかな。式に入れて確かめよう。' }, { value: p.K - 1, code: 'INDEX', message: '1つ小さくなっていないかな。式に入れて確かめよう。' }]),
      maskBefore: mask(R, C, all), maskAfter: mask(R, C, all)
    }));
    return qs;
  }

  const SCENES = {};

  SCENES['T3-spacing'] = function (sc) {
    const p = sc.params, fm = sc.formula, f = fm.f, posts = p.variant === 'posts';
    sc.sceneText = posts
      ? `まっすぐな道に、くいを ${p.d} m おきに1列に打っていきます。くいの太さは考えません。1本目のくいから最後のくいまでの長さを調べます。図は、くいを ${p.n1} 本打ったところです。`
      : `横の長さが ${p.w} cm の長いすを、横1列に並べます。となりの長いすとの間は ${p.g} cm ずつあけます。左はしから右はしまでの長さを調べます。図は、長いすを ${p.n1} 脚並べたところです。`;
    const unit = posts ? 'm' : 'cm', item = posts ? '本' : '脚';
    const cfg = {
      nName: posts ? 'くいの本数' : '長いすの数', valueName: posts ? '1本目から最後のくいまでの長さ' : '左はしから右はしまでの長さ',
      unitV: unit, unitsV: [unit], unit1: unit, units1: [unit], unit5: item, units5: [item],
      exprLabel: '（長さ）＝', exprUnit: unit,
      nWhen: posts ? 'くいを ' + tex('n') + ' 本打ったとき' : '長いすを ' + tex('n') + ' 脚並べたとき',
      nWhenNum: N => posts ? `くいを ${N} 本打ったとき` : `長いすを ${N} 脚並べたとき`,
      q1ShowBefore: [0, 1], q1ShowAfter: [0, 1, sc.cols.indexOf(p.n1)], q1Answer: f(p.n1),
      q1: posts ? {
        prompt: `くいを ${p.n1} 本打ったとき、1本目から最後のくいまでの長さは何 m ですか。`,
        hints: ['図で、くいとくいの間（間隔）がいくつあるか数えよう。', `長さ＝（間隔の数）×${p.d} m。間隔の数は、くいの本数とくらべてどうなっているかな。`],
        solution: `くいが ${p.n1} 本のとき、間隔は ${p.n1}−1＝${p.n1 - 1}（か所）。長さは ${p.d}×${p.n1 - 1}＝<b>${f(p.n1)}</b>（m）。`,
        point: '間隔の数は、くいの本数より1少ない。',
        diag: [{ value: p.d * p.n1, code: 'INDEX', message: '間隔の数をくいの本数と同じにしていないかな。間隔の数は本数より1少ないよ。' }, { value: p.d * (p.n1 + 1), code: 'INDEX', message: '間隔の数を本数より多くしていないかな。' }]
      } : {
        prompt: `長いすを ${p.n1} 脚並べたとき、左はしから右はしまでの長さは何 cm ですか。`,
        hints: ['長いすの部分と、長いすの間の部分に分けて考えよう。', `長いすの間（${p.g} cm あける所）は、何か所あるか図で数えよう。`],
        solution: `長いすの部分は ${p.w}×${p.n1}＝${p.w * p.n1}（cm）。間は ${p.n1}−1＝${p.n1 - 1}（か所）で ${p.g}×${p.n1 - 1}＝${p.g * (p.n1 - 1)}（cm）。合わせて <b>${f(p.n1)}</b>（cm）。`,
        point: '間の数は、長いすの数より1少ない。',
        diag: [{ value: (p.w + p.g) * p.n1, code: 'INDEX', message: '間の数を長いすの数と同じにしていないかな。間は長いすの数より1少ないよ。' }, { value: p.w * p.n1, code: 'STATE', message: '長いすの間の長さを入れ忘れていないかな。' }]
      },
      q2h1: posts ? '表で、くいが1本ふえると長さがどう変わるか見よう。' : '表で、長いすが1脚ふえると長さがどう変わるか見よう。',
      q3h2: posts ? `本数が1ふえると長さは ${p.d} m ずつふえる。間隔の数を ${tex('n')} で表すとどうなるかな。` : `長いすの部分は ${tex(p.w + 'n')} cm。長いすの間は何か所あるかを ${tex('n')} で表そう。`,
      q3sol: posts ? `くいが ${tex('n')} 本のとき、間隔は ${tex('n-1')} か所なので、長さは ${tex(p.d + '(n-1)=' + PM.linLatex(fm.A, fm.B, 'n'))}（m）。`
        : `長いすの部分は ${tex(p.w + 'n')} cm、間は ${tex('n-1')} か所で ${tex(p.g + '(n-1)')} cm。合わせて ${tex(p.w + 'n+' + p.g + '(n-1)=' + PM.linLatex(fm.A, fm.B, 'n'))}（cm）。`,
      q3diag: posts ? [{ value: p.d + 'n', code: 'GENERAL', message: '間隔の数を n 個にしていないかな。n=1 のとき長さは 0 になるはず。' }] : [{ value: (p.w + p.g) + 'n', code: 'GENERAL', message: '間の数を n か所にしていないかな。間は n−1 か所だよ。' }],
      q4diag: N => [{ value: fm.A * N, code: 'INDEX', message: posts ? '間隔の数を本数と同じにしていないかな。' : '間の数を長いすの数と同じにしていないかな。' }],
      q5prompt: V => posts ? `1本目から最後のくいまでの長さが ${V} m になりました。くいを何本打ちましたか。` : `左はしから右はしまでの長さが ${V} cm になりました。長いすを何脚並べましたか。`,
      q5extra: posts ? `（間隔は ${p.V}÷${p.d}＝${p.K - 1} か所。くいの本数は間隔の数より1多い。）` : '',
      q5diag: posts ? [] : []
    };
    // ⑤ の1つずれは linearQuestions の共通の見立て（INDEX）で扱う
    return linearQuestions(sc, cfg);
  };

  SCENES['T4-polygon-stones'] = function (sc) {
    const p = sc.params, fm = sc.formula, f = fm.f, k = p.k;
    sc.sceneText = `${sc.polyName}の辺の上に、碁石を同じ間隔で並べます。どの頂点にも碁石を1個置き、どの辺にも同じ数の碁石が並ぶようにします（両はしの頂点の碁石も数えます）。図は、1辺に ${p.n1} 個並べたところです。`;
    const cfg = {
      nName: '1辺の碁石の数', valueName: '碁石の合計',
      unitV: '個', unitsV: ['個'], unit1: '個', units1: ['個'], unit5: '個', units5: ['個'],
      exprLabel: '（碁石の合計）＝', exprUnit: '個',
      nWhen: '1辺に ' + tex('n') + ' 個並べたとき', nWhenNum: N => `1辺に ${N} 個並べたとき`,
      q1ShowBefore: [0, 1], q1ShowAfter: [0, 1, sc.cols.indexOf(p.n1)], q1Answer: f(p.n1),
      q1: {
        prompt: `1辺に ${p.n1} 個並べたとき、碁石は全部で何個ですか。`,
        hints: ['図で、頂点にある碁石に注目しよう。頂点の碁石は2つの辺にふくまれている。', `${k}つの辺の碁石を全部たすと、頂点の碁石を何回ずつ数えることになるかな。`],
        solution: `辺ごとにたすと ${p.n1}×${k}＝${p.n1 * k}（個）。でも頂点の ${k} 個を2回ずつ数えているので、${p.n1 * k}−${k}＝<b>${f(p.n1)}</b>（個）。`,
        point: '頂点の碁石は2つの辺で共有されている。2回数えないようにしよう。',
        diag: [{ value: k * p.n1, code: 'INDEX', message: '頂点の碁石を2回数えていないかな。' }, { value: k * (p.n1 - 2), code: 'INDEX', message: '頂点の碁石を数え忘れていないかな。' }]
      },
      q2h1: '表で、1辺の碁石が1個ふえると合計がどう変わるか見よう。',
      q3h2: `1辺の碁石から、頂点以外の碁石を考えると数えやすい。頂点の碁石は ${k} 個あるよ。`,
      q3sol: `1つの辺で、片方の頂点をのぞいた ${tex('n-1')} 個ずつを数えると、重なりなく全部数えられます。${k} 辺で ${tex(k + '(n-1)=' + PM.linLatex(fm.A, fm.B, 'n'))}（個）。`,
      q3diag: [{ value: k + 'n', code: 'GENERAL', message: '頂点の碁石を2回数えた式になっていないかな。' }, { value: PM.linLatex(k, -2 * k, 'n'), code: 'GENERAL', message: '頂点の碁石をのぞきすぎていないかな。' }],
      q4diag: N => [{ value: k * N, code: 'INDEX', message: '頂点の碁石を2回数えていないかな。' }],
      q5prompt: V => `碁石が全部で ${V} 個になりました。1辺に何個並べましたか。`
    };
    return linearQuestions(sc, cfg);
  };

  SCENES['T5-number-triangle'] = function (sc) {
    const p = sc.params, fm = sc.formula, tri = sc.triangle;
    sc.sceneText = `1段目に ${p.a} と ${p.b} を並べます。2段目からは、左はしに ${p.a}、右はしに ${p.b} を置き、その間には、すぐ上の段のとなりあう2つの数の和を書きます。${tex('n')} 段目には ${tex('(n+1)')} 個の数が並びます。`;
    const cfg = {
      nName: '段', valueName: '左から2番目の数',
      unitV: '', unitsV: [], unit1: '', units1: [], unit5: '段目', units5: ['段目', '段'],
      exprLabel: '（左から2番目の数）＝', exprUnit: '',
      nWhen: tex('n') + ' 段目の', nWhenNum: N => `${N} 段目の`,
      atN: n => `${n}段目`, perStep: '1段下がるごとに',
      q1ShowBefore: [0, 1], q1ShowAfter: [0, 1, 2, 3], q1Answer: sc.q1,
      q1: {
        prompt: `図の${tex('\\boxed{\\text{イ}}')}にあてはまる数（4段目の左から3番目の数）を求めなさい。`,
        hints: ['上の段から順に、となりあう2つの数の和を書いていこう。', `2段目のまん中は ${p.a} と ${p.b} の和。3段目、4段目と1段ずつ計算しよう。`],
        solution: `2段目：${tri[1].join('，')}<br>3段目：${tri[2].join('，')}<br>4段目：${tri[3].join('，')}<br>イは4段目の左から3番目なので <b>${sc.q1}</b>。`,
        point: '1段ずつ、すぐ上の2つの数の和を書いていこう。',
        diag: [{ value: tri[3][1], code: 'INDEX', message: '左から2番目の数になっていないかな。左から3番目を見よう。' }, { value: tri[2][2], code: 'INDEX', message: '3段目の数になっていないかな。' }]
      },
      q2h1: '表で、段が1つ下がると左から2番目の数がどう変わるか見よう。',
      q3h2: `左から2番目の数は、すぐ上の段の「左はしの ${p.a}」と「左から2番目の数」の和。1段目の左から2番目は ${p.b}。`,
      q3sol: `1段目の左から2番目は ${p.b} で、1段下がるごとに ${p.a} ずつふえます。${tex('n')} 段目は1段目から ${tex('n-1')} 段下なので、${tex(p.b + '+' + p.a + '(n-1)=' + PM.linLatex(fm.A, fm.B, 'n'))}。`,
      q3diag: [{ value: PM.linLatex(p.a, p.b, 'n'), code: 'INDEX', message: '1段目から何段下がっているかを n にしていないかな。n 段目は1段目から n−1 段下だよ。' }],
      q4diag: N => [{ value: p.a * N + p.b, code: 'INDEX', message: '下がった段の数を N にしていないかな。' }],
      q5prompt: V => `左から2番目の数が ${V} になるのは何段目ですか。`
    };
    return linearQuestions(sc, cfg);
  };

  SCENES['T6-grouping'] = function (sc) {
    const p = sc.params, k = p.k, K2 = k * k, fm = sc.formula, R = 3, C = sc.cols.length;
    const v1 = sc.q1, v4 = sc.q4;
    sc.sceneText = `おはじきを、次の手順でまとめます。<br>(1) ${k} 個ずつ袋に入れる（${k} 個にならない分はばらのまま）。<br>(2) 袋が ${k} 袋そろうごとに、その ${k} 袋を1つの箱に入れる（そろわない袋はそのまま）。`;
    const i1 = sc.cols.indexOf(p.n1);
    const rowNames = ['箱', '袋', 'ばら'], rowUnits = [['箱'], ['袋'], ['個']], rowKeys = ['box', 'bag', 'loose'];
    const tval = sc.table.rows[p.tRow].cells[p.tCol], tN = sc.cols[p.tCol], tv = fm.f(tN);
    // ② の誤答の見立て（正答と同じ値は除き、同じ値はまとめる）
    const diag6 = [];
    const addDiag = d => { if (d.value !== tval && !diag6.some(x => x.value === d.value)) diag6.push(d); };
    if (p.tRow === 0) addDiag({ value: 0, code: 'STATE', message: `袋が ${k} 袋そろうと、箱が1つできるよ。まとめるところを見落としていないかな。` });
    if (p.tRow === 1) {
      addDiag({ value: Math.floor(tN / k), code: 'ORDER', message: '袋を箱にまとめる前の袋の数になっていないかな。' });
      addDiag({ value: k - 1, code: 'STATE', message: `左の列の数をそのまま写していないかな。袋が ${k} 袋になると箱にまとまるよ。` });
    }
    if (p.tRow === 2) addDiag({ value: (k - 1) + (tN - (K2 - 1)), code: 'STATE', message: `ばらが ${k} 個以上になっていないかな。${k} 個で袋1つにまとめよう。` });
    const qs = [];
    qs.push(Qn({
      kind: 'int', answer: v1.bag, units: ['袋'], unitAfter: '袋',
      prompt: `おはじき ${p.n1} 個をこの手順でまとめると、箱に入っていない袋は何袋になりますか。`,
      hints: ['1つの箱には、おはじきが何個入っているかな。', `まず箱がいくつできるか（1箱は ${k}×${k} 個）を考え、残りを袋に分けよう。`],
      solution: `1箱には ${k}×${k}＝${K2}（個）。${p.n1}÷${K2}＝${v1.box} 余り ${p.n1 - v1.box * K2} なので、箱は ${v1.box} 箱。残りの ${p.n1 - v1.box * K2} 個を ${k} 個ずつ袋に入れると、${p.n1 - v1.box * K2}÷${k}＝${v1.bag} 余り ${v1.loose}。箱に入っていない袋は <b>${v1.bag}</b> 袋（ばら ${v1.loose} 個）。`,
      point: '大きいまとまり（箱）から順に決めよう。',
      diag: [{ value: Math.floor(p.n1 / k), code: 'ORDER', message: '袋を箱にまとめる前の袋の数になっていないかな。(2) の手順も行おう。' }, { value: v1.loose, code: 'STATE', message: 'ばらの数を答えていないかな。' }],
      // ①に答えたら、②の空欄にするところ以外の表を出す（ほかの場面と同じ流れ）
      // ①に答えたら、②の前と同じ表示（左の2列だけ）を出す。②の答えはまだ見せない
      maskBefore: mask(R, C, () => false), maskAfter: mask(R, C, (r, c) => c <= 1)
    }));
    qs.push(Qn({
      kind: 'int', answer: tval, units: rowUnits[p.tRow], unitAfter: rowUnits[p.tRow][0],
      prompt: `表の${tex('\\boxed{\\text{ア}}')}にあてはまる数を求めなさい。`,
      hints: [`表は、おはじきを1個ずつふやしたときの変わり方。ばらが ${k} 個になると袋が1つ、袋が ${k} 袋になると箱が1つできるよ。`, `表の ${K2 - 1} 個の列は、箱 0・袋 ${k - 1}・ばら ${k - 1}。ここから1個ずつ加えていこう。ばらが ${k} 個になったら袋1つに、袋が ${k} 袋そろったら箱1つにまとめるよ。`],
      solution: `${K2 - 1} 個（箱 0・袋 ${k - 1}・ばら ${k - 1}）に1個加えると、ばらが ${k} 個になって袋が1つふえ、袋が ${k} 袋そろって1箱にまとまります。${K2} 個は箱 1・袋 0・ばら 0` + (tN > K2 ? `。さらに ${tN - K2} 個加えると、ばらは ${tN - K2} 個` : '') + `。アは <b>${tval}</b>。<br>${K2} 個（${k}×${k} 個）になったところで、${k} 袋が1箱にまとまり、袋とばらが0にもどります（くり上がり）。<br>確かめ：${tN}÷${K2}＝${tv.box} 余り ${tN - tv.box * K2}、${tN - tv.box * K2}÷${k}＝${tv.bag} 余り ${tv.loose}。箱 ${tv.box}、袋 ${tv.bag}、ばら ${tv.loose} なので、アは <b>${tval}</b>。`,
      point: '1箱・1袋に入る個数を先に求めておこう。箱がちょうどできるところで、袋とばらは0にもどる。',
      diag: diag6,
      maskBefore: mask(R, C, (r, c) => c <= 1, [p.tRow, p.tCol]), maskAfter: mask(R, C, all)
    }));
    const ex = `${K2}x+${k}y+z`;
    qs.push(Qn({
      kind: 'expr', answer: ex, vars: ['x', 'y', 'z'], label: '（おはじきの数）＝', unitAfter: '個',
      prompt: `この手順でまとめたら、箱が ${tex('x')} 箱、箱に入っていない袋が ${tex('y')} 袋、ばらが ${tex('z')} 個になりました。はじめのおはじきの数を、${tex('x')}、${tex('y')}、${tex('z')} を使った式で表しなさい。`,
      hints: ['箱1つ、袋1つには、それぞれおはじきが何個入っているかな。表の数で確かめよう。', `箱 ${tex('x')} 箱の分は（1箱の個数）×${tex('x')} 個。袋とばらの分も同じように考えて、全部たそう。`],
      solution: `1箱は ${K2} 個、1袋は ${k} 個なので、${tex(K2 + '\\times x+' + k + '\\times y+z=' + ex)}（個）。<br>確かめ：表の ${sc.cols[0]} 個の列で、${K2}×${sc.table.rows[0].cells[0]}＋${k}×${sc.table.rows[1].cells[0]}＋${sc.table.rows[2].cells[0]}＝${sc.cols[0]}。`,
      point: '1つのまとまりに何個入っているかを考えて式にしよう。',
      diag: [{ value: `${k}x+${k}y+z`, code: 'GENERAL', message: `1箱には ${k} 個ではなく ${k}×${k} 個入っているよ。` }],
      maskBefore: mask(R, C, all), maskAfter: mask(R, C, all)
    }));
    const d4 = [{ value: k * v4.box + k * v4.bag + v4.loose, code: 'GENERAL', message: `1箱には ${k} 個ではなく ${k}×${k} 個入っているよ。` }, { value: v4.box + v4.bag + v4.loose, code: 'STATE', message: '箱・袋の数をそのままたしていないかな。1箱・1袋に入っている個数をかけよう。' }];
    qs.push(Qn({
      kind: 'int', answer: p.N4, units: ['個'], unitAfter: '個',
      prompt: `この手順でまとめたら、箱が ${v4.box} 箱、箱に入っていない袋が ${v4.bag} 袋、ばらが ${v4.loose} 個になりました。はじめのおはじきは何個ですか。<br><small>（③より、はじめのおはじきの数は ${tex(ex)} と表せます）</small>`,
      hints: ['③の式の、どの文字が箱・袋・ばらの数か確かめよう。', `③の式の ${tex('x')} に ${v4.box}、${tex('y')} に ${v4.bag}、${tex('z')} に ${v4.loose} を代入しよう。`],
      solution: `③の式 ${tex(ex)} に ${tex('x=' + v4.box)}、${tex('y=' + v4.bag)}、${tex('z=' + v4.loose)} を代入して、${K2}×${v4.box}＋${k}×${v4.bag}＋${v4.loose}＝${K2 * v4.box}＋${k * v4.bag}＋${v4.loose}＝<b>${p.N4}</b>（個）。`,
      point: '式の文字に、分かっている数を代入しよう。',
      diag: d4.filter(d => d.value !== p.N4),
      maskBefore: mask(R, C, all), maskAfter: mask(R, C, all)
    }));
    qs.push(Qn({
      kind: 'int', answer: p.k5, units: ['個'], unitAfter: '個',
      prompt: `1袋に入れる個数を変えて（2個以上9個以下）、同じ手順で ${p.M} 個のおはじきをまとめたら、箱が ${p.p5} 箱、箱に入っていない袋が ${p.q5} 袋、ばらが ${p.r5} 個になりました。1袋に何個ずつ入れましたか。<br><small>（③より、1袋に ${k} 個のときは ${tex(ex)} と表せます）</small>`,
      hints: ['1袋に □ 個入れると、1箱には何個入るかな。', `③の式と同じように、□ を使って ${p.M} 個を表し、□ に 2、3、4、… を入れて調べよう。袋とばらの数は □ より小さいことにも注意。`],
      solution: `1袋に □ 個なら、おはじきは ${p.p5}×□×□＋${p.q5}×□＋${p.r5}（個）。□＝${p.k5} のとき ${p.p5}×${p.k5 * p.k5}＋${p.q5}×${p.k5}＋${p.r5}＝${p.M} で合います（□ が大きいほど個数は多くなるので、ほかにはありません）。答え <b>${p.k5}</b>（個）。`,
      point: '逆算では、分からない数を □ とおいて式をつくり、順に調べよう。',
      diag: [{ value: k, code: 'REVERSE', message: 'もとの手順の1袋の個数のままになっていないかな。' }],
      maskBefore: mask(R, C, all), maskAfter: mask(R, C, all)
    }));
    return qs;
  };

  /* =====================================================================
   * 操作型
   * ===================================================================== */
  SCENES['T1-command-machine'] = function (sc) {
    const p = sc.params, st = sc.steps, cyc = sc.cycle, C = 9, R = 1;
    const T1 = PM.TEMPLATES['T1-command-machine'], opText = T1.opText(p);
    sc.sceneText = `数を1つだけ覚える機械があります。はじめは ${p.s} を覚えています。ボタンを1回押すと、次の順に動きます。<br>(1) ${opText}。<br>(2) (1)の数を ${p.m} でわった余りを、新しく覚える。<br>(3) 覚えた数を表示する。`;
    sc.opText = opText;
    const line = t => `${t}回目：${T1.calcText(p, st[t].before)}＝${st[t].added}、${st[t].added}÷${p.m} の余りは <b>${st[t].shown}</b>`;
    const x = t => st[t].shown;
    // 操作順の取り違え（余りを先に取ってからたす）
    const wrongOrder = t => { let y = p.s; for (let i = 0; i < t; i++) y = T1.raw(p, y % p.m); return y; };
    const qs = [];
    qs.push(Qn({
      kind: 'int', answer: x(3), units: [], unitAfter: '',
      prompt: 'ボタンを3回押したとき、表示される数は何ですか。',
      hints: ['1回押すごとに、(1)→(2)→(3) の順に、覚えている数を書きかえていこう。', `1回目は、はじめの ${p.s} に (1) の計算をして、${p.m} でわった余りを求める。その数をもとに2回目、3回目を計算しよう。`],
      solution: [1, 2, 3].map(line).join('<br>') + `<br>答え <b>${x(3)}</b>`,
      point: '1回ごとに、たしてから（かけてから）余りを取る順を守ろう。',
      diag: wrongOrder(3) !== x(3) ? [{ value: wrongOrder(3), code: 'ORDER', message: '最後の (2)（余りを取る）を忘れていないかな。(1)→(2) の順に毎回行おう。' }] : [],
      maskBefore: mask(R, C, () => false), maskAfter: mask(R, C, upTo(2)), replayBefore: 0, replayAfter: 3
    }));
    const ti = p.t2 - 1;
    qs.push(Qn({
      kind: 'int', answer: x(p.t2), units: [], unitAfter: '',
      prompt: `表の${tex('\\boxed{\\text{ア}}')}（ボタンを ${p.t2} 回押したときに表示される数）を求めなさい。`,
      hints: [`表の ${p.t2 - 1} 回目に表示された数が、いま覚えている数だよ。`, `${p.t2 - 1} 回目の数に (1) の計算をしてから、${p.m} でわった余りを求めよう。`],
      solution: line(p.t2) + `<br>答え <b>${x(p.t2)}</b>`,
      point: '前の回に表示された数が、次の回のもとになる。',
      diag: [{ value: T1.raw(p, x(p.t2 - 1)), code: 'ORDER', message: '(2) の余りを取る手順を忘れていないかな。' }],
      maskBefore: mask(R, C, upTo(ti - 1), [0, ti]), maskAfter: mask(R, C, upTo(ti)), replayBefore: p.t2 - 1, replayAfter: p.t2
    }));
    const L = cyc.L, B = p.t0 - L, ex = PM.linLatex(L, B, 'n');
    const occ = []; for (let t = 1; t <= 9; t++) if (x(t) === p.X) occ.push(t);
    qs.push(Qn({
      kind: 'expr', answer: ex, vars: ['n'], label: '（押した回数）＝', unitAfter: '回',
      prompt: `表示される数が ${p.X} になるときを調べます。${p.X} が ${tex('n')} 度目に表示されるのは、ボタンを何回押したときですか。${tex('n')} を使った式で表しなさい。`,
      hints: [`表で、${p.X} が表示されている回をすべて書き出そう。${tex('n=1')} のとき（1度目）は何回目かな。`, '表示される数は、いくつごとに同じ並びをくり返しているかな。くり返しの長さだけ、回数がふえていく。'],
      solution: (cyc.c0 > 2 ? `1回目から ${cyc.c0 - 1} 回目まではくり返しに入らず、` : cyc.c0 === 2 ? '1回目はくり返しに入らず、' : '') + `表示される数は、${cyc.c0} 回目から ${sc.cycleVals.join('，')} の ${L} 個をくり返します。${p.X} は ${occ.join('回目、')}回目、… と ${L} 回ごとに表示されます。1度目は ${p.t0} 回目なので、${tex('n')} 度目は ${tex(p.t0 + '+' + L + '(n-1)=' + ex)}（回目）。`,
      point: 'くり返しの長さ（周期）を見つけて、1度目の回数から式をつくろう。',
      diag: [{ value: PM.linLatex(L, p.t0, 'n'), code: 'INDEX', message: 'n=1 のときに1度目の回数になるか確かめよう。' }],
      maskBefore: mask(R, C, all), maskAfter: mask(R, C, all), replayBefore: 9, replayAfter: 9
    }));
    const ans4 = PM.TEMPLATES['T1-command-machine'].fast(p, p.N);
    const pos = (p.N - cyc.c0 + 1), rem = pos % L, qq = Math.floor(pos / L);
    const diag4 = [];
    [p.N - 1, p.N + 1].forEach(nn => { const v = PM.TEMPLATES['T1-command-machine'].fast(p, nn); if (v !== ans4) diag4.push({ value: v, code: 'CYCLE', message: '余りと「くり返しの何番目か」の対応が1つずれていないかな。余りが0のときは、くり返しの最後の数だよ。' }); });
    qs.push(Qn({
      kind: 'int', answer: ans4, units: [], unitAfter: '',
      prompt: `ボタンを ${p.N} 回押したとき、表示される数は何ですか。<br><small>（表示される数は、${cyc.c0} 回目から ${sc.cycleVals.join('，')} の ${L} 個をくり返します）</small>`,
      hints: [`${p.N} 回まで表をのばすのはたいへん。${L} 個ずつのくり返しを使おう。`, cyc.c0 === 1 ? `${p.N} 回目はくり返しの何番目かを、${p.N} を ${L} でわった余りで考えよう。` : `${cyc.c0} 回目を1番目として、${p.N} 回目はくり返しの何番目かを、${L} でわった余りで考えよう。`],
      solution: (cyc.c0 === 1 ? `${p.N}÷${L}＝${qq} 余り ${rem}。` : `${cyc.c0} 回目から数えて、${p.N} 回目は ${p.N}−${cyc.c0}＋1＝${pos}（番目）。${pos}÷${L}＝${qq} 余り ${rem}。`) + (rem === 0 ? `余りが0なので、くり返しの最後の数になります。` : `くり返しの ${rem} 番目の数です。`) + `答え <b>${ans4}</b>`,
      point: '余りが0のときは「くり返しの最後」。数え始めの回に注意しよう。',
      diag: diag4,
      maskBefore: mask(R, C, all), maskAfter: mask(R, C, all), replayBefore: 9, replayAfter: 9
    }));
    const ansAll = PM.TEMPLATES['T1-command-machine'].reverseAll(p);
    const resid = [];
    for (let s = 0; s < p.m; s++) if (PM.TEMPLATES['T1-command-machine'].simulate(p, p.R, s) === p.Y) resid.push(s);
    qs.push(Qn({
      kind: 'set', answer: ansAll, units: [], unitAfter: '',
      prompt: `はじめに覚えている数を、1以上 ${p.S} 以下の整数のどれかに変えて、ボタンを ${p.R} 回押したら、${p.Y} が表示されました。はじめに覚えていた数として考えられるものを、すべて求めなさい。`,
      hints: [`(2) では ${p.m} でわった余りを覚えるので、はじめの数を ${p.m} でわった余りが同じなら、そのあとの表示は同じになる。`, `まず、はじめの数を ${p.m} でわった余りごとに、${p.R} 回押した結果を調べよう。${p.Y} になったものに ${p.m} を何回かたした数も考えよう。`],
      solution: `はじめの数を ${p.m} でわった余りが ${resid.join('、')} のとき、${p.R} 回目に ${p.Y} が表示されます。1以上 ${p.S} 以下で、${p.m} でわった余りが ${resid.join('、')} になる数は <b>${ansAll.join('，')}</b>。`,
      point: '「すべて求めよ」は、範囲の中を落ちなく調べよう。',
      diag: [],
      maskBefore: mask(R, C, all), maskAfter: mask(R, C, all), replayBefore: 9, replayAfter: 9
    }));
    return qs;
  };

  const CARD_TEXT = cd => cd.kind === 'add' ? `${cd.v} をたす` : cd.kind === 'sub' ? `${cd.v} をひく` : cd.kind === 'mul' ? `${cd.v} 倍する` : '2乗する';
  SCENES['T2-calc-cards'] = function (sc) {
    const p = sc.params, T2 = PM.TEMPLATES['T2-calc-cards'], poly = sc.poly, C = sc.cols.length, R = 1;
    const f = x => T2.simulate(p, x);
    sc.sceneText = `数を1つ入れると、並べたカードの左から順に計算して、最後の結果を出す機械があります。カードは左から「${p.cards.map(CARD_TEXT).join('」「')}」の順に並んでいます。入れる数を ${tex('x')} とします。`;
    const chain = x => { let y = x; return p.cards.map(cd => { const before = y; y = T2.apply(cd, y); return `${CARD_TEXT(cd)}：${before < 0 && cd.kind === 'sq' ? '(' + sgn(before) + ')' : sgn(before)} → ${sgn(y)}`; }).join('<br>'); };
    const rev = x => T2.simulate(p, x, p.cards.slice().reverse());
    const dbl = x => T2.simulate(p, x, p.cards.map(cd => cd.kind === 'sq' ? { kind: 'mul', v: 2 } : cd));
    const ex = PM.polyLatex(poly, 'x');
    const diagX = x => {
      const d = [];
      if (rev(x) !== f(x)) d.push({ value: rev(x), code: 'ORDER', message: 'カードを右から計算していないかな。左から順に計算しよう。' });
      if (dbl(x) !== f(x) && dbl(x) !== rev(x)) d.push({ value: dbl(x), code: 'STATE', message: '2乗を2倍にしていないかな。2乗は同じ数を2回かけることだよ。' });
      return d;
    };
    const i1 = sc.cols.indexOf(p.x1), xt = sc.cols[p.tCol];
    // ② の答えと同じ値になる列（2乗する前の数の符号だけがちがう x）。②に答えるまでかくす
    const twins = sc.cols.map((x, c) => c).filter(c => c !== p.tCol && f(sc.cols[c]) === f(xt));
    const sqAt = p.cards.findIndex(cd => cd.kind === 'sq');
    const OPS = { add: '＋', sub: '−', mul: '×' }, INV = { add: '−', sub: '＋', mul: '÷' };
    // ④の解説：2乗する前の数（と、その計算）、2乗した後の計算
    const sqBefore = x => T2.simulate(p, x, p.cards.slice(0, sqAt));
    const preSq = x => { let s = String(x), y = x; p.cards.slice(0, sqAt).forEach(cd => { s = cd.kind === 'mul' ? cd.v + '×' + s : s + OPS[cd.kind] + cd.v; y = T2.apply(cd, y); }); return s + '＝' + y; };
    const afterSq = x => { const v = sqBefore(x); let s = `${v}${'²'}`, y = v * v; p.cards.slice(sqAt + 1).forEach(cd => { s = cd.kind === 'mul' ? cd.v + '×(' + s + ')' : s + OPS[cd.kind] + cd.v; y = T2.apply(cd, y); }); return `${s}＝${y}。`; };
    // 式の組み立て（解説用）
    let build = 'x';
    p.cards.forEach(cd => {
      if (cd.kind === 'add') build = build + '+' + cd.v;
      else if (cd.kind === 'sub') build = build + '-' + cd.v;
      else if (cd.kind === 'mul') build = (/[+-]/.test(build) ? cd.v + '(' + build + ')' : cd.v + build);
      else build = (build === 'x' ? 'x^{2}' : '(' + build + ')^{2}');
    });
    const qs = [];
    qs.push(Qn({
      kind: 'int', answer: f(p.x1), units: [], unitAfter: '',
      prompt: `${tex('x=' + p.x1)} を入れたとき、出てくる数は何ですか。`,
      hints: ['左のカードから1枚ずつ順に計算しよう。', '1枚目のカードのあとの数を求め、それを2枚目のカードに入れよう。2乗は同じ数を2回かけること。'],
      solution: chain(p.x1) + `<br>答え <b>${sgn(f(p.x1))}</b>`,
      point: 'カードの順番どおりに計算しよう。',
      diag: diagX(p.x1),
      maskBefore: mask(R, C, () => false), maskAfter: mask(R, C, colsIn([i1])), replayBefore: 0, replayAfter: 3
    }));
    qs.push(Qn({
      kind: 'int', answer: f(xt), units: [], unitAfter: '',
      prompt: `表の${tex('\\boxed{\\text{ア}}')}（${tex('x=' + xt)} を入れたときに出てくる数）を求めなさい。`,
      hints: ['左のカードから順に計算しよう。' + (xt < 0 ? '負の数を2乗すると正の数になるよ。' : ''), `${tex('x=' + xt)} を1枚目のカードに入れたときの数から始めよう。` + (xt < 0 ? '負の数の計算に気をつけよう。' : '')],
      solution: chain(xt) + `<br>答え <b>${sgn(f(xt))}</b>` + (twins.length ? (() => { const xm = sc.cols[twins[0]], v = sqBefore(xt); return `<br>表の ${tex('x=' + xm)} のときも ${sgn(f(xt))} になります。2乗する前の数が ${sgn(v)} と ${sgn(sqBefore(xm))} で、2乗すると同じ ${v * v} になるからです（⑤でも使う見方です）。`; })() : ''),
      point: xt < 0 ? '負の数の2乗は、かっこをつけて計算しよう。' : 'カードの順番どおりに計算しよう。',
      diag: diagX(xt),
      maskBefore: mask(R, C, (r, c) => c !== p.tCol && twins.indexOf(c) < 0, [0, p.tCol]), maskAfter: mask(R, C, all), replayBefore: 3, replayAfter: 3
    }));
    qs.push(Qn({
      kind: 'expr', answer: ex, vars: ['x'], label: '（出てくる数）＝', unitAfter: '',
      prompt: `${tex('x')} を入れたときに出てくる数を、${tex('x')} の式で表しなさい。`,
      hints: [`できた式に ${tex('x=1')} を入れて、表の数と同じになるか確かめよう。`, '1枚目のカードのあとの数を x の式で表し、2枚目、3枚目と順に式を組み立てよう。最後にかっこをはずして整理しよう。'],
      solution: `カードの順に式を組み立てると ${tex(build)}。これを展開して整理すると ${tex(ex)}。` + (p.cards[p.cards.length - 1].kind === 'mul' ? `<br>${tex(build)} のように、積の形のままでも正解です。` : '') + `<br>確かめ：${tex('x=1')} のとき ${sgn(f(1))}、${tex('x=2')} のとき ${sgn(f(2))} で、表と合います。`,
      point: '式を組み立てたら、かっこをはずして整理しよう。',
      diag: [],
      maskBefore: mask(R, C, all), maskAfter: mask(R, C, all), replayBefore: 3, replayAfter: 3
    }));
    qs.push(Qn({
      kind: 'int', answer: f(p.N), units: [], unitAfter: '',
      prompt: `${tex('x=' + p.N)} を入れたとき、出てくる数は何ですか。<br><small>（③より、出てくる数は ${tex(ex)} と表せます）</small>`,
      hints: [`③で組み立てた、かっこのある式 ${tex(build)} を使おう。${tex('x=' + p.N)} のとき、2乗する前の数がきりのよい数になるよ。`, `${tex(build)} の ${tex('x')} に ${p.N} を代入して、2乗する前の数を先に計算しよう。`],
      solution: `③で組み立てた式 ${tex(build)} に ${tex('x=' + p.N)} を代入します。<br>` + (sqAt === 0 ? `はじめに ${p.N} を2乗するので、` : `2乗する前の数は ${sqBefore(p.N)}（${preSq(p.N)}）なので、`) + afterSq(p.N) + `<br>答え <b>${sgn(f(p.N))}</b>`,
      point: '大きな数は、式に代入して求めよう。',
      diag: diagX(p.N),
      maskBefore: mask(R, C, all), maskAfter: mask(R, C, all), replayBefore: 3, replayAfter: 3
    }));
    const roots = T2.reverseAll(p);
    const sqIdx = p.cards.findIndex(cd => cd.kind === 'sq');
    // 逆にたどる：2乗の後のカードを逆にたどって「2乗した結果」を出す
    let back = p.Y; const backSteps = [];
    for (let i = p.cards.length - 1; i > sqIdx; i--) {
      const cd = p.cards[i], b0 = back;
      back = cd.kind === 'add' ? back - cd.v : cd.kind === 'sub' ? back + cd.v : back / cd.v;
      backSteps.push(`「${CARD_TEXT(cd)}」の前は ${sgn(b0)}${INV[cd.kind]}${cd.v}＝${sgn(back)}`);
    }
    const r0 = Math.round(Math.sqrt(back));
    // 2乗の前のカードを、根ごとに1行ずつ逆にたどる
    const rootLine = r => { let s = sgn(r), y = r, ok = true; for (let i = sqAt - 1; i >= 0; i--) { const cd = p.cards[i]; s += INV[cd.kind] + cd.v; if (cd.kind === 'mul') { if (y % cd.v !== 0) ok = false; y = y / cd.v; } else y = cd.kind === 'add' ? y - cd.v : y + cd.v; } return sqAt > 0 ? `${s}＝${ok ? sgn(y) : sgn(Math.round(y * 100) / 100)}` + (ok ? '' : '（整数にならないので、あてはまらない）') : `${tex('x=' + r)}`; };
    const rootsTex = r0 === 0 ? [0] : [r0, -r0];
    qs.push(Qn({
      kind: 'set', answer: roots, units: [], unitAfter: '',
      prompt: `入れる数 ${tex('x')} は整数とします。出てきた数が ${sgn(p.Y)} のとき、入れた数 ${tex('x')} を、すべて求めなさい。`,
      hints: ['最後のカードから逆にたどって、2乗する前の数を考えよう。', '2乗して同じ数になる数は、正の数と負の数の2つあることに注意しよう。'],
      solution: backSteps.join('<br>') + (backSteps.length ? '<br>' : '') + `2乗して ${back} になる数は ${rootsTex.map(sgn).join(' と ')}。` + (sqAt > 0 ? '<br>それぞれ、2乗の前のカードを逆にたどると、<br>' + rootsTex.map(rootLine).join('<br>') : '') + `<br>答え ${tex('x=')} <b>${roots.map(sgn).join('，')}</b>`,
      point: '2乗をふくむ逆算では、負の数の答えも忘れずに調べよう。',
      diag: [],
      maskBefore: mask(R, C, all), maskAfter: mask(R, C, all), replayBefore: 3, replayAfter: 3
    }));
    return qs;
  };

  SCENES['T7-square-cut'] = function (sc) {
    const p = sc.params, T7 = PM.TEMPLATES['T7-square-cut'], R = 2, C = sc.cols.length, fm = sc.formula;
    sc.sceneText = `長方形の紙から、「残っている長方形から、できるだけ大きい正方形を1つ切り取る」ことをくり返します。残りが正方形になったら、それも1個と数えて終わります。縦は ${p.a} cm で、横は ${tex(p.a + 'n+' + p.b)} cm（${p.a} でわると ${p.b} 余る長さ）の長方形を使います。`;
    const W0 = sc.W0, cut = T7.cuts(p.a, W0);
    const cutText = (h, w) => T7.cuts(h, w).map((ct, i) => `${i + 1}個目：1辺 ${ct.side} cm` + (ct.last ? '（最後の正方形）' : `、残り 縦${ct.restH}×横${ct.restW}`)).join('<br>');
    const countRow = (r, c) => r === 0;
    const total0 = cut.length, tN = sc.cols[p.tCol];
    const ex = PM.linLatex(1, p.c, 'n');
    const W4 = T7.width(p, p.N), W5 = T7.reverseAll(p)[0];
    const qs = [];
    qs.push(Qn({
      kind: 'int', answer: total0, units: ['個'], unitAfter: '個',
      prompt: `縦 ${p.a} cm、横 ${W0} cm（${tex('n=2')}）の長方形では、正方形は全部で何個切り取れますか。`,
      hints: ['1回切り取るごとに、残った長方形の縦と横の長さを書いていこう。', `はじめは1辺 ${p.a} cm の正方形がいくつ切り取れるかな。そのあと残った長方形でも、同じことをくり返そう。`],
      solution: cutText(p.a, W0) + `<br>全部で <b>${total0}</b> 個。`,
      point: '最後に残った正方形も1個と数えよう。',
      diag: [{ value: total0 - 1, code: 'INDEX', message: '最後に残った正方形を数え忘れていないかな。' }],
      maskBefore: mask(R, C, countRow), maskAfter: mask(R, C, (r, c) => r === 0 || c < p.tCol), replayBefore: 0, replayAfter: sc.steps.length - 1
    }));
    qs.push(Qn({
      kind: 'int', answer: T7.simulate(p, tN), units: ['個'], unitAfter: '個',
      prompt: `表の${tex('\\boxed{\\text{ア}}')}（横 ${T7.width(p, tN)} cm のときの正方形の個数）を求めなさい。`,
      hints: ['表で、n が1ふえると個数がどう変わるか見よう。', `横が ${p.a} cm 長くなると、はじめに切り取れる1辺 ${p.a} cm の正方形が1個ふえる。そのあとの切り方はどうなるかな。`],
      solution: `1辺 ${p.a} cm の正方形を ${tN} 個切り取ると、残りは縦 ${p.a} cm・横 ${p.b} cm の長方形。そこから<br>` + cutText(p.a, p.b).replace(/(\d+)個目/g, (m0, d) => (Number(d) + tN) + '個目') + `<br>全部で <b>${tN + p.c}</b> 個。`,
      point: '横が長くなっても、残りの長方形の切り方は同じ。',
      diag: [{ value: tN + p.c + 1, code: 'INDEX', message: '1つ多く数えていないかな。' }, { value: tN + p.c - 1, code: 'INDEX', message: '最後の正方形を数え忘れていないかな。' }],
      maskBefore: mask(R, C, (r, c) => r === 0 || c < p.tCol, [1, p.tCol]), maskAfter: mask(R, C, all), replayBefore: sc.steps.length - 1, replayAfter: sc.steps.length - 1
    }));
    qs.push(Qn({
      kind: 'expr', answer: ex, vars: ['n'], label: '（正方形の個数）＝', unitAfter: '個',
      prompt: `横が ${tex(p.a + 'n+' + p.b)} cm のとき、切り取れる正方形の個数を、${tex('n')} を使った式で表しなさい。`,
      hints: [`${tex('n=1')} を式に入れたとき、表の個数と同じになるか確かめよう。`, `1辺 ${p.a} cm の正方形は ${tex('n')} 個切り取れる。そのあとに残る長方形は、${tex('n')} に関係なく縦 ${p.a} cm・横 ${p.b} cm。`],
      solution: `1辺 ${p.a} cm の正方形が ${tex('n')} 個。残りの縦 ${p.a} cm・横 ${p.b} cm の長方形からは、いつも ${p.c} 個切り取れます。合わせて ${tex(ex)}（個）。`,
      point: 'n によって変わる部分と、変わらない部分に分けよう。',
      diag: [{ value: PM.linLatex(1, p.c - 1, 'n'), code: 'INDEX', message: '最後に残った正方形を数え忘れていないかな。' }],
      maskBefore: mask(R, C, all), maskAfter: mask(R, C, all), replayBefore: sc.steps.length - 1, replayAfter: sc.steps.length - 1
    }));
    qs.push(Qn({
      kind: 'int', answer: p.N + p.c, units: ['個'], unitAfter: '個',
      prompt: `縦 ${p.a} cm、横 ${W4} cm の長方形では、正方形は全部で何個切り取れますか。<br><small>（③より、横が ${tex(p.a + 'n+' + p.b)} cm のとき、個数は ${tex(ex)} と表せます）</small>`,
      hints: [`${W4} は ${p.a} でわると ${p.b} 余る数。${tex('n')} はいくつかな。`, `${W4}＝${p.a}×□＋${p.b} となる □ を求めて、③の式に入れよう。`],
      solution: `${W4}÷${p.a}＝${p.N} 余り ${p.b} なので ${tex('n=' + p.N)}。③の式に入れて ${p.N}＋${p.c}＝<b>${p.N + p.c}</b>（個）。`,
      point: '大きな長さは、わり算で n を求めて式に入れよう。',
      diag: [{ value: p.N, code: 'GENERAL', message: '1辺 ' + p.a + ' cm の正方形の数だけになっていないかな。残りの長方形の分もたそう。' }],
      maskBefore: mask(R, C, all), maskAfter: mask(R, C, all), replayBefore: sc.steps.length - 1, replayAfter: sc.steps.length - 1
    }));
    qs.push(Qn({
      kind: 'int', answer: W5, units: ['cm'], unitAfter: 'cm',
      prompt: `縦 ${p.a} cm、横が ${p.a} でわると ${p.b} 余る長さ（cm）の長方形から、同じ手順で正方形を切り取ったら、ちょうど ${p.K} 個できました。横の長さは何 cm ですか。<br><small>（③より、個数は ${tex(ex)} と表せます）</small>`,
      hints: [`③の式の値が ${p.K} になる ${tex('n')} を考えよう。`, `${tex(ex + '=' + p.K)} を解いて ${tex('n')} を求め、横の長さ ${tex(p.a + 'n+' + p.b)} を計算しよう。`],
      solution: `${tex(ex + '=' + p.K)} より ${tex('n=' + (p.K - p.c))}。横の長さは ${p.a}×${p.K - p.c}＋${p.b}＝<b>${W5}</b>（cm）。`,
      point: '逆算で n を求めたら、聞かれているもの（横の長さ）に直して答えよう。',
      diag: [{ value: p.K - p.c, code: 'REVERSE', message: 'n の値で止まっていないかな。横の長さを求めよう。' }, { value: p.a * p.K + p.b, code: 'REVERSE', message: '残りの長方形の分の個数をひき忘れていないかな。' }],
      maskBefore: mask(R, C, all), maskAfter: mask(R, C, all), replayBefore: sc.steps.length - 1, replayAfter: sc.steps.length - 1
    }));
    return qs;
  };

  /* =====================================================================
   * 生成（seed）
   * ===================================================================== */
  function templateSeed(seed, mode, slot) { return PM.fnvParts([seed >>> 0, mode, slot >>> 0, COURSE_ID]); }
  function questionSeed(tSeed, templateId, retry) { return PM.fnvParts([tSeed >>> 0, templateId, retry >>> 0]); }

  // 1つの場面を作る（作れなければ seed をずらして再抽選。上限50回。それでも駄目なら検証済みの予備 seed）
  const FALLBACK_SEED = 12345;
  function makeScene(templateId, tSeed, excludedKeys) {
    const tpl = T[templateId];
    const ex = excludedKeys || new Set();
    for (let retry = 0; retry <= MAX_RETRY + 200; retry++) {
      const qSeed = retry <= MAX_RETRY ? questionSeed(tSeed, templateId, retry) : questionSeed(FALLBACK_SEED, templateId, retry);
      const params = tpl.gen(PM.mulberry32(qSeed));
      if (!params) continue;
      const key = PM.fnvParts([PM.canonical({ templateId, params })]).toString(36);
      if (ex.has(key)) continue;
      const sc = Object.assign({ templateId, type: tpl.type, params, questionSeed: qSeed, retryIndex: retry, sceneKey: key }, tpl.build(params));
      sc.questions = SCENES[templateId](sc);
      sc.questions.forEach((q, i) => {
        q.templateId = templateId; q.no = i + 1; q.noMark = NO[i]; q.checkpoint = CHECKPOINT[i];
        q.subskillTag = SUBSKILL[templateId][i]; q.coverageGroup = coverageOf(q.subskillTag);
        q.answerSpec = { kind: q.kind === 'expr' ? 'expression' : q.kind === 'set' ? 'set' : 'rational', canonicalValue: q.answer, formPolicy: q.kind === 'expr' ? 'collected-or-product' : 'exact', acceptedForms: [], unit: q.unitAfter ? { symbol: q.unitAfter, required: false } : null };
        q.answerLatex = q.kind === 'expr' ? q.answer : q.kind === 'set' ? q.answer.join(',\\ ') : String(q.answer);
        q.hints = [q.hints[0], q.hints[1], q.solution];
        q.fingerprint = PM.fnvParts([PM.canonical({ courseId: COURSE_ID, templateId, questionSeed: qSeed, generatedParams: params, answerSpec: q.answerSpec, no: q.no })]).toString(36);
        q.scene = sc;
      });
      return sc;
    }
    throw new Error('場面を作れませんでした: ' + templateId);
  }

  function planSession(seed) {
    const r1 = PM.mulberry32(templateSeed(seed, 'normal', 0)), r2 = PM.mulberry32(templateSeed(seed, 'normal', 1));
    return [PM.pick(r1, PM.LAYOUT_IDS), PM.pick(r2, PM.OPERATION_IDS)];
  }

  // 通常：2場面×5問。復習：items（{templateId, no, sceneKey}）ごとに、同じテンプレートの別の場面から同じ番号の1問
  function makeSession(seed, mode, items) {
    if (mode === 'review') {
      return (items || []).map((it, i) => {
        const sc = makeScene(it.templateId, templateSeed(seed, 'review', i), new Set([it.sceneKey]));
        const q = sc.questions[it.no - 1];
        q.slot = i; q.sceneIndex = i; q.replayId = q.fingerprint;
        return q;
      });
    }
    const ids = planSession(seed), out = [];
    ids.forEach((id, s) => {
      const sc = makeScene(id, templateSeed(seed, 'normal', s));
      sc.sceneIndex = s;
      sc.questions.forEach(q => { q.slot = out.length; q.sceneIndex = s; q.replayId = q.fingerprint; out.push(q); });
    });
    return out;
  }

  root.PatternQuestions = {
    COURSE_ID, SCHEMA_VERSION, RNG_VERSION, MAX_RETRY, COVERAGE_GROUP_MAP, CODE_MSG,
    coverageRequiredGroups: ['pattern.execute', 'pattern.represent', 'pattern.generalize', 'pattern.reverse'],
    templateSeed, questionSeed, makeScene, makeSession, planSession, CARD_TEXT
  };
})(typeof window !== 'undefined' ? window : globalThis);

/* =====================================================================
 * 採点（DOM に触らない。回帰テストからも呼ぶので、トップレベルに置く）
 * gradeAnswer(question, raws) → { status, kind, reason, message, studentLatex, code?, diagnosis? }
 *   status: correct / notReduced / negDenominator / wrong / unreadable / empty（empty・unreadable は採点しない）
 * question に要るもの: kind（'int' | 'expr' | 'set'）、answer、vars（式）、units（整数・すべて型）、diag（任意）
 * ===================================================================== */
var PATTERN_MESSAGES = {
  empty: '答えを入力してから決定しよう。',
  unfinished: 'あと一歩：式は合っています。整理しよう。',
  duplicate: '書き方：同じ数を2回書いています。1回だけ書こう。',
  unit: '式の答えには単位を書かないよ（単位は欄の外に書いてあるよ）。式だけを書こう。',
  setSpaced: '答えが2つ以上あるときは「,」か「、」で区切ろう。'
};
// 整数の答えの後ろに、その問いの単位ではない文字（例：単位 m の問いに 14cm）が付いているか。
// ○×は変えない。表示を生の入力から作り、「単位は m だよ」と一言そえるためだけに使う
function patternForeignUnitTail(raw, units) {
  if (!units || !units.length) return false;
  var t = String(raw).normalize('NFKC')
    .replace(/\\(?:text|mathrm|textrm|operatorname|mathit|textit)\{([^{}]*)\}/g, '$1')
    .replace(/\\[,;:! ]/g, '').replace(/\\(?:quad|qquad)/g, '').replace(/\s+/g, '');
  var m = /^[-−]?\d+(?:\.\d+)?([^\d.\-−+]+)$/.exec(t);
  if (!m) return false;
  return units.indexOf(m[1]) < 0;
}
// 式の答えの最後に、欄の外の単位（m・cm・個・回）を付けたか。式の文字は n（T6 は x・y・z、T2 は x）だけなので、
// 最後が単位の文字なら単位と決めてよい。そのまま・\text{}・\mathrm{} など・かっこ（\right)）のあと、のどれも見る
function patternHasUnitTail(raw, unit) {
  if (!unit) return false;
  var u = String(unit).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  var t = String(raw).normalize('NFKC').replace(/\\[,;:! ]/g, '').replace(/\\(?:quad|qquad)/g, '').replace(/\s+/g, '');
  return new RegExp('(?:\\\\(?:text|mathrm|textrm|operatorname|mathit|textit)\\{' + u + '\\}|' + u + ')$').test(t);
}
// 「すべて求めよ」の区切りを読みかえる：MathLive が読点・コンマを \text{、} などで書いた場合も「,」として扱う
function patternSetRaw(raw) {
  return String(raw)
    .replace(/\\(?:text|mathrm|textrm|operatorname)\{\s*([、，,])\s*\}/g, ',')
    .replace(/\{,\}/g, ',');
}
var PATTERN_FACTOR_LEAF = { num: true, 'var': true };
// 入力が「単項式とかっこの式の積」（例 n(n-1)、2n(n+1)、-n(1-n)）で、かっこの中がそれぞれ整理済みの多項式かどうか（構造で見る）
function patternIsProductForm(raw, vars) {
  var parsed;
  try { parsed = NyushiCore.parse(raw, { vars: vars }); } catch (e) { return false; }
  if (!parsed || !parsed.ast) return false;
  var node = parsed.ast;
  if (node.k === 'neg') node = node.a;
  var factors = [];
  (function flat(n) { if (n && n.k === 'mul') { flat(n.a); flat(n.b); } else factors.push(n); })(node);
  if (factors.length < 2) return false;
  var groups = 0;
  for (var i = 0; i < factors.length; i++) {
    var f = factors[i];
    if (!f) return false;
    if (i === 0 && f.k === 'neg' && f.a && PATTERN_FACTOR_LEAF[f.a.k]) continue; // -n(1-n) の先頭の -n
    if (PATTERN_FACTOR_LEAF[f.k]) continue;
    if (f.k === 'pow' && f.a && f.a.k === 'var') continue;
    if (f.k !== 'group') return false; // (n+1)^2 のようなかっこの累乗・分数などは積の形として扱わない
    groups++;
    var inner;
    try { inner = NyushiCore.toLatex(f.a); } catch (e) { return false; }
    if (!/[a-z]/.test(inner) || !/[+-]/.test(inner.replace(/^-/, ''))) return false;
    try {
      var ip = NyushiCore.parse(inner, { vars: vars });
      var tidy = NyushiCore.gradeValue(inner, NyushiCore.canonicalLatex(ip.value), { vars: vars });
      if (tidy.status !== 'correct') return false;
    } catch (e) { return false; }
  }
  return groups > 0;
}
function patternGradeExpr(raw, question) {
  // 式の答えに単位を付けたときは、採点しない（消費しない）で書き直させる
  if (patternHasUnitTail(raw, question.unitAfter)) return { status: 'unreadable', kind: 'incomplete', reason: 'UNIT', message: PATTERN_MESSAGES.unit, studentLatex: '' };
  var opts = { vars: question.vars || ['n'] };
  var r = NyushiCore.gradeValue(raw, question.answer, opts);
  if (r.status === 'notReduced' && r.kind === 'unfinished' && r.reason === 'NOT_EXPANDED' && patternIsProductForm(raw, opts.vars)) {
    var r2 = NyushiCore.gradeValue(raw, question.answer, { vars: opts.vars, expand: false });
    if (r2.status !== 'empty' && r2.status !== 'unreadable') r = r2;
  }
  if (r.status === 'notReduced' && r.kind === 'unfinished') r = Object.assign({}, r, { message: PATTERN_MESSAGES.unfinished });
  return r;
}
// 「すべて求めよ」：区切りで分けて、足りない数・余分な数を調べる（解説で分けて示す）
function patternSetDetail(raw, answers, units) {
  var pieces = patternSetRaw(raw).split(/,|、|，/).map(function (s) { return s.trim(); }).filter(Boolean);
  var matched = {}, extra = [];
  pieces.forEach(function (pc) {
    var hit = -1;
    for (var i = 0; i < answers.length; i++) {
      var g = NyushiCore.gradeValue(pc, String(answers[i]), { units: units });
      if (g.status === 'correct') { hit = i; break; }
    }
    if (hit >= 0) matched[hit] = true; else extra.push(pc);
  });
  var missing = answers.filter(function (a, i) { return !matched[i]; });
  return { missing: missing, extra: extra };
}
function gradeAnswer(question, raws) {
  var raw = Array.isArray(raws) ? (raws[0] == null ? '' : String(raws[0])) : (raws == null ? '' : String(raws));
  if (!question || question.answer === undefined || question.answer === null) throw new Error('gradeAnswer: 問題に answer がありません');
  var out = function (r, extra) {
    var o = { status: r.status, kind: r.kind, reason: r.reason || '', message: r.message || '', studentLatex: r.studentLatex || '', code: '', diagnosis: '' };
    if (extra) for (var k in extra) o[k] = extra[k];
    return o;
  };
  if (NyushiCore.isBlank(raw)) return out({ status: 'empty', kind: 'incomplete', reason: 'empty', message: PATTERN_MESSAGES.empty });
  var r;
  if (question.kind === 'expr') r = patternGradeExpr(raw, question);
  else if (question.kind === 'set') {
    var ans = question.answer.map(String);
    raw = patternSetRaw(raw);
    r = NyushiCore.gradeSet(raw, ans, { units: question.units || [] });
    // 空白で区切ったときは（採点しないのは同じ）、「1つの数として」ではなく区切り方を伝える
    if (r.status === 'unreadable' && r.reason === 'SPACED_DIGITS') r = Object.assign({}, r, { message: PATTERN_MESSAGES.setSpaced });
    if (r.status === 'notReduced' && r.reason === 'DUPLICATE_SOLUTION') r = Object.assign({}, r, { message: PATTERN_MESSAGES.duplicate });
    if (r.status === 'wrong') {
      var d = patternSetDetail(raw, ans, question.units || []);
      var parts = [];
      if (d.missing.length) parts.push('足りない答えがあります（' + d.missing.length + '個）');
      if (d.extra.length) parts.push('条件に合わない数（余分）が入っています：' + d.extra.join('、'));
      return out(r, { message: parts.join('。') + (parts.length ? '。' : ''), code: 'REVERSE', diagnosis: d.missing.length && !d.extra.length ? '「すべて」求める問題では、範囲の中を落ちなく調べよう。' : d.extra.length && !d.missing.length ? '答えを1つずつ、もとの条件に入れて確かめよう。' : '' , missing: d.missing, extra: d.extra });
    }
  } else r = NyushiCore.gradeValue(raw, String(question.answer), { units: question.units || [] });
  if (r.status === 'unreadable' || r.status === 'empty') return out(r, { message: r.message || PATTERN_MESSAGES.empty });
  var extra = {};
  // 違う単位（単位 m の問いに 14cm）：×のまま。表示は生の入力から（studentLatex を空にする）、一言で単位を伝える
  if (question.kind === 'int' && r.status === 'wrong' && patternForeignUnitTail(raw, question.units)) {
    extra.studentLatex = '';
    extra.message = '単位は ' + question.units[0] + ' だよ。';
  }
  // 誤答の見立て：値が一致した見立てが1つだけのときに示す（一意に特定できるときだけ）
  if (r.status === 'wrong' && r.reason === 'value' && question.diag && question.diag.length) {
    var hits = [];
    for (var i = 0; i < question.diag.length; i++) {
      var m = question.diag[i], mm;
      if (String(m.value) === String(question.answer)) continue;
      try {
        mm = question.kind === 'expr' ? NyushiCore.gradeValue(raw, String(m.value), { vars: question.vars || ['n'], expand: false })
          : NyushiCore.gradeValue(raw, String(m.value), { units: question.units || [] });
      } catch (e) { continue; }
      if (mm && mm.status !== 'wrong' && NyushiCore.consumes(mm)) hits.push(m);
    }
    if (hits.length === 1) { extra.code = hits[0].code; extra.diagnosis = hits[0].message; }
  }
  return out(r, extra);
}
