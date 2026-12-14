import { store, daysUntilExam, addDays } from '../store.js';
import { chapterStats, reviewIds, escapeHtml, getQuestion, findSection } from '../quiz.js';
import { todaySeconds, formatHM } from '../timer.js';

function streakDays() {
  const log = store.data.studyLog;
  const studied = d => log[d] && (log[d].seconds >= 60 || log[d].answered > 0);
  let day = store.today();
  if (!studied(day)) day = addDays(day, -1);
  let n = 0;
  while (studied(day)) { n += 1; day = addDays(day, -1); }
  return n;
}

// 今日から試験前日までの目標時間の合計（分）
function remainingTargetMinutes() {
  const left = daysUntilExam();
  let total = 0;
  let day = store.today();
  for (let i = 0; i < left; i++) { total += store.targetMinutes(day); day = addDays(day, 1); }
  return total;
}

// 学習チャットに貼り付ける報告文を作る。どの問題を、どの方法で解き、正解したかがわかる形にする。
function short(text, n = 20) {
  return text.length > n ? text.slice(0, n) + '…' : text;
}

function buildReport() {
  const day = store.today();
  const log = store.data.studyLog[day] || { seconds: 0, answered: 0, correct: 0 };
  const [, m, d] = day.split('-').map(Number);
  const dow = '日月火水木金土'[new Date().getDay()];
  const lines = [`【${m}/${d}（${dow}）学習報告】`];
  lines.push(`学習時間：${formatHM(todaySeconds())}（目標${store.targetMinutes(day)}分）`);
  lines.push(log.answered
    ? `回答：${log.answered}問・正解${log.correct}問（${Math.round(log.correct / log.answered * 100)}%）`
    : '回答：0問');

  // 解いた問題を、節・復習・模試ごとにまとめる（解いた順）
  const answers = log.answers || [];
  if (answers.length) {
    const groups = new Map();
    const mockWrong = [];
    let mockTotal = 0, mockOk = 0;
    answers.forEach(a => {
      const q = getQuestion(a.id);
      if (!q) return;
      if (a.mode === 'mock') {
        mockTotal += 1;
        if (a.ok) mockOk += 1; else mockWrong.push(a.id);
        return;
      }
      let key;
      if (a.mode === 'review') key = '復習';
      else if (a.mode === 'retry') key = '解き直し';
      else {
        const f = findSection(q.section);
        key = f ? `${f.section.id} ${f.section.title}` : `第${q.chapter}章`;
      }
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(`${a.id}${a.ok ? '○' : '×'}`);
    });
    lines.push('', '■ 解いた問題（○正解 ×不正解）');
    groups.forEach((items, key) => lines.push(`${key}：${items.join(' ')}`));
    if (mockTotal) {
      lines.push(`模試：${mockTotal}問中${mockOk}問正解` + (mockWrong.length ? `（間違い：${mockWrong.join(' ')}）` : ''));
    }
  }
  const untracked = log.answered - answers.length;
  if (untracked > 0) lines.push(`※ 内訳が記録されていない回答：${untracked}問（アプリ更新前の分）`);

  // くり返し間違えている問題（今日解いたもののうち、まだ克服していないもの）
  const todayIds = [...new Set(answers.map(a => a.id))];
  const repeated = todayIds.map(id => ({ id, p: store.progressOf(id) }))
    .filter(({ p }) => p.wrongActive && p.attempts - p.correct >= 2);
  if (repeated.length) {
    lines.push('', '■ 2回以上間違えている問題');
    repeated.forEach(({ id, p }) => {
      const q = getQuestion(id);
      lines.push(`${id}（${short(q.question)}）×${p.attempts - p.correct}回`);
    });
  }

  const rest = reviewIds();
  lines.push('', `■ 復習リストの残り：${rest.length}問`);
  if (rest.length) lines.push(rest.join(' '));

  // 模試の結果（今日受けたもの）
  store.data.mockResults.filter(r => {
    const t = new Date(r.date);
    return t.getFullYear() === Number(day.slice(0, 4)) && t.getMonth() + 1 === m && t.getDate() === d;
  }).forEach(r => {
    const by = Object.keys(r.byChapter).sort().map(ch => `第${ch}章 ${r.byChapter[ch][0]}/${r.byChapter[ch][1]}`).join('／');
    lines.push('', `■ 模試の結果：${r.score}/${r.total}（${Math.round(r.score / r.total * 100)}%）`, by);
  });
  return lines.join('\n');
}

export function render(el) {
  const days = daysUntilExam();
  const today = store.today();
  const targetMin = store.targetMinutes(today);
  const holiday = store.isHoliday(today);
  const reviewCount = reviewIds().length;
  const stats = chapterStats();
  const mockSaved = store.data.mockInProgress;

  const countdown = days > 0
    ? `<div class="big-num">${days}<small>日</small></div><p class="sub">試験期間初日（${store.settings.examDate.replace(/-/g, '/')}）まで</p>`
    : `<div class="big-num small">試験期間中</div><p class="sub">これまでの学習を信じて、がんばって！</p>`;

  el.innerHTML = `
    <section class="card hero">
      <h2 class="card-title">カウントダウン</h2>
      ${countdown}
      ${days > 0 ? `<p class="sub">残りの目標学習時間：約${formatHM(remainingTargetMinutes() * 60)}</p>` : ''}
    </section>

    <section class="card">
      <h2 class="card-title">今日の学習 <span class="chip">${holiday ? '休日' : '平日'}・目標${targetMin}分</span></h2>
      <div class="today-row">
        <div><span class="stat" id="today-time">--</span><span class="stat-label">学習時間</span></div>
        <div><span class="stat">${streakDays()}<small>日</small></span><span class="stat-label">連続学習</span></div>
      </div>
      <div class="meter" role="progressbar" aria-label="今日の目標の達成度" aria-valuemin="0" aria-valuemax="100" id="today-meter"><div class="meter-fill"></div></div>
      <button class="btn block report-btn" id="report">今日の報告をコピー</button>
      <p class="hint" id="report-msg" role="status"></p>
      <textarea class="report-text" id="report-text" rows="8" readonly hidden></textarea>
    </section>

    ${mockSaved ? `<a class="btn block warn" href="#/mock/run">中断中の模擬試験を再開する</a>` : ''}

    <div class="btn-row">
      <a class="btn primary" href="#/practice">演習をはじめる</a>
      <a class="btn" href="#/review">復習（${reviewCount}問）</a>
    </div>

    <section class="card">
      <h2 class="card-title">章別の正答率</h2>
      <ul class="ch-list">
        ${stats.map(s => `
          <li>
            <div class="ch-head"><span>第${s.chapter.id}章 ${escapeHtml(s.chapter.title)}</span>
              <span class="num">${s.rate === null ? '未回答' : Math.round(s.rate * 100) + '%'}</span></div>
            <div class="meter thin"><div class="meter-fill" style="width:${s.rate === null ? 0 : Math.round(s.rate * 100)}%"></div></div>
            <div class="ch-sub">解いた問題 ${s.tried}/${s.total}</div>
          </li>`).join('')}
      </ul>
    </section>`;

  const timeEl = el.querySelector('#today-time');
  const meter = el.querySelector('#today-meter');
  const update = () => {
    const sec = todaySeconds();
    timeEl.textContent = formatHM(sec);
    const pct = Math.min(100, Math.round(sec / (targetMin * 60) * 100));
    meter.setAttribute('aria-valuenow', pct);
    meter.firstElementChild.style.width = pct + '%';
    meter.classList.toggle('done', pct >= 100);
  };
  update();
  const t = setInterval(update, 5000);

  el.querySelector('#report').addEventListener('click', async () => {
    const text = buildReport();
    const msg = el.querySelector('#report-msg');
    const area = el.querySelector('#report-text');
    try {
      await navigator.clipboard.writeText(text);
      msg.textContent = 'コピーしました。学習用のチャットに貼り付けて送ってください。';
      area.hidden = true;
    } catch {
      // コピーできない環境では、文章を表示して手動でコピーしてもらう
      area.value = text;
      area.hidden = false;
      area.select();
      msg.textContent = '自動でコピーできませんでした。下の文章を長押ししてコピーしてください。';
    }
  });
  return () => clearInterval(t);
}
