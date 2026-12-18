// 問題データの読み込み・出題・採点（演習・復習・模試で共通）

let questions = [];
let chapters = [];

export async function loadData() {
  const [q, c] = await Promise.all([
    fetch('data/questions.json').then(r => r.json()),
    fetch('data/chapters.json').then(r => r.json())
  ]);
  questions = q;
  chapters = c.chapters;
}

export const getQuestions = () => questions;

// 模試専用の問題（pool: "mock"）は、模試で一度出るまで演習・復習・テキストに出さない。
// 初めて見る問題で実力を測るため。
export const isLockedForPractice = q => q.pool === 'mock' && store.progressOf(q.id).attempts === 0;
export const getPracticeQuestions = () => questions.filter(q => !isLockedForPractice(q));
export const getFreshMockQuestions = () => questions.filter(isLockedForPractice);
export const getChapters = () => chapters;
export const getQuestion = id => questions.find(q => q.id === id);
export const getChapter = id => chapters.find(c => c.id === id);

export function findSection(secId) {
  for (const ch of chapters) {
    const s = ch.sections.find(s => s.id === secId);
    if (s) return { chapter: ch, section: s };
  }
  return null;
}

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// 1問ぶんの出題データを作る。選択肢の表示順は毎回並べ替える（位置で覚えるのを防ぐ）。
export function makeItem(id) {
  const q = getQuestion(id);
  return { id, order: shuffle(q.choices.map((_, i) => i)) };
}

// selected は元の選択肢番号の配列。正解をすべて選び、余計なものを選んでいないときだけ正解。
export function isCorrect(q, selected) {
  if (!selected || selected.length !== q.answer.length) return false;
  return q.answer.every(a => selected.includes(a));
}

export function selectCountOf(q) {
  return q.type === 'multi' ? (q.selectCount || q.answer.length) : 1;
}

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const LABELS = ['ア', 'イ', 'ウ', 'エ', 'オ', 'カ'];

// 問題文と選択肢のHTML。reveal=true なら正誤の色分けを付ける。
export function renderQuestionHtml(item, selected, { reveal = false, number = null } = {}) {
  const q = getQuestion(item.id);
  const multi = q.type === 'multi';
  const ch = getChapter(q.chapter);
  const badge = multi
    ? `<span class="badge multi">複数選択：${selectCountOf(q)}つ選ぶ</span>`
    : `<span class="badge">1つ選ぶ</span>`;
  const choices = item.order.map((orig, pos) => {
    const checked = selected.includes(orig);
    let cls = 'choice';
    if (checked) cls += ' selected';
    if (reveal) {
      if (q.answer.includes(orig)) cls += ' correct';
      else if (checked) cls += ' wrong';
    }
    return `<label class="${cls}">
      <input type="${multi ? 'checkbox' : 'radio'}" name="choice" value="${orig}" ${checked ? 'checked' : ''} ${reveal ? 'disabled' : ''}>
      <span class="lbl">${LABELS[pos]}</span>
      <span class="txt">${escapeHtml(q.choices[orig])}</span>
    </label>`;
  }).join('');
  return `
    <div class="q-meta">${number ? `<span class="qnum">問${number}</span>` : ''}<span class="chip">第${q.chapter}章 ${escapeHtml(ch ? ch.title : '')}</span>${badge}</div>
    <p class="q-text">${escapeHtml(q.question)}</p>
    <div class="choices">${choices}</div>`;
}

// 正解の選択肢ラベル（表示順に基づく）
export function answerLabels(item) {
  const q = getQuestion(item.id);
  return item.order.map((orig, pos) => q.answer.includes(orig) ? LABELS[pos] : null).filter(Boolean).join('・');
}

// 選択肢のクリックを処理し、新しい選択状態を返す
export function readSelection(container) {
  return [...container.querySelectorAll('input[name=choice]:checked')].map(el => Number(el.value));
}

// 章ごとの集計：解いた問題数・累計の正答率
import { store } from './store.js';

export function chapterStats() {
  return chapters.map(ch => {
    const qs = getPracticeQuestions().filter(q => q.chapter === ch.id);
    let attempts = 0, correct = 0, tried = 0;
    qs.forEach(q => {
      const p = store.progressOf(q.id);
      attempts += p.attempts;
      correct += p.correct;
      if (p.attempts > 0) tried += 1;
    });
    return { chapter: ch, total: qs.length, tried, attempts, correct, rate: attempts ? correct / attempts : null };
  });
}

export function reviewIds() {
  return questions.filter(q => {
    const p = store.progressOf(q.id);
    return p.wrongActive || p.bookmarked;
  }).map(q => q.id);
}
