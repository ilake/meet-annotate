// Asks for a store rating once the person keeps coming back to collaborate:
// a "good session" is one where another person drew and they drew at least
// MIN_STROKES strokes. The prompt needs good sessions on MIN_GOOD_DAYS
// different days (local time), so turning annotation off and on in one
// meeting does not count twice.
//
// Everyone sees the same prompt. We never ask "are you happy?" first and
// send only happy people to the store (review gating).
//
// State in chrome.storage.local[KEY]:
//   { goodDays: ['YYYY-MM-DD', ...], shows, lastShownDay, done }
// done = the person clicked "Rate" or "No thanks": never show again.
// An unanswered prompt can come back once more, on a later day.
var RatingPrompt = {
  KEY: 'ma_rate_prompt',
  REVIEW_URL: 'https://chromewebstore.google.com/detail/habdkkcijdkpidfgmibkaibhdaopfohn/reviews',
  MIN_STROKES: 3,
  MIN_GOOD_DAYS: 2,
  MAX_DAYS_KEPT: 10,
  MAX_SHOWS: 2,
  DELAY_MS: 30000,      // wait after the session qualifies
  RETRY_MS: 5000,       // if the person is drawing at that moment

  _counted: false,      // this session already counted as a good session
  _timer: null,
  _el: null,

  // Local date as YYYY-MM-DD.
  _today() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  },

  reset() {
    this.teardown();
    this._counted = false;
  },

  _load(cb) {
    try {
      chrome.storage.local.get(this.KEY, (res) => {
        const st = Object.assign({ goodDays: [], shows: 0, lastShownDay: null, done: false }, (res || {})[this.KEY]);
        if (!Array.isArray(st.goodDays)) st.goodDays = [];
        cb(st);
      });
    } catch (e) { /* no storage: never show */ }
  },

  _save(st) {
    try { chrome.storage.local.set({ [this.KEY]: st }); } catch (e) {}
  },

  // Called by SessionTracker after each own stroke and each new peer.
  check(tracker) {
    if (this._counted || tracker.ownStrokes < this.MIN_STROKES || tracker.peers.size < 1) return;
    this._counted = true;
    const today = this._today();
    this._load((st) => {
      if (!st.goodDays.includes(today)) {
        st.goodDays = st.goodDays.concat(today).slice(-this.MAX_DAYS_KEPT);
        this._save(st);
      }
      if (!this._canShow(st, today)) return;
      this._timer = setTimeout(() => this._show(tracker.sid), this.DELAY_MS);
    });
  },

  _canShow(st, today) {
    return !st.done && st.shows < this.MAX_SHOWS && st.lastShownDay !== today &&
      st.goodDays.length >= this.MIN_GOOD_DAYS;
  },

  _show(sid) {
    this._timer = null;
    const bar = typeof CanvasOverlay !== 'undefined' && CanvasOverlay.toolbar;
    if (!bar || this._el) return;
    if (DrawingEngine.isDrawing) {
      this._timer = setTimeout(() => this._show(sid), this.RETRY_MS);
      return;
    }
    // Read again: another tab may have finished it in the meantime.
    const today = this._today();
    this._load((st) => {
      if (!this._canShow(st, today) || !CanvasOverlay.toolbar || this._el) return;
      st.shows++;
      st.lastShownDay = today;
      this._save(st);

      const msg = (k) => chrome.i18n.getMessage(k);
      const el = document.createElement('div');
      el.id = 'ma-rate';
      el.innerHTML = `
        <span class="ma-rate-text"></span>
        <a class="ma-rate-yes" target="_blank" rel="noopener noreferrer"></a>
        <button type="button" class="ma-rate-no"></button>`;
      el.querySelector('.ma-rate-text').textContent = msg('rateAsk');
      const yes = el.querySelector('.ma-rate-yes');
      yes.textContent = msg('rateYes');
      yes.href = this.REVIEW_URL;
      const no = el.querySelector('.ma-rate-no');
      no.textContent = msg('rateNo');

      yes.addEventListener('click', () => this._finish(sid, 'rate_prompt_clicked'));
      no.addEventListener('click', () => this._finish(sid, 'rate_prompt_dismissed'));

      CanvasOverlay.toolbar.appendChild(el);
      this._el = el;
      Analytics.track('rate_prompt_shown', { sid, n: st.shows });
    });
  },

  _finish(sid, event) {
    this._load((st) => {
      st.done = true;
      this._save(st);
    });
    Analytics.track(event, { sid });
    this.teardown();
  },

  // Session ended or the prompt was answered. An unanswered prompt does not
  // set done, so it can come back once more (up to MAX_SHOWS).
  teardown() {
    if (this._timer) clearTimeout(this._timer);
    this._timer = null;
    if (this._el) this._el.remove();
    this._el = null;
  }
};
