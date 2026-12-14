// 学習時間の自動計測と、模試のカウントダウンタイマー

import { store } from './store.js';

const IDLE_LIMIT_MS = 5 * 60 * 1000; // 5分間操作がなければ計測を止める（テキストを読む時間を考慮）
let lastActivity = Date.now();
let pending = 0;

export function startStudyTracker() {
  const mark = () => { lastActivity = Date.now(); };
  ['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach(ev =>
    window.addEventListener(ev, mark, { passive: true, capture: true }));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') mark();
    else flush();
  });

  setInterval(() => {
    const active = document.visibilityState === 'visible' && Date.now() - lastActivity < IDLE_LIMIT_MS;
    if (active) pending += 1;
    if (pending >= 10) flush();
  }, 1000);
}

export function flush() {
  if (pending > 0) {
    store.addStudySeconds(pending);
    pending = 0;
  }
}

// 模試を解いている間は、操作がなくても学習中とみなす
export function keepAlive() { lastActivity = Date.now(); }

// 今日の学習秒数（まだ保存していない分を含む）
export function todaySeconds() {
  const log = store.data.studyLog[store.today()];
  return (log ? log.seconds : 0) + pending;
}

export function formatMMSS(sec) {
  sec = Math.max(0, Math.floor(sec));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatHM(sec) {
  const totalMin = Math.floor(sec / 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h > 0 ? `${h}時間${m}分` : `${m}分`;
}
