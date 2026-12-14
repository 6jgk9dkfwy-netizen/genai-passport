import { store, addDays, parseYmd, daysUntilExam } from '../store.js';
import { chapterStats, escapeHtml } from '../quiz.js';
import { flush, formatHM } from '../timer.js';

const DAYS = 14;

// 学習開始日（最初に記録がある日）から試験前日までの目標時間の合計（秒）
function planSeconds() {
  const days = Object.keys(store.data.studyLog).sort();
  let day = days[0] && days[0] < store.today() ? days[0] : store.today();
  const end = store.settings.examDate;
  let total = 0;
  while (day < end) { total += store.targetMinutes(day) * 60; day = addDays(day, 1); }
  return total;
}

function barChart(rows) {
  const W = 340, H = 170, padL = 30, padB = 24, padT = 10;
  const plotW = W - padL - 6, plotH = H - padB - padT;
  const maxMin = Math.max(60, ...rows.map(r => r.min), ...rows.map(r => r.target));
  const top = Math.ceil(maxMin / 30) * 30;
  const y = v => padT + plotH - (v / top) * plotH;
  const slot = plotW / rows.length;
  const bw = Math.min(14, slot - 6);
  const ticks = [];
  for (let v = 0; v <= top; v += top > 120 ? 60 : 30) ticks.push(v);

  const bars = rows.map((r, i) => {
    const x = padL + i * slot + (slot - bw) / 2;
    const h = Math.max(0, (r.min / top) * plotH);
    const rad = Math.min(4, h / 2, bw / 2);
    const yb = padT + plotH;
    // 上側だけ角丸の棒
    const path = h > 0
      ? `M${x},${yb} V${yb - h + rad} Q${x},${yb - h} ${x + rad},${yb - h} H${x + bw - rad} Q${x + bw},${yb - h} ${x + bw},${yb - h + rad} V${yb} Z`
      : '';
    const met = r.min >= r.target;
    return `<g class="bar-g">
      <rect class="hit" x="${padL + i * slot}" y="${padT}" width="${slot}" height="${plotH}" fill="transparent"></rect>
      ${path ? `<path class="bar ${met ? 'met' : ''}" d="${path}"></path>` : ''}
      <line class="target" x1="${padL + i * slot + 1}" x2="${padL + (i + 1) * slot - 1}" y1="${y(r.target)}" y2="${y(r.target)}"></line>
      <title>${r.label}：${r.min}分（目標${r.target}分）</title>
      ${i % 2 === rows.length % 2 ? '' : `<text class="axis" x="${padL + i * slot + slot / 2}" y="${H - 6}" text-anchor="middle">${r.short}</text>`}
    </g>`;
  }).join('');

  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="直近${DAYS}日の学習時間（分）">
    ${ticks.map(v => `<line class="grid" x1="${padL}" x2="${W - 6}" y1="${y(v)}" y2="${y(v)}"></line><text class="axis" x="${padL - 4}" y="${y(v) + 3}" text-anchor="end">${v}</text>`).join('')}
    ${bars}
  </svg>`;
}

export function render(el) {
  flush();
  const log = store.data.studyLog;
  const totalSec = Object.values(log).reduce((a, d) => a + d.seconds, 0);
  const totalAns = Object.values(log).reduce((a, d) => a + d.answered, 0);
  const totalOk = Object.values(log).reduce((a, d) => a + d.correct, 0);
  const plan = planSeconds();

  const rows = [];
  for (let i = DAYS - 1; i >= 0; i--) {
    const d = addDays(store.today(), -i);
    const e = log[d] || { seconds: 0, answered: 0, correct: 0 };
    const dt = parseYmd(d);
    rows.push({
      date: d, min: Math.floor(e.seconds / 60), target: store.targetMinutes(d),
      answered: e.answered, correct: e.correct,
      label: `${dt.getMonth() + 1}/${dt.getDate()}(${'日月火水木金土'[dt.getDay()]})`,
      short: `${dt.getMonth() + 1}/${dt.getDate()}`
    });
  }

  const stats = chapterStats();
  const s = store.settings;

  el.innerHTML = `
    <div class="tiles">
      <div class="tile"><span class="stat">${formatHM(totalSec)}</span><span class="stat-label">累計学習時間</span></div>
      <div class="tile"><span class="stat">${plan ? Math.min(100, Math.round(totalSec / plan * 100)) : 0}<small>%</small></span><span class="stat-label">計画（${formatHM(plan)}）の達成率</span></div>
      <div class="tile"><span class="stat">${totalAns}<small>問</small></span><span class="stat-label">累計回答数</span></div>
      <div class="tile"><span class="stat">${totalAns ? Math.round(totalOk / totalAns * 100) : '-'}<small>%</small></span><span class="stat-label">累計正答率</span></div>
    </div>

    <section class="card">
      <h2 class="card-title">直近${DAYS}日の学習時間</h2>
      ${barChart(rows)}
      <p class="legend"><span class="key bar-key"></span>学習時間（分）<span class="key met-key"></span>目標達成<span class="key line-key"></span>目標</p>
      <details><summary>表で見る</summary>
        <table class="tbl"><thead><tr><th>日付</th><th>時間</th><th>目標</th><th>回答</th><th>正答率</th></tr></thead>
        <tbody>${rows.slice().reverse().map(r => `<tr><td>${r.label}</td><td>${r.min}分</td><td>${r.target}分</td><td>${r.answered}</td><td>${r.answered ? Math.round(r.correct / r.answered * 100) + '%' : '-'}</td></tr>`).join('')}</tbody></table>
      </details>
    </section>

    <section class="card">
      <h2 class="card-title">章別の正答率</h2>
      <table class="tbl"><thead><tr><th>章</th><th>解いた問題</th><th>正答率</th></tr></thead>
      <tbody>${stats.map(c => `<tr><td>第${c.chapter.id}章 ${escapeHtml(c.chapter.title)}</td><td>${c.tried}/${c.total}</td><td>${c.rate === null ? '-' : Math.round(c.rate * 100) + '%'}</td></tr>`).join('')}</tbody></table>
    </section>

    <section class="card">
      <h2 class="card-title">設定</h2>
      <label class="field">試験期間の初日<input type="date" id="exam" value="${s.examDate}"></label>
      <label class="field">平日の目標（分）<input type="number" id="wd" min="5" step="5" value="${s.weekdayMinutes}"></label>
      <label class="field">休日の目標（分）<input type="number" id="hd" min="5" step="5" value="${s.holidayMinutes}"></label>
      <label class="field">休日扱いにする日（土日以外。1行に1日、YYYY-MM-DD）
        <textarea id="hol" rows="5">${s.holidays.join('\n')}</textarea></label>
      <button class="btn primary block" id="save">設定を保存</button>
      <p class="hint" id="saved" role="status"></p>
    </section>

    <section class="card">
      <h2 class="card-title">データ</h2>
      <p class="hint">学習データはこの端末のブラウザ内だけに保存されています。機種変更の前などにエクスポートしてください。</p>
      <div class="btn-row">
        <button class="btn" id="export">エクスポート</button>
        <label class="btn">インポート<input type="file" id="import" accept="application/json" hidden></label>
      </div>
      <button class="btn danger block" id="reset">学習データをすべて消去</button>
    </section>
    <p class="hint center">残り${Math.max(0, daysUntilExam())}日</p>`;

  el.querySelector('#save').addEventListener('click', () => {
    const holidays = el.querySelector('#hol').value.split(/\s+/).filter(x => /^\d{4}-\d{2}-\d{2}$/.test(x));
    const wd = Number(el.querySelector('#wd').value), hd = Number(el.querySelector('#hd').value);
    const exam = el.querySelector('#exam').value;
    store.updateSettings({
      examDate: exam || s.examDate,
      weekdayMinutes: wd > 0 ? wd : s.weekdayMinutes,
      holidayMinutes: hd > 0 ? hd : s.holidayMinutes,
      holidays
    });
    el.querySelector('#saved').textContent = '保存しました。';
  });

  el.querySelector('#export').addEventListener('click', () => {
    const blob = new Blob([store.exportJSON()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `genai-passport-${store.today()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  });

  el.querySelector('#import').addEventListener('change', async e => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      store.importJSON(await f.text());
      alert('読み込みました。');
      render(el);
    } catch (err) {
      alert('読み込めませんでした：' + err.message);
    }
  });

  el.querySelector('#reset').addEventListener('click', () => {
    if (confirm('学習記録・復習リスト・模試の結果をすべて消去します。元に戻せません。よろしいですか？')) {
      store.reset();
      render(el);
    }
  });
}
