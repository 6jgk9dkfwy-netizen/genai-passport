import { getChapters, getPracticeQuestions, findSection, escapeHtml } from '../quiz.js';
import { startSession } from './practice.js';

// テキスト本文用の簡易Markdown（見出し・箇条書き・番号付きリスト・太字のみ）
function md(src) {
  const inline = s => escapeHtml(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  const out = [];
  let list = null;
  const closeList = () => { if (list) { out.push(`</${list}>`); list = null; } };
  for (const raw of src.split('\n')) {
    const line = raw.trimEnd();
    let m;
    if ((m = line.match(/^##\s+(.*)/))) { closeList(); out.push(`<h3>${inline(m[1])}</h3>`); }
    else if ((m = line.match(/^(\s*)-\s+(.*)/))) {
      if (list !== 'ul') { closeList(); out.push('<ul>'); list = 'ul'; }
      out.push(`<li class="${m[1].length ? 'sub' : ''}">${inline(m[2])}</li>`);
    } else if ((m = line.match(/^\d+\.\s+(.*)/))) {
      if (list !== 'ol') { closeList(); out.push('<ol>'); list = 'ol'; }
      out.push(`<li>${inline(m[1])}</li>`);
    } else if (line === '') { closeList(); }
    else { closeList(); out.push(`<p>${inline(line)}</p>`); }
  }
  closeList();
  return out.join('');
}

export function render(el, params, ctx) {
  if (params[0]) return renderSection(el, params[0], ctx);

  el.innerHTML = `
    <p class="hint">本文は学習用の独自要約です。正確な内容は公式テキスト・公式シラバスで確認してください。</p>
    ${getChapters().map(c => `
      <section class="card">
        <h2 class="card-title">第${c.id}章 ${escapeHtml(c.title)}</h2>
        <ul class="toc">
          ${c.sections.map(s => `<li><a href="#/text/${s.id}"><span class="sec-no">${s.id}</span>${escapeHtml(s.title)}</a></li>`).join('')}
        </ul>
      </section>`).join('')}`;
}

function renderSection(el, secId, ctx) {
  const found = findSection(secId);
  if (!found) { location.hash = '#/text'; return; }
  const { chapter, section } = found;
  ctx.setTitle(`第${chapter.id}章`);

  const all = getChapters().flatMap(c => c.sections);
  const i = all.findIndex(s => s.id === secId);
  const prev = all[i - 1];
  const next = all[i + 1];
  const qIds = getPracticeQuestions().filter(q => q.section === secId).map(q => q.id);

  el.innerHTML = `
    <a class="link back" href="#/text">← 目次へ</a>
    <article class="card text-body">
      <p class="chip">第${chapter.id}章 ${escapeHtml(chapter.title)}</p>
      <h2>${section.id} ${escapeHtml(section.title)}</h2>
      ${md(section.body)}
    </article>
    ${qIds.length ? `<button class="btn primary block" id="solve">この節の問題を解く（${qIds.length}問）</button>` : ''}
    <div class="btn-row">
      ${prev ? `<a class="btn" href="#/text/${prev.id}">← ${prev.id}</a>` : '<span></span>'}
      ${next ? `<a class="btn" href="#/text/${next.id}">${next.id} →</a>` : '<span></span>'}
    </div>`;

  const solve = el.querySelector('#solve');
  if (solve) solve.addEventListener('click', () => startSession(qIds, `${section.id} の問題`, `#/text/${secId}`));
}
