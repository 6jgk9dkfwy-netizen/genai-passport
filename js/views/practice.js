// 章別演習。復習画面からも runSession を使う。

import { store } from '../store.js';
import {
  getPracticeQuestions, getChapters, getQuestion, makeItem, shuffle, isCorrect,
  renderQuestionHtml, readSelection, answerLabels, escapeHtml
} from '../quiz.js';

// 実行中のセッション（メモリ上のみ。再読み込みすると選択画面に戻る）
let session = null;

export function startSession(ids, title, backHref, mode = 'practice') {
  session = { title, backHref, mode, items: shuffle(ids).map(makeItem), idx: 0, selected: [], answered: false, results: [] };
  location.hash = '#/practice/run';
}

export function render(el, params, ctx) {
  if (params[0] === 'run') {
    if (!session) { location.hash = '#/practice'; return; }
    ctx.setTitle(session.title);
    return renderRun(el);
  }
  renderSelect(el);
}

function renderSelect(el) {
  const chapters = getChapters();
  el.innerHTML = `
    <section class="card">
      <h2 class="card-title">範囲</h2>
      <div class="radio-list" id="scope">
        <label><input type="radio" name="scope" value="all" checked> 全章</label>
        ${chapters.map(c => `<label><input type="radio" name="scope" value="${c.id}"> 第${c.id}章 ${escapeHtml(c.title)}</label>`).join('')}
      </div>
    </section>
    <section class="card">
      <h2 class="card-title">出題方法</h2>
      <div class="radio-list" id="mode">
        <label><input type="radio" name="mode" value="random" checked> ランダム</label>
        <label><input type="radio" name="mode" value="new"> 未回答の問題だけ</label>
        <label><input type="radio" name="mode" value="weak"> 苦手な問題だけ（正答率50%未満）</label>
      </div>
      <h2 class="card-title">問題数</h2>
      <div class="radio-list inline" id="count">
        <label><input type="radio" name="count" value="10" checked> 10問</label>
        <label><input type="radio" name="count" value="20"> 20問</label>
        <label><input type="radio" name="count" value="0"> すべて</label>
      </div>
    </section>
    <p class="hint" id="avail"></p>
    <button class="btn primary block" id="start">はじめる</button>
    <a class="btn block" href="#/review">復習へ</a>`;

  const pick = () => {
    const scope = el.querySelector('input[name=scope]:checked').value;
    const mode = el.querySelector('input[name=mode]:checked').value;
    let qs = getPracticeQuestions().filter(q => scope === 'all' || q.chapter === Number(scope));
    if (mode === 'new') qs = qs.filter(q => store.progressOf(q.id).attempts === 0);
    if (mode === 'weak') qs = qs.filter(q => { const p = store.progressOf(q.id); return p.attempts > 0 && p.correct / p.attempts < 0.5; });
    return qs.map(q => q.id);
  };
  const updateAvail = () => {
    const n = pick().length;
    el.querySelector('#avail').textContent = `条件に合う問題：${n}問`;
    el.querySelector('#start').disabled = n === 0;
  };
  el.addEventListener('change', updateAvail);
  updateAvail();

  el.querySelector('#start').addEventListener('click', () => {
    const count = Number(el.querySelector('input[name=count]:checked').value);
    let ids = shuffle(pick());
    if (count > 0) ids = ids.slice(0, count);
    startSession(ids, '章別演習', '#/practice');
  });
}

function renderRun(el) {
  const s = session;

  const draw = () => {
    if (s.idx >= s.items.length) return drawSummary();
    const item = s.items[s.idx];
    const q = getQuestion(item.id);
    const bookmarked = store.progressOf(item.id).bookmarked;
    let feedback = '';
    if (s.answered) {
      const ok = s.results[s.idx];
      feedback = `
        <div class="feedback ${ok ? 'ok' : 'ng'}">
          <strong>${ok ? '正解' : '不正解'}</strong>　正解：${answerLabels(item)}
          <p>${escapeHtml(q.explanation)}</p>
          <a href="#/text/${q.textRef}" class="link">テキストで確認する →</a>
        </div>`;
    }
    el.innerHTML = `
      <div class="progress-line"><span>${s.idx + 1} / ${s.items.length}</span>
        <button class="icon-btn" id="bm" aria-pressed="${bookmarked}">${bookmarked ? '★ ブックマーク中' : '☆ ブックマーク'}</button></div>
      <section class="card q-card">${renderQuestionHtml(item, s.selected, { reveal: s.answered })}</section>
      ${feedback}
      <div class="sticky-actions">
        ${s.answered
          ? `<button class="btn primary block" id="next">${s.idx + 1 < s.items.length ? '次の問題へ' : '結果を見る'}</button>`
          : `<button class="btn primary block" id="submit" ${s.selected.length ? '' : 'disabled'}>回答する</button>`}
      </div>`;

    el.querySelector('#bm').addEventListener('click', () => { store.toggleBookmark(item.id); draw(); });
    if (!s.answered) {
      el.querySelector('.choices').addEventListener('change', () => {
        s.selected = readSelection(el);
        el.querySelectorAll('.choice').forEach(c => c.classList.toggle('selected', c.querySelector('input').checked));
        el.querySelector('#submit').disabled = s.selected.length === 0;
      });
      el.querySelector('#submit').addEventListener('click', () => {
        const ok = isCorrect(q, s.selected);
        s.results[s.idx] = ok;
        s.answered = true;
        store.recordAnswer(item.id, ok, q.chapter, s.mode);
        draw();
      });
    } else {
      el.querySelector('#next').addEventListener('click', () => {
        s.idx += 1; s.selected = []; s.answered = false;
        draw();
        window.scrollTo(0, 0);
      });
    }
  };

  const drawSummary = () => {
    const correct = s.results.filter(Boolean).length;
    const wrongItems = s.items.filter((_, i) => !s.results[i]);
    el.innerHTML = `
      <section class="card hero">
        <h2 class="card-title">結果</h2>
        <div class="big-num">${correct}<small> / ${s.items.length}問</small></div>
        <p class="sub">正答率 ${Math.round(correct / s.items.length * 100)}%</p>
      </section>
      ${wrongItems.length ? `<section class="card"><h2 class="card-title">間違えた問題</h2>
        <ul class="plain-list">${wrongItems.map(it => `<li>${escapeHtml(getQuestion(it.id).question)}</li>`).join('')}</ul>
        <p class="hint">間違えた問題は「復習」に追加されました。</p></section>` : ''}
      <div class="btn-row">
        ${wrongItems.length ? `<button class="btn primary" id="retry">間違えた問題を解き直す</button>` : ''}
        <a class="btn" href="${s.backHref}">戻る</a>
      </div>`;
    const retry = el.querySelector('#retry');
    if (retry) retry.addEventListener('click', () => {
      startSession(wrongItems.map(i => i.id), '解き直し', s.backHref, s.mode === 'review' ? 'review' : 'retry');
      renderRun(el);
    });
  };

  draw();
}
