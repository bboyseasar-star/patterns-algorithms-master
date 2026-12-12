(() => {
  'use strict';
  const Q = window.PatternQuestions;
  const RD = window.PatternRenderer;
  const KEYS = { course: `nyushi-series:v2:course:${Q.COURSE_ID}`, history: `nyushi-series:v2:history:${Q.COURSE_ID}` };
  const NORMAL_TOTAL = 10;
  const CLEAR_SCORE = 9;          // 10問中9問以上でクリア
  const NEXT_GUARD_MS = 500;
  const HISTORY_MAX = 20;
  const PLAY_MS = 900;
  const app = document.querySelector('#app');
  const handwriting = window.SquareRootsHandwriting; // 兄弟アプリと同じ手書き部品
  const memory = new Map();
  let state = { screen: 'HOME' };
  let playTimer = null;

  const SQUARE_BUTTON = { latex: '^{2}', label: '2乗', aria: '2乗を入れる', mode: 'after' };
  // 「すべて求めよ」の区切り。仮想キーボードの最初の画面（123）に「,」がないので、入力欄の横に置く
  const COMMA_BUTTON = { latex: ',', label: ',', aria: '区切りの「,」を入れる', mode: 'after' };
  const INSERT_BUTTONS = { sq: SQUARE_BUTTON, comma: COMMA_BUTTON };
  const CLEAR_MESSAGES = ['クリア！ 規則を見つけて、大きな数や逆算まで解けたね。', 'クリア！ 表から式へ、式から答えへ。いい流れです。', 'クリア！ この調子で入試本番も落ち着いていこう。'];

  /* ---------- 保存（すべて try-catch。使えない端末ではメモリに置く） ---------- */
  const store = {
    get(k) { try { const v = localStorage.getItem(k); return v === null && memory.has(k) ? memory.get(k) : v; } catch { return memory.has(k) ? memory.get(k) : null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { memory.set(k, v); } },
    del(k) { try { localStorage.removeItem(k); } catch { /* 使えない環境 */ } memory.delete(k); }
  };
  function readJSON(key, fallback) {
    try {
      const v = JSON.parse(store.get(key));
      return v && v.schemaVersion === Q.SCHEMA_VERSION ? v : fallback;
    } catch { return fallback; }
  }
  const courseData = () => readJSON(KEYS.course, { schemaVersion: Q.SCHEMA_VERSION, rngVersion: Q.RNG_VERSION, highest: 0, failed: [] });
  const historyItems = () => { const h = readJSON(KEYS.history, null); return h && Array.isArray(h.items) ? h.items : []; };
  function saveCourse(patch) { store.set(KEYS.course, JSON.stringify({ ...courseData(), ...patch, schemaVersion: Q.SCHEMA_VERSION, rngVersion: Q.RNG_VERSION })); }
  function addHistory(score, status) {
    const items = [{ when: new Date().toLocaleString('ja-JP'), score, total: NORMAL_TOTAL, status }, ...historyItems()].slice(0, HISTORY_MAX);
    store.set(KEYS.history, JSON.stringify({ schemaVersion: Q.SCHEMA_VERSION, rngVersion: Q.RNG_VERSION, items }));
  }

  /* ---------- 表示の小物 ---------- */
  function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  let mathJaxWarned = false;
  function typeset(root) {
    const mj = window.MathJax;
    if (mj && mj.typesetPromise) return mj.typesetPromise([root || app]).catch(() => {});
    return Promise.resolve();
  }
  function watchMathJax() {
    setTimeout(() => {
      if (window.MathJax && window.MathJax.typesetPromise) { typeset(); return; }
      if (mathJaxWarned) return;
      mathJaxWarned = true;
      document.documentElement.classList.add('no-mathjax');
      const bar = document.createElement('div');
      bar.className = 'mj-warning'; bar.setAttribute('role', 'alert');
      bar.innerHTML = '数式を表示する部品を読みこめませんでした。インターネットにつながっているか確かめて、<button type="button" class="ghost" id="mj-reload">ページを読みこみ直す</button>';
      document.body.append(bar);
      bar.querySelector('#mj-reload').onclick = () => location.reload();
    }, 10000);
  }
  // 生の入力は MathJax に渡さず、部品が描き直した studentLatex だけを数式にする
  function answerView(a) {
    if (a.input === 'GIVE_UP') return '（ヒント3を使用）';
    if (a.studentLatex) return `\\(${esc(a.studentLatex)}\\)`;
    return `<span class="tex2jax_ignore mathjax_ignore">${esc(a.input)}</span>`;
  }
  // 式の答えには単位を付けない（単位は整数の答えだけ）
  function correctView(q) {
    if (q.kind === 'expr') return `${esc(q.label)}\\(${q.answerLatex}\\)`;
    const unit = q.unitAfter ? ` ${esc(q.unitAfter)}` : '';
    return `\\(${q.answerLatex}\\)${unit}`;
  }
  function confetti(big) {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const layer = document.createElement('div');
    layer.className = 'confetti'; layer.setAttribute('aria-hidden', 'true');
    const palettes = [['#4338ca', '#f59e0b', '#0ea5e9', '#db2777'], ['#16a34a', '#facc15', '#6366f1', '#f97316'], ['#7c3aed', '#14b8a6', '#f43f5e', '#eab308']];
    const colors = palettes[Date.now() % palettes.length];
    const n = big ? 90 : 26;
    for (let i = 0; i < n; i++) {
      const p = document.createElement('i');
      p.style.left = `${(i * 37) % 100}%`;
      p.style.background = colors[i % colors.length];
      p.style.animationDelay = `${(i % 10) * 60}ms`;
      p.style.setProperty('--drift', `${((i * 53) % 120) - 60}px`);
      layer.append(p);
    }
    document.body.append(layer);
    setTimeout(() => layer.remove(), 2600);
  }
  const modalOpen = () => !!window.AppModal?.isOpen?.();

  /* ---------- HOME ---------- */
  function home() {
    stopPlay();
    state = { screen: 'HOME' };
    handwriting?.reset(false);
    const h = historyItems();
    // 最後まで解いて9問に届かなかったセットは「あと少し」（途中でやめたものは「中断」）
    const statusText = x => (x.status === 'clear' ? 'クリア' : x.status === 'interrupted' ? '中断' : 'あと少し');
    app.innerHTML = `<section class="home"><div class="start"><div class="start-in"><h1 class="title"><span class="emoji-icon">👹</span>高校入試対策シリーズ<br>〜規則性・操作・逆算〜</h1><button class="primary" id="start">▶ スタート！</button><a class="about" href="legal.html">このアプリについて</a></div></div><aside class="history-card"><h2>学習の履歴</h2><div class="history-list">${h.length ? h.map(x => `<div class="history-item"><strong>${Number(x.score) || 0} / ${Number(x.total) || NORMAL_TOTAL}</strong>　${statusText(x)}<br><small>${esc(x.when)}</small></div>`).join('') : '<p class="notice">まだ記録はありません。</p>'}</div><hr><button class="ghost danger" id="reset">この端末の記録を消す</button></aside></section>`;
    document.querySelector('#start').onclick = () => begin('normal');
    document.querySelector('#reset').onclick = async () => {
      if (modalOpen()) return;
      const ok = await AppModal.confirm('このアプリの記録だけを消します。\nよろしいですか？', { title: '記録を消す？', okLabel: '消す', cancelLabel: 'やめる', tone: 'danger' });
      if (!ok || state.screen !== 'HOME') return;
      store.del(KEYS.course); store.del(KEYS.history); home();
    };
  }

  /* ---------- QUESTION ---------- */
  function begin(mode, items) {
    stopPlay();
    const seed = Date.now() >>> 0;
    let qs;
    try { qs = Q.makeSession(seed, mode, items); }
    catch { AppModal.alert('問題を作れませんでした。もう一度ためしてください。', { title: 'ごめんなさい' }); home(); return; }
    state = { screen: 'QUESTION', mode, seed, qs, i: 0, answers: [], hints: 0, locked: false, step: 0, sceneBreak: false };
    renderQuestion();
  }

  function insert(btn) {
    const mf = document.querySelector('#answer');
    if (!mf || state.locked) return;
    const opts = { selectionMode: btn.mode, focus: true };
    try {
      if (typeof mf.insert === 'function') mf.insert(btn.latex, opts);
      else mf.executeCommand(['insert', btn.latex, opts]);
    } catch {
      try { mf.executeCommand(['insert', btn.latex, opts]); } catch { /* 入れられなかった */ }
    }
    mf.focus?.();
  }

  // 入力欄の「決定」を、実キーの Enter と、仮想キーボードの ↵（MathLive の change）の両方で受ける（兄弟アプリと同じ）
  function bindMathFieldSubmit(mf, onSubmit) {
    if (!mf || mf.dataset.submitBound) return;
    mf.dataset.submitBound = '1';
    let last = 0;
    const fire = () => { const now = Date.now(); if (now - last < 400) return; last = now; onSubmit(); };
    GraderCore.setupMathField(mf, { onEnter: event => { if (!event.repeat) fire(); } });
    mf.addEventListener('change', () => {
      const focused = typeof mf.hasFocus === 'function' ? mf.hasFocus() : document.activeElement === mf;
      if (focused) fire();
    });
    mf.addEventListener('input', e => { if (e && e.inputType === 'insertLineBreak') fire(); });
  }
  // 仮想キーボードが出ている間は <html> に vk-open を付けて高さ固定をゆるめ、入力欄・判定・決定をキーボードの上へ（兄弟アプリと同じ）
  function followVirtualKeyboard(getTargets) {
    const vk = window.mathVirtualKeyboard;
    followVirtualKeyboard.getTargets = getTargets;
    if (!vk || followVirtualKeyboard.bound) return;
    followVirtualKeyboard.bound = true;
    const update = () => {
      const h = Math.round(vk.boundingRect?.height || 0), open = vk.visible !== false && h > 0, root = document.documentElement;
      const was = root.classList.contains('vk-open');
      root.classList.toggle('vk-open', open);
      root.style.setProperty('--vk-height', `${open ? h : 0}px`);
      if (!open) { if (was) window.scrollTo(0, 0); return; }
      measure(h);
      if (!was) setTimeout(() => { if (document.documentElement.classList.contains('vk-open')) measure(Math.round(vk.boundingRect?.height || 0)); }, 300);
    };
    const measure = h => {
      requestAnimationFrame(() => {
        const rects = (followVirtualKeyboard.getTargets() || []).filter(Boolean).map(e => e.getBoundingClientRect())
          .filter(r => r.width > 0 || r.height > 0 || r.top !== 0 || r.left !== 0);
        if (!rects.length) return;
        const top = Math.min(...rects.map(r => r.top)), bottom = Math.max(...rects.map(r => r.bottom));
        const visibleBottom = window.innerHeight - h - 8;
        let dy = 0;
        if (bottom > visibleBottom) dy = bottom - visibleBottom;
        if (top - dy < 8) dy = top - 8;
        if (dy) window.scrollBy(0, dy);
      });
    };
    vk.addEventListener('geometrychange', update);
    vk.addEventListener('virtual-keyboard-toggle', update);
    window.addEventListener('resize', update);
    followVirtualKeyboard.update = update;
  }

  /* ---------- 場面パネル（図・表・再生バー） ---------- */
  const curQ = () => state.qs && state.qs[state.i];
  const isOperation = q => q.scene.type === 'operation';
  function replayMax(q) { return state.locked ? q.replayAfter : q.replayBefore; }
  function figureState(q) {
    // 並べ方型は ①に答えるまで答えにつながる表示をしない。操作型は再生の位置で描く
    // 印（T5 の「イ」）は①の問いのときだけ出す
    return { step: isOperation(q) ? Math.min(state.step, replayMax(q) || 0) : 0, revealed: q.no > 1 || state.locked, markA: q.no === 1 };
  }
  function highlightCol(q) {
    if (!isOperation(q)) return null;
    if (q.templateId === 'T1-command-machine') return state.step > 0 ? state.step - 1 : null;
    if (q.templateId === 'T2-calc-cards') return state.step === q.scene.steps.length - 1 ? q.scene.cols.indexOf(q.scene.params.x1) : null;
    return null;
  }
  function renderScene() {
    const q = curQ(); if (!q) return;
    const fig = document.querySelector('.figure-wrap'), tab = document.querySelector('.table-wrap');
    if (fig) fig.innerHTML = RD.renderFigure(q.scene, figureState(q), `fig${state.i}`);
    if (tab) tab.innerHTML = RD.renderTable(q.scene, state.locked ? q.maskAfter : q.maskBefore, { highlightCol: highlightCol(q) });
    renderReplay();
  }
  function renderReplay() {
    const q = curQ(), bar = document.querySelector('.replay');
    if (!q || !bar) return;
    const max = replayMax(q) || 0, k = Math.min(state.step, max), enabled = max > 0;
    bar.querySelector('.replay-count').textContent = enabled ? `${k}手目／全${max}手` : '①に答えると、1手ずつ再生できます';
    bar.querySelectorAll('button').forEach(b => {
      const act = b.dataset.act;
      b.disabled = !enabled || ((act === 'first' || act === 'prev') && k === 0) || ((act === 'next' || act === 'last') && k >= max);
      if (act === 'play') { b.disabled = !enabled; b.textContent = playTimer ? '⏸ 停止' : '▶ 再生'; b.setAttribute('aria-label', playTimer ? '再生を止める' : '1手ずつ再生する'); }
    });
  }
  function stopPlay() { if (playTimer) { clearInterval(playTimer); playTimer = null; } }
  function replay(act) {
    const q = curQ(); if (!q) return;
    const max = replayMax(q) || 0;
    if (act !== 'play') stopPlay();
    if (act === 'first') state.step = 0;
    else if (act === 'prev') state.step = Math.max(0, state.step - 1);
    else if (act === 'next') state.step = Math.min(max, state.step + 1);
    else if (act === 'last') state.step = max;
    else if (act === 'play') {
      if (playTimer) { stopPlay(); renderReplay(); return; }
      if (state.step >= max) state.step = 0;
      const at = state.i;
      playTimer = setInterval(() => {
        if (state.screen !== 'QUESTION' || state.i !== at) { stopPlay(); return; }
        if (state.step >= (replayMax(curQ()) || 0)) { stopPlay(); renderReplay(); return; }
        state.step++; renderScene();
      }, PLAY_MS);
    }
    renderScene();
  }

  function sceneLabel(q) {
    if (state.mode === 'review') return `復習：${q.scene.type === 'operation' ? '操作' : '並べ方'}の場面 ${q.noMark}`;
    return `場面${q.sceneIndex + 1}（${q.scene.type === 'operation' ? '操作' : '並べ方・表'}）`;
  }

  function renderQuestion() {
    stopPlay();
    const q = curQ(), total = state.qs.length;
    const score = state.answers.filter(a => a.ok).length;
    // 操作型：再生の位置は、その問いで見てよい範囲の最後に置く
    state.step = isOperation(q) ? (q.replayBefore || 0) : 0;
    const needSquare = q.kind === 'expr' && /\^/.test(q.answer);
    const needComma = q.kind === 'set';
    const help = q.kind === 'set' ? '※ 半角で入力。答えが2つ以上あるときは「,」か「、」で区切ろう。' : q.kind === 'expr' ? '※ 半角で入力。×は書かずに 3n のように書こう。' : '※ 半角の数字で入力。単位は書かなくてよい。';
    const opBar = isOperation(q) ? `<div class="replay" role="group" aria-label="1手ずつ再生"><button type="button" class="ghost rp" data-act="first" aria-label="最初にもどる">⏮</button><button type="button" class="ghost rp" data-act="prev" aria-label="1手もどる">◀</button><button type="button" class="secondary rp play" data-act="play">▶ 再生</button><button type="button" class="ghost rp" data-act="next" aria-label="1手進む">▶</button><button type="button" class="ghost rp" data-act="last" aria-label="最後まで進む">⏭</button><span class="replay-count" aria-live="polite"></span></div>` : '';
    app.innerHTML = `<section class="screen"><header class="top"><button class="ghost" id="quit">ホームへ</button><b>${state.mode === 'review' ? '復習 ' : ''}Q ${state.i + 1} / ${total}</b><b class="now-score">得点 ${score}</b></header><div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${state.i}"><i style="width:${state.i / total * 100}%"></i></div>`
      + `<div class="problem work-layout"><article class="question-card"><div class="scene-panel"><div class="scene-head"><span class="scene-badge">${esc(sceneLabel(q))}</span><span class="scene-dots" aria-hidden="true">${state.mode === 'review' ? '' : [1, 2, 3, 4, 5].map(n => `<i class="${n < q.no ? 'done' : n === q.no ? 'now' : ''}">${'①②③④⑤'[n - 1]}</i>`).join('')}</span></div><div class="scene-text">${q.scene.sceneText}</div>`
      + `<div class="scene-visual"><div class="figure-wrap"></div><div class="table-wrap"></div></div>${opBar}</div>`
      + `<div class="ask"><div class="prompt"><span class="qno">${q.noMark} ${esc(q.checkpoint)}</span>${q.prompt}</div>`
      + `<div class="answer-row">${q.label ? `<span class="pre-label">${esc(q.label)}</span>` : ''}<div class="input-wrap"><math-field id="answer" inputmode="latin" aria-label="解答を入力"></math-field></div>${q.unitAfter ? `<span class="unit">${esc(q.unitAfter)}</span>` : ''}${needSquare ? `<button class="ghost ins" type="button" data-insert="sq" aria-label="${SQUARE_BUTTON.aria}">${SQUARE_BUTTON.label}</button>` : ''}${needComma ? `<button class="ghost ins comma" type="button" data-insert="comma" aria-label="${COMMA_BUTTON.aria}">${COMMA_BUTTON.label}</button>` : ''}<button class="primary" id="submit">決定</button></div>`
      + `<div class="msg-row"><div class="input-msg" id="inputmsg" role="status" aria-live="polite"></div><span class="help">${help}</span></div></div></article>`
      + `<aside class="support-card"><h3>ヒント・解説</h3><button class="secondary hint-button" id="hint">ヒント</button><div class="support-scroll" id="supportscroll"><div id="hintbox"></div></div></aside></div>`
      + (state.sceneBreak ? `<div class="scene-break" role="dialog" aria-modal="false" aria-labelledby="sb-title"><div class="scene-break-card"><p class="sb-small">場面1はここまで</p><h2 id="sb-title">ここから 場面2（操作の問題）</h2><p>新しい場面です。場面の文・図・表をよく読んでから答えよう。</p><button class="primary" id="sb-go">場面2をはじめる</button></div></div>` : '')
      + `</section>`;
    document.querySelectorAll('[data-insert]').forEach(b => {
      b.addEventListener('mousedown', e => e.preventDefault());
      b.onclick = () => { const btn = INSERT_BUTTONS[b.dataset.insert]; if (btn) insert(btn); };
    });
    document.querySelectorAll('.replay button').forEach(b => { b.onclick = () => replay(b.dataset.act); });
    const mf = document.querySelector('#answer');
    bindMathFieldSubmit(mf, () => { if (state.sceneBreak || modalOpen()) return; if (state.locked) document.querySelector('#next')?.click(); else submit(); });
    followVirtualKeyboard(() => [document.querySelector('.answer-row'), document.querySelector('#inputmsg'), document.querySelector('#submit'), document.querySelector('.feedback'), document.querySelector('#next')]);
    try { mf.mathModeSpace = '\\:'; } catch { /* 古い版では設定できない */ }
    mf.addEventListener('input', e => { if (e && e.inputType === 'insertLineBreak') return; if (mf.value === state.msgValue) return; showInputMessage(''); });
    document.querySelector('#quit').onclick = quit;
    document.querySelector('#hint').onclick = showHint;
    document.querySelector('#submit').onclick = submit;
    const go = document.querySelector('#sb-go');
    if (go) { go.onclick = () => { state.sceneBreak = false; document.querySelector('.scene-break')?.remove(); mf.focus?.(); }; setTimeout(() => go.focus(), 0); }
    let mount = document.querySelector('#handwriting-fixed-mount');
    if (!mount) { mount = document.createElement('div'); mount.id = 'handwriting-fixed-mount'; document.body.append(mount); handwriting?.mount(mount); }
    handwriting?.reset(true);
    renderScene();
    typeset();
    window.scrollTo(0, 0);
    followVirtualKeyboard.update?.();
  }

  function updateMore() {
    const el = document.querySelector('#supportscroll');
    if (!el) return;
    if (!el.dataset.moreBound) { el.dataset.moreBound = '1'; el.addEventListener('scroll', updateMore, { passive: true }); }
    el.classList.toggle('has-more', el.scrollHeight - el.scrollTop - el.clientHeight > 6);
    el.classList.toggle('has-above', el.scrollTop > 6);
  }
  window.addEventListener('resize', () => updateMore());
  function showInputMessage(text) {
    const box = document.querySelector('#inputmsg');
    if (!box) return;
    box.textContent = text;
    const mfNow = document.querySelector('#answer');
    state.msgValue = text && mfNow ? String(mfNow.value || '') : null;
    box.classList.remove('flash');
    if (text) { void box.offsetWidth; box.classList.add('flash'); }
  }

  function addHint(html, n) {
    const box = document.querySelector('#hintbox');
    box.insertAdjacentHTML('beforeend', `<div class="hint hint-step"><span class="hint-step-badge">${n}</span>${html}</div>`);
    typeset(box).then(() => { box.lastElementChild?.scrollIntoView?.({ block: 'nearest' }); updateMore(); });
    updateMore();
  }
  async function showHint() {
    if (modalOpen() || state.sceneBreak) return;
    const q = curQ();
    if (state.locked) return;
    if (state.hints < 2) {
      state.hints++;
      addHint(q.hints[state.hints - 1], state.hints);
      if (state.hints === 2) document.querySelector('#hint').textContent = 'ヒント（答え）';
      return;
    }
    const at = state.i;
    const ok = await AppModal.confirm('答えを見ると、この問題は不正解で確定します。\n（この場面のほかの問題は、ふつうに答えられます）', { title: '⚠️ 次のヒントは答えだよ！', okLabel: '答えを見る', cancelLabel: 'やめる', tone: 'warn' });
    if (ok && state.screen === 'QUESTION' && state.i === at && state.qs[at] === q && !state.locked && state.hints === 2) {
      state.hints = 3;
      addHint(q.hints[2], 3);
      lock({ status: 'wrong', kind: 'wrong', reason: 'giveUp', message: '' }, 'GIVE_UP');
    }
  }

  function submit() {
    if (modalOpen() || state.locked || state.sceneBreak) return;
    const q = curQ();
    const mf = document.querySelector('#answer');
    const raw = mf ? String(mf.value || '') : '';
    let r;
    try { r = gradeAnswer(q, [raw]); }
    catch { r = { status: 'unreadable', kind: 'incomplete', reason: 'error', message: '読み取れませんでした。答えを確かめて、もう一度決定しよう。' }; }
    // 空欄・書きかけは採点しない・消費しない・記録しない
    if (!NyushiCore.consumes(r)) {
      showInputMessage(r.message || '答えを入力してから決定しよう。');
      followVirtualKeyboard.update?.();
      mf?.focus?.();
      return;
    }
    lock(r, raw);
  }

  function verdictOf(r) {
    if (r.status === 'correct') return { cls: 'good', title: '○ 正解' };
    if (r.status === 'negDenominator') return { cls: 'neg', title: '△ 書き直そう', note: '値は合っているけど、分母にマイナスがあるので正解には数えないよ。' };
    if (r.status === 'notReduced' && r.kind === 'notation') return { cls: 'notation', title: '× 不正解（書き方）' };
    if (r.status === 'notReduced') return { cls: 'unfinished', title: '× 不正解（あと一歩）' };
    return { cls: 'bad', title: '× 不正解' };
  }

  function lock(r, input) {
    if (state.locked) return;
    state.locked = true;
    state.lockedAt = Date.now();
    const q = curQ();
    const ok = NyushiCore.isCorrect(r);
    const entry = { q, ok, status: r.status, kind: r.kind, input, studentLatex: r.studentLatex || '', hints: state.hints };
    state.answers.push(entry);
    showInputMessage('');
    const mf = document.querySelector('#answer');
    mf.setAttribute('readonly', '');
    mf.readOnly = true;
    document.querySelector('#hint').disabled = true;
    document.querySelector('#submit').disabled = true;
    document.querySelectorAll('[data-insert]').forEach(b => { b.disabled = true; });
    // 答えたので、表のアと図を見せる。操作型は再生の範囲を広げる
    if (isOperation(q)) state.step = q.replayAfter || 0;
    renderScene();
    const v = verdictOf(r);
    let detail = '';
    if (!ok) {
      const note = v.note || String(r.message || '');
      const cause = r.diagnosis || '';
      detail = (note ? `<p class="feedback-msg">${esc(note)}</p>` : '')
        + (input === 'GIVE_UP' ? '' : `<p>あなたの答え：${q.kind === 'expr' && entry.studentLatex ? esc(q.label) : ''}${answerView(entry)}</p>`)
        + `<p>正しい答え：${correctView(q)}</p>`
        + (cause ? `<p class="cause"><b>考えられる原因：</b>${esc(cause)}</p>` : '')
        + (input === 'GIVE_UP' ? '' : `<div class="solution"><b>解き方：</b><br>${q.solution}</div>`)
        + `<p class="next-point"><b>次に気をつけること：</b>${esc(q.point)}</p>`;
    }
    const support = document.querySelector('.support-card');
    const scroller = document.querySelector('#supportscroll');
    scroller.insertAdjacentHTML('beforeend', `<div class="feedback ${v.cls === 'good' || v.cls === 'bad' ? v.cls : 'bad ' + v.cls}"><b>${v.title}</b>${detail}</div>`);
    const last = state.i + 1 === state.qs.length;
    support.insertAdjacentHTML('beforeend', `<button class="primary" id="next">${last ? '結果を見る' : '次へ'}</button>`);
    if (ok) confetti(false);
    const top = document.querySelector('.now-score');
    if (top) top.textContent = `得点 ${state.answers.filter(a => a.ok).length}`;
    document.querySelector('#next').onclick = () => {
      if (modalOpen()) return;
      if (Date.now() - (state.lockedAt || 0) < NEXT_GUARD_MS) return; // 採点直後の Enter・↵ で読み飛ばさない
      const prev = curQ();
      state.i++;
      state.locked = false;
      state.hints = 0;
      if (state.i === state.qs.length) { result(); return; }
      state.sceneBreak = state.mode === 'normal' && curQ().sceneIndex !== prev.sceneIndex;
      renderQuestion();
    };
    const showFeedback = () => { const fb = scroller.querySelector('.feedback'); if (fb && !document.documentElement.classList.contains('vk-open')) scroller.scrollTop = Math.max(0, fb.offsetTop - 4); updateMore(); };
    showFeedback();
    typeset(document.querySelector('.problem')).then(showFeedback);
    followVirtualKeyboard.update?.();
    setTimeout(() => { if (!document.documentElement.classList.contains('vk-open')) document.querySelector('#next')?.focus({ preventScroll: false }); }, NEXT_GUARD_MS);
  }

  async function quit() {
    if (modalOpen()) return;
    const s = state;
    if (s.mode === 'normal') {
      const ok = await AppModal.confirm('ここまでの記録は「中断」として残ります。', { title: 'ホームへ戻る？', okLabel: 'ホームへ戻る', cancelLabel: '続ける' });
      if (!ok || state !== s || s.screen !== 'QUESTION') return;
      addHistory(s.answers.filter(a => a.ok).length, 'interrupted');
    } else {
      const ok = await AppModal.confirm('復習をやめて、ホームへ戻ります。', { title: 'ホームへ戻る？', okLabel: 'ホームへ戻る', cancelLabel: '続ける' });
      if (!ok || state !== s || s.screen !== 'QUESTION') return;
    }
    home();
  }

  /* ---------- RESULT ---------- */
  function markOf(a) {
    if (a.status === 'correct') return '○';
    if (a.status === 'negDenominator') return '△（書き直そう）';
    if (a.status === 'notReduced') return a.kind === 'notation' ? '×（書き方）' : '×（あと一歩）';
    return '×';
  }
  function result() {
    stopPlay();
    state.screen = 'RESULT';
    handwriting?.reset(false);
    const score = state.answers.filter(a => a.ok).length, normal = state.mode === 'normal';
    const failures = state.answers.filter(a => !a.ok);
    let message;
    if (normal) {
      const failed = failures.map(a => ({ templateId: a.q.templateId, subskillTag: a.q.subskillTag, seed: a.q.scene.questionSeed, no: a.q.no }));
      saveCourse({ highest: Math.max(courseData().highest || 0, score), failed });
      const clear = score >= CLEAR_SCORE;
      addHistory(score, clear ? 'clear' : 'challenging');
      message = clear ? CLEAR_MESSAGES[state.seed % CLEAR_MESSAGES.length] : `あと少し！ ${CLEAR_SCORE}問以上でクリアです。まちがえた問題を復習しよう。`;
      if (clear) confetti(true);
    } else message = failures.length ? 'もう一度、まちがえた問題を直そう。' : '復習できました！ 全問正解です。';
    const label = a => normal ? `場面${a.q.sceneIndex + 1} ${a.q.noMark}` : `${a.q.noMark}`;
    app.innerHTML = `<section class="screen result-screen"><div class="top"><button class="ghost" id="home">ホームへ</button><b>${normal ? '結果' : '復習の結果'}</b><span></span></div><p class="result-msg">${esc(message)}</p><div class="score">${score} / ${state.qs.length}</div><div class="result-list">${state.answers.map((a, i) => `<div class="review" title="問題の再現ID：${esc(a.q.replayId)}"><b>Q${i + 1}（${esc(label(a))}）${markOf(a)}</b>　あなたの答え：${a.q.kind === 'expr' && a.studentLatex ? esc(a.q.label) : ''}${answerView(a)}　／　正答：${correctView(a.q)}</div>`).join('')}</div><div class="actions result-actions">${failures.length ? '<button class="primary" id="review">まちがいだけ復習</button>' : ''}<button class="secondary" id="again">${normal ? 'もう一度' : '新しい10問'}</button><button class="secondary" id="home2">ホームへ</button></div></section>`;
    document.querySelector('#home').onclick = home;
    document.querySelector('#home2').onclick = home;
    document.querySelector('#again').onclick = () => begin('normal');
    const rv = document.querySelector('#review');
    if (rv) rv.onclick = () => begin('review', failures.map(a => ({ templateId: a.q.templateId, no: a.q.no, sceneKey: a.q.scene.sceneKey })));
    typeset();
  }

  home();
  watchMathJax();
})();
