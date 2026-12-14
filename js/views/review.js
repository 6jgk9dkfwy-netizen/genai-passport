import { store } from '../store.js';
import { getQuestion, getChapters, reviewIds, escapeHtml } from '../quiz.js';
import { startSession } from './practice.js';

export function render(el) {
  let filter = 'all';

  const draw = () => {
    const ids = reviewIds().filter(id => filter === 'all' || getQuestion(id).chapter === Number(filter));
    el.innerHTML = `
      <p class="hint">間違えた問題と、ブックマークした問題がここに表示されます。間違えた問題は2回続けて正解すると「克服済み」になり、一覧から外れます。</p>
      <div class="chip-row" role="group" aria-label="章で絞り込む">
        <button class="chip-btn ${filter === 'all' ? 'on' : ''}" data-f="all">すべて</button>
        ${getChapters().map(c => `<button class="chip-btn ${filter === String(c.id) ? 'on' : ''}" data-f="${c.id}">第${c.id}章</button>`).join('')}
      </div>
      ${ids.length ? `
        <button class="btn primary block" id="start">この${ids.length}問を復習する</button>
        <ul class="review-list">
          ${ids.map(id => {
            const q = getQuestion(id);
            const p = store.progressOf(id);
            const tags = [p.wrongActive ? `<span class="tag ng">要復習（連続正解 ${p.streak}/2）</span>` : '', p.bookmarked ? '<span class="tag">★</span>' : ''].join('');
            return `<li><div class="rv-meta">第${q.chapter}章 ${tags}</div><div>${escapeHtml(q.question)}</div></li>`;
          }).join('')}
        </ul>` : `<div class="card empty">復習する問題はありません。</div>`}`;

    el.querySelectorAll('.chip-btn').forEach(b => b.addEventListener('click', () => { filter = b.dataset.f; draw(); }));
    const start = el.querySelector('#start');
    if (start) start.addEventListener('click', () => startSession(ids, '復習', '#/review', 'review'));
  };
  draw();
}
