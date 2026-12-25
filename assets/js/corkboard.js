(function () {
  'use strict';

  var root = document.getElementById('cork');
  if (!root) return;

  var view = document.getElementById('cork-view');
  var board = document.getElementById('cork-board');
  var photosEl = document.getElementById('cork-photos');
  var pinsEl = document.getElementById('cork-pins');
  var threadsEl = document.getElementById('cork-threads');
  var tools = document.getElementById('cork-tools');
  var statusEl = document.getElementById('cork-status');
  var progressEl = document.getElementById('cork-progress');
  var edgeL = view.querySelector('.cork-edge-left');
  var edgeR = view.querySelector('.cork-edge-right');

  var EDIT = new URLSearchParams(location.search).has('edit');
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var BASE = (function () {
    // 스크립트 주소에서 사이트 기준 경로를 얻습니다. 기준 경로가 붙어도 맞게 동작합니다.
    var s = document.querySelector('script[src*="corkboard.js"]');
    if (!s) return '';
    var u = new URL(s.getAttribute('src'), location.href);
    return u.pathname.replace(/\/assets\/js\/corkboard\.js.*$/, '');
  })();

  var FORMAT = 'raflippi-corkboard';
  var MIN_LEN = 1200, MAX_LEN = 200000;
  var COLORS = ['#a3241c', '#1f3f7a', '#e8dcc0', '#222222', '#d9a21b', '#2f6b3a'];

  function siteUrl(p) {
    if (/^data:image\//.test(p)) return p;
    return BASE + p;
  }

  // ---------- 자료 검사 ----------
  var ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
  var PATH_RE = /^\/assets\/[A-Za-z0-9가-힣ㄱ-ㅎㅏ-ㅣ._\/-]+\.(webp|png|jpe?g|gif)$/i;
  var DATA_RE = /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+\/=]+$/;
  var HREF_RE = /^\/(?!\/)[^\\\s"'<>]*$/;
  var COLOR_RE = /^#[0-9a-fA-F]{6}$/;

  function safePath(p) {
    return typeof p === 'string' && PATH_RE.test(p) && p.indexOf('..') === -1 && p.indexOf('//') === -1;
  }
  function num(v) { return typeof v === 'number' && isFinite(v); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function validate(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('파일 내용이 코르크판 형식이 아닙니다.');
    if (data.format !== undefined && data.format !== FORMAT) throw new Error('코르크판 파일이 아닙니다.');
    if (data.version !== undefined && data.version !== 1) throw new Error('알 수 없는 판 번호입니다.');
    if (!num(data.length)) throw new Error('판 길이가 올바르지 않습니다.');
    if (!Array.isArray(data.photos) || !Array.isArray(data.threads)) throw new Error('사진이나 선 목록이 없습니다.');
    if (data.photos.length > 400 || data.threads.length > 2000) throw new Error('사진이나 선이 너무 많습니다.');
    var ids = {}, photos = [], threads = [];
    data.photos.forEach(function (p, i) {
      if (!p || typeof p !== 'object') throw new Error((i + 1) + '번째 사진 정보가 올바르지 않습니다.');
      if (typeof p.id !== 'string' || !ID_RE.test(p.id) || ids[p.id]) throw new Error((i + 1) + '번째 사진의 이름이 올바르지 않습니다.');
      var src = p.src;
      if (!(typeof src === 'string' && (safePath(src) || DATA_RE.test(src)))) throw new Error((i + 1) + '번째 사진의 이미지 경로가 올바르지 않습니다.');
      if (!num(p.x) || !num(p.y) || !num(p.w)) throw new Error((i + 1) + '번째 사진의 위치가 올바르지 않습니다.');
      var rot = p.rot === undefined ? 0 : p.rot;
      if (!num(rot)) throw new Error((i + 1) + '번째 사진의 기울기가 올바르지 않습니다.');
      var caption = p.caption === undefined || p.caption === null ? '' : p.caption;
      if (typeof caption !== 'string' || caption.length > 200) throw new Error((i + 1) + '번째 사진의 짧은 글이 올바르지 않습니다.');
      var href = p.href === undefined || p.href === null ? '' : p.href;
      if (typeof href !== 'string' || (href && (!HREF_RE.test(href) || href.indexOf('..') !== -1))) throw new Error((i + 1) + '번째 사진의 기록 링크가 올바르지 않습니다.');
      ids[p.id] = true;
      photos.push({ id: p.id, src: src, x: p.x, y: clamp(p.y, -0.2, 1.2), w: clamp(p.w, 40, 2000), rot: clamp(rot, -45, 45), caption: caption, href: href });
    });
    var tids = {};
    data.threads.forEach(function (t, i) {
      if (!t || typeof t !== 'object') throw new Error((i + 1) + '번째 선 정보가 올바르지 않습니다.');
      if (!ids[t.a] || !ids[t.b] || t.a === t.b) throw new Error((i + 1) + '번째 선이 없는 핀을 가리킵니다.');
      var id = typeof t.id === 'string' && ID_RE.test(t.id) && !tids[t.id] ? t.id : 't-' + (i + 1) + '-' + Math.random().toString(36).slice(2, 7);
      var color = typeof t.color === 'string' && COLOR_RE.test(t.color) ? t.color : '#a3241c';
      tids[id] = true;
      threads.push({ id: id, a: t.a, b: t.b, color: color });
    });
    return { version: 1, length: clamp(Math.round(data.length), MIN_LEN, MAX_LEN), photos: photos, threads: threads };
  }

  var published;
  try {
    published = validate(JSON.parse(document.getElementById('cork-data').textContent));
  } catch (e) {
    published = { version: 1, length: 8000, photos: [], threads: [] };
    console.error('코르크판 자료를 읽지 못했습니다.', e);
  }

  var state = clone(published);

  function clone(s) { return JSON.parse(JSON.stringify(s)); }

  // ---------- 저장소 (이 브라우저에만) ----------
  var DB = null;
  function openDB() {
    return new Promise(function (resolve, reject) {
      if (!window.indexedDB) { reject(new Error('no idb')); return; }
      var req = indexedDB.open('raflippi-corkboard', 1);
      req.onupgradeneeded = function () { req.result.createObjectStore('state'); };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }
  function dbGet(key) {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction('state', 'readonly');
        var r = tx.objectStore('state').get(key);
        r.onsuccess = function () { resolve(r.result); };
        r.onerror = function () { reject(r.error); };
      });
    });
  }
  function dbPut(key, val) {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction('state', 'readwrite');
        tx.objectStore('state').put(val, key);
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }
  function dbDel(key) {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction('state', 'readwrite');
        tx.objectStore('state').delete(key);
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }
  var saveTimer = null;
  function persist() {
    if (!EDIT) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      dbPut('edit', state).catch(function () { setStatus('이 브라우저에 저장하지 못했습니다. 파일로 저장해 두세요.'); });
    }, 150);
  }

  function setStatus(msg) { if (statusEl) statusEl.textContent = msg || ''; }

  // ---------- 이동 ----------
  var x = 0;            // 현재 위치
  var vx = 0;           // 가장자리 이동 속도
  var maxX = 0;
  var viewW = 0, viewH = 0;

  function measure() {
    viewW = view.clientWidth;
    viewH = view.clientHeight;
    board.style.width = state.length + 'px';
    maxX = Math.max(0, state.length - viewW);
    x = clamp(x, 0, maxX);
    applyX();
  }
  function applyX() {
    board.style.transform = 'translate3d(' + (-x).toFixed(2) + 'px,0,0)';
    var frac = viewW / state.length;
    progressEl.style.width = (Math.min(1, frac) * 100).toFixed(2) + '%';
    progressEl.style.left = (maxX > 0 ? (x / maxX) * (1 - Math.min(1, frac)) * 100 : 0).toFixed(2) + '%';
  }
  function moveTo(nx) {
    x = clamp(nx, 0, maxX);
    applyX();
  }

  // 가장자리 커서 이동
  var pointer = null;       // 판 위의 커서 위치 (화면 좌표), 없으면 null
  var hoverBlocked = false; // 메뉴나 버튼 위
  var lastT = 0;
  var EDGE = 0.18;
  var MAX_SPEED = 1100;

  function edgeSpeed() {
    if (!pointer || hoverBlocked || EDIT || reduceMotion.matches) return 0;
    if (drag && drag.kind) return 0;
    var rel = (pointer.x - view.getBoundingClientRect().left) / viewW;
    if (rel < EDGE) {
      var t = clamp((EDGE - rel) / EDGE, 0, 1);
      return -MAX_SPEED * Math.pow(t, 1.6) * (x > 0 ? 1 : 0) - (x > 0 ? 40 * t : 0);
    }
    if (rel > 1 - EDGE) {
      var t2 = clamp((rel - (1 - EDGE)) / EDGE, 0, 1);
      return (MAX_SPEED * Math.pow(t2, 1.6) + 40 * t2) * (x < maxX ? 1 : 0);
    }
    return 0;
  }

  // 사진을 들고 가장자리로 끌 때 판 이동
  var carrySpeed = 0;

  function tick(ts) {
    var dt = lastT ? Math.min(0.05, (ts - lastT) / 1000) : 0.016;
    lastT = ts;
    var target = carrySpeed !== 0 ? carrySpeed : edgeSpeed();
    // 부드럽게 따라가고 부드럽게 멈춥니다.
    var k = 1 - Math.exp(-dt / 0.16);
    vx += (target - vx) * k;
    if (Math.abs(vx) < 0.5 && target === 0) vx = 0;
    if (vx !== 0) {
      var before = x;
      moveTo(x + vx * dt);
      if (x === before && ((vx < 0 && x === 0) || (vx > 0 && x === maxX))) vx = 0;
      if (drag && drag.kind === 'photo') followDrag();
      if (drag && drag.kind === 'pan-touch-none') {}
    }
    var sp = edgeSpeed();
    edgeL.classList.toggle('is-on', sp < 0);
    edgeR.classList.toggle('is-on', sp > 0);
    requestAnimationFrame(tick);
  }

  window.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'touch') return;
    var el = e.target;
    var r = view.getBoundingClientRect();
    var inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (!inside || !(el instanceof Element) || !view.contains(el)) { pointer = null; hoverBlocked = false; return; }
    pointer = { x: e.clientX, y: e.clientY };
    hoverBlocked = !!el.closest('a, button, input, label, select, textarea, .cork-tools, .site-header, dialog');
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', function () { pointer = null; });
  window.addEventListener('blur', function () { pointer = null; });

  view.addEventListener('wheel', function (e) {
    var d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (e.deltaMode === 1) d *= 24;
    if (e.deltaMode === 2) d *= viewW;
    e.preventDefault();
    vx = 0;
    moveTo(x + d);
  }, { passive: false });

  view.addEventListener('keydown', function (e) {
    var step = e.shiftKey ? viewW * 0.9 : 120;
    if (e.key === 'ArrowRight') { moveTo(x + step); e.preventDefault(); }
    else if (e.key === 'ArrowLeft') { moveTo(x - step); e.preventDefault(); }
    else if (e.key === 'Home') { moveTo(0); e.preventDefault(); }
    else if (e.key === 'End') { moveTo(maxX); e.preventDefault(); }
    else if (EDIT && (e.key === 'Delete' || e.key === 'Backspace') && !(e.target instanceof HTMLInputElement)) {
      if (selectedThread) { removeThread(selectedThread); e.preventDefault(); }
      else if (selectedPhoto) { removePhoto(selectedPhoto); e.preventDefault(); }
    } else if (EDIT && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      if (e.shiftKey) redo(); else undo(); e.preventDefault();
    } else if (EDIT && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { redo(); e.preventDefault(); }
    else if (e.key === 'Escape') { cancelLink(); }
  });

  // ---------- 사진과 핀 ----------
  var ratios = {}; // id -> h/w
  var photoNodes = {}, pinNodes = {};
  var selectedPhoto = null, selectedThread = null;
  var linking = false, firstPin = null;

  function photoById(id) { for (var i = 0; i < state.photos.length; i++) if (state.photos[i].id === id) return state.photos[i]; return null; }

  function photoHeight(p) {
    var r = ratios[p.id] || 0.75;
    return p.w * r + (viewW <= 768 ? 10 : 14);
  }
  function photoWidth(p) { return p.w + (viewW <= 768 ? 10 : 14); }

  // 핀은 사진 위쪽 가운데, 사진의 기울기를 따라 돕니다.
  function pinPos(p) {
    var W = photoWidth(p), H = photoHeight(p);
    var cx = p.x + W / 2, cy = p.y * viewH + H / 2;
    var lx = 0, ly = -H / 2 + 12;
    var a = p.rot * Math.PI / 180;
    return { x: cx + lx * Math.cos(a) - ly * Math.sin(a), y: cy + lx * Math.sin(a) + ly * Math.cos(a) };
  }

  function render() {
    board.style.width = state.length + 'px';
    // 사진
    var keep = {};
    state.photos.forEach(function (p) {
      keep[p.id] = true;
      var fig = photoNodes[p.id];
      if (!fig) {
        fig = document.createElement('figure');
        fig.className = 'cork-photo';
        fig.dataset.id = p.id;
        var img = document.createElement('img');
        img.alt = p.caption || '';
        img.draggable = false;
        img.decoding = 'async';
        img.addEventListener('load', function () {
          if (img.naturalWidth) ratios[p.id] = img.naturalHeight / img.naturalWidth;
          placePhoto(p.id);
          drawThreads();
        });
        fig.appendChild(img);
        photosEl.appendChild(fig);
        photoNodes[p.id] = fig;
        var pin = document.createElement('span');
        pin.className = 'cork-pin';
        pin.dataset.id = p.id;
        pinsEl.appendChild(pin);
        pinNodes[p.id] = pin;
      }
      var im = fig.firstChild;
      var url = siteUrl(p.src);
      if (im.getAttribute('src') !== url) im.setAttribute('src', url);
      im.alt = p.caption || '';
      placePhoto(p.id);
    });
    Object.keys(photoNodes).forEach(function (id) {
      if (!keep[id]) { photoNodes[id].remove(); pinNodes[id].remove(); delete photoNodes[id]; delete pinNodes[id]; }
    });
    drawThreads();
    updateSelectionUI();
    measure();
  }

  function placePhoto(id) {
    var p = photoById(id);
    if (!p) return;
    var fig = photoNodes[id];
    fig.style.left = p.x + 'px';
    fig.style.top = (p.y * viewH) + 'px';
    fig.style.width = photoWidth(p) + 'px';
    fig.style.transform = 'rotate(' + p.rot + 'deg)';
    fig.classList.toggle('is-selected', EDIT && selectedPhoto === id);
    var pin = pinNodes[id];
    var pp = pinPos(p);
    pin.style.left = pp.x + 'px';
    pin.style.top = pp.y + 'px';
    pin.classList.toggle('is-first', firstPin === id);
  }
  function placeAll() { state.photos.forEach(function (p) { placePhoto(p.id); }); drawThreads(); }

  var SVGNS = 'http://www.w3.org/2000/svg';
  function drawThreads() {
    threadsEl.setAttribute('viewBox', '0 0 ' + state.length + ' ' + viewH);
    threadsEl.setAttribute('width', state.length);
    threadsEl.setAttribute('height', viewH);
    while (threadsEl.firstChild) threadsEl.removeChild(threadsEl.firstChild);
    state.threads.forEach(function (t) {
      var a = photoById(t.a), b = photoById(t.b);
      if (!a || !b) return;
      var pa = pinPos(a), pb = pinPos(b);
      var dist = Math.hypot(pb.x - pa.x, pb.y - pa.y);
      var sag = Math.min(140, 12 + dist * 0.06);
      var mx = (pa.x + pb.x) / 2, my = (pa.y + pb.y) / 2 + sag;
      var d = 'M' + pa.x.toFixed(1) + ' ' + pa.y.toFixed(1) + ' Q' + mx.toFixed(1) + ' ' + my.toFixed(1) + ' ' + pb.x.toFixed(1) + ' ' + pb.y.toFixed(1);
      var g = document.createElementNS(SVGNS, 'g');
      g.setAttribute('class', 'cork-thread-group' + (selectedThread === t.id ? ' is-selected' : ''));
      g.dataset.id = t.id;
      var sh = document.createElementNS(SVGNS, 'path');
      sh.setAttribute('d', d); sh.setAttribute('class', 'cork-thread-shadow');
      var ln = document.createElementNS(SVGNS, 'path');
      ln.setAttribute('d', d); ln.setAttribute('class', 'cork-thread');
      ln.setAttribute('stroke', t.color); ln.setAttribute('stroke-width', '2.2');
      var hit = document.createElementNS(SVGNS, 'path');
      hit.setAttribute('d', d); hit.setAttribute('class', 'cork-thread-hit');
      g.appendChild(sh); g.appendChild(ln); g.appendChild(hit);
      threadsEl.appendChild(g);
    });
  }

  // ---------- 되돌리기 ----------
  var undoStack = [], redoStack = [];
  function snapshot() {
    undoStack.push(clone(state));
    if (undoStack.length > 60) undoStack.shift();
    redoStack.length = 0;
    updateHistoryButtons();
  }
  function undo() {
    if (!undoStack.length) return;
    redoStack.push(clone(state));
    state = undoStack.pop();
    afterChange('되돌렸습니다.');
  }
  function redo() {
    if (!redoStack.length) return;
    undoStack.push(clone(state));
    state = redoStack.pop();
    afterChange('다시 했습니다.');
  }
  function afterChange(msg) {
    if (selectedPhoto && !photoById(selectedPhoto)) selectedPhoto = null;
    if (selectedThread && !state.threads.some(function (t) { return t.id === selectedThread; })) selectedThread = null;
    if (firstPin && !photoById(firstPin)) firstPin = null;
    render(); persist(); updateHistoryButtons();
    if (msg) setStatus(msg);
  }
  function updateHistoryButtons() {
    if (!EDIT) return;
    document.getElementById('cork-undo').disabled = !undoStack.length;
    document.getElementById('cork-redo').disabled = !redoStack.length;
  }

  // ---------- 끌어 옮기기 ----------
  var drag = null;
  var pointers = {};

  function boardPoint(clientX, clientY) {
    var r = view.getBoundingClientRect();
    return { x: clientX - r.left + x, y: clientY - r.top };
  }

  view.addEventListener('pointerdown', function (e) {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    var t = e.target;
    if (!(t instanceof Element)) return;
    if (t.closest('.cork-tools')) return;
    view.focus({ preventScroll: true });
    var pin = t.closest('.cork-pin');
    var fig = t.closest('.cork-photo');
    var thread = t.closest('.cork-thread-group');

    if (EDIT && linking && pin) {
      handlePinClick(pin.dataset.id);
      e.preventDefault();
      return;
    }
    if (EDIT && thread && !fig) {
      selectThread(thread.dataset.id);
      return;
    }

    var bp = boardPoint(e.clientX, e.clientY);
    if (EDIT && fig) {
      var p = photoById(fig.dataset.id);
      selectPhoto(p.id);
      drag = { kind: 'photo', id: p.id, pid: e.pointerId, sx: e.clientX, sy: e.clientY, ox: bp.x - p.x, oy: bp.y - p.y * viewH, moved: false, cx: e.clientX, cy: e.clientY, before: null };
    } else {
      drag = { kind: 'pan', id: fig ? fig.dataset.id : null, pid: e.pointerId, sx: e.clientX, sy: e.clientY, startX: x, moved: false, touch: e.pointerType === 'touch' };
    }
    pointers[e.pointerId] = true;
    try { view.setPointerCapture(e.pointerId); } catch (err) {}
    vx = 0;
  });

  view.addEventListener('pointermove', function (e) {
    if (!drag || drag.pid !== e.pointerId) return;
    var dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    if (!drag.moved && Math.hypot(dx, dy) > 5) {
      drag.moved = true;
      view.classList.add('is-dragging');
      if (drag.kind === 'photo') {
        snapshot();
        photoNodes[drag.id].classList.add('is-lifted');
      }
    }
    if (!drag.moved) return;
    if (drag.kind === 'pan') {
      moveTo(drag.startX - dx);
    } else {
      drag.cx = e.clientX; drag.cy = e.clientY;
      updateCarry(e.clientX);
      followDrag();
    }
  });

  function updateCarry(clientX) {
    var r = view.getBoundingClientRect();
    var rel = (clientX - r.left) / viewW;
    var zone = 0.12;
    if (rel < zone) carrySpeed = -900 * Math.pow(clamp((zone - rel) / zone, 0, 1), 1.3) - 60;
    else if (rel > 1 - zone) carrySpeed = 900 * Math.pow(clamp((rel - (1 - zone)) / zone, 0, 1), 1.3) + 60;
    else carrySpeed = 0;
  }
  function followDrag() {
    if (!drag || drag.kind !== 'photo') return;
    var p = photoById(drag.id);
    if (!p) return;
    var bp = boardPoint(drag.cx, drag.cy);
    p.x = Math.round(clamp(bp.x - drag.ox, -photoWidth(p) / 2, state.length - photoWidth(p) / 2));
    p.y = clamp((bp.y - drag.oy) / viewH, -0.05, 0.95);
    placePhoto(p.id);
    drawThreads();
  }

  function endDrag(e) {
    if (!drag || drag.pid !== e.pointerId) return;
    var d = drag;
    drag = null;
    carrySpeed = 0;
    view.classList.remove('is-dragging');
    try { view.releasePointerCapture(e.pointerId); } catch (err) {}
    if (d.kind === 'photo') {
      if (photoNodes[d.id]) photoNodes[d.id].classList.remove('is-lifted');
      if (d.moved) { persist(); setStatus('사진을 옮겼습니다.'); }
      return;
    }
    if (!d.moved && d.id) {
      if (EDIT) selectPhoto(d.id);
      else openLightbox(d.id);
    } else if (!d.moved && EDIT) {
      selectPhoto(null); selectThread(null);
    }
  }
  view.addEventListener('pointerup', endDrag);
  view.addEventListener('pointercancel', function (e) {
    if (drag && drag.pid === e.pointerId) { drag.moved = true; endDrag(e); }
  });

  // ---------- 크게 보기 ----------
  var lb = document.getElementById('cork-lightbox');
  function openLightbox(id) {
    var p = photoById(id);
    if (!p) return;
    var img = document.getElementById('cork-lightbox-img');
    img.src = siteUrl(p.src);
    img.alt = p.caption || '';
    var cap = document.getElementById('cork-lightbox-cap');
    var text = document.getElementById('cork-lightbox-text');
    var link = document.getElementById('cork-lightbox-link');
    text.textContent = p.caption || '';
    text.hidden = !p.caption;
    if (p.href) { link.href = siteUrl(p.href); link.hidden = false; } else { link.hidden = true; link.removeAttribute('href'); }
    cap.hidden = !(p.caption || p.href);
    if (typeof lb.showModal === 'function') lb.showModal(); else lb.setAttribute('open', '');
  }
  document.getElementById('cork-lightbox-close').addEventListener('click', function () { lb.close(); });
  lb.addEventListener('click', function (e) { if (e.target === lb) lb.close(); });

  // ---------- 편집 ----------
  var selBox = document.getElementById('cork-sel');
  function selectPhoto(id) {
    selectedPhoto = id;
    if (id) selectedThread = null;
    state.photos.forEach(function (p) { if (photoNodes[p.id]) photoNodes[p.id].classList.toggle('is-selected', EDIT && selectedPhoto === p.id); });
    drawThreads();
    updateSelectionUI();
  }
  function selectThread(id) {
    selectedThread = id;
    if (id) selectedPhoto = null;
    state.photos.forEach(function (p) { if (photoNodes[p.id]) photoNodes[p.id].classList.remove('is-selected'); });
    drawThreads();
    updateSelectionUI();
    if (id) setStatus('선을 골랐습니다. 선 색을 바꾸거나 선 지우기를 누르세요.');
  }
  function updateSelectionUI() {
    if (!EDIT) return;
    var p = selectedPhoto ? photoById(selectedPhoto) : null;
    selBox.hidden = !p;
    if (p) {
      document.getElementById('cork-size').value = Math.round(p.w);
      document.getElementById('cork-rot').value = p.rot;
      var cap = document.getElementById('cork-caption');
      if (document.activeElement !== cap) cap.value = p.caption || '';
    }
    document.getElementById('cork-unlink').disabled = !selectedThread;
  }

  function handlePinClick(id) {
    if (!firstPin) {
      firstPin = id;
      placePhoto(id);
      setStatus('첫 번째 핀을 골랐습니다. 이을 다른 핀을 누르세요. 멀리 있는 핀은 판을 옮겨서 찾으세요.');
      return;
    }
    if (firstPin === id) { setStatus('같은 핀입니다. 다른 핀을 누르세요.'); return; }
    var a = firstPin, b = id;
    var dup = state.threads.some(function (t) { return (t.a === a && t.b === b) || (t.a === b && t.b === a); });
    if (dup) { setStatus('이미 이어진 핀입니다.'); return; }
    snapshot();
    state.threads.push({ id: 't-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), a: a, b: b, color: document.getElementById('cork-color').value });
    firstPin = null;
    render(); persist();
    setStatus('두 핀을 선으로 이었습니다.');
  }
  function cancelLink() {
    if (firstPin) { firstPin = null; placeAll(); setStatus('선 잇기를 취소했습니다.'); }
  }

  function removeThread(id) {
    snapshot();
    state.threads = state.threads.filter(function (t) { return t.id !== id; });
    selectedThread = null;
    render(); persist(); setStatus('선을 지웠습니다.');
  }
  function removePhoto(id) {
    snapshot();
    state.photos = state.photos.filter(function (p) { return p.id !== id; });
    state.threads = state.threads.filter(function (t) { return t.a !== id && t.b !== id; });
    selectedPhoto = null;
    render(); persist(); setStatus('사진을 지웠습니다.');
  }

  // 사진을 줄이고 다시 그려서 위치 정보 같은 메타데이터를 없앱니다.
  var MAX_SIDE = 1600;
  function reencode(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var w = img.naturalWidth, h = img.naturalHeight;
        URL.revokeObjectURL(url);
        if (!w || !h) { reject(new Error('empty')); return; }
        var s = Math.min(1, MAX_SIDE / Math.max(w, h));
        var cw = Math.max(1, Math.round(w * s)), ch = Math.max(1, Math.round(h * s));
        var c = document.createElement('canvas');
        c.width = cw; c.height = ch;
        var ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0, cw, ch);
        var out = c.toDataURL('image/webp', 0.84);
        if (out.indexOf('data:image/webp') !== 0) out = c.toDataURL('image/jpeg', 0.86);
        resolve({ src: out, ratio: ch / cw });
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('decode')); };
      img.src = url;
    });
  }

  function addFiles(files, at) {
    var list = Array.prototype.filter.call(files, function (f) { return /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|heic)$/i.test(f.name); });
    if (!list.length) { setStatus('이미지 파일만 추가할 수 있습니다.'); return; }
    setStatus('사진을 준비하고 있습니다.');
    Promise.all(list.map(function (f) { return reencode(f).then(function (r) { return r; }, function () { return null; }); })).then(function (res) {
      var ok = res.filter(Boolean);
      if (!ok.length) { setStatus('사진을 읽지 못했습니다.'); return; }
      snapshot();
      var baseX = at ? at.x : x + viewW * 0.3;
      var baseY = at ? at.y : 0.25;
      var narrow = viewW <= 768;
      ok.forEach(function (r, i) {
        var id = 'u-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
        ratios[id] = r.ratio;
        var w = narrow ? Math.min(220, Math.round(viewW * 0.55)) : 300;
        var px = baseX + i * (w * 0.6);
        if (px + w > state.length) state.length = Math.min(MAX_LEN, Math.ceil(px + w + 400));
        state.photos.push({ id: id, src: r.src, x: Math.round(px), y: clamp(baseY + (i % 3) * 0.08, 0.02, 0.8), w: w, rot: Math.round((Math.random() * 5 - 2.5) * 10) / 10, caption: '', href: '' });
      });
      render(); persist();
      var skipped = res.length - ok.length;
      setStatus(ok.length + '장을 추가했습니다.' + (skipped ? ' ' + skipped + '장은 읽지 못했습니다.' : ''));
    });
  }

  function blobToDataURL(blob) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () { resolve(fr.result); };
      fr.onerror = function () { reject(fr.error); };
      fr.readAsDataURL(blob);
    });
  }

  function saveFile() {
    setStatus('저장할 파일을 만들고 있습니다.');
    Promise.all(state.photos.map(function (p) {
      if (/^data:/.test(p.src)) return Promise.resolve(p.src);
      return fetch(siteUrl(p.src)).then(function (r) { if (!r.ok) throw new Error('fetch'); return r.blob(); }).then(blobToDataURL);
    })).then(function (srcs) {
      var out = {
        format: FORMAT, version: 1, length: state.length,
        photos: state.photos.map(function (p, i) {
          return { id: p.id, src: srcs[i], x: p.x, y: Math.round(p.y * 10000) / 10000, w: p.w, rot: p.rot, caption: p.caption || '', href: p.href || '' };
        }),
        threads: state.threads.map(function (t) { return { id: t.id, a: t.a, b: t.b, color: t.color }; })
      };
      var blob = new Blob([JSON.stringify(out)], { type: 'application/json' });
      var a = document.createElement('a');
      var d = new Date();
      var stamp = d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
      a.href = URL.createObjectURL(blob);
      a.download = '코르크판-' + stamp + '.json';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      setStatus('파일로 저장했습니다. 사진까지 한 파일에 담겨 있습니다.');
    }).catch(function () { setStatus('파일을 만들지 못했습니다. 사진이 모두 보이는지 확인해 주세요.'); });
  }

  function loadFile(file) {
    if (file.size > 200 * 1024 * 1024) { setStatus('파일이 너무 큽니다.'); return; }
    file.text().then(function (txt) {
      var data;
      try { data = JSON.parse(txt); } catch (e) { throw new Error('JSON 파일이 아닙니다.'); }
      if (!data || data.format !== FORMAT) throw new Error('코르크판 파일이 아닙니다.');
      var next = validate(data);
      snapshot();
      state = next;
      selectedPhoto = null; selectedThread = null; firstPin = null;
      render(); persist();
      setStatus('파일을 불러왔습니다. 이 브라우저에만 저장됩니다.');
    }).catch(function (e) { setStatus('불러오지 못했습니다. ' + (e && e.message ? e.message : '')); });
  }

  function setupEdit() {
    root.classList.add('is-edit');
    tools.hidden = false;
    document.getElementById('cork-add').addEventListener('change', function (e) {
      addFiles(e.target.files);
      e.target.value = '';
    });
    var linkBtn = document.getElementById('cork-link');
    linkBtn.addEventListener('click', function () {
      linking = !linking;
      firstPin = null;
      linkBtn.setAttribute('aria-pressed', linking ? 'true' : 'false');
      root.classList.toggle('is-linking', linking);
      placeAll();
      setStatus(linking ? '이을 핀 두 개를 차례로 누르세요.' : '선 잇기를 마쳤습니다.');
    });
    document.getElementById('cork-unlink').addEventListener('click', function () { if (selectedThread) removeThread(selectedThread); });
    document.getElementById('cork-color').addEventListener('input', function (e) {
      var c = e.target.value;
      if (!COLOR_RE.test(c)) return;
      if (selectedThread) {
        if (!colorSnap) { snapshot(); colorSnap = true; }
        state.threads.forEach(function (t) { if (t.id === selectedThread) t.color = c; });
        drawThreads(); persist();
      }
    });
    document.getElementById('cork-color').addEventListener('change', function () { colorSnap = false; });
    document.getElementById('cork-extend').addEventListener('click', function () {
      snapshot();
      state.length = Math.min(MAX_LEN, state.length + 4000);
      render(); persist();
      setStatus('판 길이를 ' + state.length.toLocaleString('ko-KR') + '으로 늘렸습니다.');
    });
    document.getElementById('cork-undo').addEventListener('click', undo);
    document.getElementById('cork-redo').addEventListener('click', redo);
    document.getElementById('cork-save').addEventListener('click', saveFile);
    document.getElementById('cork-load').addEventListener('change', function (e) {
      if (e.target.files[0]) loadFile(e.target.files[0]);
      e.target.value = '';
    });
    document.getElementById('cork-reset').addEventListener('click', function () {
      snapshot();
      state = clone(published);
      selectedPhoto = null; selectedThread = null; firstPin = null;
      render(); persist();
      setStatus('처음 공개된 판으로 되돌렸습니다. 되돌리기로 다시 살릴 수 있습니다.');
    });
    document.getElementById('cork-delete').addEventListener('click', function () { if (selectedPhoto) removePhoto(selectedPhoto); });

    bindSlider('cork-size', function (p, v) { p.w = clamp(v, 40, 2000); });
    bindSlider('cork-rot', function (p, v) { p.rot = clamp(v, -45, 45); });
    var cap = document.getElementById('cork-caption');
    var capSnap = false;
    cap.addEventListener('focus', function () { capSnap = false; });
    cap.addEventListener('input', function () {
      var p = selectedPhoto && photoById(selectedPhoto);
      if (!p) return;
      if (!capSnap) { snapshot(); capSnap = true; }
      p.caption = cap.value.slice(0, 200);
      persist();
    });

    // 끌어다 놓기
    var drop = document.getElementById('cork-drop');
    var depth = 0;
    root.addEventListener('dragenter', function (e) { if (hasFiles(e)) { depth++; drop.hidden = false; e.preventDefault(); } });
    root.addEventListener('dragover', function (e) { if (hasFiles(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
    root.addEventListener('dragleave', function (e) { depth = Math.max(0, depth - 1); if (!depth) drop.hidden = true; });
    root.addEventListener('drop', function (e) {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0; drop.hidden = true;
      var bp = boardPoint(e.clientX, e.clientY);
      var r = view.getBoundingClientRect();
      var inside = e.clientY >= r.top;
      addFiles(e.dataTransfer.files, inside ? { x: bp.x - 120, y: clamp((e.clientY - r.top) / viewH - 0.1, 0.02, 0.8) } : null);
    });
  }
  var colorSnap = false;
  function hasFiles(e) { return e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') !== -1; }

  function bindSlider(id, apply) {
    var el = document.getElementById(id);
    var snapped = false;
    el.addEventListener('pointerdown', function () { snapped = false; });
    el.addEventListener('keydown', function () { snapped = false; });
    el.addEventListener('input', function () {
      var p = selectedPhoto && photoById(selectedPhoto);
      if (!p) return;
      if (!snapped) { snapshot(); snapped = true; }
      apply(p, parseFloat(el.value));
      placePhoto(p.id); drawThreads(); persist();
    });
    el.addEventListener('change', function () { snapped = false; });
  }

  // ---------- 시작 ----------
  window.addEventListener('resize', function () { measure(); placeAll(); });

  function start() {
    if (EDIT) {
      setupEdit();
      dbGet('edit').then(function (saved) {
        if (saved) {
          try { state = validate(saved); } catch (e) { state = clone(published); }
        }
        render();
      }).catch(function () { render(); });
    } else {
      render();
    }
    requestAnimationFrame(tick);
  }
  start();

  // 확인용: 화면 상태를 읽을 수 있게 합니다.
  window.corkboardDebug = {
    get x() { return x; },
    get vx() { return vx; },
    get maxX() { return maxX; },
    get state() { return clone(state); },
    pinPos: function (id) { var p = photoById(id); return p ? pinPos(p) : null; },
    edit: EDIT
  };
})();
