/*
 * Interactive panel timing, for the Belenos programming model (§10.3).
 *
 * Mounts on every element with data-arv-anim="panel-timing". Self-contained. The whole
 * frame as the DPI driver scans it: H_ACT active pixels then the horizontal front porch,
 * sync and back porch on every line; V_ACT active lines then the vertical front porch,
 * sync and back porch. DE is high in the active area; VSYNC changes with the leading edge
 * of HSYNC (CTA-861). Frame rate = pixel rate / (H total x V total).
 *
 * Record mode (for the GIF on GitHub): ?record=1&preset=P&frame=N (N steps along the
 * scan); &count=1 writes the number of steps into data-count.
 */
(function () {
  'use strict';
  var PRESETS = {
    teach: { name: 'Teaching frame (16 x 8)', h: [16, 2, 3, 3], v: [8, 1, 2, 2], pclk: 0.001, slow: true },
    vga: { name: '640 x 480 at 60 Hz', h: [640, 16, 96, 48], v: [480, 10, 2, 33], pclk: 25.175, slow: false }
  };
  var COL = { act: '#1f4a63', fp: '#3a3150', sync: '#6a3d1f', bp: '#22513a', blank: '#151d2e' };

  function geo(P) {
    var H = P.h, V = P.v;
    return { ht: H[0] + H[1] + H[2] + H[3], vt: V[0] + V[1] + V[2] + V[3], H: H, V: V };
  }
  function region(i, a) { return i < a[0] ? 'act' : i < a[0] + a[1] ? 'fp' : i < a[0] + a[1] + a[2] ? 'sync' : 'bp'; }
  /* VSYNC level at pixel x of line y: a line keeps the previous line's level until its HSYNC starts */
  function vsyncAt(g, x, y) {
    var hs = g.H[0] + g.H[1], line = (x >= hs || y === 0) ? y : y - 1;   // line 0: VSYNC ends at its first pixel (V back porch 0)
    if (line < 0) line += g.vt;
    return region(line, g.V) === 'sync';
  }

  var CSS = [
    '.arvd{--c-bg:var(--bg2,#101725);--c-card:var(--card,#172033);--c-line:var(--line,#2a3a57);--c-fg:var(--fg,#e6eaf2);--c-mu:var(--muted,#9aa6bd);background:var(--c-bg);color:var(--c-fg);',
    'border:1px solid var(--c-line);border-radius:12px;padding:16px 18px;font:14px/1.5 Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif;max-width:820px}',
    '.arvd *{box-sizing:border-box}',
    '.arvd .top{display:flex;flex-wrap:wrap;gap:10px 16px;align-items:center;justify-content:space-between;margin-bottom:10px}',
    '.arvd .ttl{font-weight:700;font-size:15px}.arvd .ttl small{color:var(--c-mu);font-weight:400;margin-left:8px}',
    '.arvd button,.arvd select,.arvd input{font:inherit;color:var(--c-fg);background:var(--c-card);border:1px solid var(--c-line);border-radius:7px;padding:4px 10px}',
    '.arvd button{cursor:pointer}.arvd button:hover{border-color:var(--blue,#7cc0ea)}',
    '.arvd .prm{display:grid;grid-template-columns:auto repeat(4,1fr);gap:4px 8px;align-items:center;font-size:12px;color:var(--c-mu);margin-bottom:10px;max-width:560px}',
    '.arvd .prm input{width:100%;font:12px ui-monospace,Menlo,monospace;padding:3px 6px}',
    '.arvd .prm b{font-weight:600;color:var(--c-fg)}',
    '.arvd svg{display:block;max-width:100%;height:auto}',
    '.arvd .lg{display:flex;gap:12px;flex-wrap:wrap;font-size:11.5px;color:var(--c-mu);margin:6px 0}',
    '.arvd .lg i{display:inline-block;width:12px;height:12px;border-radius:3px;vertical-align:-2px;margin-right:4px}',
    '.arvd .rd{display:flex;gap:16px;flex-wrap:wrap;font-size:12.5px;color:var(--c-mu);margin-top:8px}.arvd .rd b{color:var(--c-fg);font-family:ui-monospace,Menlo,monospace}',
    '.arvd .bot{display:flex;gap:6px;align-items:center;margin-top:10px;flex-wrap:wrap}',
    '.arvd .foot{margin-top:10px;color:var(--c-mu);font-size:12px;text-align:right}',
    '.arvd.rec{border-radius:0;border:0}',
    '.arvd :focus-visible{outline:2px solid var(--blue,#7cc0ea);outline-offset:2px}.arvd .seg button:focus-visible{outline-offset:-3px}',
    '.arvd .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}',
    '@media (prefers-reduced-motion:reduce){.arvd,.arvd *{transition:none!important;animation:none!important}}'
  ].join('');
  function addStyle() {
    if (document.getElementById('arvd-style')) return;
    var s = document.createElement('style'); s.id = 'arvd-style'; s.textContent = CSS; document.head.appendChild(s);
  }

  function mount(root, opt) {
    addStyle();
    var preset = PRESETS[opt.preset] ? opt.preset : 'teach', P = JSON.parse(JSON.stringify(PRESETS[preset])), pos = 0, timer = null;
    var el = document.createElement('div'); el.className = 'arvd' + (opt.record ? ' rec' : '');
    el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'Panel timing, interactive figure');
    root.innerHTML = ''; root.appendChild(el);
    var opts = ''; for (var p in PRESETS) opts += '<option value="' + p + '">' + PRESETS[p].name + '</option>';
    el.innerHTML = '<div class="top"><div class="ttl">Panel timing<small>how the DPI driver scans a frame</small></div>' +
      (opt.record ? '' : '<select class="pre" aria-label="frame timing preset">' + opts + '</select>') + '</div>' +
      '<div class="prm"><span></span><b>active</b><b>front porch</b><b>sync</b><b>back porch</b>' +
      '<span>H (pixels)</span><input data-p="h0" aria-label="H active pixels"><input data-p="h1" aria-label="H front porch"><input data-p="h2" aria-label="H sync"><input data-p="h3" aria-label="H back porch">' +
      '<span>V (lines)</span><input data-p="v0" aria-label="V active lines"><input data-p="v1" aria-label="V front porch"><input data-p="v2" aria-label="V sync"><input data-p="v3" aria-label="V back porch"></div>' +
      '<div class="pic"></div><div class="lg"><span><i style="background:' + COL.act + '"></i>active (DE = 1)</span><span><i style="background:' + COL.fp + '"></i>front porch</span>' +
      '<span><i style="background:' + COL.sync + '"></i>sync</span><span><i style="background:' + COL.bp + '"></i>back porch</span><span>&#9679; the pixel being sent</span><span>syncs drawn active-high (HS_POL and VS_POL set the polarity)</span></div>' +
      '<div class="rd" aria-live="polite"></div>' +
      (opt.record ? '<div class="foot">Belenos &middot; panel timing &middot; interactive on the documentation website</div>' :
      '<div class="bot"><button data-a="play">Play</button><button data-a="step">Step &#x25B6;</button><span style="color:var(--c-mu);font-size:12.5px">pixel rate <input class="pc" aria-label="pixel rate in MHz" style="width:90px;font-family:ui-monospace,Menlo,monospace"> MHz</span></div>');

    function inputs() {
      [].forEach.call(el.querySelectorAll('[data-p]'), function (i) { var k = i.getAttribute('data-p'); i.value = P[k[0]][+k[1]]; });
      var pc = el.querySelector('.pc'); if (pc) pc.value = P.pclk;
    }
    function step() { var g = geo(P); return P.slow ? 1 : g.ht; }
    function draw() {
      var g = geo(P), W = 560, sx = W / g.ht, Hh = Math.max(120, Math.min(360, g.vt * sx * (P.slow ? 1 : 1))), sy = Hh / g.vt;
      if (P.slow) { sx = W / g.ht; sy = Math.min(26, 300 / g.vt); Hh = g.vt * sy; }
      var x = pos % g.ht, y = Math.floor(pos / g.ht) % g.vt;
      var s = '<svg viewBox="0 0 ' + (W + 150) + ' ' + (Hh + 170) + '" width="' + (W + 150) + '">';
      // frame regions: columns x rows
      var hx = [0, g.H[0], g.H[0] + g.H[1], g.H[0] + g.H[1] + g.H[2], g.ht], vy = [0, g.V[0], g.V[0] + g.V[1], g.V[0] + g.V[1] + g.V[2], g.vt];
      var names = ['act', 'fp', 'sync', 'bp'];
      for (var r = 0; r < 4; r++) for (var c = 0; c < 4; c++) {
        var w = (hx[c + 1] - hx[c]) * sx, hh = (vy[r + 1] - vy[r]) * sy;
        if (w <= 0 || hh <= 0) continue;
        var col = r === 0 ? COL[names[c]] : c === 0 ? COL[names[r]] : COL.blank;
        if (r > 0 && c > 0 && (names[r] === 'sync' || names[c] === 'sync')) col = '#2a1d14';
        s += '<rect x="' + (hx[c] * sx) + '" y="' + (vy[r] * sy) + '" width="' + w + '" height="' + hh + '" fill="' + col + '" stroke="#0f1626" stroke-width="' + (P.slow ? 1 : 0) + '"/>';
      }
      if (P.slow) for (var yy = 0; yy < g.vt; yy++) for (var xx = 0; xx < g.ht; xx++) {
        var done = yy * g.ht + xx < pos;
        if (done && xx < g.H[0] && yy < g.V[0]) s += '<rect x="' + (xx * sx + 1) + '" y="' + (yy * sy + 1) + '" width="' + (sx - 2) + '" height="' + (sy - 2) + '" fill="hsl(' + ((xx * 22 + yy * 9) % 360) + ',55%,58%)" rx="2"/>';
      }
      else {
        var doneRows = Math.min(y, g.V[0]);
        s += '<rect x="0" y="0" width="' + (g.H[0] * sx) + '" height="' + (doneRows * sy) + '" fill="url(#arvdg)" opacity=".85"/>';
        s += '<defs><linearGradient id="arvdg" x1="0" x2="1"><stop offset="0" stop-color="#4f86c6"/><stop offset=".5" style="stop-color:var(--blue,#7cc0ea)"/><stop offset="1" style="stop-color:var(--tan,#d9b48f)"/></linearGradient></defs>';
      }
      s += '<rect x="0" y="0" width="' + (g.H[0] * sx) + '" height="' + (g.V[0] * sy) + '" fill="none" style="stroke:var(--blue,#7cc0ea)" stroke-width="1.5"/>';
      s += '<circle cx="' + ((x + 0.5) * sx) + '" cy="' + ((y + 0.5) * sy) + '" r="' + (P.slow ? 6 : 5) + '" fill="#fff" style="stroke:var(--orange,#f07f2e)" stroke-width="2"/>';
      // side labels
      var lab = function (tx, ty, t, a) { return '<text x="' + tx + '" y="' + ty + '" style="fill:var(--muted,#9aa6bd)" font-size="11" text-anchor="' + (a || 'start') + '" font-family="Inter,system-ui,sans-serif">' + t + '</text>'; };
      var thin = (vy[4] - vy[1]) * sy < 42;
      ['active', 'front porch', 'sync', 'back porch'].forEach(function (t, i) {
        var m = (vy[i] + vy[i + 1]) / 2 * sy;
        if (vy[i + 1] > vy[i] && (i === 0 || !thin)) s += lab(W + 8, m + 4, 'V ' + t + ' (' + g.V[i] + ')');
      });
      if (thin) s += lab(W + 8, ((vy[1] + vy[4]) / 2) * sy + 4, 'V blanking: ' + g.V[1] + ' + ' + g.V[2] + ' + ' + g.V[3]);
      // waveforms: this line, this frame
      var wy = Hh + 22, rowH = 22;
      function wave(name, yb, fn, n, cur, unit) {
        var d = '', prev = null, hi = yb - 12, lo = yb;
        for (var i = 0; i < n; i++) {
          var lv = fn(i) ? hi : lo, xa = i * W / n, xb = (i + 1) * W / n;
          d += (prev === null ? 'M' + xa + ',' + lv : (prev !== lv ? 'L' + xa + ',' + prev + 'L' + xa + ',' + lv : '')) + 'L' + xb + ',' + lv;
          prev = lv;
        }
        return lab(W + 8, yb - 2, name + ' <tspan fill="#5d6b86">(' + unit + ')</tspan>') + '<path d="' + d + '" fill="none" stroke="#cfd8e6" stroke-width="1.5"/>' +
          '<line x1="' + ((cur + 0.5) * W / n) + '" y1="' + (yb - 16) + '" x2="' + ((cur + 0.5) * W / n) + '" y2="' + (yb + 3) + '" style="stroke:var(--orange,#f07f2e)" stroke-width="2"/>';
      }
      s += lab(0, wy, 'This line, pixel by pixel:');
      s += wave('DE', wy + rowH, function (i) { return i < g.H[0] && y < g.V[0]; }, g.ht, x, 'line');
      s += wave('HSYNC', wy + 2 * rowH, function (i) { return region(i, g.H) === 'sync'; }, g.ht, x, 'line');
      s += lab(0, wy + 2 * rowH + 26, 'This frame, line by line:');
      s += wave('VSYNC', wy + 3 * rowH + 26, function (i) { return region(i, g.V) === 'sync'; }, g.vt, y, 'frame');
      s += wave('active lines', wy + 4 * rowH + 26, function (i) { return i < g.V[0]; }, g.vt, y, 'frame');
      s += '</svg>';
      el.querySelector('.pic').innerHTML = s;
      var reg = region(x, g.H), vreg = region(y, g.V), fr = P.pclk * 1e6 / (g.ht * g.vt);
      el.querySelector('.rd').innerHTML = 'line <b>' + y + '</b> (' + (vreg === 'act' ? 'active' : 'vertical ' + (vreg === 'fp' ? 'front porch' : vreg === 'sync' ? 'sync' : 'back porch')) + ')' +
        ' &middot; pixel <b>' + x + '</b> (' + (reg === 'act' ? (vreg === 'act' ? 'visible' : 'active position, blank line') : reg === 'fp' ? 'front porch' : reg === 'sync' ? 'HSYNC' : 'back porch') + ')' +
        ' &middot; VSYNC <b>' + (vsyncAt(g, x, y) ? 'active' : 'idle') + '</b>' +
        ' &middot; total <b>' + g.ht + ' &times; ' + g.vt + '</b>' + ' &middot; frame rate <b>' + (fr >= 10 ? fr.toFixed(2) : fr.toPrecision(3)) + ' Hz</b> at ' + P.pclk + ' MHz';
      if (g.H[1] + g.H[2] + g.H[3] < 4) el.querySelector('.rd').innerHTML += ' &middot; <b style="color:#f87171">horizontal blanking under 4 pixels: a configuration change could mix old and new values</b>';
      var pb = el.querySelector('[data-a=play]'); if (pb) pb.textContent = timer ? 'Pause' : 'Play';
    }
    function stop() { if (timer) { clearInterval(timer); timer = null; } el.querySelector('.rd').removeAttribute('aria-busy'); }
    function total() { var g = geo(P); return g.ht * g.vt; }
    inputs();
    if (opt.record) {
      var n = P.slow ? 48 : 40, stride = Math.max(1, Math.floor(total() / n));
      if (opt.count) root.setAttribute('data-count', n);
      pos = Math.min(total() - 1, (opt.frame || 0) * (P.slow ? Math.max(1, Math.floor(total() / n)) : stride)); draw(); return;
    }
    el.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var a = b.getAttribute('data-a');
      if (a === 'play') { if (timer) stop(); else { el.querySelector('.rd').setAttribute('aria-busy', 'true'); timer = setInterval(function () { pos = (pos + step()) % total(); draw(); }, P.slow ? 160 : 60); } }
      else if (a === 'step') { stop(); pos = (pos + step()) % total(); }
      draw();
    });
    el.addEventListener('change', function (e) {
      var t = e.target;
      if (t.classList.contains('pre')) { stop(); preset = t.value; P = JSON.parse(JSON.stringify(PRESETS[preset])); pos = 0; inputs(); }
      else if (t.hasAttribute('data-p')) {
        var k = t.getAttribute('data-p'), v = Math.max(+k[1] === 0 ? 1 : 0, Math.min(+k[1] === 0 ? 4095 : 1023, parseInt(t.value, 10) || 0));
        if ((k === 'h2' || k === 'v2') && v < 1) v = 1;   // field limits: active 12 bits, porches and syncs 10 bits
        P[k[0]][+k[1]] = v; P.slow = geo(P).ht * geo(P).vt <= 2000; pos = 0; inputs();
      } else if (t.classList.contains('pc')) { var f = parseFloat(t.value); if (f > 0) P.pclk = f; }
      draw();
    });
    var sel = el.querySelector('.pre'); if (sel) sel.value = preset;
    draw();
  }

  function init() {
    var qs = {};
    location.search.replace(/[?&]([^=&]+)=([^&]*)/g, function (x, k, v) { qs[k] = decodeURIComponent(v); });
    [].forEach.call(document.querySelectorAll('[data-arv-anim="panel-timing"]'), function (root) {
      if (root.getAttribute('data-mounted')) return;
      root.setAttribute('data-mounted', '1');
      mount(root, qs.record ? { record: 1, preset: qs.preset, frame: +qs.frame || 0, count: !!qs.count } : { preset: root.getAttribute('data-preset') || 'teach' });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
