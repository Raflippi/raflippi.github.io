(function () {
  'use strict';

  var root = document.getElementById('cork');
  if (!root) return;

  var view = document.getElementById('cork-view');
  var board = document.getElementById('cork-board');
  var photosEl = document.getElementById('cork-photos');
  var pinsEl = document.getElementById('cork-pins');
  var threadsEl = document.getElementById('cork-threads');
  var marksEl = document.getElementById('cork-marks');
  var statusEl = document.getElementById('cork-status');
  var progressEl = document.getElementById('cork-progress');
  var menuEl = document.getElementById('cork-menu');
  var captionPop = document.getElementById('cork-caption-pop');
  var captionInput = document.getElementById('cork-caption');
  var dateInput = document.getElementById('cork-date');
  var bodyInput = document.getElementById('cork-body');
  var minimap = document.getElementById('cork-minimap');
  var miniCanvas = document.getElementById('cork-minimap-canvas');
  var keyEl = document.getElementById('cork-key');

  var API = (window.CORK_API || '').replace(/\/$/, '');
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var COLORS = ['#a3241c', '#1f3f7a', '#e8dcc0', '#222222', '#d9a21b', '#2f6b3a'];
  var PAPERS = ['#f3e3a1', '#f0d0c4', '#d5e4c8', '#d5dcec', '#efe6d6'];
  var TOKEN_KEY = 'raflippi-cork-visitor';
  var OWNER_KEY = 'raflippi-cork-owner';

  var state = { length: 4800, height: 3000, photos: [], pins: [], threads: [], strokes: [], colorMeanings: {}, paused: false, revision: 0 };
  var minePhotos = {}, minePins = {}, mineThreads = {}, mineStrokes = {};
  var ownerMode = false;
  var threadColor = COLORS[0];
  var paperColor = PAPERS[0];
  var tool = '';
  var lastUndo = null;
  var previews = {};
  var drag = null;
  var stringDrag = null;
  var pinMove = null;
  var strokeDraw = null;
  var moveSeq = Date.now();
  var activeUntil = 0;
  var pollTimer = null;
  var focus = null;
  var selectedThread = '';
  var pinMoveArm = '';
  var scale = 1, fitScale = 1, panX = 0, panY = 0;
  var viewW = 0, viewH = 0;
  var pointers = {};

  function setStatus(msg) {
    if (statusEl) statusEl.textContent = msg || '';
    if (ownerQuick && (!msg || msg.indexOf('주인 모드에서 지울') === -1)) ownerQuick.hidden = true;
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function markActive() { activeUntil = Date.now() + 2500; }
  function narrow() { return viewW <= 768; }
  function hitRadius(pointerType) { return (pointerType === 'touch' || narrow()) ? 22 : 14; }

  function visitorToken() { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; } }
  function saveVisitorToken(token) { if (!token) return; try { localStorage.setItem(TOKEN_KEY, token); } catch (e) {} }
  function ownerToken() { try { return localStorage.getItem(OWNER_KEY) || ''; } catch (e) { return ''; } }
  function saveOwnerToken(token) {
    try { if (token) localStorage.setItem(OWNER_KEY, token); else localStorage.removeItem(OWNER_KEY); } catch (e) {}
  }
  function headers(extra) {
    var h = extra || {};
    var vt = visitorToken();
    var ot = ownerToken();
    if (vt) h['X-Visitor-Token'] = vt;
    if (ot) h['X-Owner-Token'] = ot;
    return h;
  }
  function api(path, opts) {
    opts = opts || {};
    opts.headers = headers(opts.headers || {});
    return fetch(API + path, opts).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (body) {
        if (!res.ok) {
          var err = new Error(body.error || '요청을 처리하지 못했습니다.');
          err.status = res.status;
          throw err;
        }
        return body;
      });
    });
  }
  function refuseText(err, action) {
    var text = (err && err.message) || '요청을 처리하지 못했습니다.';
    if (err && err.status === 403 && !ownerMode) text = '다른 분이 올린 것은 ' + action + ' 수 없습니다. 주인 모드에서 옮길 수 있습니다.';
    return text;
  }

  function viewOrigin() {
    var r = view.getBoundingClientRect();
    return { left: r.left + view.clientLeft, top: r.top + view.clientTop };
  }
  function boardPoint(clientX, clientY) {
    var o = viewOrigin();
    return { x: panX + (clientX - o.left) / scale, y: panY + (clientY - o.top) / scale };
  }
  function clientOf(x, y) {
    var o = viewOrigin();
    return { x: o.left + (x - panX) * scale, y: o.top + (y - panY) * scale };
  }

  function fitBoard() {
    viewW = view.clientWidth;
    viewH = view.clientHeight;
    fitScale = Math.min(viewW / state.length, viewH / state.height);
    if (!isFinite(fitScale) || fitScale <= 0) fitScale = 0.1;
    scale = clamp(scale, fitScale, 3);
    clampPan();
    applyView();
  }
  function clampPan() {
    var visW = viewW / scale;
    var visH = viewH / scale;
    var keepX = Math.min(240, state.length * 0.25);
    var keepY = Math.min(240, state.height * 0.25);
    if (visW >= state.length) panX = clamp(panX, -visW + keepX, state.length - keepX);
    else panX = clamp(panX, 0, state.length - visW);
    if (visH >= state.height) panY = clamp(panY, -visH + keepY, state.height - keepY);
    else panY = clamp(panY, 0, state.height - visH);
  }
  function applyView() {
    board.style.width = state.length + 'px';
    board.style.height = state.height + 'px';
    board.style.transform = 'translate(' + (-panX * scale).toFixed(2) + 'px,' + (-panY * scale).toFixed(2) + 'px) scale(' + scale.toFixed(4) + ')';
    var frac = Math.min(1, fitScale / scale);
    progressEl.style.width = (frac * 100).toFixed(2) + '%';
    drawMinimap();
    positionMenu();
  }
  function zoomAt(clientX, clientY, next) {
    var before = boardPoint(clientX, clientY);
    scale = clamp(next, fitScale, 3);
    var o = viewOrigin();
    panX = before.x - (clientX - o.left) / scale;
    panY = before.y - (clientY - o.top) / scale;
    clampPan();
    applyView();
  }
  function zoomBy(factor) {
    var o = viewOrigin();
    zoomAt(o.left + viewW / 2, o.top + viewH / 2, scale * factor);
  }
  function showWhole() {
    scale = fitScale;
    panX = (state.length - viewW / scale) / 2;
    panY = (state.height - viewH / scale) / 2;
    clampPan();
    applyView();
  }
  function zoomedIn() { return scale > fitScale * 1.02; }

  function photoById(id) {
    for (var i = 0; i < state.photos.length; i++) if (state.photos[i].id === id) return state.photos[i];
    return null;
  }
  function pinById(id) {
    for (var i = 0; i < state.pins.length; i++) if (state.pins[i].id === id) return state.pins[i];
    return null;
  }
  function threadById(id) {
    for (var i = 0; i < state.threads.length; i++) if (state.threads[i].id === id) return state.threads[i];
    return null;
  }
  function canMovePhoto(p) { return !!(p && (!state.paused || ownerMode)); }
  function canMovePin(pin) { return !!(pin && (!state.paused || ownerMode)); }
  function canDeletePhoto(p) { return !!(p && (ownerMode || minePhotos[p.id])); }
  function canDeletePin(pin) { return !!(pin && (ownerMode || minePins[pin.id])); }
  function canEditThread(t) { return !!(t && (ownerMode || mineThreads[t.id])); }
  function canEditStroke(s) { return !!(s && (ownerMode || mineStrokes[s.id])); }
  function canEditPhotoText(p) { return !!(p && (ownerMode || minePhotos[p.id])); }
  function imageUrl(p) {
    if (previews[p.id]) return previews[p.id];
    var path = p.imageUrl || '';
    if (/^https?:\/\//.test(path) || path.indexOf('blob:') === 0) return path;
    return path ? API + path : '';
  }

  var ratios = {};
  var photoNodes = {}, pinNodes = {}, labelNodes = {}, handleNodes = {};

  function photoBox(p) {
    var node = photoNodes[p.id];
    var W = node && node.offsetWidth ? node.offsetWidth : p.w + 14;
    var H = node && node.offsetHeight ? node.offsetHeight : p.w * (ratios[p.id] || 0.75) + 14;
    return { left: p.x, top: p.y, W: W, H: H };
  }
  function pinPoint(pin) {
    if (!pin) return null;
    if (!pin.photoId) return { x: pin.x, y: pin.y };
    var p = photoById(pin.photoId);
    if (!p) return null;
    var box = photoBox(p);
    var cx = box.left + box.W / 2;
    var cy = box.top + box.H / 2;
    var lx = pin.u * box.W - box.W / 2;
    var ly = pin.v * box.H - box.H / 2;
    var a = p.rot * Math.PI / 180;
    return {
      x: cx + lx * Math.cos(a) - ly * Math.sin(a),
      y: cy + lx * Math.sin(a) + ly * Math.cos(a)
    };
  }
  function seoulDate(value) {
    if (!value) return '';
    var date = value instanceof Date ? value : new Date(value);
    if (isNaN(date.getTime())) return '';
    try {
      var parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Seoul',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).formatToParts(date);
      var year = '', month = '', day = '';
      parts.forEach(function (part) {
        if (part.type === 'year') year = part.value;
        if (part.type === 'month') month = part.value;
        if (part.type === 'day') day = part.value;
      });
      if (!year || !month || !day) return '';
      return year + '.' + month + '.' + day;
    } catch (err) {
      return '';
    }
  }
  function photoLocal(p, boardX, boardY) {
    var box = photoBox(p);
    var cx = box.left + box.W / 2;
    var cy = box.top + box.H / 2;
    var dx = boardX - cx;
    var dy = boardY - cy;
    var a = -p.rot * Math.PI / 180;
    var lx = dx * Math.cos(a) - dy * Math.sin(a);
    var ly = dx * Math.sin(a) + dy * Math.cos(a);
    return { u: clamp((lx + box.W / 2) / box.W, 0, 1), v: clamp((ly + box.H / 2) / box.H, 0, 1) };
  }

  function render() {
    var keepP = {};
    state.photos.forEach(function (p) {
      keepP[p.id] = true;
      var fig = photoNodes[p.id];
      if (!fig) {
        fig = document.createElement('figure');
        fig.className = 'cork-photo';
        fig.dataset.id = p.id;
        photosEl.appendChild(fig);
        photoNodes[p.id] = fig;
      }
      fig.className = 'cork-photo' + (p.kind === 'note' ? ' is-note' : '') + (p.kind === 'card' ? ' is-card' : '') + (p.preview ? ' is-preview' : '');
      fig.style.zIndex = String(p.z || 1);
      if (p.kind === 'note' || p.kind === 'card') {
        fig.style.background = p.paper || (p.kind === 'card' ? '#f7f1e4' : '#f3e3a1');
        fig.innerHTML = '';
        var text = document.createElement('p');
        text.className = 'cork-text';
        text.textContent = p.body || '';
        fig.appendChild(text);
        if (p.kind === 'note') {
          var stamp = seoulDate(p.createdAt);
          if (stamp) {
            var when = document.createElement('time');
            when.className = 'cork-note-date';
            when.dateTime = String(p.createdAt);
            when.textContent = stamp;
            fig.appendChild(when);
          }
        }
      } else {
        var img = fig.querySelector('img');
        if (!img) {
          fig.innerHTML = '';
          img = document.createElement('img');
          img.alt = p.caption || '';
          img.draggable = false;
          img.decoding = 'async';
          img.addEventListener('load', function () {
            if (img.naturalWidth) ratios[p.id] = img.naturalHeight / img.naturalWidth;
            placeAll();
          });
          fig.appendChild(img);
        }
        var url = imageUrl(p);
        if (img.getAttribute('src') !== url) img.setAttribute('src', url);
        img.alt = p.caption || '';
        var cap = fig.querySelector('.cork-cap');
        if (p.caption || p.takenOn) {
          if (!cap) {
            cap = document.createElement('figcaption');
            cap.className = 'cork-cap';
            fig.appendChild(cap);
          }
          cap.textContent = p.caption || '';
          if (p.takenOn) {
            var date = document.createElement('span');
            date.className = 'cork-date';
            date.textContent = p.takenOn;
            cap.appendChild(date);
          }
        } else if (cap) cap.remove();
      }
    });
    Object.keys(photoNodes).forEach(function (id) {
      if (!keepP[id]) { photoNodes[id].remove(); delete photoNodes[id]; }
    });

    var keepN = {};
    state.pins.forEach(function (pin) {
      keepN[pin.id] = true;
      if (!pinNodes[pin.id]) {
        var node = document.createElement('span');
        node.className = 'cork-pin';
        node.dataset.id = pin.id;
        pinsEl.appendChild(node);
        pinNodes[pin.id] = node;
      }
    });
    Object.keys(pinNodes).forEach(function (id) {
      if (!keepN[id]) { pinNodes[id].remove(); delete pinNodes[id]; }
    });
    fitBoard();
    placeAll();
  }

  function placePhoto(id) {
    var p = photoById(id);
    var fig = photoNodes[id];
    if (!p || !fig) return;
    fig.style.left = p.x + 'px';
    fig.style.top = p.y + 'px';
    fig.style.width = (p.w + (narrow() ? 10 : 14)) + 'px';
    var lift = fig.classList.contains('is-lifted') && !reduceMotion.matches ? 1.03 : 1;
    fig.style.transform = 'rotate(' + p.rot + 'deg) scale(' + lift + ')';
    var handle = fig.querySelector('.cork-resize');
    if (focus && focus.kind === 'photo' && focus.id === id && canMovePhoto(p)) {
      if (!handle) {
        handle = document.createElement('span');
        handle.className = 'cork-resize';
        fig.appendChild(handle);
      }
    } else if (handle) handle.remove();
  }
  function placePin(id) {
    var pin = pinById(id);
    var node = pinNodes[id];
    var pt = pinPoint(pin);
    if (!node || !pt) return;
    node.style.left = pt.x + 'px';
    node.style.top = pt.y + 'px';
  }
  function placeAll() {
    state.photos.forEach(function (p) { placePhoto(p.id); });
    state.pins.forEach(function (pin) { placePin(pin.id); });
    drawThreads();
    drawMarks();
    applyFocus();
    drawMinimap();
    positionMenu();
  }

  var SVGNS = 'http://www.w3.org/2000/svg';
  function drawThreads() {
    threadsEl.setAttribute('viewBox', '0 0 ' + state.length + ' ' + state.height);
    threadsEl.setAttribute('width', String(state.length));
    threadsEl.setAttribute('height', String(state.height));
    while (threadsEl.firstChild) threadsEl.removeChild(threadsEl.firstChild);
    Object.keys(labelNodes).forEach(function (id) {
      if (!threadById(id)) { labelNodes[id].remove(); delete labelNodes[id]; }
    });
    state.threads.forEach(function (t) {
      var pa = pinPoint(pinById(t.a));
      var pb = pinPoint(pinById(t.b));
      if (!pa || !pb) return;
      addLine(pa, pb, t);
      if (t.label) {
        var lab = labelNodes[t.id];
        if (!lab) {
          lab = document.createElement('span');
          lab.className = 'cork-label';
          board.appendChild(lab);
          labelNodes[t.id] = lab;
        }
        lab.textContent = t.label;
        lab.style.left = ((pa.x + pb.x) / 2) + 'px';
        lab.style.top = ((pa.y + pb.y) / 2) + 'px';
      } else if (labelNodes[t.id]) {
        labelNodes[t.id].remove();
        delete labelNodes[t.id];
      }
    });
    if (stringDrag) addLine(stringDrag.from, { x: stringDrag.x, y: stringDrag.y }, { color: threadColor, style: 'solid' });
    drawHandles();
  }
  function addLine(pa, pb, t) {
    var d = 'M' + pa.x.toFixed(1) + ' ' + pa.y.toFixed(1) + ' L' + pb.x.toFixed(1) + ' ' + pb.y.toFixed(1);
    var g = document.createElementNS(SVGNS, 'g');
    g.setAttribute('class', 'cork-thread-group' + (t.id && t.id === selectedThread ? ' is-selected' : ''));
    if (t.id) g.setAttribute('data-id', t.id);
    var sh = document.createElementNS(SVGNS, 'path');
    sh.setAttribute('d', d); sh.setAttribute('class', 'cork-thread-shadow');
    var ln = document.createElementNS(SVGNS, 'path');
    ln.setAttribute('d', d); ln.setAttribute('class', 'cork-thread');
    ln.setAttribute('stroke', t.color || '#a3241c');
    ln.setAttribute('stroke-width', '2');
    if (t.style === 'dashed') ln.setAttribute('stroke-dasharray', '10 7');
    g.appendChild(sh); g.appendChild(ln);
    threadsEl.appendChild(g);
  }
  function drawMarks() {
    marksEl.setAttribute('viewBox', '0 0 ' + state.length + ' ' + state.height);
    marksEl.setAttribute('width', String(state.length));
    marksEl.setAttribute('height', String(state.height));
    while (marksEl.firstChild) marksEl.removeChild(marksEl.firstChild);
    state.strokes.forEach(function (s) { addStroke(s.points, s.id); });
    if (strokeDraw && strokeDraw.points.length > 1) addStroke(strokeDraw.points, '');
  }
  function addStroke(points, id) {
    if (!points || points.length < 2) return;
    var d = 'M' + points[0][0] + ' ' + points[0][1];
    for (var i = 1; i < points.length; i++) d += ' L' + points[i][0] + ' ' + points[i][1];
    var path = document.createElementNS(SVGNS, 'path');
    path.setAttribute('d', d);
    path.setAttribute('class', 'cork-mark');
    if (id) path.setAttribute('data-id', id);
    marksEl.appendChild(path);
  }
  function drawHandles() {
    Object.keys(handleNodes).forEach(function (key) { handleNodes[key].remove(); delete handleNodes[key]; });
    var t = selectedThread && threadById(selectedThread);
    if (!t || !canEditThread(t)) return;
    ['a', 'b'].forEach(function (end) {
      var pt = pinPoint(pinById(t[end]));
      if (!pt) return;
      var h = document.createElement('span');
      h.className = 'cork-handle';
      h.dataset.end = end;
      h.dataset.thread = t.id;
      h.style.left = pt.x + 'px';
      h.style.top = pt.y + 'px';
      pinsEl.appendChild(h);
      handleNodes[end] = h;
    });
  }

  function connectedIds() {
    var ids = {};
    if (!focus) return ids;
    if (focus.kind === 'photo') ids['p:' + focus.id] = true;
    if (focus.kind === 'thread') ids['t:' + focus.id] = true;
    if (focus.kind === 'stroke') ids['s:' + focus.id] = true;
    var pinIds = {};
    if (focus.kind === 'photo') {
      state.pins.forEach(function (pin) { if (pin.photoId === focus.id) pinIds[pin.id] = true; });
    }
    if (focus.kind === 'thread') {
      var t = threadById(focus.id);
      if (t) { pinIds[t.a] = true; pinIds[t.b] = true; }
    }
    state.threads.forEach(function (th) {
      if (!pinIds[th.a] && !pinIds[th.b] && !(focus.kind === 'thread' && focus.id === th.id)) return;
      ids['t:' + th.id] = true;
      [th.a, th.b].forEach(function (pid) {
        var pin = pinById(pid);
        if (pin && pin.photoId) ids['p:' + pin.photoId] = true;
      });
    });
    return ids;
  }
  function applyFocus() {
    var ids = connectedIds();
    var on = !!focus;
    state.photos.forEach(function (p) {
      if (photoNodes[p.id]) photoNodes[p.id].classList.toggle('is-dim', on && !ids['p:' + p.id]);
    });
    state.pins.forEach(function (pin) {
      var bright = !on || (pin.photoId && ids['p:' + pin.photoId]) || (focus && focus.kind === 'thread' && (threadById(focus.id) && (threadById(focus.id).a === pin.id || threadById(focus.id).b === pin.id)));
      if (!pin.photoId && on) {
        bright = state.threads.some(function (th) {
          return ids['t:' + th.id] && (th.a === pin.id || th.b === pin.id);
        });
      }
      if (pinNodes[pin.id]) pinNodes[pin.id].classList.toggle('is-dim', on && !bright);
    });
    Array.prototype.forEach.call(threadsEl.querySelectorAll('.cork-thread-group'), function (g) {
      g.classList.toggle('is-dim', on && !ids['t:' + g.getAttribute('data-id')]);
    });
    Array.prototype.forEach.call(marksEl.querySelectorAll('.cork-mark'), function (g) {
      g.classList.toggle('is-dim', on && !(focus && focus.kind === 'stroke' && focus.id === g.getAttribute('data-id')));
    });
  }
  function clearFocus() {
    focus = null;
    selected = null;
    selectedThread = '';
    applyFocus();
    drawHandles();
    state.photos.forEach(function (p) { placePhoto(p.id); });
  }

  function drawMinimap() {
    if (!minimap || !miniCanvas) return;
    var show = zoomedIn();
    minimap.hidden = !show;
    if (!show || minimap.classList.contains('is-folded')) return;
    var ctx = miniCanvas.getContext('2d');
    var w = miniCanvas.width, h = miniCanvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#c69a6a';
    ctx.fillRect(0, 0, w, h);
    var sx = w / state.length, sy = h / state.height;
    ctx.strokeStyle = 'rgba(163,36,28,0.8)';
    ctx.lineWidth = 1;
    state.threads.forEach(function (t) {
      var pa = pinPoint(pinById(t.a));
      var pb = pinPoint(pinById(t.b));
      if (!pa || !pb) return;
      ctx.beginPath();
      ctx.moveTo(pa.x * sx, pa.y * sy);
      ctx.lineTo(pb.x * sx, pb.y * sy);
      ctx.stroke();
    });
    state.photos.forEach(function (p) {
      ctx.fillStyle = p.kind === 'photo' ? '#f4efe6' : (p.paper || '#f3e3a1');
      ctx.fillRect(p.x * sx, p.y * sy, Math.max(3, p.w * sx), Math.max(3, p.w * 0.7 * sy));
    });
    var vx = panX * sx, vy = panY * sy;
    var vw = (viewW / scale) * sx, vh = (viewH / scale) * sy;
    ctx.strokeStyle = '#1f3f7a';
    ctx.lineWidth = 2;
    ctx.strokeRect(vx, vy, vw, vh);
  }
  function minimapToBoard(clientX, clientY) {
    var r = miniCanvas.getBoundingClientRect();
    var x = ((clientX - r.left) / r.width) * state.length;
    var y = ((clientY - r.top) / r.height) * state.height;
    panX = x - (viewW / scale) / 2;
    panY = y - (viewH / scale) / 2;
    clampPan();
    applyView();
  }

  var selected = null;
  var ownerQuick = document.getElementById('cork-owner-quick');
  function hideOwnerQuick() { if (ownerQuick) ownerQuick.hidden = true; }
  function showDeleteRefusal(text) {
    setStatus(text);
    if (ownerQuick && !ownerMode) ownerQuick.hidden = false;
  }
  function hideMenu() { menuEl.hidden = true; menuEl.dataset.kind = ''; menuEl.dataset.id = ''; menuEl.dataset.x = ''; menuEl.dataset.y = ''; }
  function selectItem(kind, id) {
    selected = kind && id ? { kind: kind, id: id } : null;
    if (kind === 'thread') selectedThread = id;
    else selectedThread = '';
    if (kind === 'photo' || kind === 'thread' || kind === 'stroke') focus = { kind: kind, id: id };
    else if (kind === 'pin') {
      var pin = pinById(id);
      focus = pin && pin.photoId ? { kind: 'photo', id: pin.photoId } : null;
    }
    applyFocus();
    drawHandles();
    state.photos.forEach(function (p) { placePhoto(p.id); });
  }
  function hideCaption() {
    captionPop.hidden = true;
    captionPop.dataset.photo = '';
    var whenEl = document.getElementById('cork-note-when');
    if (whenEl) { whenEl.hidden = true; whenEl.textContent = ''; }
  }
  function positionMenu() {
    if (!menuEl.hidden && menuEl.dataset.id) {
      var pt = null;
      if (menuEl.dataset.kind === 'pin') pt = pinPoint(pinById(menuEl.dataset.id));
      if (menuEl.dataset.kind === 'thread') {
        var t = threadById(menuEl.dataset.id);
        var pa = t && pinPoint(pinById(t.a));
        var pb = t && pinPoint(pinById(t.b));
        if (pa && pb) pt = { x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2 };
      }
      if (menuEl.dataset.kind === 'photo' && menuEl.dataset.x) {
        pt = { x: Number(menuEl.dataset.x), y: Number(menuEl.dataset.y) };
      } else if (menuEl.dataset.kind === 'photo') {
        var photoMenu = photoById(menuEl.dataset.id);
        if (photoMenu) {
          var photoBoxNow = photoBox(photoMenu);
          pt = { x: photoBoxNow.left + photoBoxNow.W, y: photoBoxNow.top };
        }
      }
      if (menuEl.dataset.kind === 'place') {
        pt = { x: Number(menuEl.dataset.x), y: Number(menuEl.dataset.y) };
      }
      if (menuEl.dataset.kind === 'stroke') {
        var stroke = null;
        for (var sj = 0; sj < state.strokes.length; sj++) if (state.strokes[sj].id === menuEl.dataset.id) stroke = state.strokes[sj];
        if (stroke && stroke.points.length) pt = { x: stroke.points[0][0], y: stroke.points[0][1] };
      }
      if (!pt) { hideMenu(); return; }
      var c = clientOf(pt.x, pt.y);
      var o = viewOrigin();
      menuEl.style.left = clamp(c.x - o.left + 12, 8, viewW - 200) + 'px';
      menuEl.style.top = clamp(c.y - o.top + 12, 8, viewH - 90) + 'px';
    }
    if (!captionPop.hidden && captionPop.dataset.photo) {
      var p = photoById(captionPop.dataset.photo);
      if (!p) { hideCaption(); return; }
      var box = photoBox(p);
      var cc = clientOf(box.left, box.top + box.H);
      var oo = viewOrigin();
      captionPop.style.left = clamp(cc.x - oo.left, 8, viewW - 210) + 'px';
      captionPop.style.top = clamp(cc.y - oo.top + 8, 8, viewH - 80) + 'px';
    }
  }

  function remember(action) {
    lastUndo = action;
    document.getElementById('cork-undo').disabled = false;
  }

  function addMenuButton(label, fn) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'cork-btn';
    b.textContent = label;
    b.addEventListener('click', fn);
    menuEl.appendChild(b);
    return b;
  }
  function deletePath(kind, id) {
    if (kind === 'photo') return '/api/photos/' + encodeURIComponent(id);
    if (kind === 'pin') return '/api/pins/' + encodeURIComponent(id);
    if (kind === 'thread') return '/api/threads/' + encodeURIComponent(id);
    return '/api/strokes/' + encodeURIComponent(id);
  }
  function deleteSelected(kind, id) {
    hideOwnerQuick();
    return api(deletePath(kind, id), { method: 'DELETE' }).then(function () {
      remember({ kind: 'restore', item: kind, id: id });
      hideMenu();
      clearFocus();
      return refresh(true);
    }).then(function () {
      setStatus(kind === 'pin' ? '핀을 지웠습니다.' : kind === 'thread' ? '선을 지웠습니다.' : kind === 'stroke' ? '표시를 지웠습니다.' : '지웠습니다.');
    }).catch(function (err) {
      if (err && err.status === 403 && !ownerMode) showDeleteRefusal('다른 분이 올린 것은 지울 수 없습니다. 주인 모드에서 지울 수 있습니다.');
      else setStatus((err && err.message) || '지우지 못했습니다.');
    });
  }
  function openPinMenu(pin) {
    hideCaption();
    selectItem('pin', pin.id);
    menuEl.hidden = false;
    menuEl.dataset.kind = 'pin';
    menuEl.dataset.id = pin.id;
    menuEl.innerHTML = '';
    addMenuButton('옮기기', function () {
      pinMoveArm = pin.id;
      hideMenu();
      setStatus('핀을 누른 채 옮길 자리로 끌어 주세요.');
    });
    addMenuButton('지우기', function () { deleteSelected('pin', pin.id); });
    positionMenu();
  }
  function openPhotoMenu(photo) {
    hideCaption();
    selectItem('photo', photo.id);
    menuEl.hidden = false;
    menuEl.dataset.kind = 'photo';
    menuEl.dataset.id = photo.id;
    menuEl.innerHTML = '';
    addMenuButton('핀 꽂기', function () {
      hideMenu();
      tool = 'pin';
      root.classList.add('is-pinning');
      document.getElementById('cork-pin-tool').setAttribute('aria-pressed', 'true');
      setStatus('핀을 꽂을 자리를 누르세요.');
    });
    if (canEditPhotoText(photo)) {
      addMenuButton('글', function () { openCaption(photo); });
    } else if (photo.kind === 'photo') {
      addMenuButton('크게 보기', function () { openLightbox(photo.id); });
    }
    addMenuButton('지우기', function () { deleteSelected('photo', photo.id); });
    positionMenu();
  }
  function openThreadMenu(thread) {
    hideCaption();
    selectItem('thread', thread.id);
    drawThreads();
    menuEl.hidden = false;
    menuEl.dataset.kind = 'thread';
    menuEl.dataset.id = thread.id;
    menuEl.innerHTML = '';
    if (canEditThread(thread)) {
      COLORS.forEach(function (c) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'cork-swatch';
        b.style.background = c;
        b.setAttribute('aria-label', '선 색');
        b.addEventListener('click', function () { patchThread(thread, { color: c }); });
        menuEl.appendChild(b);
      });
      var label = document.createElement('input');
      label.type = 'text';
      label.maxLength = 20;
      label.value = thread.label || '';
      label.placeholder = '선 이름';
      label.addEventListener('change', function () { patchThread(thread, { label: label.value }); });
      menuEl.appendChild(label);
      addMenuButton('확실함', function () { patchThread(thread, { style: 'solid' }); });
      addMenuButton('추측', function () { patchThread(thread, { style: 'dashed' }); });
    } else {
      setStatus(ownerMode ? '다른 분이 이은 선은 고칠 수 없습니다.' : '다른 분이 이은 선은 고칠 수 없습니다.');
    }
    addMenuButton('지우기', function () { deleteSelected('thread', thread.id); });
    positionMenu();
  }
  function openStrokeMenu(stroke) {
    hideCaption();
    selectItem('stroke', stroke.id);
    menuEl.hidden = false;
    menuEl.dataset.kind = 'stroke';
    menuEl.dataset.id = stroke.id;
    menuEl.innerHTML = '';
    addMenuButton('지우기', function () { deleteSelected('stroke', stroke.id); });
    positionMenu();
  }
  function openPlaceMenu(boardX, boardY, photo) {
    hideCaption();
    menuEl.hidden = false;
    menuEl.dataset.kind = 'place';
    menuEl.dataset.id = photo ? photo.id : 'cork';
    menuEl.dataset.x = String(boardX);
    menuEl.dataset.y = String(boardY);
    menuEl.innerHTML = '';
    addMenuButton('여기에 핀 꽂기', function () {
      var x = Number(menuEl.dataset.x);
      var y = Number(menuEl.dataset.y);
      hideMenu();
      placePinAt(x, y, hitPhoto(x, y)).then(function () { setStatus('핀을 꽂았습니다.'); }).catch(function (err) { if (err.message !== 'paused') setStatus(err.message); });
    });
    if (photo) {
      addMenuButton('옮기기', function () {
        hideMenu();
        setStatus('사진을 끌어 옮길 수 있습니다.');
      });
      addMenuButton('지우기', function () { deleteSelected('photo', photo.id); });
    }
    var c = clientOf(boardX, boardY);
    var o = viewOrigin();
    menuEl.style.left = clamp(c.x - o.left + 12, 8, viewW - 220) + 'px';
    menuEl.style.top = clamp(c.y - o.top + 12, 8, viewH - 90) + 'px';
  }

  function patchThread(thread, body) {
    var before = { color: thread.color, label: thread.label, style: thread.style, a: thread.a, b: thread.b };
    api('/api/threads/' + encodeURIComponent(thread.id), {
      method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body)
    }).then(function () {
      remember({ kind: 'thread', id: thread.id, before: before });
      return refresh(true);
    }).then(function () { setStatus('선을 고쳤습니다.'); }).catch(function (err) { setStatus(refuseText(err, '고칠')); });
  }

  function placePinAt(boardX, boardY, photo) {
    if (state.paused && !ownerMode) { setStatus('지금은 새 글과 수정을 받지 않습니다. 잠시 뒤에 다시 와 주세요.'); return Promise.reject(new Error('paused')); }
    var body = photo ? { photoId: photo.id, u: photoLocal(photo, boardX, boardY).u, v: photoLocal(photo, boardX, boardY).v } : { x: boardX, y: boardY };
    return api('/api/pins', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(function (res) {
      if (res.token) saveVisitorToken(res.token);
      remember({ kind: 'pin', id: res.pin.id });
      markActive();
      return refresh(true).then(function () { return res.pin; });
    });
  }
  function connectPins(a, b) {
    return api('/api/threads', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ a: a, b: b, color: threadColor })
    }).then(function (res) {
      if (res.token) saveVisitorToken(res.token);
      remember({ kind: 'thread-add', id: res.thread.id });
      markActive();
      return refresh(true);
    });
  }

  function hitPin(clientX, clientY, pointerType) {
    var best = null, bestD = hitRadius(pointerType);
    state.pins.forEach(function (pin) {
      var pt = pinPoint(pin);
      if (!pt) return;
      var c = clientOf(pt.x, pt.y);
      var d = Math.hypot(clientX - c.x, clientY - c.y);
      if (d < bestD) { bestD = d; best = pin; }
    });
    return best;
  }
  function hitHandle(clientX, clientY) {
    var found = null;
    Object.keys(handleNodes).forEach(function (end) {
      var node = handleNodes[end];
      var r = node.getBoundingClientRect();
      var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      if (Math.hypot(clientX - cx, clientY - cy) <= 16) found = node;
    });
    return found;
  }
  function hitThread(clientX, clientY) {
    var best = null, bestD = 10;
    state.threads.forEach(function (t) {
      var pa = pinPoint(pinById(t.a));
      var pb = pinPoint(pinById(t.b));
      if (!pa || !pb) return;
      var a = clientOf(pa.x, pa.y), b = clientOf(pb.x, pb.y);
      var d = distToSeg(clientX, clientY, a.x, a.y, b.x, b.y);
      if (d < bestD) { bestD = d; best = t; }
    });
    return best;
  }
  function distToSeg(px, py, ax, ay, bx, by) {
    var dx = bx - ax, dy = by - ay;
    var len = dx * dx + dy * dy || 1;
    var t = clamp(((px - ax) * dx + (py - ay) * dy) / len, 0, 1);
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  }
  function hitPhoto(boardX, boardY) {
    var found = null;
    state.photos.slice().sort(function (a, b) { return (a.z || 0) - (b.z || 0); }).forEach(function (p) {
      var box = photoBox(p);
      var cx = box.left + box.W / 2, cy = box.top + box.H / 2;
      var dx = boardX - cx, dy = boardY - cy;
      var a = -p.rot * Math.PI / 180;
      var lx = dx * Math.cos(a) - dy * Math.sin(a);
      var ly = dx * Math.sin(a) + dy * Math.cos(a);
      if (Math.abs(lx) <= box.W / 2 && Math.abs(ly) <= box.H / 2) found = p;
    });
    return found;
  }
  function hitStroke(boardX, boardY) {
    var best = null, bestD = 14 / scale;
    state.strokes.forEach(function (s) {
      for (var i = 1; i < s.points.length; i++) {
        var d = distToSeg(boardX, boardY, s.points[i - 1][0], s.points[i - 1][1], s.points[i][0], s.points[i][1]);
        if (d < bestD) { bestD = d; best = s; }
      }
    });
    return best;
  }

  function sendMove(p, final) {
    moveSeq += 1;
    var seq = moveSeq;
    p.moveSeq = seq;
    return api('/api/photos/' + encodeURIComponent(p.id), {
      method: 'PATCH', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ x: p.x, y: p.y, w: p.w, z: p.z, seq: seq })
    }).then(function () { markActive(); }).catch(function (err) {
      if (final) { setStatus(refuseText(err, '옮길')); refresh(true); }
    });
  }
  function sendPin(pin, final) {
    moveSeq += 1;
    pin.moveSeq = moveSeq;
    var body = pin.photoId ? { photoId: pin.photoId, u: pin.u, v: pin.v, seq: pin.moveSeq } : { x: pin.x, y: pin.y, seq: pin.moveSeq };
    return api('/api/pins/' + encodeURIComponent(pin.id), {
      method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body)
    }).then(function () { markActive(); }).catch(function (err) {
      if (final) { setStatus(refuseText(err, '옮길')); refresh(true); }
    });
  }

  var lastSend = 0;
  function followPhoto() {
    if (!drag || drag.kind !== 'photo') return;
    var p = photoById(drag.id);
    if (!p) return;
    var bp = boardPoint(drag.cx, drag.cy);
    p.x = Math.round(clamp(bp.x - drag.ox, 8, state.length - 24));
    p.y = Math.round(clamp(bp.y - drag.oy, 8, state.height - 24));
    placePhoto(p.id);
    state.pins.forEach(function (pin) { if (pin.photoId === p.id) placePin(pin.id); });
    drawThreads();
    var now = Date.now();
    if (now - lastSend > 140) { lastSend = now; sendMove(p, false); }
  }
  function followPin() {
    if (!pinMove) return;
    var pin = pinById(pinMove.id);
    if (!pin) return;
    var bp = boardPoint(pinMove.cx, pinMove.cy);
    var photo = hitPhoto(bp.x, bp.y);
    if (photo) {
      var loc = photoLocal(photo, bp.x, bp.y);
      pin.photoId = photo.id; pin.u = loc.u; pin.v = loc.v; pin.x = null; pin.y = null;
    } else {
      pin.photoId = null; pin.u = null; pin.v = null; pin.x = bp.x; pin.y = bp.y;
    }
    placePin(pin.id);
    drawThreads();
  }
  function updateCarry(clientX, clientY) {
    if (!zoomedIn()) { carrySpeedX = 0; carrySpeedY = 0; return; }
    var o = viewOrigin();
    var relX = (clientX - o.left) / viewW;
    var relY = (clientY - o.top) / viewH;
    carrySpeedX = 0; carrySpeedY = 0;
    if (relX < 0.08) carrySpeedX = -700;
    else if (relX > 0.92) carrySpeedX = 700;
    if (relY < 0.08) carrySpeedY = -700;
    else if (relY > 0.92) carrySpeedY = 700;
  }

  var carrySpeedX = 0, carrySpeedY = 0, lastT = 0;
  function tick(ts) {
    var dt = lastT ? Math.min(0.05, (ts - lastT) / 1000) : 0.016;
    lastT = ts;
    if (carrySpeedX || carrySpeedY) {
      panX += carrySpeedX * dt / scale;
      panY += carrySpeedY * dt / scale;
      clampPan();
      applyView();
      if (drag && drag.kind === 'photo') followPhoto();
      if (pinMove) followPin();
      if (stringDrag) {
        var bp = boardPoint(stringDrag.cx, stringDrag.cy);
        stringDrag.x = bp.x; stringDrag.y = bp.y;
        drawThreads();
      }
    }
    requestAnimationFrame(tick);
  }

  function bringFront(p) {
    var max = 1;
    state.photos.forEach(function (item) { if ((item.z || 0) > max) max = item.z; });
    p.z = max + 1;
    if (photoNodes[p.id]) photoNodes[p.id].style.zIndex = String(p.z);
  }
  function startPhotoDrag(p, e) {
    bringFront(p);
    var bp = boardPoint(e.clientX, e.clientY);
    drag = { kind: 'photo', id: p.id, pid: e.pointerId, ox: bp.x - p.x, oy: bp.y - p.y, cx: e.clientX, cy: e.clientY, moved: false, sx: e.clientX, sy: e.clientY, before: { x: p.x, y: p.y, w: p.w } };
    if (photoNodes[p.id]) photoNodes[p.id].classList.add('is-lifted');
    placePhoto(p.id);
    view.classList.add('is-dragging');
    markActive();
  }
  function startPinMove(pin, e) {
    pinMove = { id: pin.id, pid: e.pointerId, cx: e.clientX, cy: e.clientY, before: { photoId: pin.photoId, u: pin.u, v: pin.v, x: pin.x, y: pin.y } };
    if (pinNodes[pin.id]) pinNodes[pin.id].classList.add('is-lifted');
    setStatus('핀을 옮기고 있습니다.');
  }
  function wobble(p) {
    var fig = photoNodes[p.id];
    if (fig && !reduceMotion.matches) {
      fig.classList.remove('is-wobble');
      void fig.offsetWidth;
      fig.classList.add('is-wobble');
    }
    setStatus('지금은 새 글과 수정을 받지 않습니다. 잠시 뒤에 다시 와 주세요.');
  }

  var pressTimer = null;
  view.addEventListener('pointerdown', function (e) {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    pointers[e.pointerId] = { x: e.clientX, y: e.clientY, type: e.pointerType };
    if (Object.keys(pointers).length === 2) {
      drag = null; pinMove = null; stringDrag = null;
      var ids = Object.keys(pointers);
      var a = pointers[ids[0]], b = pointers[ids[1]];
      drag = { kind: 'pinch', dist: Math.hypot(a.x - b.x, a.y - b.y), scale: scale, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
      return;
    }
    var t = e.target;
    if (!(t instanceof Element)) return;
    if (t.closest('.cork-menu, .cork-caption-pop, .cork-key, .cork-minimap')) return;
    view.focus({ preventScroll: true });
    hideMenu();
    var bp = boardPoint(e.clientX, e.clientY);

    if (tool === 'marker') {
      strokeDraw = { pid: e.pointerId, points: [[bp.x, bp.y]] };
      try { view.setPointerCapture(e.pointerId); } catch (err) {}
      return;
    }
    if (tool === 'note' || tool === 'card') {
      addPaper(tool, bp.x, bp.y);
      tool = '';
      root.classList.remove('is-pinning', 'is-marking');
      return;
    }
    if (tool === 'pin') {
      skipDoublePin = true;
      placePinAt(bp.x, bp.y, hitPhoto(bp.x, bp.y)).then(function () { setStatus('핀을 꽂았습니다. 핀 도구를 끄려면 Esc를 누르세요.'); }).catch(function (err) { if (err.message !== 'paused') setStatus(err.message); });
      return;
    }

    var handle = hitHandle(e.clientX, e.clientY);
    if (handle) {
      drag = { kind: 'handle', pid: e.pointerId, thread: handle.dataset.thread, end: handle.dataset.end, moved: false };
      try { view.setPointerCapture(e.pointerId); } catch (err) {}
      return;
    }
    var resize = t.closest('.cork-resize');
    if (resize) {
      var fig = resize.closest('.cork-photo');
      var rp = fig && photoById(fig.dataset.id);
      if (rp && canMovePhoto(rp)) {
        drag = { kind: 'resize', id: rp.id, pid: e.pointerId, sx: e.clientX, startW: rp.w, before: { x: rp.x, y: rp.y, w: rp.w } };
        try { view.setPointerCapture(e.pointerId); } catch (err) {}
      }
      return;
    }

    var pin = hitPin(e.clientX, e.clientY, e.pointerType);
    if (pin) {
      if (pinNodes[pin.id]) pinNodes[pin.id].classList.add('is-press');
      var pt = pinPoint(pin);
      if (pinMoveArm === pin.id) {
        if (!canMovePin(pin)) wobble(photoById(pin.photoId) || { id: '' });
        else startPinMove(pin, e);
        pinMoveArm = '';
      } else {
        stringDrag = { id: pin.id, pid: e.pointerId, from: pt, x: pt.x, y: pt.y, cx: e.clientX, cy: e.clientY, sx: e.clientX, sy: e.clientY, moved: false, hold: false };
        pressTimer = setTimeout(function () {
          if (!stringDrag || stringDrag.id !== pin.id || stringDrag.moved) return;
          stringDrag = null;
          if (!canMovePin(pin)) {
            setStatus('지금은 새 글과 수정을 받지 않습니다. 잠시 뒤에 다시 와 주세요.');
            return;
          }
          startPinMove(pin, e);
        }, 250);
      }
      try { view.setPointerCapture(e.pointerId); } catch (err) {}
      e.preventDefault();
      return;
    }

    var thread = hitThread(e.clientX, e.clientY);
    var photo = hitPhoto(bp.x, bp.y);
    if (thread) {
      drag = { kind: 'thread', id: thread.id, pid: e.pointerId, moved: false };
      try { view.setPointerCapture(e.pointerId); } catch (err) {}
      return;
    }
    if (photo) {
      hideCaption();
      focus = { kind: 'photo', id: photo.id };
      selectedThread = '';
      applyFocus();
      if (canMovePhoto(photo)) bringFront(photo);
      if (e.pointerType === 'touch') {
        drag = { kind: 'pending-touch', id: photo.id, pid: e.pointerId, sx: e.clientX, sy: e.clientY, moved: false };
        pressTimer = setTimeout(function () {
          if (!drag || drag.kind !== 'pending-touch' || drag.moved) return;
          if (!canMovePhoto(photo)) { wobble(photo); drag = null; return; }
          startPhotoDrag(photo, e);
        }, 250);
      } else {
        drag = { kind: 'pending-mouse', id: photo.id, pid: e.pointerId, sx: e.clientX, sy: e.clientY, moved: false };
      }
      try { view.setPointerCapture(e.pointerId); } catch (err) {}
      return;
    }
    var stroke = hitStroke(bp.x, bp.y);
    if (stroke) {
      focus = { kind: 'stroke', id: stroke.id };
      applyFocus();
      drag = { kind: 'stroke', id: stroke.id, pid: e.pointerId, moved: false };
      try { view.setPointerCapture(e.pointerId); } catch (err) {}
      return;
    }
    clearFocus();
    drag = { kind: 'pan', pid: e.pointerId, sx: e.clientX, sy: e.clientY, startX: panX, startY: panY, moved: false };
    try { view.setPointerCapture(e.pointerId); } catch (err) {}
  });

  view.addEventListener('pointermove', function (e) {
    if (pointers[e.pointerId]) { pointers[e.pointerId].x = e.clientX; pointers[e.pointerId].y = e.clientY; }
    if (drag && drag.kind === 'pinch') {
      var ids = Object.keys(pointers);
      if (ids.length < 2) return;
      var a = pointers[ids[0]], b = pointers[ids[1]];
      var dist = Math.hypot(a.x - b.x, a.y - b.y);
      var cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
      if (drag.dist > 0) zoomAt(cx, cy, drag.scale * (dist / drag.dist));
      return;
    }
    if (strokeDraw && strokeDraw.pid === e.pointerId) {
      var sp = boardPoint(e.clientX, e.clientY);
      var last = strokeDraw.points[strokeDraw.points.length - 1];
      if (Math.hypot(sp.x - last[0], sp.y - last[1]) > 8 && strokeDraw.points.length < 80) strokeDraw.points.push([sp.x, sp.y]);
      drawMarks();
      return;
    }
    if (pinMove && pinMove.pid === e.pointerId) {
      pinMove.cx = e.clientX; pinMove.cy = e.clientY;
      updateCarry(e.clientX, e.clientY);
      followPin();
      return;
    }
    if (stringDrag && stringDrag.pid === e.pointerId) {
      var sbp = boardPoint(e.clientX, e.clientY);
      stringDrag.x = sbp.x; stringDrag.y = sbp.y; stringDrag.cx = e.clientX; stringDrag.cy = e.clientY;
      if (Math.hypot(e.clientX - stringDrag.sx, e.clientY - stringDrag.sy) > 6) {
        stringDrag.moved = true;
        clearTimeout(pressTimer);
      }
      updateCarry(e.clientX, e.clientY);
      drawThreads();
      return;
    }
    if (!drag || drag.pid !== e.pointerId) return;
    var dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    if (!drag.moved && Math.hypot(dx, dy) > 6) drag.moved = true;
    if (drag.kind === 'pending-touch') {
      if (drag.moved) {
        clearTimeout(pressTimer);
        drag.kind = 'pan';
        drag.startX = panX + dx / scale;
        drag.startY = panY + dy / scale;
      }
      return;
    }
    if (drag.kind === 'pending-mouse') {
      if (Math.hypot(dx, dy) > 4) {
        var moving = photoById(drag.id);
        if (!moving || !canMovePhoto(moving)) { wobble(moving || { id: drag.id }); drag = null; return; }
        var startEvent = { clientX: drag.sx, clientY: drag.sy, pointerId: drag.pid };
        startPhotoDrag(moving, startEvent);
        drag.cx = e.clientX;
        drag.cy = e.clientY;
        drag.moved = true;
        followPhoto();
      }
      return;
    }
    if (drag.kind === 'pan' && drag.moved) {
      panX = drag.startX - dx / scale;
      panY = drag.startY - dy / scale;
      clampPan();
      applyView();
    }
    if (drag.kind === 'photo') {
      drag.cx = e.clientX; drag.cy = e.clientY;
      updateCarry(e.clientX, e.clientY);
      followPhoto();
    }
    if (drag.kind === 'resize') {
      var p = photoById(drag.id);
      if (!p) return;
      p.w = Math.round(clamp(drag.startW + (e.clientX - drag.sx) / scale, 120, 640));
      placePhoto(p.id);
      state.pins.forEach(function (pin) { if (pin.photoId === p.id) placePin(pin.id); });
      drawThreads();
    }
  });

  var lastRelease = 0, lastReleaseX = 0, lastReleaseY = 0, clickTimer = null;
  var skipDoublePin = false;
  function maybePinOnDouble(e) {
    if (skipDoublePin) { skipDoublePin = false; lastRelease = 0; return false; }
    var now = Date.now();
    var doubled = now - lastRelease < 340 && Math.hypot(e.clientX - lastReleaseX, e.clientY - lastReleaseY) < 28;
    lastRelease = now; lastReleaseX = e.clientX; lastReleaseY = e.clientY;
    if (!doubled) return false;
    clearTimeout(clickTimer);
    hideCaption();
    var bp = boardPoint(e.clientX, e.clientY);
    placePinAt(bp.x, bp.y, hitPhoto(bp.x, bp.y)).then(function () { setStatus('핀을 꽂았습니다.'); }).catch(function (err) { if (err.message !== 'paused') setStatus(err.message); });
    lastRelease = 0;
    return true;
  }

  function endPointer(e) {
    delete pointers[e.pointerId];
    carrySpeedX = 0; carrySpeedY = 0;
    if (strokeDraw && strokeDraw.pid === e.pointerId) {
      var drawn = strokeDraw;
      strokeDraw = null;
      if (state.paused && !ownerMode) { setStatus('지금은 새 글과 수정을 받지 않습니다. 잠시 뒤에 다시 와 주세요.'); drawMarks(); return; }
      if (drawn.points.length > 1) {
        api('/api/strokes', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ points: drawn.points }) })
          .then(function (res) {
            if (res.token) saveVisitorToken(res.token);
            remember({ kind: 'stroke', id: res.stroke.id });
            return refresh(true);
          }).then(function () { setStatus('표시를 남겼습니다.'); })
          .catch(function (err) { setStatus(err.message); drawMarks(); });
      } else drawMarks();
      return;
    }
    if (pinMove && pinMove.pid === e.pointerId) {
      var movedPin = pinById(pinMove.id);
      var before = pinMove.before;
      if (pinNodes[pinMove.id]) pinNodes[pinMove.id].classList.remove('is-lifted', 'is-press');
      pinMove = null;
      if (movedPin) {
        sendPin(movedPin, true).then(function () {
          remember({ kind: 'pin-move', id: movedPin.id, before: before });
          setStatus('핀을 옮겼습니다.');
        });
      }
      return;
    }
    if (stringDrag && stringDrag.pid === e.pointerId) {
      clearTimeout(pressTimer);
      var sd = stringDrag;
      stringDrag = null;
      var node = pinNodes[sd.id];
      if (node) node.classList.remove('is-press');
      if (!sd.moved) {
        var pin = pinById(sd.id);
        if (pin) openPinMenu(pin);
        drawThreads();
        return;
      }
      var targetPin = hitPin(e.clientX, e.clientY, e.pointerType);
      if (targetPin && targetPin.id !== sd.id) {
        connectPins(sd.id, targetPin.id).then(function () { setStatus('두 핀을 선으로 이었습니다.'); }).catch(function (err) { setStatus(err.message); drawThreads(); });
        return;
      }
      var bp = boardPoint(e.clientX, e.clientY);
      placePinAt(bp.x, bp.y, hitPhoto(bp.x, bp.y)).then(function (made) {
        return connectPins(sd.id, made.id);
      }).then(function () { setStatus('핀을 꽂고 선을 이었습니다.'); }).catch(function (err) { if (err.message !== 'paused') setStatus(err.message); drawThreads(); });
      return;
    }
    if (!drag || (drag.pid !== e.pointerId && drag.kind !== 'pinch')) return;
    clearTimeout(pressTimer);
    var d = drag;
    drag = null;
    view.classList.remove('is-dragging');
    if (d.kind === 'pinch') return;
    if (d.kind === 'handle') {
      var thread = threadById(d.thread);
      var land = hitPin(e.clientX, e.clientY, e.pointerType);
      if (thread && land) {
        var body = {};
        body[d.end] = land.id;
        patchThread(thread, body);
      }
      return;
    }
    if (d.kind === 'thread' && !d.moved) {
      var th = threadById(d.id);
      if (th) openThreadMenu(th);
      return;
    }
    if (d.kind === 'stroke' && !d.moved) {
      var st = null;
      for (var si = 0; si < state.strokes.length; si++) if (state.strokes[si].id === d.id) st = state.strokes[si];
      if (st) openStrokeMenu(st);
      return;
    }
    if (d.kind === 'resize') {
      var rp = photoById(d.id);
      if (rp) {
        sendMove(rp, true).then(function () { remember({ kind: 'photo-move', id: rp.id, before: d.before }); });
      }
      return;
    }
    if (d.kind === 'photo') {
      var fig = photoNodes[d.id];
      if (fig) fig.classList.remove('is-lifted');
      var p = photoById(d.id);
      if (p) {
        placePhoto(p.id);
        sendMove(p, true);
        if (d.moved) {
          remember({ kind: 'photo-move', id: p.id, before: d.before });
          setStatus('사진을 옮겼습니다.');
          return;
        }
      }
    }
    if (!d.moved && maybePinOnDouble(e)) return;
    if ((d.kind === 'photo' || d.kind === 'pending-touch' || d.kind === 'pending-mouse') && !d.moved && d.id) {
      var photo = photoById(d.id);
      clearTimeout(clickTimer);
      clickTimer = setTimeout(function () {
        if (photo) openPhotoMenu(photo);
      }, 280);
    }
  }
  view.addEventListener('pointerup', endPointer);
  view.addEventListener('pointercancel', function (e) { delete pointers[e.pointerId]; endPointer(e); });

  view.addEventListener('wheel', function (e) {
    e.preventDefault();
    var factor = e.deltaY < 0 ? 1.08 : 1 / 1.08;
    if (e.ctrlKey) factor = e.deltaY < 0 ? 1.04 : 1 / 1.04;
    zoomAt(e.clientX, e.clientY, scale * factor);
  }, { passive: false });
  view.addEventListener('keydown', function (e) {
    var step = (e.shiftKey ? 240 : 80) / scale;
    if (e.key === 'ArrowRight') { panX += step; clampPan(); applyView(); e.preventDefault(); }
    else if (e.key === 'ArrowLeft') { panX -= step; clampPan(); applyView(); e.preventDefault(); }
    else if (e.key === 'ArrowDown') { panY += step; clampPan(); applyView(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { panY -= step; clampPan(); applyView(); e.preventDefault(); }
    else if (e.key === '+' || e.key === '=') { zoomBy(1.15); e.preventDefault(); }
    else if (e.key === '-' || e.key === '_') { zoomBy(1 / 1.15); e.preventDefault(); }
    else if (e.key === '0') { showWhole(); e.preventDefault(); }
    else if (e.key === 'Escape') {
      hideMenu(); hideCaption(); clearFocus(); stringDrag = null; pinMove = null; drawThreads();
      if (tool === 'pin') {
        tool = '';
        root.classList.remove('is-pinning');
        document.getElementById('cork-pin-tool').setAttribute('aria-pressed', 'false');
        setStatus('');
      }
    }
  });
  view.addEventListener('dblclick', function (e) { e.preventDefault(); });
  view.addEventListener('contextmenu', function (e) {
    e.preventDefault();
    var bp = boardPoint(e.clientX, e.clientY);
    var pin = hitPin(e.clientX, e.clientY, 'mouse');
    if (pin) { openPinMenu(pin); return; }
    var thread = hitThread(e.clientX, e.clientY);
    if (thread) { openThreadMenu(thread); return; }
    var photo = hitPhoto(bp.x, bp.y);
    if (photo) { openPlaceMenu(bp.x, bp.y, photo); return; }
    var stroke = hitStroke(bp.x, bp.y);
    if (stroke) { openStrokeMenu(stroke); return; }
    openPlaceMenu(bp.x, bp.y, null);
  });
  window.addEventListener('keydown', function (e) {
    if (e.key !== 'Delete' && e.key !== 'Backspace') return;
    var tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target && e.target.isContentEditable)) return;
    if (!selected) return;
    e.preventDefault();
    deleteSelected(selected.kind, selected.id);
  });

  function openCaption(photo) {
    hideMenu();
    captionPop.hidden = false;
    captionPop.dataset.photo = photo.id;
    var bodyLabel = captionPop.querySelector('.cork-body-label');
    var whenEl = document.getElementById('cork-note-when');
    if (photo.kind === 'note' || photo.kind === 'card') {
      captionInput.parentElement.hidden = true;
      dateInput.parentElement.hidden = true;
      bodyLabel.hidden = false;
      bodyInput.maxLength = photo.kind === 'card' ? 400 : 200;
      bodyInput.value = photo.body || '';
      var stamp = photo.kind === 'note' ? seoulDate(photo.createdAt) : '';
      if (whenEl) {
        whenEl.textContent = stamp;
        whenEl.hidden = !stamp;
      }
      bodyInput.focus();
    } else {
      captionInput.parentElement.hidden = false;
      dateInput.parentElement.hidden = false;
      bodyLabel.hidden = true;
      if (whenEl) { whenEl.hidden = true; whenEl.textContent = ''; }
      captionInput.value = photo.caption || '';
      dateInput.value = photo.takenOn || '';
      captionInput.focus();
    }
    positionMenu();
  }
  function saveCaption() {
    var id = captionPop.dataset.photo;
    var p = id && photoById(id);
    if (!p) return;
    var body = {};
    if (p.kind === 'note' || p.kind === 'card') body.body = bodyInput.value;
    else { body.caption = captionInput.value.slice(0, 80); body.takenOn = dateInput.value.trim(); }
    var before = { caption: p.caption, takenOn: p.takenOn, body: p.body };
    api('/api/photos/' + encodeURIComponent(id), {
      method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body)
    }).then(function () {
      remember({ kind: 'photo-edit', id: id, before: before });
      return refresh(true);
    }).then(function () { setStatus('적어 두었습니다.'); }).catch(function (err) { setStatus(refuseText(err, '고칠')); });
  }
  captionInput.addEventListener('change', saveCaption);
  dateInput.addEventListener('change', saveCaption);
  bodyInput.addEventListener('change', saveCaption);

  var lb = document.getElementById('cork-lightbox');
  function openLightbox(id) {
    var p = photoById(id);
    if (!p || p.kind !== 'photo') return;
    document.getElementById('cork-lightbox-img').src = imageUrl(p);
    document.getElementById('cork-lightbox-img').alt = p.caption || '';
    var text = document.getElementById('cork-lightbox-text');
    var link = document.getElementById('cork-lightbox-link');
    text.textContent = [p.caption, p.takenOn].filter(Boolean).join(' ');
    text.hidden = !text.textContent;
    if (p.href && /^https:\/\/raflippi\.github\.io\//.test(p.href)) { link.href = p.href; link.hidden = false; }
    else { link.hidden = true; link.removeAttribute('href'); }
    document.getElementById('cork-lightbox-cap').hidden = !(text.textContent || !link.hidden);
    if (typeof lb.showModal === 'function') lb.showModal(); else lb.setAttribute('open', '');
  }
  document.getElementById('cork-lightbox-close').addEventListener('click', function () { lb.close(); });
  lb.addEventListener('click', function (e) { if (e.target === lb) lb.close(); });

  function addPaper(kind, x, y) {
    if (state.paused && !ownerMode) { setStatus('지금은 새 글과 수정을 받지 않습니다. 잠시 뒤에 다시 와 주세요.'); return; }
    var paper = kind === 'card' ? '#f7f1e4' : PAPERS[Math.floor(Math.random() * PAPERS.length)];
    api('/api/notes', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind: kind, x: x, y: y, body: '', paper: paper }) })
      .then(function (res) {
        if (res.token) saveVisitorToken(res.token);
        remember({ kind: 'photo', id: res.photo.id });
        return refresh(true);
      }).then(function () { setStatus(kind === 'card' ? '종이를 붙였습니다. 눌러서 글을 적을 수 있습니다.' : '쪽지를 붙였습니다. 눌러서 글을 적을 수 있습니다.'); })
      .catch(function (err) { setStatus(err.message); });
  }

  function uploadFile(file, at) {
    if (state.paused && !ownerMode) { setStatus('지금은 새 글과 수정을 받지 않습니다. 잠시 뒤에 다시 와 주세요.'); return; }
    var okType = /^(image\/jpeg|image\/png|image\/webp|image\/gif)$/.test(file.type) || /\.(jpe?g|png|webp|gif)$/i.test(file.name);
    if (!okType) { setStatus('JPEG, PNG, WebP, GIF 사진만 올릴 수 있습니다.'); return; }
    if (file.size > 15 * 1024 * 1024) { setStatus('사진 파일이 너무 큽니다. 15MB 이하로 올려 주세요.'); return; }
    var id = 'preview-' + Math.random().toString(36).slice(2, 8);
    var url = URL.createObjectURL(file);
    previews[id] = url;
    var w = narrow() ? 220 : 300;
    var photo = { id: id, kind: 'photo', preview: true, x: Math.round(at.x - w / 2), y: Math.round(at.y - 80), w: w, rot: Math.round((Math.random() * 5 - 2.5) * 10) / 10, z: 9999, caption: '', takenOn: '', href: '', imageUrl: url };
    state.photos.push(photo);
    render();
    setStatus('사진을 붙이고 있습니다.');
    var form = new FormData();
    form.append('file', file, file.name || 'photo.jpg');
    form.append('x', String(photo.x));
    form.append('y', String(photo.y));
    form.append('w', String(photo.w));
    form.append('rot', String(photo.rot));
    form.append('caption', '');
    api('/api/photos', { method: 'POST', body: form }).then(function (body) {
      if (body.token) saveVisitorToken(body.token);
      URL.revokeObjectURL(url);
      delete previews[id];
      state.photos = state.photos.filter(function (p) { return p.id !== id; });
      remember({ kind: 'photo', id: body.photo.id });
      markActive();
      return refresh(true);
    }).then(function () { setStatus('사진을 붙였습니다. 짧은 글은 사진을 눌러 적을 수 있습니다.'); })
      .catch(function (err) {
        URL.revokeObjectURL(url);
        delete previews[id];
        state.photos = state.photos.filter(function (p) { return p.id !== id; });
        render();
        setStatus(err.message);
      });
  }

  function refreshMine() {
    if (!visitorToken()) { minePhotos = {}; minePins = {}; mineThreads = {}; mineStrokes = {}; return Promise.resolve(); }
    return api('/api/mine').then(function (body) {
      minePhotos = {}; minePins = {}; mineThreads = {}; mineStrokes = {};
      (body.photoIds || []).forEach(function (id) { minePhotos[id] = true; });
      (body.pinIds || []).forEach(function (id) { minePins[id] = true; });
      (body.threadIds || []).forEach(function (id) { mineThreads[id] = true; });
      (body.strokeIds || []).forEach(function (id) { mineStrokes[id] = true; });
    }).catch(function () {});
  }

  var refreshing = false;
  var refreshQueued = false;
  function refresh(force) {
    if (refreshing) {
      if (force) refreshQueued = true;
      return Promise.resolve();
    }
    if (!force && ((drag && (drag.kind === 'photo' || drag.kind === 'resize')) || stringDrag || pinMove || strokeDraw)) return Promise.resolve();
    refreshing = true;
    return api('/api/live?since=' + (force ? 0 : state.revision)).then(function (body) {
      if (body.unchanged) return;
      state.length = body.length || 4800;
      state.height = body.height || 3000;
      state.paused = !!body.paused;
      state.revision = body.revision;
      var localPreview = state.photos.filter(function (p) { return p.preview; });
      state.photos = (body.photos || []).concat(localPreview);
      state.pins = body.pins || [];
      state.threads = body.threads || [];
      state.strokes = body.strokes || [];
      state.colorMeanings = body.colorMeanings || {};
      markActive();
      applyPaused();
      renderKey();
      return refreshMine().then(function () { render(); });
    }).catch(function () {
      if (force) setStatus('판을 불러오지 못했습니다. 잠시 뒤에 다시 시도해 주세요.');
    }).then(function () {
      refreshing = false;
      if (refreshQueued) {
        refreshQueued = false;
        return refresh(true);
      }
    });
  }
  function applyPaused() {
    var add = document.getElementById('cork-add');
    if (add) add.disabled = !!state.paused && !ownerMode;
    var pauseBtn = document.getElementById('cork-pause');
    if (pauseBtn) pauseBtn.textContent = state.paused ? '새 글 다시 받기' : '새 글 잠시 멈추기';
  }
  function renderKey() {
    var list = document.getElementById('cork-key-colors');
    list.innerHTML = '';
    COLORS.forEach(function (c) {
      var li = document.createElement('li');
      var meaning = state.colorMeanings[c];
      li.textContent = meaning ? meaning : '뜻을 아직 적지 않은 색';
      li.style.borderLeft = '10px solid ' + c;
      li.style.paddingLeft = '6px';
      list.appendChild(li);
    });
    var edit = document.getElementById('cork-key-edit');
    edit.hidden = !ownerMode;
    if (!ownerMode) return;
    edit.innerHTML = '';
    COLORS.forEach(function (c) {
      var input = document.createElement('input');
      input.type = 'text';
      input.maxLength = 40;
      input.value = state.colorMeanings[c] || '';
      input.placeholder = '이 색의 뜻';
      input.addEventListener('change', function () {
        api('/api/owner/colors', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ color: c, meaning: input.value }) })
          .then(function () { return refresh(true); })
          .catch(function (err) { setStatus(err.message); });
      });
      edit.appendChild(input);
    });
  }

  function syncSwatches() {
    var box = document.getElementById('cork-swatches');
    Array.prototype.forEach.call(box.children, function (el) {
      el.setAttribute('aria-pressed', el.dataset.color === threadColor ? 'true' : 'false');
    });
  }
  function setTool(name) {
    tool = tool === name ? '' : name;
    root.classList.toggle('is-pinning', tool === 'pin');
    root.classList.toggle('is-marking', tool === 'marker');
    document.getElementById('cork-pin-tool').setAttribute('aria-pressed', tool === 'pin' ? 'true' : 'false');
    document.getElementById('cork-marker-tool').setAttribute('aria-pressed', tool === 'marker' ? 'true' : 'false');
    if (tool === 'pin') setStatus('핀을 꽂을 자리를 누르세요.');
    else if (tool === 'marker') setStatus('붉은 표시를 그어 주세요.');
    else if (tool === 'note' || tool === 'card') setStatus('붙일 자리를 누르세요.');
  }

  function setupTools() {
    var box = document.getElementById('cork-swatches');
    COLORS.forEach(function (c) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'cork-swatch';
      b.dataset.color = c;
      b.style.background = c;
      b.setAttribute('aria-label', '선 색');
      b.addEventListener('click', function () { threadColor = c; syncSwatches(); });
      box.appendChild(b);
    });
    syncSwatches();
    document.getElementById('cork-add').addEventListener('change', function (e) {
      var files = Array.prototype.slice.call(e.target.files || []);
      var cx = panX + (viewW / scale) / 2;
      var cy = panY + (viewH / scale) / 2;
      files.forEach(function (file, i) { uploadFile(file, { x: cx + i * 24, y: cy + i * 24 }); });
      e.target.value = '';
    });
    document.getElementById('cork-pin-tool').addEventListener('click', function () { setTool('pin'); });
    document.getElementById('cork-note-tool').addEventListener('click', function () { setTool('note'); });
    document.getElementById('cork-card-tool').addEventListener('click', function () { setTool('card'); });
    document.getElementById('cork-marker-tool').addEventListener('click', function () { setTool('marker'); });
    document.getElementById('cork-zoom-in').addEventListener('click', function () { zoomBy(1.2); });
    document.getElementById('cork-zoom-out').addEventListener('click', function () { zoomBy(1 / 1.2); });
    document.getElementById('cork-zoom-fit').addEventListener('click', showWhole);
    document.getElementById('cork-menu-toggle').addEventListener('click', function () {
      var more = document.getElementById('cork-more');
      var open = !more.classList.contains('is-open');
      more.classList.toggle('is-open', open);
      this.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    document.getElementById('cork-key-open').addEventListener('click', function () { keyEl.hidden = false; renderKey(); });
    document.getElementById('cork-key-close').addEventListener('click', function () { keyEl.hidden = true; });
    document.getElementById('cork-minimap-fold').addEventListener('click', function () {
      minimap.classList.toggle('is-folded');
      this.textContent = minimap.classList.contains('is-folded') ? '지도 펴기' : '지도 접기';
      drawMinimap();
    });
    var miniDrag = false;
    miniCanvas.addEventListener('pointerdown', function (e) {
      miniDrag = true;
      minimapToBoard(e.clientX, e.clientY);
      e.preventDefault();
    });
    window.addEventListener('pointermove', function (e) { if (miniDrag) minimapToBoard(e.clientX, e.clientY); });
    window.addEventListener('pointerup', function () { miniDrag = false; });

    document.getElementById('cork-undo').addEventListener('click', function () {
      if (!lastUndo) return;
      var job = Promise.resolve();
      if (lastUndo.kind === 'photo' || lastUndo.kind === 'pin' || lastUndo.kind === 'stroke' || lastUndo.kind === 'thread-add') {
        var path = lastUndo.kind === 'photo' ? '/api/photos/' : lastUndo.kind === 'pin' ? '/api/pins/' : lastUndo.kind === 'stroke' ? '/api/strokes/' : '/api/threads/';
        job = api(path + encodeURIComponent(lastUndo.id), { method: 'DELETE' });
      } else if (lastUndo.kind === 'restore') {
        job = api('/api/restore', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind: lastUndo.item, id: lastUndo.id }) });
      } else if (lastUndo.kind === 'photo-move') {
        job = api('/api/photos/' + encodeURIComponent(lastUndo.id), { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ x: lastUndo.before.x, y: lastUndo.before.y, w: lastUndo.before.w, seq: Date.now() }) });
      } else if (lastUndo.kind === 'photo-edit') {
        job = api('/api/photos/' + encodeURIComponent(lastUndo.id), { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(lastUndo.before) });
      } else if (lastUndo.kind === 'pin-move') {
        var b = lastUndo.before;
        var body = b.photoId ? { photoId: b.photoId, u: b.u, v: b.v, seq: Date.now() } : { x: b.x, y: b.y, seq: Date.now() };
        job = api('/api/pins/' + encodeURIComponent(lastUndo.id), { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      } else if (lastUndo.kind === 'thread') {
        job = api('/api/threads/' + encodeURIComponent(lastUndo.id), { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(lastUndo.before) });
      }
      job.then(function () {
        lastUndo = null;
        document.getElementById('cork-undo').disabled = true;
        return refresh(true);
      }).then(function () { setStatus('방금 한 일을 되돌렸습니다.'); }).catch(function (err) { setStatus(refuseText(err, '되돌릴')); });
    });

    document.getElementById('cork-owner-open').addEventListener('click', function () {
      document.getElementById('cork-owner-panel').hidden = false;
      document.getElementById('cork-owner-secret').focus();
    });
    if (ownerQuick) ownerQuick.addEventListener('click', function () {
      ownerQuick.hidden = true;
      document.getElementById('cork-owner-panel').hidden = false;
      document.getElementById('cork-owner-secret').focus();
    });
    document.getElementById('cork-owner-login').addEventListener('click', function () {
      var input = document.getElementById('cork-owner-secret');
      var secret = input.value;
      input.value = '';
      api('/api/owner/session', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ secret: secret }) })
        .then(function (body) {
          saveOwnerToken(body.token);
          ownerMode = true;
          document.getElementById('cork-owner-panel').hidden = true;
          document.getElementById('cork-owner-tools').hidden = false;
          document.getElementById('cork-owner-open').hidden = true;
          setStatus('주인 모드를 열었습니다.');
          renderKey();
        }).catch(function (err) { setStatus(err.message); });
    });
    document.getElementById('cork-owner-close').addEventListener('click', function () {
      ownerMode = false;
      saveOwnerToken('');
      document.getElementById('cork-owner-tools').hidden = true;
      document.getElementById('cork-owner-open').hidden = false;
      setStatus('주인 모드를 닫았습니다.');
      renderKey();
    });
    document.getElementById('cork-pause').addEventListener('click', function () {
      api('/api/owner/pause', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ paused: !state.paused }) })
        .then(function () { return refresh(true); })
        .then(function () { setStatus(state.paused ? '새 글과 수정을 잠시 멈췄습니다.' : '새 글과 수정을 다시 받습니다.'); })
        .catch(function (err) { setStatus(err.message); });
    });

    var drop = document.getElementById('cork-drop');
    var depth = 0;
    function hasFiles(e) { return e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') !== -1; }
    root.addEventListener('dragenter', function (e) { if (hasFiles(e)) { depth++; drop.hidden = false; e.preventDefault(); } });
    root.addEventListener('dragover', function (e) { if (hasFiles(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
    root.addEventListener('dragleave', function () { depth = Math.max(0, depth - 1); if (!depth) drop.hidden = true; });
    root.addEventListener('drop', function (e) {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0; drop.hidden = true;
      var bp = boardPoint(e.clientX, e.clientY);
      Array.prototype.slice.call(e.dataTransfer.files || []).forEach(function (file, i) {
        uploadFile(file, { x: bp.x + i * 24, y: bp.y + i * 24 });
      });
    });
  }

  function schedulePoll() {
    clearTimeout(pollTimer);
    var wait = (drag || stringDrag || pinMove || Date.now() < activeUntil) ? 250 : 450;
    pollTimer = setTimeout(function () { refresh(false).then(schedulePoll, schedulePoll); }, wait);
  }

  function verifyOwner() {
    if (!ownerToken()) return Promise.resolve();
    return api('/api/owner/session').then(function () {
      ownerMode = true;
      document.getElementById('cork-owner-tools').hidden = false;
      document.getElementById('cork-owner-open').hidden = true;
    }).catch(function () {
      ownerMode = false;
      saveOwnerToken('');
    });
  }

  if (window.ResizeObserver) new ResizeObserver(function () { fitBoard(); placeAll(); }).observe(view);
  window.addEventListener('resize', function () { fitBoard(); placeAll(); });

  setupTools();
  verifyOwner().then(function () { return refresh(true); }).then(function () {
    showWhole();
    schedulePoll();
  });
  requestAnimationFrame(tick);

  window.corkboardDebug = {
    get x() { return panX; },
    get y() { return panY; },
    get scale() { return scale; },
    get fitScale() { return fitScale; },
    get state() { return JSON.parse(JSON.stringify(state)); },
    setZoom: function (next) {
      var o = viewOrigin();
      zoomAt(o.left + viewW / 2, o.top + viewH / 2, next);
    },
    lookAt: function (x, y) {
      panX = x - (viewW / scale) / 2;
      panY = y - (viewH / scale) / 2;
      clampPan();
      applyView();
    },
    fit: showWhole,
    boardPoint: boardPoint,
    clientOf: clientOf,
    pinPoint: function (id) { return pinPoint(pinById(id)); },
    pinClient: function (id) {
      var pt = pinPoint(pinById(id));
      return pt ? clientOf(pt.x, pt.y) : null;
    },
    viewRect: function () { return { x: panX, y: panY, w: viewW / scale, h: viewH / scale }; },
    threadGap: function () {
      var worst = 0;
      state.threads.forEach(function (t) {
        var pa = pinPoint(pinById(t.a));
        var pb = pinPoint(pinById(t.b));
        var na = pinNodes[t.a], nb = pinNodes[t.b];
        if (!pa || !pb || !na || !nb) return;
        worst = Math.max(worst, Math.hypot(pa.x - parseFloat(na.style.left), pa.y - parseFloat(na.style.top)));
        worst = Math.max(worst, Math.hypot(pb.x - parseFloat(nb.style.left), pb.y - parseFloat(nb.style.top)));
      });
      return worst;
    }
  };
})();
