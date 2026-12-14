// 起動処理と画面切り替え（ハッシュ方式のルーター）

import { loadData } from './quiz.js';
import { startStudyTracker, flush } from './timer.js';
import * as home from './views/home.js';
import * as practice from './views/practice.js';
import * as review from './views/review.js';
import * as mock from './views/mock.js';
import * as text from './views/text.js';
import * as log from './views/log.js';

// [ハッシュの先頭部分, 画面, タイトル, ハイライトするタブ]
const routes = {
  home: [home, 'ホーム', 'home'],
  practice: [practice, '章別演習', 'practice'],
  review: [review, '復習', 'practice'],
  mock: [mock, '模擬試験', 'mock'],
  text: [text, 'テキスト', 'text'],
  log: [log, '学習記録', 'log']
};

const viewEl = document.getElementById('view');
const titleEl = document.getElementById('page-title');
let cleanup = null;

function route() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const name = routes[parts[0]] ? parts[0] : 'home';
  const [mod, title, tab] = routes[name];

  if (typeof cleanup === 'function') cleanup();
  cleanup = null;

  titleEl.textContent = title;
  document.querySelectorAll('.tabbar a').forEach(a =>
    a.classList.toggle('active', a.dataset.tab === tab));
  // 画面ごとに新しい要素を作り、前の画面のイベントリスナーが残らないようにする
  const host = document.createElement('div');
  viewEl.replaceChildren(host);
  window.scrollTo(0, 0);
  cleanup = mod.render(host, parts.slice(1), { setTitle: t => { titleEl.textContent = t; } });
}

async function main() {
  try {
    await loadData();
  } catch (e) {
    viewEl.innerHTML = `<div class="card"><p>問題データを読み込めませんでした。通信状態を確認して再読み込みしてください。</p></div>`;
    return;
  }
  startStudyTracker();
  window.addEventListener('hashchange', route);
  window.addEventListener('pagehide', flush);
  route();

  if ('serviceWorker' in navigator) {
    // 新しい版に切り替わったら、一度だけ画面を読み込み直す（初回インストール時は除く）
    const hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloaded) return;
      reloaded = true;
      flush();
      location.reload();
    });
    navigator.serviceWorker.register('sw.js').then(reg => {
      // アプリに戻ってくるたびに、新しい版がないか確認する
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') reg.update().catch(() => {});
      });
    }).catch(() => {});
  }
}

main();
