(function () {
  // 홈 시간선: 먼 과거는 촘촘하고 흐릿하게, 지금(2026)만 또렷한 한 점으로 남깁니다.
  var ruler = document.querySelector('.ruler-body');
  if (ruler) {
    var ticksEl = ruler.querySelector('.ticks');
    var now = parseFloat(getComputedStyle(ruler).getPropertyValue('--now')) || 0.80;
    if (ticksEl) {
      var html = '', n = 72, i, u, y, w, op;
      for (i = 0; i < n; i++) {
        u = i / (n - 1);
        y = Math.pow(u, 1.7) * now;
        op = 0.10 + 0.42 * Math.pow(u, 1.25);
        w = 3 + Math.round(6 * Math.pow(u, 2.2));
        html += '<i style="top:' + (y * 100).toFixed(3) + '%;width:' + w + 'px;opacity:' + op.toFixed(3) + '"></i>';
      }
      for (i = 1; i <= 7; i++) {
        y = now + (1 - now) * (i / 9);
        op = Math.max(0.04, 0.22 - i * 0.028);
        html += '<i style="top:' + (y * 100).toFixed(3) + '%;width:4px;opacity:' + op.toFixed(3) + '"></i>';
      }
      ticksEl.innerHTML = html;
    }
  }
  // 기록: 고른 종류만 보이고, 맞는 기록이 없으면 빈 줄을 보여 줍니다.
  var recs = document.querySelectorAll('.rec[data-kind]');
  var links = document.querySelectorAll('[data-filter]');
  var recEmpty = document.querySelector('.filter-empty');
  if (links.length) {
    var apply = function (kind) {
      var n = 0;
      recs.forEach(function (r) {
        var on = kind === 'all' || r.getAttribute('data-kind') === kind;
        r.classList.toggle('is-off', !on);
        if (on) n += 1;
      });
      links.forEach(function (a) { a.classList.toggle('is-on', a.getAttribute('data-filter') === kind); });
      if (recEmpty) recEmpty.hidden = n > 0;
    };
    var fromHash = function () {
      var h = decodeURIComponent(location.hash || '');
      apply(h.indexOf('#kind-') === 0 ? h.slice(6) : 'all');
    };
    window.addEventListener('hashchange', fromHash);
    fromHash();
  }

  // Project process board: dim by stage, switch order / collage placement.
  var board = document.querySelector('.process');
  if (board) {
    var items = board.querySelectorAll('.process-item');
    var stageLinks = document.querySelectorAll('[data-stage]');
    var layoutLinks = document.querySelectorAll('[data-layout]');
    var applyStage = function (stage) {
      items.forEach(function (it) {
        it.classList.toggle('is-dim', stage !== 'all' && it.getAttribute('data-stage') !== stage);
      });
      stageLinks.forEach(function (a) { a.classList.toggle('is-on', a.getAttribute('data-stage') === stage); });
    };
    var applyLayout = function (layout) {
      board.setAttribute('data-layout', layout);
      items.forEach(function (it) {
        var pos = layout === 'collage' ? it.getAttribute('data-b') : it.getAttribute('data-a');
        if (pos) it.style.gridColumn = pos;
        var span = (pos || '').split('span ')[1];
        if (span) it.setAttribute('data-span', span.trim());
      });
      layoutLinks.forEach(function (a) { a.classList.toggle('is-on', a.getAttribute('data-layout') === layout); });
    };
    var fromHash = function () {
      var h = decodeURIComponent(location.hash || '');
      if (h.indexOf('#layout-') === 0) applyLayout(h.slice(8) || 'order');
      else if (h.indexOf('#stage-') === 0) applyStage(h.slice(7) || 'all');
    };
    applyLayout('order');
    applyStage('all');
    fromHash();
    window.addEventListener('hashchange', fromHash);
  }

  // 스케치 순서: 스크롤 진행도에 따라 장이 바뀝니다.
  // 앞부분(선이 쌓이는 드로잉)은 아래 장을 남긴 채 위 장이 드러납니다.
  // 모형과 렌더는 서로 다른 그림이므로 교차로 바꿉니다.
  // 위에서 입체로 시점이 바뀌는 장은 짧게 비운 뒤 들어옵니다(부드러운 전환).
  var seq = document.querySelector('.seq');
  var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (seq && !still) {
    var frames = Array.prototype.slice.call(seq.querySelectorAll('.seq-frame'));
    var count = frames.length;
    var track = seq.querySelector('.seq-track');
    var stage = seq.querySelector('.seq-stage');
    var spacer = seq.querySelector('.seq-spacer');
    var fill = seq.querySelector('.seq-fill');
    var ticks = Array.prototype.slice.call(seq.querySelectorAll('.seq-ticks b'));
    var nowEl = seq.querySelector('.seq-now');
    var kinds = frames.map(function (f) { return f.getAttribute('data-kind') || 'sketch'; });
    var weights = [0];
    var i, step;
    for (i = 1; i < count; i++) {
      step = 1;
      if (frames[i].getAttribute('data-cut') === 'soft') step = 1.75;
      else if (frames[i].getAttribute('data-arrive') === 'real') step = 1.45;
      else if (kinds[i] === 'model' && kinds[i - 1] === 'sketch') step = 1.3;
      else if (kinds[i] === 'render') step = 1.2;
      weights[i] = step;
    }
    var hold = 2.2;
    var sum = 0;
    for (i = 1; i < count; i++) sum += weights[i];
    var total = sum + hold;
    var starts = [0];
    for (i = 1; i < count; i++) starts[i] = starts[i - 1] + weights[i];
    spacer.style.height = 'calc(' + (total * 58) + 'vh)';

    var shown = -1, mode = '', target = 0, current = 0, ticking = false, looping = false;
    var clamp = function (x) { return x < 0 ? 0 : x > 1 ? 1 : x; };
    var ease = function (x) { return x * x * (3 - 2 * x); };

    seq.classList.add('is-live');

    var readTarget = function () {
      var run = spacer.offsetHeight;
      if (!run) { target = 1; return; }
      var top = parseFloat(getComputedStyle(stage).top) || 0;
      target = clamp((top - track.getBoundingClientRect().top) / run);
    };

    var paint = function (p) {
      var pos = p * total;
      var opac = new Array(count);
      var k, kCur = 0;
      for (k = 0; k < count; k++) opac[k] = 0;
      for (k = 1; k < count; k++) if (pos >= starts[k - 1]) kCur = k;

      if (pos >= starts[count - 1] || kCur === 0) {
        opac[kCur === 0 ? 0 : count - 1] = 1;
      } else {
        var t = clamp((pos - starts[kCur - 1]) / weights[kCur]);
        var cut = frames[kCur].getAttribute('data-cut') === 'soft';
        var acc = kinds[kCur] === 'sketch' && kinds[kCur - 1] === 'sketch';
        var aIn, aOut;
        if (cut) {
          // 앞 장은 먼저 사라지고, 잠깐 종이만 보인 뒤 다음 장이 들어옵니다.
          aOut = 1 - ease(clamp(t / 0.42));
          aIn = ease(clamp((t - 0.52) / 0.42));
        } else if (acc) {
          aOut = 1;
          aIn = ease(clamp((t - 0.18) / 0.62));
        } else {
          aOut = 1 - ease(clamp((t - 0.12) / 0.72));
          aIn = ease(clamp((t - 0.16) / 0.72));
        }
        opac[kCur - 1] = aOut;
        opac[kCur] = aIn;
        if (acc || (kinds[kCur] === 'model' && kinds[kCur - 1] === 'sketch')) {
          for (k = 0; k < kCur - 1; k++) opac[k] = 1;
        }
      }

      var best = 0, bestV = -1;
      for (k = 0; k < count; k++) {
        var covered = k < count - 1 && opac[k + 1] >= 0.995;
        frames[k].style.opacity = opac[k].toFixed(3);
        frames[k].style.visibility = (opac[k] < 0.008 || covered) ? 'hidden' : 'visible';
        if (opac[k] > bestV) { bestV = opac[k]; best = k; }
      }
      fill.style.transform = 'scaleX(' + p.toFixed(4) + ')';
      var idx;
      if (pos >= starts[count - 1]) idx = count - 1;
      else {
        idx = 0;
        for (k = 1; k < count; k++) if (pos >= starts[k] - weights[k] * 0.5) idx = k;
      }
      if (idx !== shown) {
        shown = idx;
        if (nowEl) nowEl.textContent = (idx + 1 < 10 ? '0' : '') + (idx + 1);
        ticks.forEach(function (t, j) { t.classList.toggle('is-on', j <= idx); });
      }
      var nextMode = kinds[best] || 'sketch';
      if (nextMode === 'model' && frames[best].getAttribute('data-arrive') === 'harden') nextMode = 'sketch';
      if (nextMode !== mode) {
        mode = nextMode;
        seq.classList.toggle('is-model', mode === 'model');
        seq.classList.toggle('is-render', mode === 'render');
      }
    };

    var loop = function () {
      var d = target - current;
      if (Math.abs(d) < 0.0004) { current = target; paint(current); looping = false; return; }
      current += d * 0.18;
      paint(current);
      requestAnimationFrame(loop);
    };
    var kick = function () {
      ticking = false;
      readTarget();
      if (!looping) { looping = true; requestAnimationFrame(loop); }
    };
    var onScroll = function () {
      if (!ticking) { ticking = true; requestAnimationFrame(kick); }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    readTarget(); current = target; paint(current);
  }

  var roster = document.getElementById('roster');
  if (roster) {
    var setOpen = function (row, on) {
      var btn = row.querySelector(':scope > button, :scope > .person-name > button');
      var branch = row.nextElementSibling;
      row.classList.toggle('is-open', on);
      if (branch && branch.classList.contains('roster-branch')) {
        branch.classList.toggle('is-open', on);
        if (!on) {
          branch.querySelectorAll('.roster-row.has-branch.is-open, .roster-row.has-emblem.is-open, .roster-branch.is-open').forEach(function (el) {
            el.classList.remove('is-open');
          });
          branch.querySelectorAll('button[aria-expanded="true"]').forEach(function (b) {
            b.setAttribute('aria-expanded', 'false');
          });
        }
      }
      if (btn) btn.setAttribute('aria-expanded', on ? 'true' : 'false');
    };
    var canHover = window.matchMedia('(hover: hover) and (pointer: fine)');
    roster.querySelectorAll('.roster-row.has-branch').forEach(function (row) {
      var btn = row.querySelector(':scope > button, :scope > .person-name > button');
      if (!btn) return;
      btn.addEventListener('click', function () {
        setOpen(row, !row.classList.contains('is-open'));
      });
    });
    roster.querySelectorAll('.roster-row.has-emblem:not(.has-branch)').forEach(function (row) {
      var label = row.querySelector(':scope > .people-label, :scope > .person-name');
      if (!label) return;
      label.addEventListener('click', function () {
        if (canHover.matches) return;
        var on = !row.classList.contains('is-open');
        roster.querySelectorAll('.roster-row.has-emblem.is-open:not(.has-branch)').forEach(function (other) {
          if (other !== row) other.classList.remove('is-open');
        });
        row.classList.toggle('is-open', on);
      });
    });
    var clearLit = function () {
      roster.querySelectorAll('.is-lit').forEach(function (el) {
        el.classList.remove('is-lit');
      });
    };
    roster.querySelectorAll('.people-label, .person-name button').forEach(function (el) {
      el.addEventListener('pointerenter', function () {
        if (!canHover.matches) return;
        clearLit();
        el.classList.add('is-lit');
      });
      el.addEventListener('pointerleave', function () {
        if (!canHover.matches) return;
        el.classList.remove('is-lit');
      });
      el.addEventListener('click', function () {
        if (canHover.matches) return;
        clearLit();
        el.classList.add('is-lit');
      });
    });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      var opens = roster.querySelectorAll('.roster-row.has-branch.is-open');
      if (opens.length) setOpen(opens[opens.length - 1], false);
    });
    document.addEventListener('click', function (e) {
      if (roster.contains(e.target)) {
        if (!e.target.closest('.people-label, .person-name')) clearLit();
        var home = e.target.closest('.roster-row');
        roster.querySelectorAll('.roster-row.has-emblem.is-open:not(.has-branch)').forEach(function (row) {
          if (row !== home) row.classList.remove('is-open');
        });
        return;
      }
      clearLit();
      roster.querySelectorAll('.roster-row.has-branch.is-open, .roster-row.has-emblem.is-open').forEach(function (row) {
        setOpen(row, false);
      });
    });
  }
})();

/* Raf Lippi 문양 클릭 연출: 고리 분해 -> 줄 풀림 -> 위아래 색면 분리 -> 소개 글 전개 */
(function () {
  var row = document.querySelector('.roster-row.is-raf-row');
  var btn = row && row.querySelector('.raf-emblem-btn');
  var story = row && row.querySelector('#raf-story');
  var closeBtn = row && row.querySelector('.raf-story-close');
  if (!row || !btn || !story) return;

  var setStoryOpen = function (open) {
    row.classList.toggle('is-story-open', open);
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    btn.setAttribute('aria-label', open ? 'Raf Lippi 문양 닫기' : 'Raf Lippi 문양 열기');
    story.setAttribute('aria-hidden', open ? 'false' : 'true');
  };

  btn.addEventListener('click', function (e) {
    e.stopPropagation();
    setStoryOpen(!row.classList.contains('is-story-open'));
  });

  if (closeBtn) {
    closeBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      setStoryOpen(false);
      btn.focus();
    });
  }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && row.classList.contains('is-story-open')) {
      setStoryOpen(false);
    }
  });
})();

/* 연구소 줄: RAFLIPPI LAB 연결 및 3 -> 9 -> 27 블록 확장 전환 연출 */
(function () {
  var triggers = Array.prototype.slice.call(
    document.querySelectorAll('a.lab-link[data-lab-url], a.lab-emblem-trigger[data-lab-url]')
  );
  if (!triggers.length) return;

  var buildTargetUrl = function (raw) {
    var base = (raw || '').trim();
    if (!base) return '';
    return base + (base.indexOf('?') === -1 ? '?from=office' : '&from=office');
  };

  triggers.forEach(function (el) {
    var url = buildTargetUrl(el.getAttribute('data-lab-url'));
    if (!url) return;
    el.setAttribute('href', url);
  });

  var sec = document.querySelector('.lab-sec');
  var state = sec && sec.querySelector('.lab-state');
  if (state) state.hidden = true;

  var cleanupOverlay = function () {
    var existing = document.getElementById('lab-warp-overlay');
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
  };

  window.addEventListener('pageshow', cleanupOverlay);

  var launchTransition = function (targetUrl, originX, originY) {
    cleanupOverlay();

    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      window.location.href = targetUrl.replace(/[?&]from=office/, '');
      return;
    }

    var overlay = document.createElement('div');
    overlay.id = 'lab-warp-overlay';
    overlay.className = 'lab-warp-overlay';
    overlay.setAttribute('aria-hidden', 'true');
    overlay.style.setProperty('--ox', Math.round(originX) + 'px');
    overlay.style.setProperty('--oy', Math.round(originY) + 'px');

    var icon = document.createElement('div');
    icon.className = 'lab-warp-icon';
    icon.innerHTML =
      '<svg viewBox="0 0 40 38" width="64" height="60" aria-hidden="true">' +
      '<path d="M0 10L20 0L40 10L20 20Z M0 24L20 34L40 24V28L20 38L0 28Z" fill="#1c1a19"/>' +
      '<path d="M0 15L20 25L40 15V20L20 30L0 20Z" fill="#ec491d"/>' +
      '</svg>';
    overlay.appendChild(icon);

    /* Stage 1: 3 blocks */
    var s3 = document.createElement('div');
    s3.className = 'lab-warp-stage lab-stage-3';
    ['', 'is-fire', 'is-peach'].forEach(function (cls) {
      var b = document.createElement('span');
      b.className = 'lab-warp-block' + (cls ? ' ' + cls : '');
      s3.appendChild(b);
    });
    overlay.appendChild(s3);

    /* Stage 2: 9 blocks (3x3) */
    var s9 = document.createElement('div');
    s9.className = 'lab-warp-stage lab-stage-9';
    for (var j = 0; j < 9; j++) {
      var b9 = document.createElement('span');
      var cls9 = j === 4 ? ' is-fire' : (j % 2 === 1 ? ' is-peach' : '');
      b9.className = 'lab-warp-block' + cls9;
      s9.appendChild(b9);
    }
    overlay.appendChild(s9);

    /* Stage 3: 27 blocks (9x3 desktop / 3x9 mobile) filling 100% of viewport */
    var s27 = document.createElement('div');
    s27.className = 'lab-warp-stage lab-stage-27';
    var isMobile = window.innerWidth <= 768;
    var cols = isMobile ? 3 : 9;
    var rows = isMobile ? 9 : 3;
    var cx = (cols - 1) / 2;
    var cy = (rows - 1) / 2;
    for (var k = 0; k < 27; k++) {
      var b27 = document.createElement('span');
      var col = k % cols;
      var row = Math.floor(k / cols);
      var dist = Math.hypot(col - cx, row - cy);
      var isCore = isMobile ? (col === 1 && row >= 3 && row <= 5) : (row === 1 && col >= 3 && col <= 5);
      b27.className = 'lab-warp-block' + (isCore ? ' is-fire' : '');
      b27.style.setProperty('--d', Math.round(dist * 34) + 'ms');
      s27.appendChild(b27);
    }
    overlay.appendChild(s27);

    document.body.appendChild(overlay);

    requestAnimationFrame(function () {
      overlay.classList.add('is-active');
      setTimeout(function () { overlay.classList.add('is-stage-3'); }, 140);
      setTimeout(function () { overlay.classList.add('is-stage-9'); }, 380);
      setTimeout(function () { overlay.classList.add('is-stage-27'); }, 640);
      setTimeout(function () { window.location.href = targetUrl; }, 1000);
    });
  };

  triggers.forEach(function (el) {
    el.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var targetUrl = el.getAttribute('href');
      if (!targetUrl) return;
      e.preventDefault();
      var rect = el.getBoundingClientRect();
      var ox = e.clientX || (rect.left + rect.width / 2);
      var oy = e.clientY || (rect.top + rect.height / 2);
      launchTransition(targetUrl, ox, oy);
    });
  });
})();
