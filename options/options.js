// Analytics.KEY_OPT_OUT in shared/analytics.js uses the same key.
const KEY_OPT_OUT = 'ma_analytics_opt_out';

document.querySelectorAll('[data-i18n]').forEach((el) => {
  el.textContent = chrome.i18n.getMessage(el.dataset.i18n);
});

const box = document.getElementById('share-usage');
const saved = document.getElementById('saved');

chrome.storage.local.get(KEY_OPT_OUT, (res) => {
  box.checked = !res[KEY_OPT_OUT];
});

box.addEventListener('change', () => {
  chrome.storage.local.set({ [KEY_OPT_OUT]: !box.checked }, () => {
    saved.textContent = chrome.i18n.getMessage('optSaved');
  });
});
