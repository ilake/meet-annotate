// English fallback for toolbar text (used if chrome.i18n has no message).
var OverlayText = {
  "tbDrawing": "Drawing",
  "tbBrowsing": "Browsing",
  "tbDrawingTip": "Drawing is ON. Click to use the page normally (click, scroll, type).",
  "tbBrowsingTip": "Browsing. Click to draw again.",
  "tbPen": "Pen",
  "tbEraser": "Eraser",
  "tbLine": "Line",
  "tbArrow": "Arrow",
  "tbRect": "Rectangle",
  "tbText": "Text",
  "tbLaser": "Laser Pointer (fades in 2s)",
  "tbWidth": "Stroke Width",
  "tbUndo": "Undo (Ctrl+Z)",
  "tbClear": "Clear my drawings",
  "tbClose": "Close Annotate Together",
  "textPrompt": "Enter text:"
};

var CanvasOverlay = {
  canvas: null,
  ctx: null,
  targetVideo: null,
  toolbar: null,
  isActive: false,
  drawingEnabled: false,
  _positionInterval: null,

  // 全螢幕模式（任何網頁）
  createFullscreen() {
    if (this.isActive) this.destroy();

    this.canvas = document.createElement('canvas');
    this.canvas.id = 'ma-canvas';
    document.body.appendChild(this.canvas);

    this.ctx = this.canvas.getContext('2d');
    this._syncFullscreen();
    this._createToolbar();
    this.enableDrawing();

    window.addEventListener('resize', this._resizeHandler = () => this._syncFullscreen());
    this.isActive = true;
    console.log('[ScreenAnnotate] Canvas overlay created');
  },

  // 追蹤 video 模式（Google Meet 等）
  create(videoElement) {
    if (this.isActive) this.destroy();

    this.targetVideo = videoElement;
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'ma-canvas';
    document.body.appendChild(this.canvas);

    this.ctx = this.canvas.getContext('2d');
    this._syncPosition();
    this._createToolbar();
    this.enableDrawing();

    this._positionInterval = setInterval(() => this._syncPosition(), 1000);
    window.addEventListener('resize', this._resizeHandler = () => this._syncPosition());
    this.isActive = true;
  },

  _syncFullscreen() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = window.devicePixelRatio || 1;

    this.canvas.style.cssText = `
      position: fixed; top: 0; left: 0;
      width: ${w}px; height: ${h}px;
      z-index: 10000;
      pointer-events: ${this.drawingEnabled ? 'auto' : 'none'};
      cursor: ${this.drawingEnabled ? 'crosshair' : 'default'};
      touch-action: none;
    `;

    const newW = Math.round(w * dpr);
    const newH = Math.round(h * dpr);
    if (this.canvas.width !== newW || this.canvas.height !== newH) {
      this.canvas.width = newW;
      this.canvas.height = newH;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      DrawingEngine.redrawAll(this.ctx, this.canvas.width, this.canvas.height);
    }
  },

  _syncPosition() {
    if (!this.targetVideo) return;
    const rect = this.targetVideo.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;

    this.canvas.style.cssText = `
      position: fixed;
      top: ${rect.top}px; left: ${rect.left}px;
      width: ${rect.width}px; height: ${rect.height}px;
      z-index: 10000;
      pointer-events: ${this.drawingEnabled ? 'auto' : 'none'};
      cursor: ${this.drawingEnabled ? 'crosshair' : 'default'};
      touch-action: none;
    `;

    const newW = Math.round(rect.width * dpr);
    const newH = Math.round(rect.height * dpr);
    if (this.canvas.width !== newW || this.canvas.height !== newH) {
      this.canvas.width = newW;
      this.canvas.height = newH;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      DrawingEngine.redrawAll(this.ctx, this.canvas.width, this.canvas.height);
    }
  },

  enableDrawing() {
    this.drawingEnabled = true;
    if (this.canvas) {
      this.canvas.style.pointerEvents = 'auto';
      this.canvas.style.cursor = 'crosshair';
    }
    this._updateToggleBtn();
    console.log('[MeetAnnotate] Drawing enabled');
  },

  disableDrawing() {
    this.drawingEnabled = false;
    if (this.canvas) {
      this.canvas.style.pointerEvents = 'none';
      this.canvas.style.cursor = 'default';
    }
    this._updateToggleBtn();
    console.log('[MeetAnnotate] Drawing disabled');
  },

  toggleDrawing() {
    if (this.drawingEnabled) {
      this.disableDrawing();
    } else {
      this.enableDrawing();
    }
  },

  _updateToggleBtn() {
    const btn = document.getElementById('ma-toggle');
    if (btn) {
      btn.classList.toggle('ma-active', this.drawingEnabled);
      const t = (k) => this._t(k);
      btn.title = this.drawingEnabled ? t('tbDrawingTip') : t('tbBrowsingTip');
      const label = btn.querySelector('.ma-toggle-label');
      if (label) label.textContent = this.drawingEnabled ? t('tbDrawing') : t('tbBrowsing');
    }
  },

  // Localized UI text. English fallback if the message is missing.
  _t(key) {
    return (chrome.i18n && chrome.i18n.getMessage(key)) || OverlayText[key] || key;
  },

  _createToolbar() {
    const t = (k) => this._t(k);
    this.toolbar = document.createElement('div');
    this.toolbar.id = 'ma-toolbar';

    const colorBtns = COLORS.map((c, i) =>
      `<button class="ma-color${i === 0 ? ' ma-color-active' : ''}" data-color="${c}" style="background:${c}" title="${c}"></button>`
    ).join('');

    this.toolbar.innerHTML = `
      <span class="ma-label">Annotate Together</span>
      <div class="ma-sep"></div>
      <button id="ma-toggle" class="ma-btn ma-text-btn ma-active" title="${t('tbDrawingTip')}">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 19l7-7 3 3-7 7-3-3z"/>
          <path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/>
          <path d="M2 2l7.586 7.586"/>
          <circle cx="11" cy="11" r="2"/>
        </svg>
        <span class="ma-toggle-label">${t('tbDrawing')}</span>
      </button>
      <div class="ma-sep"></div>
      <button id="ma-pen" class="ma-btn ma-tool-active" title="${t('tbPen')}">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M3 17c2-6 4-8 6-5s3 7 6 3 4-8 6-7"/>
        </svg>
      </button>
      <button id="ma-eraser" class="ma-btn" title="${t('tbEraser')}" data-tool="eraser">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M20 20H7L3 16l9-9 8 8-4 4z"/>
          <line x1="6" y1="11" x2="13" y2="18"/>
        </svg>
      </button>
      <button id="ma-line" class="ma-btn" title="${t('tbLine')}" data-tool="line">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
          <line x1="4" y1="20" x2="20" y2="4"/>
        </svg>
      </button>
      <button id="ma-arrow" class="ma-btn" title="${t('tbArrow')}" data-tool="arrow">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <line x1="4" y1="20" x2="20" y2="4"/>
          <polyline points="10 4 20 4 20 14"/>
        </svg>
      </button>
      <button id="ma-rect" class="ma-btn" title="${t('tbRect')}" data-tool="rect">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="3" y="3" width="18" height="18" rx="2"/>
        </svg>
      </button>
      <button id="ma-text" class="ma-btn" title="${t('tbText')}" data-tool="text">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="4 7 4 4 20 4 20 7"/>
          <line x1="12" y1="4" x2="12" y2="20"/>
          <line x1="8" y1="20" x2="16" y2="20"/>
        </svg>
      </button>
      <button id="ma-laser" class="ma-btn" title="${t('tbLaser')}" data-tool="laser">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
          <circle cx="12" cy="12" r="3"/>
          <line x1="12" y1="1" x2="12" y2="4"/>
          <line x1="12" y1="20" x2="12" y2="23"/>
          <line x1="1" y1="12" x2="4" y2="12"/>
          <line x1="20" y1="12" x2="23" y2="12"/>
        </svg>
      </button>
      <div class="ma-sep"></div>
      <div id="ma-colors">${colorBtns}</div>
      <div class="ma-sep"></div>
      <input id="ma-size" type="range" min="1" max="20" value="${DEFAULTS.penWidth}" title="${t('tbWidth')}">
      <div class="ma-sep"></div>
      <button id="ma-undo" class="ma-btn" title="${t('tbUndo')}">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="1 4 1 10 7 10"/>
          <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/>
        </svg>
      </button>
      <button id="ma-clear" class="ma-btn ma-danger" title="${t('tbClear')}">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="3 6 5 6 21 6"/>
          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
        </svg>
      </button>
      <div class="ma-sep"></div>
      <button id="ma-close" class="ma-btn" title="${t('tbClose')}">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
          <line x1="5" y1="5" x2="19" y2="19"/>
          <line x1="19" y1="5" x2="5" y2="19"/>
        </svg>
      </button>
    `;

    document.body.appendChild(this.toolbar);
    this._bindToolbar();
  },

  _setActiveTool(toolName) {
    const allTools = ['ma-pen', 'ma-eraser', 'ma-line', 'ma-arrow', 'ma-rect', 'ma-text', 'ma-laser'];
    allTools.forEach(id => {
      const el = document.getElementById(id);
      if (el) el.classList.toggle('ma-tool-active', id === 'ma-' + toolName);
    });
    DrawingEngine.currentTool = toolName;
  },

  _bindToolbar() {
    document.getElementById('ma-toggle').addEventListener('click', () => this.toggleDrawing());

    // 所有工具按鈕
    ['pen', 'eraser', 'line', 'arrow', 'rect', 'text', 'laser'].forEach(tool => {
      const el = document.getElementById('ma-' + tool);
      if (el) el.addEventListener('click', () => this._setActiveTool(tool));
    });

    // 顏色
    document.querySelectorAll('#ma-colors .ma-color').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#ma-colors .ma-color').forEach(b => b.classList.remove('ma-color-active'));
        btn.classList.add('ma-color-active');
        DrawingEngine.currentColor = btn.dataset.color;
      });
    });

    // 筆寬
    document.getElementById('ma-size').addEventListener('input', (e) => {
      DrawingEngine.currentWidth = parseInt(e.target.value, 10);
    });

    // 撤銷
    document.getElementById('ma-undo').addEventListener('click', () => {
      DrawingEngine.undo();
    });

    document.getElementById('ma-clear').addEventListener('click', () => {
      DrawingEngine.clearMine();
    });

    document.getElementById('ma-close').addEventListener('click', () => {
      if (this.onClose) this.onClose();
      else this.destroy();
    });

    // 拖拉 toolbar
    this._initDrag();

    // Ctrl+Z / Cmd+Z 快捷鍵。
    // 只在「畫圖模式」且不是在輸入框裡時攔截；destroy() 會移除，不會殘留在頁面上。
    this._keyHandler = (e) => {
      if (!this.drawingEnabled) return;
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return;
      if (String(e.key).toLowerCase() !== 'z') return;
      const t = e.target;
      if (t && (t.isContentEditable || (t.closest && t.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]')))) return;
      e.preventDefault();
      DrawingEngine.undo();
    };
    document.addEventListener('keydown', this._keyHandler);
  },

  _initDrag() {
    let dragging = false;
    let offsetX = 0, offsetY = 0;

    this.toolbar.addEventListener('mousedown', (e) => {
      // 只在 toolbar 背景或 label 上觸發，不攔截按鈕
      if (e.target.closest('.ma-btn, .ma-color, #ma-size, #ma-rate')) return;
      dragging = true;
      const rect = this.toolbar.getBoundingClientRect();
      offsetX = e.clientX - rect.left;
      offsetY = e.clientY - rect.top;
      this.toolbar.style.cursor = 'grabbing';
      e.preventDefault();
    });

    this._moveHandler = (e) => {
      if (!dragging || !this.toolbar) return;
      // 切換到絕對定位
      this.toolbar.style.left = (e.clientX - offsetX) + 'px';
      this.toolbar.style.top = (e.clientY - offsetY) + 'px';
      this.toolbar.style.bottom = 'auto';
      this.toolbar.style.transform = 'none';
    };
    this._upHandler = () => {
      if (!dragging) return;
      dragging = false;
      if (this.toolbar) this.toolbar.style.cursor = 'grab';
    };
    document.addEventListener('mousemove', this._moveHandler);
    document.addEventListener('mouseup', this._upHandler);
  },

  destroy() {
    if (this.canvas && this.canvas.parentNode) this.canvas.parentNode.removeChild(this.canvas);
    if (this.toolbar && this.toolbar.parentNode) this.toolbar.parentNode.removeChild(this.toolbar);
    // 防呆：確保 DOM 元素被移除
    document.getElementById('ma-canvas')?.remove();
    document.getElementById('ma-toolbar')?.remove();
    if (this._positionInterval) clearInterval(this._positionInterval);
    if (this._resizeHandler) window.removeEventListener('resize', this._resizeHandler);
    // 這些監聽器掛在 document 上，不移除會一直留在頁面（而且每開關一次就多一份）
    if (this._keyHandler) document.removeEventListener('keydown', this._keyHandler);
    if (this._moveHandler) document.removeEventListener('mousemove', this._moveHandler);
    if (this._upHandler) document.removeEventListener('mouseup', this._upHandler);
    this._keyHandler = this._moveHandler = this._upHandler = null;
    this.canvas = null;
    this.ctx = null;
    this.toolbar = null;
    this.targetVideo = null;
    this.isActive = false;
    this.drawingEnabled = false;
  }
};
