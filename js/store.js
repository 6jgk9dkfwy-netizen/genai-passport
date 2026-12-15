// localStorage への読み書きと、日付まわりのユーティリティ

const KEY = 'gap-data-v1';

const DEFAULT_SETTINGS = {
  examDate: '2027-02-01',
  weekdayMinutes: 60,
  holidayMinutes: 30,
  // 年末年始と成人の日（2027/1/11）を休日扱い。設定画面で変更可能。
  holidays: [
    '2026-12-29', '2026-12-30', '2026-12-31',
    '2027-01-01', '2027-01-02', '2027-01-03',
    '2027-01-11'
  ]
};

function fresh() {
  return { progress: {}, studyLog: {}, mockResults: [], mockInProgress: null, settings: { ...DEFAULT_SETTINGS } };
}

let data = load();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fresh();
    const d = JSON.parse(raw);
    const base = fresh();
    return { ...base, ...d, settings: { ...base.settings, ...(d.settings || {}) } };
  } catch {
    return fresh();
  }
}

export function save() {
  localStorage.setItem(KEY, JSON.stringify(data));
}

export const store = {
  get data() { return data; },
  get settings() { return data.settings; },

  progressOf(id) {
    return data.progress[id] || { attempts: 0, correct: 0, lastResult: null, streak: 0, wrongActive: false, bookmarked: false };
  },

  // 1問の解答結果を記録する。2回連続正解で「克服済み」として復習リストから外す。
  recordAnswer(id, isCorrect, chapter, mode = 'practice') {
    const p = { ...this.progressOf(id) };
    p.attempts += 1;
    if (isCorrect) {
      p.correct += 1;
      p.streak += 1;
      if (p.streak >= 2) p.wrongActive = false;
    } else {
      p.streak = 0;
      p.wrongActive = true;
    }
    p.lastResult = isCorrect;
    data.progress[id] = p;

    const day = this.today();
    const log = data.studyLog[day] || { seconds: 0, answered: 0, correct: 0 };
    log.answered += 1;
    if (isCorrect) log.correct += 1;
    // 報告用：章ごとの成績と、その日に間違えた問題
    if (chapter) {
      log.byChapter = log.byChapter || {};
      const c = log.byChapter[chapter] || [0, 0];
      c[1] += 1;
      if (isCorrect) c[0] += 1;
      log.byChapter[chapter] = c;
    }
    // 報告用：1問ずつの解答（どの問題を、どの方法で解き、正解したか）
    log.answers = log.answers || [];
    log.answers.push({ id, ok: isCorrect, mode });
    log.wrong = log.wrong || [];
    if (!isCorrect && !log.wrong.includes(id)) log.wrong.push(id);
    data.studyLog[day] = log;
    save();
  },

  toggleBookmark(id) {
    const p = { ...this.progressOf(id) };
    p.bookmarked = !p.bookmarked;
    data.progress[id] = p;
    save();
    return p.bookmarked;
  },

  addStudySeconds(sec) {
    const day = this.today();
    const log = data.studyLog[day] || { seconds: 0, answered: 0, correct: 0 };
    log.seconds += sec;
    data.studyLog[day] = log;
    save();
  },

  // 報告の区切り：「今日の報告をコピー」を押した時点を記録する。
  // 次の報告には、この区切りより後に解いた分だけを出す。
  markReport(mark) {
    const day = this.today();
    const log = data.studyLog[day] || { seconds: 0, answered: 0, correct: 0 };
    log.reports = log.reports || [];
    log.reports.push(mark);
    data.studyLog[day] = log;
    save();
  },

  addMockResult(r) {
    data.mockResults.push(r);
    data.mockInProgress = null;
    save();
  },

  setMockInProgress(m) {
    data.mockInProgress = m;
    save();
  },

  updateSettings(patch) {
    data.settings = { ...data.settings, ...patch };
    save();
  },

  reset() {
    data = fresh();
    save();
  },

  exportJSON() {
    return JSON.stringify(data, null, 2);
  },

  importJSON(text) {
    const d = JSON.parse(text);
    if (!d || typeof d !== 'object' || !d.progress || !d.studyLog) throw new Error('形式が正しくありません');
    localStorage.setItem(KEY, JSON.stringify(d));
    data = load();
  },

  today() { return ymd(new Date()); },

  isHoliday(dateStr) {
    const d = parseYmd(dateStr);
    const dow = d.getDay();
    return dow === 0 || dow === 6 || data.settings.holidays.includes(dateStr);
  },

  targetMinutes(dateStr) {
    return this.isHoliday(dateStr) ? data.settings.holidayMinutes : data.settings.weekdayMinutes;
  }
};

export function ymd(d) {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export function parseYmd(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(dateStr, n) {
  const d = parseYmd(dateStr);
  d.setDate(d.getDate() + n);
  return ymd(d);
}

// 試験期間初日までの残り日数
export function daysUntilExam() {
  const today = parseYmd(store.today());
  const exam = parseYmd(store.settings.examDate);
  return Math.round((exam - today) / 86400000);
}
