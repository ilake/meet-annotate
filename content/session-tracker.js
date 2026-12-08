// Counts what happens in one annotation session (icon click ON until OFF or
// page close) and reports it through Analytics. Holds no drawings or URLs.
var SessionTracker = {
  sid: null,
  startedAt: 0,
  meet: false,
  ownStrokes: 0,
  peers: null,      // Set of other people's userIds seen in this session
  tools: null,      // own strokes per tool, e.g. { pen: 3, laser: 1 }
  undos: 0,
  clears: 0,
  ended: false,
  _syncErrorSent: false,

  start() {
    this.sid = 's-' + Math.random().toString(36).slice(2, 10);
    this.startedAt = Date.now();
    this.meet = location.hostname === 'meet.google.com';
    this.ownStrokes = 0;
    this.peers = new Set();
    this.tools = {};
    this.undos = 0;
    this.clears = 0;
    this.ended = false;
    this._syncErrorSent = false;
    RatingPrompt.reset();
    Analytics.track('open', { sid: this.sid, meet: this.meet });
  },

  TOOLS: ['pen', 'eraser', 'line', 'arrow', 'rect', 'text', 'laser'],

  ownStroke(tool) {
    if (!this.sid || this.ended) return;
    this.ownStrokes++;
    const t = this.TOOLS.includes(tool) ? tool : 'other';
    this.tools[t] = (this.tools[t] || 0) + 1;
    if (this.ownStrokes === 1) {
      Analytics.track('first_stroke', {
        sid: this.sid, meet: this.meet,
        secs: (Date.now() - this.startedAt) / 1000
      });
    }
    RatingPrompt.check(this);
  },

  undo() { if (this.sid && !this.ended) this.undos++; },
  clear() { if (this.sid && !this.ended) this.clears++; },

  peerStroke(userId) {
    if (!this.sid || this.ended || !userId || this.peers.has(userId)) return;
    this.peers.add(userId);
    if (this.peers.size === 1) {
      Analytics.track('peer_joined', { sid: this.sid, meet: this.meet });
    }
    RatingPrompt.check(this);
  },

  // One error event per session is enough to count how often sync breaks.
  syncError(kind) {
    if (!this.sid || this.ended || this._syncErrorSent) return;
    this._syncErrorSent = true;
    Analytics.track('error', { sid: this.sid, where: kind });
  },

  // reason: 'off' (icon), 'close' (toolbar button) or 'unload' (page closed).
  end(reason) {
    if (!this.sid || this.ended) return;
    this.ended = true;
    RatingPrompt.teardown();
    const props = {
      sid: this.sid,
      meet: this.meet,
      reason,
      secs: (Date.now() - this.startedAt) / 1000,
      strokes: this.ownStrokes,
      peers: this.peers.size,
      undos: this.undos,
      clears: this.clears
    };
    // Feature use: t_pen, t_laser, ... (only tools used at least once)
    Object.keys(this.tools).forEach((t) => { props['t_' + t] = this.tools[t]; });
    if (reason === 'unload') Analytics.trackNow('session_end', props);
    else Analytics.track('session_end', props);
  }
};
