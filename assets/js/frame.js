(function () {
  // 홈: 눈금자의 표식이 지금 있는 층(+0 / +3200 / +6400)으로 옮겨 갑니다.
  var ruler = document.querySelector('.ruler');
  var floors = Array.prototype.slice.call(document.querySelectorAll('.floor[data-level]'));
  if (ruler && floors.length) {
    var update = function () {
      var line = window.innerHeight * 0.5, level = floors[0].getAttribute('data-level');
      floors.forEach(function (f) { if (f.getBoundingClientRect().top <= line) level = f.getAttribute('data-level'); });
      ruler.setAttribute('data-level', level);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
  }
  // 기록: 고른 종류만 또렷하게, 나머지는 농도 0.15로 남겨 시간축 안의 분포가 보이게 합니다.
  var recs = document.querySelectorAll('.rec[data-kind]');
  var links = document.querySelectorAll('[data-filter]');
  if (links.length) {
    var apply = function (kind) {
      recs.forEach(function (r) { r.classList.toggle('is-dim', kind !== 'all' && r.getAttribute('data-kind') !== kind); });
      links.forEach(function (a) { a.classList.toggle('is-on', a.getAttribute('data-filter') === kind); });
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

  // 스케치 순서: 스크롤 진행도에 따라 장들이 겹쳐 쌓입니다.
  // 앞 장의 선이 그대로 남은 채 위 장이 서서히 드러나므로 선이 쌓여 가는 것처럼 보입니다.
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
    var shown = -1, target = 0, current = 0, ticking = false, looping = false;
    var clamp = function (x) { return x < 0 ? 0 : x > 1 ? 1 : x; };
    var ease = function (x) { return x * x * (3 - 2 * x); };
    seq.classList.add('is-live');

    var readTarget = function () {
      var run = spacer.offsetHeight;
      if (!run) { target = 1; return; }
      var top = parseFloat(getComputedStyle(stage).top) || 0;
      var raw = clamp((top - track.getBoundingClientRect().top) / run);
      target = clamp(raw / 0.94); // 끝의 6%는 마지막 장을 그대로 둡니다
    };
    var paint = function (p) {
      var v = p * (count - 1), opac = [];
      for (var i = 0; i < count; i++) opac[i] = i === 0 ? 1 : ease(clamp((clamp(v - (i - 1)) - 0.2) / 0.6));
      for (var j = 0; j < count; j++) {
        var covered = j < count - 1 && opac[j + 1] >= 1;
        frames[j].style.opacity = opac[j].toFixed(3);
        frames[j].style.visibility = covered ? 'hidden' : 'visible';
      }
      fill.style.transform = 'scaleX(' + p.toFixed(4) + ')';
      var idx = Math.min(count - 1, Math.round(v));
      if (idx !== shown) {
        shown = idx;
        if (nowEl) nowEl.textContent = (idx + 1 < 10 ? '0' : '') + (idx + 1);
        ticks.forEach(function (t, k) { t.classList.toggle('is-on', k <= idx); });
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
})();
