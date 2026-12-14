import { store, daysUntilExam, addDays } from '../store.js';
import { chapterStats, reviewIds, escapeHtml } from '../quiz.js';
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
  return () => clearInterval(t);
}
