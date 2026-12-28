(function () {
  'use strict';

  var root = document.getElementById('cork');
  if (!root) return;

  var view = document.getElementById('cork-view');
  var board = document.getElementById('cork-board');
  var photosEl = document.getElementById('cork-photos');
  var pinsEl = document.getElementById('cork-pins');
  var threadsEl = document.getElementById('cork-threads');
  var statusEl = document.getElementById('cork-status');
  var progressEl = document.getElementById('cork-progress');
  var edgeL = view.querySelector('.cork-edge-left');
  var edgeR = view.querySelector('.cork-edge-right');
  var noteEl = document.getElementById('cork-note');

  var API = (window.CORK_API || '').replace(/\/$/, '');
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var COLORS = ['#a3241c', '#1f3f7a', '#e8dcc0', '#222222', '#d9a21b', '#2f6b3a'];
  var TOKEN_KEY = 'raflippi-cork-visitor';
  var OWNER_KEY = 'raflippi-cork-owner';

  var state = { version: 1, length: 16000, photos: [], threads: [], paused: false, revision: 0 };
  var minePhotos = {};
  var mineThreads = {};
  var ownerMode = false;
  var threadColor = COLORS[0];
  var pending = null;
  var lastMine = null;

  function setStatus(msg) { if (statusEl) statusEl.textContent = msg || ''; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function photoById(id) {
    if (pending && pending.id === id) return pending;
    for (var i = 0; i < state.photos.length; i++) if (state.photos[i].id === id) return state.photos[i];
    return null;
  }
  function imageUrl(p) {
    if (p.preview) return p.preview;
    var path = p.imageUrl || '';
    if (/^https?:\/\//.test(path) || path.indexOf('blob:') === 0) return path;
    return API + path;
  }
  function visitorToken() {
    try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; }
  }
  function saveVisitorToken(token) {
    if (!token) return;
    try { localStorage.setItem(TOKEN_KEY, token); } catch (e) {}
  }
  function ownerToken() {
    try { return localStorage.getItem(OWNER_KEY) || ''; } catch (e) { return ''; }
  }
  function saveOwnerToken(token) {
    try {
      if (token) localStorage.setItem(OWNER_KEY, token);
      else localStorage.removeItem(OWNER_KEY);
    } catch (e) {}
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

  var x = 0, vx = 0, maxX = 0, viewW = 0, viewH = 0;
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

  var pointer = null;
  var hoverBlocked = false;
  var lastT = 0;
  var EDGE = 0.18;
  var MAX_SPEED = 1100;
  var drag = null;
  var carrySpeed = 0;

  function edgeSpeed() {
    if (!pointer || hoverBlocked || reduceMotion.matches) return 0;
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

  function tick(ts) {
    var dt = lastT ? Math.min(0.05, (ts - lastT) / 1000) : 0.016;
    lastT = ts;
    var target = carrySpeed !== 0 ? carrySpeed : edgeSpeed();
    var k = 1 - Math.exp(-dt / 0.16);
    vx += (target - vx) * k;
    if (Math.abs(vx) < 0.5 && target === 0) vx = 0;
    if (vx !== 0) {
      var before = x;
      moveTo(x + vx * dt);
      if (x === before && ((vx < 0 && x === 0) || (vx > 0 && x === maxX))) vx = 0;
      if (drag && drag.kind === 'photo') followDrag();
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
    else if (e.key === 'Escape') { cancelLink(); cancelPending(); }
  });

  var ratios = {};
  var photoNodes = {}, pinNodes = {};
  var selectedPhoto = null, selectedThread = null;
  var linking = false, firstPin = null;

  function photoHeight(p) {
    var r = ratios[p.id] || 0.75;
    return p.w * r + (viewW <= 768 ? 10 : 14);
  }
  function photoWidth(p) { return p.w + (viewW <= 768 ? 10 : 14); }

  function pinPos(p) {
    var W = photoWidth(p), H = photoHeight(p);
    var cx = p.x + W / 2, cy = p.y * viewH + H / 2;
    var lx = 0, ly = -H / 2 + 12;
    var a = p.rot * Math.PI / 180;
    return { x: cx + lx * Math.cos(a) - ly * Math.sin(a), y: cy + lx * Math.sin(a) + ly * Math.cos(a) };
  }

  function allPhotos() {
    return pending ? state.photos.concat([pending]) : state.photos;
  }

  function render() {
    board.style.width = state.length + 'px';
    var keep = {};
    allPhotos().forEach(function (p) {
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
      var url = imageUrl(p);
      if (im.getAttribute('src') !== url) im.setAttribute('src', url);
      im.alt = p.caption || '';
      fig.classList.toggle('is-pending', !!(pending && pending.id === p.id));
      placePhoto(p.id);
    });
    Object.keys(photoNodes).forEach(function (id) {
      if (!keep[id]) { photoNodes[id].remove(); pinNodes[id].remove(); delete photoNodes[id]; delete pinNodes[id]; delete ratios[id]; }
    });
    drawThreads();
    updateSelectionUI();
    measure();
  }

  function placePhoto(id) {
    var p = photoById(id);
    if (!p) return;
    var fig = photoNodes[id];
    if (!fig) return;
    fig.style.left = p.x + 'px';
    fig.style.top = (p.y * viewH) + 'px';
    fig.style.width = photoWidth(p) + 'px';
    fig.style.transform = 'rotate(' + p.rot + 'deg)';
    fig.classList.toggle('is-selected', selectedPhoto === id);
    var pin = pinNodes[id];
    var pp = pinPos(p);
    pin.style.left = pp.x + 'px';
    pin.style.top = pp.y + 'px';
    pin.classList.toggle('is-first', firstPin === id);
  }
  function placeAll() { allPhotos().forEach(function (p) { placePhoto(p.id); }); drawThreads(); }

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

  function nearestThread(clientX, clientY) {
    var bp = boardPoint(clientX, clientY);
    var best = null, bestD = 14;
    state.threads.forEach(function (th) {
      var a = photoById(th.a), b = photoById(th.b);
      if (!a || !b) return;
      var pa = pinPos(a), pb = pinPos(b);
      var dist = Math.hypot(pb.x - pa.x, pb.y - pa.y);
      var sag = Math.min(140, 12 + dist * 0.06);
      var mx = (pa.x + pb.x) / 2, my = (pa.y + pb.y) / 2 + sag;
      for (var i = 0; i <= 16; i++) {
        var t = i / 16, u = 1 - t;
        var qx = u * u * pa.x + 2 * u * t * mx + t * t * pb.x;
        var qy = u * u * pa.y + 2 * u * t * my + t * t * pb.y;
        var d = Math.hypot(bp.x - qx, bp.y - qy);
        if (d < bestD) { bestD = d; best = { dataset: { id: th.id } }; }
      }
    });
    return best;
  }

  function boardPoint(clientX, clientY) {
    var r = view.getBoundingClientRect();
    return { x: clientX - r.left + x, y: clientY - r.top };
  }

  function canMove(id) {
    if (pending && pending.id === id) return true;
    return ownerMode;
  }

  view.addEventListener('pointerdown', function (e) {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    var t = e.target;
    if (!(t instanceof Element)) return;
    if (t.closest('.cork-tools')) return;
    view.focus({ preventScroll: true });
    var pin = t.closest('.cork-pin');
    var fig = t.closest('.cork-photo');
    var thread = t.closest('.cork-thread-group') || nearestThread(e.clientX, e.clientY);

    if (linking && pin) {
      handlePinClick(pin.dataset.id);
      e.preventDefault();
      return;
    }
    var bp = boardPoint(e.clientX, e.clientY);
    if (fig && canMove(fig.dataset.id)) {
      var p = photoById(fig.dataset.id);
      selectPhoto(p.id);
      drag = { kind: 'photo', id: p.id, pid: e.pointerId, sx: e.clientX, sy: e.clientY, ox: bp.x - p.x, oy: bp.y - p.y * viewH, moved: false, cx: e.clientX, cy: e.clientY };
    } else {
      drag = { kind: 'pan', id: fig ? fig.dataset.id : null, threadId: (!fig && thread) ? thread.dataset.id : null, pid: e.pointerId, sx: e.clientX, sy: e.clientY, startX: x, moved: false };
    }
    try { view.setPointerCapture(e.pointerId); } catch (err) {}
    vx = 0;
  });

  view.addEventListener('pointermove', function (e) {
    if (!drag || drag.pid !== e.pointerId) return;
    var dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    if (!drag.moved && Math.hypot(dx, dy) > 5) {
      drag.moved = true;
      view.classList.add('is-dragging');
      if (drag.kind === 'photo' && photoNodes[drag.id]) photoNodes[drag.id].classList.add('is-lifted');
    }
    if (!drag.moved) return;
    if (drag.kind === 'pan') moveTo(drag.startX - dx);
    else {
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
      if (d.moved && ownerMode && !(pending && pending.id === d.id)) saveOwnerMove(d.id);
      return;
    }
    if (!d.moved && d.id) {
      if (ownerMode || minePhotos[d.id]) selectPhoto(d.id);
      else openLightbox(d.id);
    } else if (!d.moved && d.threadId) {
      selectThread(d.threadId);
    } else if (!d.moved) {
      selectPhoto(null); selectThread(null);
    }
  }
  view.addEventListener('pointerup', endDrag);
  view.addEventListener('pointercancel', function (e) {
    if (drag && drag.pid === e.pointerId) { drag.moved = true; endDrag(e); }
  });

  var lb = document.getElementById('cork-lightbox');
  function openLightbox(id) {
    var p = photoById(id);
    if (!p || p.preview) return;
    var img = document.getElementById('cork-lightbox-img');
    img.src = imageUrl(p);
    img.alt = p.caption || '';
    var cap = document.getElementById('cork-lightbox-cap');
    var text = document.getElementById('cork-lightbox-text');
    var link = document.getElementById('cork-lightbox-link');
    text.textContent = p.caption || '';
    text.hidden = !p.caption;
    if (p.href && /^https:\/\/raflippi\.github\.io\//.test(p.href)) {
      link.href = p.href;
      link.hidden = false;
    } else {
      link.hidden = true;
      link.removeAttribute('href');
    }
    cap.hidden = !(p.caption || (p.href && !link.hidden));
    if (typeof lb.showModal === 'function') lb.showModal(); else lb.setAttribute('open', '');
  }
  document.getElementById('cork-lightbox-close').addEventListener('click', function () { lb.close(); });
  lb.addEventListener('click', function (e) { if (e.target === lb) lb.close(); });

  function selectPhoto(id) {
    selectedPhoto = id;
    if (id) selectedThread = null;
    allPhotos().forEach(function (p) { if (photoNodes[p.id]) photoNodes[p.id].classList.toggle('is-selected', selectedPhoto === p.id); });
    drawThreads();
    updateSelectionUI();
  }
  function selectThread(id) {
    selectedThread = id;
    if (id) selectedPhoto = null;
    allPhotos().forEach(function (p) { if (photoNodes[p.id]) photoNodes[p.id].classList.remove('is-selected'); });
    drawThreads();
    updateSelectionUI();
  }
  function updateSelectionUI() {
    var mineBox = document.getElementById('cork-mine');
    var canDeleteMine = (selectedPhoto && minePhotos[selectedPhoto]) || (selectedThread && mineThreads[selectedThread]);
    mineBox.hidden = !canDeleteMine;
    var ownerDelete = document.getElementById('cork-owner-delete');
    if (ownerDelete) ownerDelete.disabled = !(selectedPhoto || selectedThread);
  }

  function handlePinClick(id) {
    if (pending && pending.id === id) { setStatus('아직 올리지 않은 사진입니다. 먼저 올려 주세요.'); return; }
    if (!firstPin) {
      firstPin = id;
      placePhoto(id);
      setStatus('첫 번째 핀을 골랐습니다. 이을 다른 핀을 누르세요. 멀리 있는 핀은 판을 옮겨서 찾으세요.');
      return;
    }
    if (firstPin === id) { setStatus('같은 핀입니다. 다른 핀을 누르세요.'); return; }
    var a = firstPin, b = id;
    setStatus('선을 잇고 있습니다.');
    api('/api/threads', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ a: a, b: b, color: threadColor })
    }).then(function (body) {
      if (body.token) saveVisitorToken(body.token);
      firstPin = null;
      lastMine = { kind: 'thread', id: body.thread.id };
      document.getElementById('cork-undo').disabled = false;
      return refresh(true);
    }).then(function () {
      setStatus('두 핀을 선으로 이었습니다.');
    }).catch(function (err) {
      setStatus(err.message);
    });
  }
  function cancelLink() {
    if (firstPin) { firstPin = null; placeAll(); setStatus('선 잇기를 취소했습니다.'); }
  }

  function saveOwnerMove(id) {
    var p = photoById(id);
    if (!p) return;
    api('/api/photos/' + encodeURIComponent(id), {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ x: p.x, y: p.y })
    }).then(function () {
      setStatus('사진을 옮겼습니다.');
    }).catch(function (err) { setStatus(err.message); refresh(true); });
  }

  function deletePhoto(id) {
    return api('/api/photos/' + encodeURIComponent(id), { method: 'DELETE' }).then(function () {
      if (lastMine && lastMine.id === id) lastMine = null;
      selectedPhoto = null;
      return refresh(true);
    });
  }
  function deleteThread(id) {
    return api('/api/threads/' + encodeURIComponent(id), { method: 'DELETE' }).then(function () {
      if (lastMine && lastMine.id === id) lastMine = null;
      selectedThread = null;
      return refresh(true);
    });
  }

  function startPending(file, at) {
    if (state.paused) { setStatus('지금은 새 사진과 선을 받지 않습니다. 잠시 뒤에 다시 와 주세요.'); return; }
    if (!file) return;
    var okType = /^(image\/jpeg|image\/png|image\/webp|image\/gif)$/.test(file.type) || /\.(jpe?g|png|webp|gif)$/i.test(file.name);
    if (!okType) { setStatus('JPEG, PNG, WebP, GIF 사진만 올릴 수 있습니다.'); return; }
    if (file.size > 8 * 1024 * 1024) { setStatus('사진 파일이 너무 큽니다. 8MB 이하로 올려 주세요.'); return; }
    cancelPending();
    var url = URL.createObjectURL(file);
    var narrow = viewW <= 768;
    var w = narrow ? Math.min(220, Math.round(viewW * 0.55)) : 300;
    var px = at ? at.x : x + viewW * 0.3;
    var py = at ? at.y : 0.25;
    pending = {
      id: 'pending',
      preview: url,
      file: file,
      x: Math.round(clamp(px, 0, state.length - w)),
      y: clamp(py, 0.02, 0.8),
      w: w,
      rot: Math.round((Math.random() * 5 - 2.5) * 10) / 10,
      caption: '',
      href: ''
    };
    root.classList.add('is-placing');
    document.getElementById('cork-place').hidden = false;
    document.getElementById('cork-caption').value = '';
    render();
    setStatus('사진을 끌어 자리를 정한 뒤 올려 주세요.');
  }
  function cancelPending() {
    if (!pending) return;
    if (pending.preview) URL.revokeObjectURL(pending.preview);
    pending = null;
    root.classList.remove('is-placing');
    var place = document.getElementById('cork-place');
    if (place) place.hidden = true;
    render();
  }

  function postPending() {
    if (!pending) return;
    var caption = (document.getElementById('cork-caption').value || '').slice(0, 80);
    var form = new FormData();
    form.append('file', pending.file, pending.file.name || 'photo.jpg');
    form.append('x', String(pending.x));
    form.append('y', String(pending.y));
    form.append('w', String(pending.w));
    form.append('rot', String(pending.rot));
    form.append('caption', caption);
    setStatus('사진을 올리고 있습니다.');
    api('/api/photos', { method: 'POST', body: form }).then(function (body) {
      if (body.token) saveVisitorToken(body.token);
      lastMine = { kind: 'photo', id: body.photo.id };
      document.getElementById('cork-undo').disabled = false;
      cancelPending();
      return refresh(true);
    }).then(function () {
      setStatus('사진을 올렸습니다.');
    }).catch(function (err) { setStatus(err.message); });
  }

  function refreshMine() {
    if (!visitorToken()) { minePhotos = {}; mineThreads = {}; return Promise.resolve(); }
    return api('/api/mine').then(function (body) {
      minePhotos = {};
      mineThreads = {};
      (body.photoIds || []).forEach(function (id) { minePhotos[id] = true; });
      (body.threadIds || []).forEach(function (id) { mineThreads[id] = true; });
    }).catch(function () {});
  }

  var refreshing = false;
  function refresh(force) {
    if (refreshing) return Promise.resolve();
    if (!force && (pending || drag)) return Promise.resolve();
    refreshing = true;
    return api('/api/board').then(function (body) {
      if (!force && body.revision === state.revision) return;
      state.length = body.length;
      state.paused = !!body.paused;
      state.revision = body.revision;
      state.photos = body.photos || [];
      state.threads = body.threads || [];
      if (selectedPhoto && !photoById(selectedPhoto)) selectedPhoto = null;
      if (selectedThread && !state.threads.some(function (t) { return t.id === selectedThread; })) selectedThread = null;
      applyPaused();
      return refreshMine().then(function () { render(); });
    }).catch(function () {
      if (force) setStatus('판을 불러오지 못했습니다. 잠시 뒤에 다시 시도해 주세요.');
    }).then(function () { refreshing = false; });
  }

  function applyPaused() {
    var add = document.getElementById('cork-add');
    var linkBtn = document.getElementById('cork-link');
    if (add) add.disabled = !!state.paused;
    if (linkBtn) linkBtn.disabled = !!state.paused;
    if (noteEl) {
      noteEl.textContent = state.paused
        ? '지금은 새 사진과 선을 받지 않습니다. 이미 걸린 사진은 그대로 볼 수 있습니다.'
        : '사진을 올리고 핀을 선으로 이을 수 있습니다. 올린 내용은 모두에게 보입니다.';
    }
    var pauseBtn = document.getElementById('cork-pause');
    if (pauseBtn) pauseBtn.textContent = state.paused ? '새 글 다시 받기' : '새 글 잠시 멈추기';
  }

  function setupSwatches() {
    var box = document.getElementById('cork-swatches');
    COLORS.forEach(function (c) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'cork-swatch';
      b.style.background = c;
      b.setAttribute('aria-label', '선 색');
      b.setAttribute('aria-pressed', c === threadColor ? 'true' : 'false');
      b.addEventListener('click', function () {
        threadColor = c;
        Array.prototype.forEach.call(box.children, function (el) {
          el.setAttribute('aria-pressed', el === b ? 'true' : 'false');
        });
      });
      box.appendChild(b);
    });
  }

  function setupTools() {
    setupSwatches();
    document.getElementById('cork-add').addEventListener('change', function (e) {
      if (e.target.files[0]) startPending(e.target.files[0]);
      e.target.value = '';
    });
    var linkBtn = document.getElementById('cork-link');
    linkBtn.addEventListener('click', function () {
      if (state.paused) { setStatus('지금은 새 사진과 선을 받지 않습니다. 잠시 뒤에 다시 와 주세요.'); return; }
      linking = !linking;
      firstPin = null;
      linkBtn.setAttribute('aria-pressed', linking ? 'true' : 'false');
      root.classList.toggle('is-linking', linking);
      placeAll();
      setStatus(linking ? '이을 핀 두 개를 차례로 누르세요.' : '선 잇기를 마쳤습니다.');
    });
    document.getElementById('cork-post').addEventListener('click', postPending);
    document.getElementById('cork-cancel').addEventListener('click', function () {
      cancelPending();
      setStatus('사진 올리기를 취소했습니다.');
    });
    document.getElementById('cork-undo').addEventListener('click', function () {
      if (!lastMine) return;
      var job = lastMine.kind === 'photo' ? deletePhoto(lastMine.id) : deleteThread(lastMine.id);
      job.then(function () {
        document.getElementById('cork-undo').disabled = true;
        setStatus('방금 올린 것을 되돌렸습니다.');
      }).catch(function (err) { setStatus(err.message); });
    });
    document.getElementById('cork-delete-mine').addEventListener('click', function () {
      var job = null;
      if (selectedPhoto && minePhotos[selectedPhoto]) job = deletePhoto(selectedPhoto);
      else if (selectedThread && mineThreads[selectedThread]) job = deleteThread(selectedThread);
      if (!job) return;
      job.then(function () { setStatus('내가 올린 것을 지웠습니다.'); }).catch(function (err) { setStatus(err.message); });
    });

    document.getElementById('cork-owner-open').addEventListener('click', function () {
      document.getElementById('cork-owner-panel').hidden = false;
      document.getElementById('cork-owner-secret').focus();
    });
    document.getElementById('cork-owner-login').addEventListener('click', function () {
      var input = document.getElementById('cork-owner-secret');
      var secret = input.value;
      input.value = '';
      api('/api/owner/session', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ secret: secret })
      }).then(function (body) {
        saveOwnerToken(body.token);
        ownerMode = true;
        root.classList.add('is-owner');
        document.getElementById('cork-owner-panel').hidden = true;
        document.getElementById('cork-owner-tools').hidden = false;
        setStatus('주인 모드를 열었습니다. 사진을 끌어 옮기거나 고른 것을 지울 수 있습니다.');
      }).catch(function (err) { setStatus(err.message); });
    });
    document.getElementById('cork-owner-close').addEventListener('click', function () {
      ownerMode = false;
      saveOwnerToken('');
      root.classList.remove('is-owner');
      document.getElementById('cork-owner-tools').hidden = true;
      setStatus('주인 모드를 닫았습니다.');
    });
    document.getElementById('cork-owner-delete').addEventListener('click', function () {
      if (!ownerMode) return;
      var job = null;
      if (selectedPhoto && !(pending && pending.id === selectedPhoto)) job = deletePhoto(selectedPhoto);
      else if (selectedThread) job = deleteThread(selectedThread);
      if (!job) { setStatus('지울 사진이나 선을 먼저 골라 주세요.'); return; }
      job.then(function () { setStatus('지웠습니다.'); }).catch(function (err) { setStatus(err.message); });
    });
    document.getElementById('cork-pause').addEventListener('click', function () {
      api('/api/owner/pause', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ paused: !state.paused })
      }).then(function () { return refresh(true); }).then(function () {
        setStatus(state.paused ? '새 사진과 선을 잠시 멈췄습니다.' : '새 사진과 선을 다시 받습니다.');
      }).catch(function (err) { setStatus(err.message); });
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
      var file = e.dataTransfer.files && e.dataTransfer.files[0];
      var bp = boardPoint(e.clientX, e.clientY);
      var r = view.getBoundingClientRect();
      var inside = e.clientY >= r.top;
      startPending(file, inside ? { x: bp.x - 120, y: clamp((e.clientY - r.top) / viewH - 0.1, 0.02, 0.8) } : null);
    });
  }

  window.addEventListener('resize', function () { measure(); placeAll(); });

  if (ownerToken()) {
    ownerMode = true;
    root.classList.add('is-owner');
    document.getElementById('cork-owner-tools').hidden = false;
  }

  setupTools();
  refresh(true);
  requestAnimationFrame(tick);
  setInterval(function () { refresh(false); }, 3000);

  window.corkboardDebug = {
    get x() { return x; },
    get maxX() { return maxX; },
    get state() { return JSON.parse(JSON.stringify(state)); },
    get pending() { return pending ? { x: pending.x, y: pending.y } : null; },
    pinPos: function (id) { var p = photoById(id); return p ? pinPos(p) : null; },
    moveTo: moveTo
  };
})();
