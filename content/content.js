(function () {
  'use strict';

  // 防止重複注入
  if (window._screenAnnotateActive) return;
  window._screenAnnotateActive = true;

  if (FIREBASE_CONFIG.projectId === 'YOUR_PROJECT_ID') {
    console.warn('[ScreenAnnotate] Please configure Firebase in shared/constants.js');
    return;
  }

  // 匿名使用統計（使用者可在 Options 關閉）
  Analytics.load();
  SessionTracker.start();

  const roomId = RoomManager.getRoomId();
  const userId = RoomManager.getUserId();
  console.log(`[ScreenAnnotate] Room: ${roomId}, User: ${userId}`);

  // 連線 Firebase
  FirebaseSync.init(roomId, userId);

  // 直接建立全螢幕 Canvas overlay
  CanvasOverlay.createFullscreen();
  DrawingEngine.init(CanvasOverlay.canvas, CanvasOverlay.ctx, userId);

  // 關閉：只刪「我自己的」筆畫，別人的留著。橡皮擦痕跡也留著，擦掉的東西才不會在別人畫面上跑回來
  function deactivate(reason) {
    if (!window._screenAnnotateActive) return;
    window._screenAnnotateActive = false;
    SessionTracker.end(reason);
    chrome.runtime.onMessage.removeListener(onMessage);
    window.removeEventListener('beforeunload', onUnload);
    FirebaseSync.deleteStrokes(DrawingEngine.ownStrokeIds({ keepErasers: true }));
    FirebaseSync.disconnect();
    CanvasOverlay.destroy();
  }

  function onMessage(msg) {
    if (msg && msg.type === 'ANNOTATE_OFF') deactivate('off');
  }

  // 離開頁面：同樣只刪自己的筆畫（keepalive 確保頁面關閉前送出）
  function onUnload() {
    SessionTracker.end('unload');
    FirebaseSync.deleteStrokes(DrawingEngine.ownStrokeIds({ keepErasers: true }), { keepalive: true });
    FirebaseSync.disconnect();
    CanvasOverlay.destroy();
  }

  chrome.runtime.onMessage.addListener(onMessage);
  window.addEventListener('beforeunload', onUnload);

  // 工具列的 Close 按鈕
  CanvasOverlay.onClose = () => {
    deactivate('close');
    try { chrome.runtime.sendMessage({ type: 'ANNOTATE_CLOSED' }); } catch (e) {}
  };
})();
