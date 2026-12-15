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

// 前回「今日の報告をコピー」を押したところから後の分だけで、報告文を作る。
// 返り値の mark は、コピーできたときに区切りとして保存する。
function buildReport() {
  const day = store.today();
  const log = store.data.studyLog[day] || { seconds: 0, answered: 0, correct: 0 };
  const reports = log.reports || [];
  const prev = reports[reports.length - 1] || { at: 0, answersIdx: 0, answered: 0, correct: 0, seconds: 0 };
  const answers = log.answers || [];
  const nowSec = todaySeconds();
  const seg = {
    answers: answers.slice(prev.answersIdx),
    answered: log.answered - prev.answered,
    correct: log.correct - prev.correct,
    seconds: Math.max(0, nowSec - prev.seconds),
  };
  // 前回の報告から何もしていなければ、前回の報告をもう一度出す（押し直し・貼り損ね用）
  if (reports.length && seg.answered === 0 && seg.seconds < 60 && prev.text) {
    return { text: prev.text, mark: null, again: true };
  }
  const no = reports.length + 1;
  const [, m, d] = day.split('-').map(Number);
  const dow = '日月火水木金土'[new Date().getDay()];
  const lines = [`【${m}/${d}（${dow}）学習報告・${no}回目】`];
  lines.push(`学習時間：${formatHM(seg.seconds)}`);
  lines.push(seg.answered
    ? `回答：${seg.answered}問・正解${seg.correct}問（${Math.round(seg.correct / seg.answered * 100)}%）`
    : '回答：0問');

  // 解いた問題を、節・復習・模試ごとにまとめる（解いた順）
  if (seg.answers.length) {
    const groups = new Map();
    const mockWrong = [];
    let mockTotal = 0, mockOk = 0;
    seg.answers.forEach(a => {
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
  const untracked = seg.answered - seg.answers.length;
  if (untracked > 0) lines.push(`※ 内訳が記録されていない回答：${untracked}問（アプリ更新前の分）`);

  // くり返し間違えている問題（今回解いたもののうち、まだ克服していないもの）
  const segIds = [...new Set(seg.answers.map(a => a.id))];
  const repeated = segIds.map(id => ({ id, p: store.progressOf(id) }))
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

  // 模試の結果（前回の報告より後に受けたもの）
  store.data.mockResults.filter(r => {
    const t = new Date(r.date);
    return t.getTime() > prev.at && t.toDateString() === new Date().toDateString();
  }).forEach(r => {
    const by = Object.keys(r.byChapter).sort().map(ch => `第${ch}章 ${r.byChapter[ch][0]}/${r.byChapter[ch][1]}`).join('／');
    lines.push('', `■ 模試の結果：${r.score}/${r.total}（${Math.round(r.score / r.total * 100)}%）`, by);
  });

  // 今日の合計（何回かに分けて報告した日のため）
  if (reports.length) {
    const rate = log.answered ? `（${Math.round(log.correct / log.answered * 100)}%）` : '';
    lines.push('', `■ 今日の合計：${formatHM(nowSec)}（目標${store.targetMinutes(day)}分）・${log.answered}問中${log.correct}問正解${rate}`);
  }
  const text = lines.join('\n');
  return {
    text,
    mark: { at: Date.now(), answersIdx: answers.length, answered: log.answered, correct: log.correct, seconds: nowSec, text },
  };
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
      <p class="hint">押すたびに、前回押してから後に解いた分だけを報告にします。</p>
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
    const { text, mark, again } = buildReport();
    const msg = el.querySelector('#report-msg');
    const area = el.querySelector('#report-text');
    // ここで区切る：次の報告は、この後に解いた分だけになる
    if (mark) store.markReport(mark);
    const note = again ? '前回の報告から学習していないので、前回の報告をもう一度出しました。' : '';
    try {
      await navigator.clipboard.writeText(text);
      msg.textContent = note + 'コピーしました。学習用のチャットに貼り付けて送ってください。';
      area.hidden = true;
    } catch {
      // コピーできない環境では、文章を表示して手動でコピーしてもらう
      area.value = text;
      area.hidden = false;
      area.select();
      msg.textContent = note + '自動でコピーできませんでした。下の文章を長押ししてコピーしてください。';
    }
  });
  return () => clearInterval(t);
}
