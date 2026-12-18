/*
 * Interactive raster operations, for the Belenos GPU documentation (§4, §5).
 *
 * Mounts on every element with data-arv-anim="raster-ops". Self-contained. A 16 x 16
 * sprite (S) is drawn over a destination (D) at 8 bpp (RGB332) with one of the 16
 * operations and one of three commands:
 *  - EXEC_FILL: S is the fill colour; ops 13-15 skip it when it equals SET_TRANSP;
 *  - EXEC_COPY: S is the source pixel; ops 13-15 skip a source pixel equal to SET_TRANSP;
 *  - EXEC_COPY_TRANSP: every op skips a source pixel equal to SET_TRANSP.
 * Op 15 writes the fill colour. A skipped pixel keeps D.
 *
 * Record mode (for the GIF on GitHub): ?record=1&frame=N draws one of the demo
 * states; &count=1 writes their number into data-count.
 */
(function () {
  'use strict';
  var N = 16, M = 0xFF;
  var OPS = [
    ['S', function (s) { return s; }], ['¬S', function (s) { return ~s & M; }], ['¬D', function (s, d) { return ~d & M; }],
    ['S ∧ D', function (s, d) { return s & d; }], ['S ∨ D', function (s, d) { return s | d; }], ['S ⊕ D', function (s, d) { return s ^ d; }],
    ['¬(S ∧ D)', function (s, d) { return ~(s & d) & M; }], ['¬(S ∨ D)', function (s, d) { return ~(s | d) & M; }],
    ['¬(S ⊕ D)', function (s, d) { return ~(s ^ d) & M; }], ['¬S ∧ D', function (s, d) { return ~s & d & M; }],
    ['S ∧ ¬D', function (s, d) { return s & ~d & M; }], ['¬S ∨ D', function (s, d) { return (~s | d) & M; }],
    ['S ∨ ¬D', function (s, d) { return (s | ~d) & M; }], ['0 where S is not transparent', function () { return 0; }],
    ['all ones where S is not transparent', function () { return M; }], ['fill colour where S is not transparent', function (s, d, f) { return f; }]
  ];
  var CMDS = ['EXEC_COPY', 'EXEC_COPY_TRANSP', 'EXEC_FILL'];

  // sprite: a little ship on a transparent (0xE3, magenta) background
  var TRANSP = 0xE3, ART = [
    '................', '.......##.......', '......#**#......', '......#**#......', '.....#*oo*#.....', '.....#*oo*#.....',
    '....##*oo*##....', '...#**#**#**#...', '..#***#**#***#..', '.#****####****#.', '.#**#..##..#**#.', '.##....##....##.',
    '......#rr#......', '......#rr#......', '.......rr.......', '................'];
  var PAL = { '.': TRANSP, '#': 0x49, '*': 0xB6, 'o': 0x1F, 'r': 0xF0 };
  function sprite(x, y) { return PAL[ART[y][x]]; }
  function dest(x, y) { return (((x >> 2) + (y >> 2)) & 1) ? 0x2E : 0x09 ^ ((x * 9 + y * 5) & 0x12); }

  function rgb(v) {
    var r = (v >> 5) & 7, g = (v >> 2) & 7, b = v & 3;
    var R = ((r << 2 | r >> 1) << 3) | ((r << 2 | r >> 1) >> 2), G = ((g << 3 | g) << 2) | ((g << 3 | g) >> 4), B5 = b << 3 | b << 1 | b >> 1, B = B5 << 3 | B5 >> 2;
    return 'rgb(' + R + ',' + G + ',' + B + ')';
  }
  function bits(v) { return ('00000000' + v.toString(2)).slice(-8); }
  function hx(v) { return '0x' + ('0' + v.toString(16).toUpperCase()).slice(-2); }

  function result(op, cmd, fill, x, y) {
    var s = cmd === 2 ? fill : sprite(x, y), d = dest(x, y);
    var testT = cmd === 1 || op >= 13;
    if (testT && s === TRANSP) return { s: s, d: d, r: d, skip: true };
    return { s: s, d: d, r: OPS[op][1](s, d, fill), skip: false };
  }

  var DEMOS = [
    { op: 0, cmd: 0, fill: 0x1C }, { op: 0, cmd: 1, fill: 0x1C }, { op: 15, cmd: 1, fill: 0xE0 },
    { op: 5, cmd: 1, fill: 0x1C }, { op: 13, cmd: 0, fill: 0x1C }, { op: 5, cmd: 2, fill: 0xFC }
  ];

  var CSS = [
    '.arvr{--c-bg:var(--bg2,#101725);--c-card:var(--card,#172033);--c-line:var(--line,#2a3a57);--c-fg:var(--fg,#e6eaf2);--c-mu:var(--muted,#9aa6bd);background:var(--c-bg);color:var(--c-fg);',
    'border:1px solid var(--c-line);border-radius:12px;padding:16px 18px;font:14px/1.5 Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif;max-width:820px}',
    '.arvr *{box-sizing:border-box}',
    '.arvr .top{display:flex;flex-wrap:wrap;gap:10px 16px;align-items:center;justify-content:space-between;margin-bottom:12px}',
    '.arvr .ttl{font-weight:700;font-size:15px}.arvr .ttl small{color:var(--c-mu);font-weight:400;margin-left:8px}',
    '.arvr select,.arvr button{font:inherit;color:var(--c-fg);background:var(--c-card);border:1px solid var(--c-line);border-radius:7px;padding:4px 10px}',
    '.arvr .row{display:flex;flex-wrap:wrap;gap:10px 14px;align-items:center;font-size:12.5px;color:var(--c-mu);margin-bottom:12px}',
    '.arvr .ops{display:grid;grid-template-columns:repeat(8,1fr);gap:4px;margin-bottom:12px}',
    '.arvr .ops button{font:11.5px ui-monospace,Menlo,monospace;padding:4px 2px;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.arvr .ops button b{display:block;font-size:10px;color:var(--c-mu);font-weight:500}',
    '.arvr .ops button.on{background:var(--blue,#7cc0ea);color:var(--bg,#0b0f17);border-color:var(--blue,#7cc0ea)}.arvr .ops button.on b{color:var(--bg,#0b0f17)}',
    '.arvr .imgs{display:flex;gap:18px;align-items:center;flex-wrap:wrap}',
    '.arvr .im{text-align:center;font-size:12px;color:var(--c-mu)}',
    '.arvr .g{display:grid;grid-template-columns:repeat(16,11px);gap:1px;background:var(--bg,#0b0f17);padding:1px;border-radius:4px;margin-bottom:4px;cursor:crosshair}',
    '.arvr .g i{width:11px;height:11px;display:block}.arvr .g i.k{outline:2px solid #fff;outline-offset:-1px;position:relative;z-index:1}',
    '.arvr .g i.t{background-image:linear-gradient(45deg,#3a2240 25%,transparent 25%,transparent 75%,#3a2240 75%),linear-gradient(45deg,#3a2240 25%,transparent 25%,transparent 75%,#3a2240 75%);background-size:6px 6px;background-position:0 0,3px 3px;background-color:#241631}',
    '.arvr .opch{font:600 22px ui-monospace,Menlo,monospace;color:#5d6b86}',
    '.arvr .ins{flex:1;min-width:220px;background:var(--c-card);border:1px solid var(--c-line);border-radius:10px;padding:10px 12px;font-size:12.5px}',
    '.arvr .ins table{border-collapse:collapse;width:auto;font-size:12px}.arvr .ins td{border:0;background:none;padding:2px 8px 2px 0;font-family:ui-monospace,Menlo,monospace}',
    '.arvr .ins td:first-child{color:var(--c-mu);font-family:inherit}.arvr .sq{display:inline-block;width:12px;height:12px;border-radius:2px;vertical-align:-2px;border:1px solid var(--line,#2a3a57)}',
    '.arvr .why{color:var(--c-mu);margin-top:6px}',
    '.arvr .foot{margin-top:10px;color:var(--c-mu);font-size:12px;text-align:right}',
    '.arvr.rec{border-radius:0;border:0}',
    '.arvr :focus-visible{outline:2px solid var(--blue,#7cc0ea);outline-offset:2px}.arvr .seg button:focus-visible{outline-offset:-3px}',
    '.arvr .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}',
    '@media (prefers-reduced-motion:reduce){.arvr,.arvr *{transition:none!important;animation:none!important}}'
  ].join('');
  function addStyle() {
    if (document.getElementById('arvr-style')) return;
    var s = document.createElement('style'); s.id = 'arvr-style'; s.textContent = CSS; document.head.appendChild(s);
  }

  function mount(root, opt) {
    addStyle();
    var d0 = DEMOS[opt.record ? Math.max(0, Math.min(opt.frame || 0, DEMOS.length - 1)) : 1];
    var S = { op: d0.op, cmd: d0.cmd, fill: d0.fill, kx: 7, ky: 7 };
    var el = document.createElement('div'); el.className = 'arvr' + (opt.record ? ' rec' : '');
    el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'Raster operations, interactive figure');
    root.innerHTML = ''; root.appendChild(el);
    function gk(n) { return opt.record ? '' : ' tabindex="0" role="group" aria-label="' + n + ' pixels: arrow keys move the inspected pixel"'; }
    var fills = [[0x1C, 'green'], [0xFC, 'yellow'], [0xE0, 'red'], [0x00, 'black'], [0xE3, 'magenta = SET_TRANSP']];
    el.innerHTML = '<div class="top"><div class="ttl">Raster operations<small>a 16 &times; 16 sprite drawn at 8 bpp</small></div></div>' +
      '<div class="row"><span>command <select name="cmd" aria-label="command">' + CMDS.map(function (c, i) { return '<option value="' + i + '">' + c + '</option>'; }).join('') + '</select></span>' +
      '<span>fill colour (SET_FILL) <select name="fill" aria-label="fill colour (SET_FILL)">' + fills.map(function (f) { return '<option value="' + f[0] + '">' + hx(f[0]) + ' ' + f[1] + '</option>'; }).join('') + '</select></span>' +
      '<span>SET_TRANSP = ' + hx(TRANSP) + ' (magenta; checkered where skipped)</span><span>* = where S is not transparent</span></div>' +
      '<div class="ops">' + OPS.map(function (o, i) { return '<button data-op="' + i + '" title="' + o[0] + '"><b>op ' + i + '</b>' + o[0].replace(' where S is not transparent', '*') + '</button>'; }).join('') + '</div>' +
      '<div class="imgs"><div class="im"><div class="g gs"' + gk('source') + '></div>S: source</div><div class="opch">op</div><div class="im"><div class="g gd"' + gk('destination') + '></div>D: destination</div>' +
      '<div class="opch">=</div><div class="im"><div class="g gr"' + gk('result') + '></div>result</div><div class="ins" aria-live="polite"></div></div>' +
      (opt.record ? '<div class="foot">Belenos &middot; raster operations &middot; interactive on the documentation website</div>' : '');
    function q(n) { return el.querySelector('[name=' + n + ']'); }
    function grid(cls, fn) {
      var h = '';
      for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
        var v = fn(x, y), k = x === S.kx && y === S.ky;
        h += '<i data-x="' + x + '" data-y="' + y + '" class="' + (v.t ? 't' : '') + (k ? ' k' : '') + '"' + (v.t ? '' : ' style="background:' + rgb(v.c) + '"') + '></i>';
      }
      el.querySelector(cls).innerHTML = h;
    }
    function draw() {
      q('cmd').value = String(S.cmd); q('fill').value = String(S.fill);
      [].forEach.call(el.querySelectorAll('.ops button'), function (b) { b.classList.toggle('on', +b.getAttribute('data-op') === S.op); b.setAttribute('aria-pressed', String(!!(+b.getAttribute('data-op') === S.op))); });
      grid('.gs', function (x, y) { var s = S.cmd === 2 ? S.fill : sprite(x, y); return { c: s, t: s === TRANSP && (S.cmd === 1 || S.op >= 13) }; });
      grid('.gd', function (x, y) { return { c: dest(x, y) }; });
      grid('.gr', function (x, y) { return { c: result(S.op, S.cmd, S.fill, x, y).r }; });
      var r = result(S.op, S.cmd, S.fill, S.kx, S.ky);
      var sq = function (v) { return '<span class="sq" style="background:' + rgb(v) + '"></span> '; };
      var why = r.skip ? (S.cmd === 1 ? 'EXEC_COPY_TRANSP skips a source pixel equal to SET_TRANSP: D is kept.' : 'Ops 13&ndash;15 skip a source equal to SET_TRANSP: D is kept.')
        : S.op >= 13 ? 'S is not transparent, so op ' + S.op + ' writes its constant.' : S.op === 0 ? 'Op 0 copies S.' : S.op === 1 ? 'Op 1 writes S inverted.' : S.op === 2 ? 'Op 2 inverts D; S only selects the pixels.' : 'Op ' + S.op + ' combines the 8 bits of S and D bit by bit.';
      el.querySelector('.ins').innerHTML = '<b>Pixel (' + S.kx + ', ' + S.ky + ')</b> &middot; click any pixel<table>' +
        '<tr><td>S' + (S.cmd === 2 ? ' (fill)' : '') + '</td><td>' + sq(r.s) + hx(r.s) + ' = ' + bits(r.s) + '</td></tr>' +
        '<tr><td>D</td><td>' + sq(r.d) + hx(r.d) + ' = ' + bits(r.d) + '</td></tr>' +
        '<tr><td>op ' + S.op + '</td><td>' + OPS[S.op][0] + '</td></tr>' +
        '<tr><td>result</td><td>' + sq(r.r) + hx(r.r) + ' = ' + bits(r.r) + (r.skip ? ' (skipped)' : '') + '</td></tr></table><div class="why">' + why + '</div>';
    }
    el.addEventListener('click', function (e) {
      var t = e.target.closest('[data-op],[data-x]'); if (!t) return;
      if (t.hasAttribute('data-op')) S.op = +t.getAttribute('data-op'); else { S.kx = +t.getAttribute('data-x'); S.ky = +t.getAttribute('data-y'); }
      draw();
    });
    el.addEventListener('keydown', function (e) {
      if (!e.target.classList.contains('g')) return;
      var d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d) return;
      e.preventDefault(); S.kx = (S.kx + d[0] + N) % N; S.ky = (S.ky + d[1] + N) % N; draw();
    });
    q('cmd').addEventListener('change', function () { S.cmd = +q('cmd').value; draw(); });
    q('fill').addEventListener('change', function () { S.fill = +q('fill').value; draw(); });
    if (opt.record && opt.count) root.setAttribute('data-count', DEMOS.length);
    draw();
  }

  function init() {
    var qs = {};
    location.search.replace(/[?&]([^=&]+)=([^&]*)/g, function (x, k, v) { qs[k] = decodeURIComponent(v); });
    [].forEach.call(document.querySelectorAll('[data-arv-anim="raster-ops"]'), function (root) {
      if (root.getAttribute('data-mounted')) return;
      root.setAttribute('data-mounted', '1');
      mount(root, qs.record ? { record: 1, frame: +qs.frame || 0, count: !!qs.count } : {});
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
