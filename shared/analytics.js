// Anonymous usage events. Loaded in the service worker (importScripts) and in
// the page (content script). Sends only event names, counts, durations and
// booleans. Never sends URLs, room IDs, page content or drawings.
//
// Events are written to Firebase: /analytics/events/<YYYY-MM-DD>/<pushId>.
// The user can turn this off in the extension's Options page.

var Analytics = {
  KEY_INSTALL_ID: 'ma_install_id',
  KEY_OPT_OUT: 'ma_analytics_opt_out',

  _state: null,   // { iid, optOut } after load()
  _loading: null,

  _newId() {
    return 'i-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  },

  // Reads (and if needed, creates) the install ID and the opt-out flag.
  load() {
    if (this._loading) return this._loading;
    this._loading = new Promise((resolve) => {
      try {
        chrome.storage.local.get([this.KEY_INSTALL_ID, this.KEY_OPT_OUT], (res) => {
          res = res || {};
          let iid = res[this.KEY_INSTALL_ID];
          if (!iid) {
            iid = this._newId();
            chrome.storage.local.set({ [this.KEY_INSTALL_ID]: iid });
          }
          this._state = { iid, optOut: !!res[this.KEY_OPT_OUT] };
          resolve(this._state);
        });
      } catch (e) {
        // No storage access: send nothing.
        this._state = { iid: null, optOut: true };
        resolve(this._state);
      }
    });
    return this._loading;
  },

  // Keeps only numbers, booleans and short strings, so nothing sensitive leaks in.
  _clean(props) {
    const out = {};
    Object.keys(props || {}).forEach((k) => {
      const v = props[k];
      if (typeof v === 'number' && isFinite(v)) out[k] = Math.round(v);
      else if (typeof v === 'boolean') out[k] = v;
      else if (typeof v === 'string' && v.length <= 40) out[k] = v;
    });
    return out;
  },

  _send(name, props, opts) {
    const st = this._state;
    if (!st || st.optOut || !st.iid) return;
    const day = new Date().toISOString().slice(0, 10);
    const body = Object.assign(this._clean(props), {
      e: name,
      iid: st.iid,
      v: chrome.runtime.getManifest().version,
      ts: { '.sv': 'timestamp' }
    });
    const url = `${FIREBASE_CONFIG.databaseUrl}/analytics/events/${day}.json`;
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      keepalive: !!(opts && opts.keepalive)
    }).catch(() => {});
  },

  // Normal use. Waits for load() if it has not finished yet.
  track(name, props) {
    if (this._state) return this._send(name, props);
    this.load().then(() => this._send(name, props));
  },

  // For beforeunload: must send now, cannot wait. Dropped if load() has not finished.
  trackNow(name, props) {
    this._send(name, props, { keepalive: true });
  }
};
