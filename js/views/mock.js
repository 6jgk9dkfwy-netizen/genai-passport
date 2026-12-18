// 模擬試験：60問・60分。途中で閉じても、同じ端末なら続きから再開できる。

import { store } from '../store.js';
import {
  getQuestions, getQuestion, getChapters, makeItem, shuffle, isCorrect, getFreshMockQuestions,
  renderQuestionHtml, readSelection, answerLabels, escapeHtml
} from '../quiz.js';
import { keepAlive, formatMMSS } from '../timer.js';

const EXAM_QUESTIONS = 60;
const EXAM_MINUTES = 60;

// 問題が60問を超えたら、章ごとに均等に抽出する。
// まだ出ていない模試専用の問題が60問以上あれば、その中から出す（初見の問題で実力を測る）。
function pickExamIds() {
  const fresh = getFreshMockQuestions();
  const all = fresh.length >= EXAM_QUESTIONS ? fresh : getQuestions();
  if (all.length <= EXAM_QUESTIONS) return shuffle(all.map(q => q.id));
  const chapters = getChapters();
  const per = Math.floor(EXAM_QUESTIONS / chapters.length);
  let ids = [];
  chapters.forEach(c => {
    ids = ids.concat(shuffle(all.filter(q => q.chapter === c.id).map(q => q.id)).slice(0, per));
  });
  const rest = shuffle(all.map(q => q.id).filter(id => !ids.includes(id)));
  ids = ids.concat(rest.slice(0, EXAM_QUESTIONS - ids.length));
  return shuffle(ids);
}

export function render(el, params) {
  if (params[0] === 'run') return renderRun(el);
  if (params[0] === 'result') return renderResult(el, Number(params[1]));
  renderStart(el);
}

function renderStart(el) {
  const saved = store.data.mockInProgress;
  const history = store.data.mockResults;
  const n = Math.min(EXAM_QUESTIONS, getQuestions().length);
  el.innerHTML = `
    <section class="card">
      <h2 class="card-title">模擬試験</h2>
      <p>${n}問・${EXAM_MINUTES}分。本番と同じく、時間内に全問に回答します。</p>
      ${getFreshMockQuestions().length >= EXAM_QUESTIONS
        ? `<p class="hint">まだ一度も出ていない<strong>初見の問題</strong>から出題します（模試専用の問題：残り${getFreshMockQuestions().length}問）。受けたあとは、演習や復習にも出るようになります。</p>`
        : `<p class="hint">初見の模試専用の問題が足りないため、これまでの問題から出題します。</p>`}
      <ul class="plain-list small">
        <li>問題番号の一覧から、好きな問題に移動できます</li>
        <li>迷った問題には「見直し」の印を付けられます</li>
        <li>時間切れになると自動で採点します</li>
        <li>途中でアプリを閉じても、続きから再開できます（タイマーは止まりません）</li>
      </ul>
    </section>
    ${saved ? `<a class="btn warn block" href="#/mock/run">中断中の模擬試験を再開する</a>` : `<button class="btn primary block" id="start">模擬試験をはじめる</button>`}
    <section class="card">
      <h2 class="card-title">これまでの結果</h2>
      ${history.length ? `<ul class="history">
        ${history.map((r, i) => ({ r, i })).reverse().map(({ r, i }) => `
          <li><a href="#/mock/result/${i}">
            <span>${new Date(r.date).toLocaleDateString('ja-JP')} ${new Date(r.date).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' })}</span>
            <span class="num">${r.score}/${r.total}（${Math.round(r.score / r.total * 100)}%）</span></a></li>`).join('')}
      </ul>` : '<p class="hint">まだ受験していません。</p>'}
    </section>`;

  const start = el.querySelector('#start');
  if (start) start.addEventListener('click', () => {
    const items = pickExamIds().map(makeItem);
    store.setMockInProgress({
      items, answers: {}, flags: [], idx: 0,
      startedAt: Date.now(), deadline: Date.now() + EXAM_MINUTES * 60 * 1000
    });
    location.hash = '#/mock/run';
  });
}

function renderRun(el) {
  const m = store.data.mockInProgress;
  if (!m) { location.hash = '#/mock'; return; }
  let showGrid = false;
  let finished = false;

  const remaining = () => Math.max(0, Math.floor((m.deadline - Date.now()) / 1000));
  const answeredCount = () => m.items.filter(it => (m.answers[it.id] || []).length > 0).length;

  const draw = () => {
    const item = m.items[m.idx];
    const selected = m.answers[item.id] || [];
    const flagged = m.flags.includes(item.id);
    el.innerHTML = `
      <div class="exam-bar">
        <span class="timer" id="timer">${formatMMSS(remaining())}</span>
        <span class="exam-count">回答済み ${answeredCount()}/${m.items.length}</span>
        <button class="icon-btn" id="grid-toggle">${showGrid ? '閉じる' : '問題一覧'}</button>
      </div>
      ${showGrid ? `<div class="q-grid" role="group" aria-label="問題番号">
        ${m.items.map((it, i) => {
          const a = (m.answers[it.id] || []).length > 0;
          const f = m.flags.includes(it.id);
          return `<button class="g ${a ? 'ans' : ''} ${f ? 'flag' : ''} ${i === m.idx ? 'cur' : ''}" data-i="${i}" aria-label="問${i + 1}${a ? ' 回答済み' : ' 未回答'}${f ? ' 見直し' : ''}">${i + 1}</button>`;
        }).join('')}
        <p class="hint">青：回答済み　枠が橙：見直し</p>
      </div>` : ''}
      <section class="card q-card">${renderQuestionHtml(item, selected, { number: m.idx + 1 })}</section>
      <button class="icon-btn flag-btn ${flagged ? 'on' : ''}" id="flag" aria-pressed="${flagged}">${flagged ? '🚩 見直しの印を外す' : '🏳️ 見直しの印を付ける'}</button>
      <div class="sticky-actions two">
        <button class="btn" id="prev" ${m.idx === 0 ? 'disabled' : ''}>← 前へ</button>
        ${m.idx + 1 < m.items.length
          ? `<button class="btn primary" id="next">次へ →</button>`
          : `<button class="btn primary" id="finish">採点する</button>`}
      </div>
      ${m.idx + 1 < m.items.length ? `<button class="btn block subtle" id="finish">解答を終了して採点する</button>` : ''}`;

    el.querySelector('.choices').addEventListener('change', () => {
      m.answers[item.id] = readSelection(el);
      el.querySelectorAll('.choice').forEach(c => c.classList.toggle('selected', c.querySelector('input').checked));
      el.querySelector('.exam-count').textContent = `回答済み ${answeredCount()}/${m.items.length}`;
      store.setMockInProgress(m);
    });
    el.querySelector('#flag').addEventListener('click', () => {
      m.flags = flagged ? m.flags.filter(x => x !== item.id) : [...m.flags, item.id];
      store.setMockInProgress(m); draw();
    });
    el.querySelector('#grid-toggle').addEventListener('click', () => { showGrid = !showGrid; draw(); });
    el.querySelectorAll('.q-grid .g').forEach(b => b.addEventListener('click', () => go(Number(b.dataset.i))));
    el.querySelector('#prev').addEventListener('click', () => go(m.idx - 1));
    const next = el.querySelector('#next');
    if (next) next.addEventListener('click', () => go(m.idx + 1));
    el.querySelectorAll('#finish').forEach(b => b.addEventListener('click', () => {
      const left = m.items.length - answeredCount();
      const msg = left > 0 ? `未回答の問題が${left}問あります。採点してよいですか？` : '採点してよいですか？';
      if (confirm(msg)) finish();
    }));
  };

  const go = i => {
    if (i < 0 || i >= m.items.length) return;
    m.idx = i; showGrid = false;
    store.setMockInProgress(m); draw(); window.scrollTo(0, 0);
  };

  const finish = () => {
    if (finished) return;
    finished = true;
    const byChapter = {};
    let score = 0;
    const items = m.items.map(it => {
      const q = getQuestion(it.id);
      const sel = m.answers[it.id] || [];
      const ok = isCorrect(q, sel);
      if (ok) score += 1;
      byChapter[q.chapter] = byChapter[q.chapter] || [0, 0];
      byChapter[q.chapter][1] += 1;
      if (ok) byChapter[q.chapter][0] += 1;
      store.recordAnswer(it.id, ok, q.chapter, 'mock');
      return { id: it.id, order: it.order, selected: sel, ok };
    });
    const durationSec = Math.min(EXAM_MINUTES * 60, Math.round((Date.now() - m.startedAt) / 1000));
    store.addMockResult({ date: Date.now(), score, total: m.items.length, byChapter, durationSec, items });
    location.hash = `#/mock/result/${store.data.mockResults.length - 1}`;
  };

  if (remaining() <= 0) { finish(); return; }
  draw();

  const tick = setInterval(() => {
    keepAlive();
    const r = remaining();
    const t = el.querySelector('#timer');
    if (t) {
      t.textContent = formatMMSS(r);
      t.classList.toggle('low', r <= 300);
    }
    if (r <= 0) { clearInterval(tick); alert('時間になりました。採点します。'); finish(); }
  }, 1000);
  return () => clearInterval(tick);
}

function renderResult(el, i) {
  const r = store.data.mockResults[i];
  if (!r) { location.hash = '#/mock'; return; }
  const pct = Math.round(r.score / r.total * 100);
  const chapters = getChapters();

  el.innerHTML = `
    <section class="card hero">
      <h2 class="card-title">模擬試験の結果</h2>
      <div class="big-num">${r.score}<small> / ${r.total}問</small></div>
      <p class="sub">正答率 ${pct}%　所要時間 ${formatMMSS(r.durationSec)}</p>
      <p class="hint">合格基準は公表されていません。本アプリでは8割以上を目標の目安にしています。</p>
    </section>
    <section class="card">
      <h2 class="card-title">章別の得点</h2>
      <ul class="ch-list">
        ${chapters.filter(c => r.byChapter[c.id]).map(c => {
          const [ok, tot] = r.byChapter[c.id];
          const p = Math.round(ok / tot * 100);
          return `<li><div class="ch-head"><span>第${c.id}章 ${escapeHtml(c.title)}</span><span class="num">${ok}/${tot}</span></div>
            <div class="meter thin"><div class="meter-fill" style="width:${p}%"></div></div></li>`;
        }).join('')}
      </ul>
    </section>
    <section class="card">
      <h2 class="card-title">問題ごとの結果</h2>
      <div class="chip-row"><button class="chip-btn on" data-f="ng">間違いのみ</button><button class="chip-btn" data-f="all">すべて</button></div>
      <div id="items"></div>
    </section>
    <div class="btn-row"><a class="btn primary" href="#/review">復習へ</a><a class="btn" href="#/mock">模試トップへ</a></div>`;

  const drawItems = filter => {
    const list = r.items.map((it, n) => ({ it, n })).filter(({ it }) => filter === 'all' || !it.ok);
    el.querySelector('#items').innerHTML = list.length ? list.map(({ it, n }) => {
      const q = getQuestion(it.id);
      if (!q) return '';
      return `<details class="result-item ${it.ok ? 'ok' : 'ng'}">
        <summary><span class="mark">${it.ok ? '○' : '×'}</span>問${n + 1}　${escapeHtml(q.question)}</summary>
        ${renderQuestionHtml(it, it.selected, { reveal: true })}
        <div class="feedback ${it.ok ? 'ok' : 'ng'}">正解：${answerLabels(it)}${it.selected.length ? '' : '（未回答）'}
          <p>${escapeHtml(q.explanation)}</p><a class="link" href="#/text/${q.textRef}">テキストで確認する →</a></div>
      </details>`;
    }).join('') : '<p class="hint">全問正解です！</p>';
  };
  el.querySelectorAll('.chip-btn').forEach(b => b.addEventListener('click', () => {
    el.querySelectorAll('.chip-btn').forEach(x => x.classList.toggle('on', x === b));
    drawItems(b.dataset.f);
  }));
  drawItems('ng');
}
