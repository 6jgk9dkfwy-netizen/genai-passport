// PC実践教材のビューア。lessons.json の目次と、lessons/*.md の本文を表示する。

const main = document.getElementById('main');
let course = null;

function esc(s) {
  return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

function inline(s) {
  const codes = [];
  s = s.replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
  s = esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, t, href) => {
      const dl = href.startsWith('data/') ? ' class="download" download' : '';
      return `<a href="${href}"${dl}>${t}</a>`;
    });
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${esc(codes[i])}</code>`);
}

// 見出し・段落・箇条書き（1段の入れ子）・番号付き・チェックリスト・表・コード・注意書き・区切り線
function md(src) {
  const lines = src.replace(/\r/g, '').split('\n');
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.startsWith('```')) {
      const buf = []; i++;
      while (i < lines.length && !lines[i].startsWith('```')) buf.push(lines[i++]);
      i++; out.push(`<pre><code>${esc(buf.join('\n'))}</code></pre>`); continue;
    }
    let m;
    if ((m = line.match(/^(#{1,3})\s+(.*)/))) { out.push(`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`); i++; continue; }
    if (/^---+$/.test(line)) { out.push('<hr>'); i++; continue; }
    if (line.startsWith('>')) {
      const buf = [];
      while (i < lines.length && lines[i].startsWith('>')) buf.push(lines[i++].replace(/^>\s?/, ''));
      out.push(`<blockquote>${md(buf.join('\n'))}</blockquote>`); continue;
    }
    if (line.startsWith('|')) {
      const rows = [];
      while (i < lines.length && lines[i].startsWith('|')) rows.push(lines[i++]);
      const cells = r => r.replace(/^\||\|$/g, '').split('|').map(c => c.trim());
      const head = cells(rows[0]);
      const body = rows.slice(2).map(cells);
      out.push(`<table><thead><tr>${head.map(h => `<th>${inline(h)}</th>`).join('')}</tr></thead><tbody>${
        body.map(r => `<tr>${r.map(c => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
      continue;
    }
    if (/^(\s*)([-*]|\d+\.)\s+/.test(line)) {
      const ordered = /^\d+\./.test(line.trim());
      const task = /^- \[ \]/.test(line);
      const items = [];
      while (i < lines.length && /^(\s*)([-*]|\d+\.)\s+/.test(lines[i])) {
        const l = lines[i++];
        const depth = l.match(/^(\s*)/)[1].length;
        const text = l.replace(/^\s*([-*]|\d+\.)\s+(\[ \]\s+)?/, '');
        if (depth >= 2 && items.length) items[items.length - 1].sub.push(text);
        else items.push({ text, sub: [] });
      }
      const tag = ordered ? 'ol' : 'ul';
      out.push(`<${tag}${task ? ' class="task"' : ''}>${items.map(it =>
        `<li>${inline(it.text)}${it.sub.length ? `<ul>${it.sub.map(s => `<li>${inline(s)}</li>`).join('')}</ul>` : ''}</li>`).join('')}</${tag}>`);
      continue;
    }
    if (line.trim() === '') { i++; continue; }
    const buf = [];
    while (i < lines.length && lines[i].trim() !== '' && !/^(#|```|>|\||\s*([-*]|\d+\.)\s|---)/.test(lines[i])) buf.push(lines[i++]);
    out.push(`<p>${inline(buf.join('<br>'))}</p>`);
  }
  return out.join('\n');
}

function allLessons() {
  return course.units.flatMap(u => u.lessons);
}

function showIndex() {
  document.title = 'PC実践教材｜整える系スキル基礎コース';
  main.innerHTML = `
    <h1>整える系スキル 基礎コース</h1>
    <p>${esc(course.intro)}</p>
    ${course.units.map(u => `
      <section class="unit">
        <h2>${esc(u.title)}</h2>
        <p class="desc">${esc(u.desc)}</p>
        <ul class="lesson-list">
          ${u.lessons.length ? u.lessons.map(l => `<li><a href="#${l.id}"><span class="no">${l.id}</span>${esc(l.title)}<span class="min">${l.minutes}分</span></a></li>`).join('')
            : '<li><span class="soon">準備中（進み具合に合わせて作成）</span></li>'}
        </ul>
      </section>`).join('')}`;
}

async function showLesson(id) {
  const list = allLessons();
  const idx = list.findIndex(l => l.id === id);
  if (idx < 0) { location.hash = ''; return; }
  const l = list[idx];
  main.innerHTML = '<p>読み込み中…</p>';
  const text = await fetch(`lessons/${l.id}.md`, { cache: 'no-cache' }).then(r => r.text());
  document.title = `${l.id} ${l.title}｜PC実践教材`;
  const prev = list[idx - 1], next = list[idx + 1];
  main.innerHTML = md(text) + `
    <nav class="pager">
      ${prev ? `<a href="#${prev.id}">← ${prev.id} ${esc(prev.title)}</a>` : '<span></span>'}
      ${next ? `<a href="#${next.id}">${next.id} ${esc(next.title)} →</a>` : '<a href="#">目次へ</a>'}
    </nav>`;
  window.scrollTo(0, 0);
}

function route() {
  const id = location.hash.replace('#', '');
  if (id) showLesson(id); else showIndex();
}

fetch('lessons.json', { cache: 'no-cache' }).then(r => r.json()).then(c => {
  course = c;
  window.addEventListener('hashchange', route);
  route();
});
