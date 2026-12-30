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

/* Raf Lippi 문양 클릭 연출: 고리가 먼저 끊김 -> 대각 검은 줄이 빠져나감 -> 고리가 공중에 머물다 떨어짐 -> 남은 수직 선이 풀리며 떨어짐 -> 상자 열림·HARU 소개 */
(function () {
  var row = document.querySelector('.roster-row.is-raf-row');
  var btn = row && row.querySelector('.raf-emblem-btn');
  var story = row && row.querySelector('#raf-story');
  var closeBtn = row && row.querySelector('.raf-story-close');
  if (!row || !btn || !story) return;

  var timers = [];
  var isOpen = false;
  var phases = ['is-phase-snap', 'is-phase-strap1', 'is-phase-hover', 'is-phase-drop', 'is-phase-strap2', 'is-story-open'];

  var clearTimers = function () {
    while (timers.length) clearTimeout(timers.pop());
  };

  var openStory = function () {
    clearTimers();
    isOpen = true;
    btn.setAttribute('aria-expanded', 'true');
    btn.setAttribute('aria-label', 'Raf Lippi 문양 닫기');
    story.setAttribute('aria-hidden', 'false');

    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      phases.forEach(function (c) { row.classList.add(c); });
      return;
    }

    /* Beat 1 (0ms): ring snaps open; both straps stay */
    row.classList.add('is-phase-snap');

    /* Beat 2 (550ms): diagonal strap slips out */
    timers.push(setTimeout(function () {
      row.classList.add('is-phase-strap1');
    }, 550));

    /* Beat 3 hover (1300ms): severed ring hangs in mid-air */
    timers.push(setTimeout(function () {
      row.classList.add('is-phase-hover');
    }, 1300));

    /* Beat 3 drop (1950ms): ring falls straight down */
    timers.push(setTimeout(function () {
      row.classList.add('is-phase-drop');
    }, 1950));

    /* Beat 4 (2450ms): remaining vertical strap slides straight out along its own axis */
    timers.push(setTimeout(function () {
      row.classList.add('is-phase-strap2');
    }, 2450));

    /* Beat 5 (3050ms): box opens, HARU's introduction appears */
    timers.push(setTimeout(function () {
      row.classList.add('is-story-open');
    }, 3050));
  };

  var closeStory = function () {
    clearTimers();
    isOpen = false;
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-label', 'Raf Lippi 문양 열기');
    story.setAttribute('aria-hidden', 'true');

    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      phases.forEach(function (c) { row.classList.remove(c); });
      return;
    }

    row.classList.remove('is-story-open');
    timers.push(setTimeout(function () { row.classList.remove('is-phase-strap2'); }, 220));
    timers.push(setTimeout(function () { row.classList.remove('is-phase-drop'); }, 420));
    timers.push(setTimeout(function () { row.classList.remove('is-phase-hover'); }, 600));
    timers.push(setTimeout(function () { row.classList.remove('is-phase-strap1'); }, 780));
    timers.push(setTimeout(function () { row.classList.remove('is-phase-snap'); }, 980));
  };

  btn.addEventListener('click', function (e) {
    e.stopPropagation();
    if (isOpen) closeStory();
    else openStory();
  });

  if (closeBtn) {
    closeBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      closeStory();
      btn.focus();
    });
  }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && isOpen) closeStory();
  });
})();

/* 연구소 줄: 아이콘 분리 -> 3블록 -> 첫 체크보드. 로딩이 빠르면 첫 채움에서 이동, 느리면 도트급 압축과 어두워지는 반복 */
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

  var activeTimers = [];
  var clearActiveTimers = function () {
    while (activeTimers.length) clearTimeout(activeTimers.pop());
  };

  var cleanupOverlay = function () {
    clearActiveTimers();
    var existing = document.getElementById('lab-warp-overlay');
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
  };

  window.addEventListener('pageshow', cleanupOverlay);

  var SHADES = ['#ec491d', '#9b2c11', '#4d1508', '#1f0803', '#0a0a0c'];

  var buildCheckerLayer = function (className, skipCenterTriad, delayStepMs, shade) {
    var layer = document.createElement('div');
    layer.className = 'lab-checker-layer ' + className;
    layer.style.setProperty('--shade', shade || SHADES[0]);
    var isMobile = window.innerWidth <= 768;
    var cols = isMobile ? 5 : 9;
    var rows = isMobile ? 9 : 5;
    var cx = (cols - 1) / 2;
    var cy = (rows - 1) / 2;

    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var tile = document.createElement('span');
        var dx = Math.abs(c - cx);
        var dy = Math.abs(r - cy);
        var isRed = ((Math.round(dx) + Math.round(dy)) % 2) === 0;
        var dist = dx + dy;
        var isTriadCell = (r === cy && dx <= 1);
        var isSideSeed = (r === cy && dx === 1);
        tile.className = 'lab-checker-tile ' + (isRed ? 'is-red' : 'is-black') +
          (skipCenterTriad && isTriadCell ? ' is-instant' : '') +
          (isSideSeed ? ' is-side' : '') +
          (r === cy && c === cx ? ' is-center' : '');
        var delay = skipCenterTriad && isTriadCell ? 0 : Math.round(Math.max(0, dist - (skipCenterTriad ? 1 : 0)) * delayStepMs);
        tile.style.setProperty('--d', delay + 'ms');
        layer.appendChild(tile);
      }
    }
    return layer;
  };

  var dotScale = function () {
    var isMobile = window.innerWidth <= 768;
    var cols = isMobile ? 5 : 9;
    var rows = isMobile ? 9 : 5;
    var gap = isMobile ? 6 : 8;
    var pad = isMobile ? 6 : 8;
    var tileW = (window.innerWidth - pad * 2 - gap * (cols - 1)) / cols;
    var tileH = (window.innerHeight - pad * 2 - gap * (rows - 1)) / rows;
    var dot = 12;
    return { sx: dot / Math.max(tileW, 1), sy: dot / Math.max(tileH, 1) };
  };

  var launchTransition = function (targetUrl, originX, originY) {
    cleanupOverlay();

    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      window.location.href = targetUrl.replace(/[?&]from=office/, '');
      return;
    }

    var forceLoop = /(?:^|[?&])labloop=1(?:&|$)/.test(location.search);
    var ready = false;
    var navigated = false;
    fetch(targetUrl, { credentials: 'same-origin', cache: 'force-cache' }).then(function (res) {
      if (res && res.ok) ready = true;
    }).catch(function () {});

    var overlay = document.createElement('div');
    overlay.id = 'lab-warp-overlay';
    overlay.className = 'lab-warp-overlay';
    overlay.setAttribute('aria-hidden', 'true');

    var dx0 = Math.round(originX - window.innerWidth / 2);
    var dy0 = Math.round(originY - window.innerHeight / 2);
    overlay.style.setProperty('--dx0', dx0 + 'px');
    overlay.style.setProperty('--dy0', dy0 + 'px');
    var ds = dotScale();
    overlay.style.setProperty('--dot-sx', ds.sx.toFixed(4));
    overlay.style.setProperty('--dot-sy', ds.sy.toFixed(4));

    var triad = document.createElement('div');
    triad.className = 'lab-triad';
    [
      'lab-triad-piece is-left',
      'lab-triad-piece is-center is-red',
      'lab-triad-piece is-right'
    ].forEach(function (cls) {
      var p = document.createElement('span');
      p.className = cls;
      triad.appendChild(p);
    });
    overlay.appendChild(triad);

    var primaryLayer = buildCheckerLayer('is-primary', true, 115, SHADES[0]);
    overlay.appendChild(primaryLayer);

    var blendDot = document.createElement('span');
    blendDot.className = 'lab-blend-dot';
    overlay.appendChild(blendDot);

    document.body.appendChild(overlay);

    var go = function (shadeIndex) {
      if (navigated) return;
      navigated = true;
      var url = targetUrl;
      if (shadeIndex > 0) url += (url.indexOf('?') === -1 ? '?' : '&') + 'shade=' + shadeIndex;
      window.location.href = url;
    };

    var cycle = 0;
    var currentLayer = primaryLayer;

    var runCompressLoop = function () {
      cycle += 1;
      var shadeIndex = Math.min(cycle, SHADES.length - 1);
      var nextShade = SHADES[shadeIndex];
      blendDot.style.background = nextShade;
      overlay.classList.add('is-stage-fractal');
      currentLayer.classList.remove('is-filled');
      currentLayer.classList.add('is-dot');

      activeTimers.push(setTimeout(function () {
        blendDot.classList.add('is-on');
        currentLayer.style.opacity = '0';
      }, 760));

      activeTimers.push(setTimeout(function () {
        var next = buildCheckerLayer('is-outer', false, 90, nextShade);
        next.classList.add('is-seed');
        overlay.appendChild(next);
        requestAnimationFrame(function () {
          next.classList.add('is-sides');
        });

        activeTimers.push(setTimeout(function () {
          next.classList.remove('is-seed', 'is-sides');
          next.classList.add('is-filled');
          blendDot.classList.remove('is-on');
        }, 420));

        activeTimers.push(setTimeout(function () {
          if (currentLayer && currentLayer.parentNode) currentLayer.parentNode.removeChild(currentLayer);
          currentLayer = next;
          var darkEnough = shadeIndex >= SHADES.length - 1;
          if ((ready && !forceLoop) || darkEnough || cycle >= 4) {
            go(shadeIndex);
          } else {
            runCompressLoop();
          }
        }, 1500));
      }, 980));
    };

    requestAnimationFrame(function () {
      overlay.classList.add('is-active', 'is-stage-icon');

      activeTimers.push(setTimeout(function () {
        overlay.classList.add('is-stage-peel');
      }, 320));

      activeTimers.push(setTimeout(function () {
        overlay.classList.add('is-stage-triad');
      }, 780));

      activeTimers.push(setTimeout(function () {
        overlay.classList.add('is-stage-checker');
        primaryLayer.classList.add('is-filled');
      }, 1360));

      /* First full checkerboard is complete around 2320ms. */
      activeTimers.push(setTimeout(function () {
        if (ready && !forceLoop) {
          go(0);
        } else {
          runCompressLoop();
        }
      }, 2480));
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

/* 게임 줄: 누른 자리에서 지층 띠가 차례로 쌓여 화면을 덮고 LORE · 《세계의 마지막 기억》으로 넘어감 */
(function () {
  var triggers = Array.prototype.slice.call(
    document.querySelectorAll('a.game-link[data-game-url], a.game-emblem-trigger[data-game-url]')
  );
  if (!triggers.length) return;

  var buildTargetUrl = function (raw) {
    var base = (raw || '').trim();
    if (!base) return '';
    return base + (base.indexOf('?') === -1 ? '?from=office' : '&from=office');
  };

  triggers.forEach(function (el) {
    var url = buildTargetUrl(el.getAttribute('data-game-url'));
    if (url) el.setAttribute('href', url);
  });

  var BANDS = ['#d6dece', '#c9cdb9', '#d9ccb2', '#bfae90', '#9c8b70', '#6f6353'];
  var overlay = null;
  var timers = [];
  var cleanup = function () {
    while (timers.length) clearTimeout(timers.pop());
    if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
    overlay = null;
  };
  window.addEventListener('pageshow', cleanup);

  var launch = function (targetUrl, originY) {
    cleanup();
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      window.location.href = targetUrl.replace(/[?&]from=office/, '');
      return;
    }
    try { fetch(targetUrl, { credentials: 'same-origin', cache: 'force-cache' }).catch(function () {}); } catch (e) {}

    overlay = document.createElement('div');
    overlay.id = 'game-warp-overlay';
    overlay.className = 'game-warp-overlay';
    overlay.setAttribute('aria-hidden', 'true');
    var h = window.innerHeight || 1;
    var originBand = Math.max(0, Math.min(5, Math.floor((originY / h) * 6)));
    for (var k = 0; k < 6; k++) {
      var b = document.createElement('span');
      b.className = 'game-warp-band';
      b.style.setProperty('--k', String(k));
      b.style.setProperty('--o', String(Math.abs(k - originBand)));
      b.style.setProperty('--band', BANDS[k]);
      overlay.appendChild(b);
    }
    document.body.appendChild(overlay);

    var navigated = false;
    var go = function () {
      if (navigated) return;
      navigated = true;
      window.location.href = targetUrl;
    };

    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        if (overlay) overlay.classList.add('is-active');
      });
    });
    var lastDelay = Math.max(originBand, 5 - originBand) * 110;
    timers.push(setTimeout(go, lastDelay + 780 + 420));
    timers.push(setTimeout(go, 4200));
  };

  triggers.forEach(function (el) {
    el.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var targetUrl = el.getAttribute('href');
      if (!targetUrl) return;
      e.preventDefault();
      var rect = el.getBoundingClientRect();
      var oy = e.clientY || (rect.top + rect.height / 2);
      launch(targetUrl, oy);
    });
  });
})();
