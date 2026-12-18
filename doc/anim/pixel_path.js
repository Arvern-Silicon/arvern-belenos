/*
 * Interactive pixel path, for the Belenos programming model (§2.1, §4).
 *
 * Mounts on every element with data-arv-anim="pixel-path". Self-contained. A 32-bit
 * VRAM word is split into pixels (least significant first) at 1 to 16 bpp, and each
 * pixel is converted to RGB888 as the refresh does: RGB565 widened by repeating the
 * top bits, RGB332 widened to RGB565 the same way, the CGA 16-colour table at 4 bpp,
 * the 2 bpp hardware palettes (value 0 = HW_BG) and HW_BG / HW_FG at 1 bpp; or, with
 * SW_LUT_EN, entry v of the programmable LUT (an example LUT here).
 *
 * Record mode (for the GIF on GitHub): ?record=1&frame=N draws one of the demo
 * states; &count=1 writes their number into data-count.
 */
(function () {
  'use strict';

  var CGA = [0x0000, 0x0015, 0x0560, 0x0575, 0xA800, 0xA815, 0xAAA0, 0xAD75,
             0x5AAB, 0x5ABF, 0x5FEB, 0x5FFF, 0xFAAB, 0xFABF, 0xFFEB, 0xFFFF];
  var CGA_NAME = ['black', 'blue', 'green', 'cyan', 'red', 'magenta', 'brown', 'light grey',
                  'dark grey', 'light blue', 'light green', 'light cyan', 'light red', 'light magenta', 'yellow', 'white'];
  var PAL = [[10, 12, 14], [2, 4, 6], [11, 13, 15], [3, 5, 7], [11, 12, 15], [3, 4, 7]];

  function h(v, d) { var s = (v >>> 0).toString(16).toUpperCase(); while (s.length < d) s = '0' + s; return s; }
  function rgb565to888(c) {
    var r = (c >> 11) & 31, g = (c >> 5) & 63, b = c & 31;
    return ((r << 3 | r >> 2) << 16) | ((g << 2 | g >> 4) << 8) | (b << 3 | b >> 2);
  }
  function rgb332to565(v) {
    var r = (v >> 5) & 7, g = (v >> 2) & 7, b = v & 3;
    return ((r << 2 | r >> 1) << 11) | ((g << 3 | g) << 5) | (b << 3 | b << 1 | b >> 1);
  }
  function exampleLut(i) {   // an HSV ramp: a stand-in for whatever software loads
    var hh = (i * 360 / 256) % 360, s = 0.85, v = i < 16 ? 0.35 + i * 0.04 : 0.95, c = v * s, x = c * (1 - Math.abs((hh / 60) % 2 - 1)), m = v - c, r, g, b;
    if (hh < 60) { r = c; g = x; b = 0; } else if (hh < 120) { r = x; g = c; b = 0; } else if (hh < 180) { r = 0; g = c; b = x; }
    else if (hh < 240) { r = 0; g = x; b = c; } else if (hh < 300) { r = x; g = 0; b = c; } else { r = c; g = 0; b = x; }
    return (Math.round((r + m) * 255) << 16) | (Math.round((g + m) * 255) << 8) | Math.round((b + m) * 255);
  }

  /* the conversion of one pixel value: a list of {label, value, colour} stages */
  function convert(v, bpp, cfg) {
    var st = [{ k: 'pixel value', t: '0x' + h(v, bpp > 4 ? (bpp / 4) : 1) + '  (' + v.toString(2).padStart(bpp, '0') + 'b)' }];
    if (bpp === 16) {
      st.push({ k: 'RGB565', t: 'R ' + ((v >> 11) & 31) + ', G ' + ((v >> 5) & 63) + ', B ' + (v & 31) });
      var o = rgb565to888(v); st.push({ k: 'RGB888 (top bits repeated)', t: '#' + h(o, 6), c: o }); return st;
    }
    if (cfg.lut) {
      var e = exampleLut(v); st.push({ k: 'LUT entry ' + v + ' (bank REFR_BANK, no rotation)', t: '#' + h(e, 6), c: e }); return st;
    }
    if (bpp === 8) {
      var c565 = rgb332to565(v);
      st.push({ k: 'RGB332', t: 'R ' + ((v >> 5) & 7) + ', G ' + ((v >> 2) & 7) + ', B ' + (v & 3) });
      st.push({ k: 'RGB565 (top bits repeated)', t: '0x' + h(c565, 4) });
      var o8 = rgb565to888(c565); st.push({ k: 'RGB888', t: '#' + h(o8, 6), c: o8 }); return st;
    }
    var idx, why;
    if (bpp === 4) { idx = v; why = 'CGA colour ' + v; }
    else if (bpp === 2) {
      if (v === 0) { idx = cfg.bg; why = 'value 0 = HW_BG'; }
      else { idx = PAL[Math.min(cfg.pal, 5)][v - 1]; why = 'HW_PALETTE ' + cfg.pal + ', value ' + v; }
    } else { idx = v ? cfg.fg : cfg.bg; why = v ? 'value 1 = HW_FG' : 'value 0 = HW_BG'; }
    st.push({ k: why, t: 'CGA ' + idx + ' (' + CGA_NAME[idx] + ')' });
    st.push({ k: 'CGA table, RGB565', t: '0x' + h(CGA[idx], 4) });
    var oc = rgb565to888(CGA[idx]); st.push({ k: 'RGB888', t: '#' + h(oc, 6), c: oc });
    return st;
  }

  var DEMOS = [
    { bpp: 16, word: 0x07E0F800, sel: 0, lut: 0, pal: 0, bg: 0, fg: 15 },
    { bpp: 8, word: 0xFF1CE3E0, sel: 1, lut: 0, pal: 0, bg: 0, fg: 15 },
    { bpp: 4, word: 0xFEDCBA98, sel: 3, lut: 0, pal: 0, bg: 0, fg: 15 },
    { bpp: 2, word: 0x1B1BE4E4, sel: 2, lut: 0, pal: 1, bg: 1, fg: 15 },
    { bpp: 1, word: 0x3C66C3FF, sel: 0, lut: 0, pal: 0, bg: 1, fg: 14 },
    { bpp: 8, word: 0x40302010, sel: 2, lut: 1, pal: 0, bg: 0, fg: 15 }
  ];

  var CSS = [
    '.arvx{--c-bg:var(--bg2,#101725);--c-card:var(--card,#172033);--c-line:var(--line,#2a3a57);--c-fg:var(--fg,#e6eaf2);--c-mu:var(--muted,#9aa6bd);background:var(--c-bg);color:var(--c-fg);',
    'border:1px solid var(--c-line);border-radius:12px;padding:16px 18px;font:14px/1.5 Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif;max-width:820px}',
    '.arvx *{box-sizing:border-box}',
    '.arvx .top{display:flex;flex-wrap:wrap;gap:10px 16px;align-items:center;justify-content:space-between;margin-bottom:12px}',
    '.arvx .ttl{font-weight:700;font-size:15px}.arvx .ttl small{color:var(--c-mu);font-weight:400;margin-left:8px}',
    '.arvx .seg{display:inline-flex;border:1px solid var(--c-line);border-radius:8px;overflow:hidden;vertical-align:middle}',
    '.arvx button,.arvx select,.arvx input{font:inherit;color:var(--c-fg);background:var(--c-card);border:1px solid var(--c-line);border-radius:7px;padding:4px 10px}',
    '.arvx button{cursor:pointer}.arvx button:hover{border-color:var(--blue,#7cc0ea)}',
    '.arvx .seg button{border:0;border-radius:0;border-right:1px solid var(--c-line)}.arvx .seg button:last-child{border-right:0}',
    '.arvx .seg button.on{background:var(--blue,#7cc0ea);color:var(--bg,#0b0f17);font-weight:600}',
    '.arvx .row{display:flex;flex-wrap:wrap;gap:10px 14px;align-items:center;font-size:12.5px;color:var(--c-mu);margin-bottom:10px}',
    '.arvx input{font-family:ui-monospace,Menlo,monospace;width:118px}',
    '.arvx .bits{display:flex;gap:2px;margin:6px 0 2px}',
    '.arvx .px{display:flex;gap:1px;padding:2px;border-radius:5px;border:1px solid transparent}',
    '.arvx .px.on{border-color:var(--fg,#e6eaf2);background:#1d2840}',
    '.arvx .px span{width:19px;text-align:center;font:11px/20px ui-monospace,Menlo,monospace;border-radius:2px;background:#0d1320;color:#8d9ab2}',
    '.arvx .px span.one{color:var(--fg,#e6eaf2);background:#26344f}',
    '.arvx .bn{display:flex;justify-content:space-between;font:10px ui-monospace,Menlo,monospace;color:#5d6b86;margin-bottom:10px}',
    '.arvx .scr{display:flex;gap:3px;margin:4px 0 12px;flex-wrap:wrap}',
    '.arvx .sw{flex:1 0 18px;min-width:18px;height:34px;border-radius:4px;border:2px solid transparent;cursor:pointer;position:relative}',
    '.arvx .sw.on{border-color:var(--fg,#e6eaf2)}.arvx .sw i{position:absolute;bottom:-15px;left:0;right:0;text-align:center;font:9.5px ui-monospace,Menlo,monospace;color:#5d6b86;font-style:normal}',
    '.arvx .lbl{color:var(--c-mu);font-size:11.5px;letter-spacing:.04em;margin-top:16px;font-weight:600}',
    '.arvx .path{display:flex;flex-wrap:wrap;align-items:stretch;gap:6px;margin-top:6px}',
    '.arvx .stg{background:var(--c-card);border:1px solid var(--c-line);border-radius:8px;padding:6px 10px;font-size:12px}',
    '.arvx .stg b{display:block;color:var(--c-mu);font-weight:500;font-size:11px}.arvx .stg span{font:12.5px ui-monospace,Menlo,monospace}',
    '.arvx .ar{color:#5d6b86;align-self:center}',
    '.arvx .out{width:46px;min-height:40px;border-radius:8px;border:1px solid var(--c-line)}',
    '.arvx .note{color:#6b7891;font-size:11.5px;margin-top:10px}',
    '.arvx .foot{margin-top:10px;color:var(--c-mu);font-size:12px;text-align:right}',
    '.arvx.rec{border-radius:0;border:0}',
    '.arvx :focus-visible{outline:2px solid var(--blue,#7cc0ea);outline-offset:2px}.arvx .seg button:focus-visible{outline-offset:-3px}',
    '.arvx .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}',
    '@media (prefers-reduced-motion:reduce){.arvx,.arvx *{transition:none!important;animation:none!important}}'
  ].join('');
  function addStyle() {
    if (document.getElementById('arvx-style')) return;
    var s = document.createElement('style'); s.id = 'arvx-style'; s.textContent = CSS; document.head.appendChild(s);
  }

  function mount(root, opt) {
    addStyle();
    var d = DEMOS[opt.record ? Math.max(0, Math.min(opt.frame || 0, DEMOS.length - 1)) : 1];
    var S = { bpp: d.bpp, word: d.word >>> 0, sel: d.sel, lut: d.lut, pal: d.pal, bg: d.bg, fg: d.fg };
    var el = document.createElement('div'); el.className = 'arvx' + (opt.record ? ' rec' : '');
    el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'Pixel path from VRAM word to colour, interactive figure');
    root.innerHTML = ''; root.appendChild(el);
    var cg = ''; for (var i = 0; i < 16; i++) cg += '<option value="' + i + '">' + i + ' ' + CGA_NAME[i] + '</option>';
    var pg = ''; for (i = 0; i < 6; i++) pg += '<option value="' + i + '">' + i + '</option>';
    el.innerHTML = '<div class="top"><div class="ttl">From VRAM word to colour<small>one 32-bit word, as the refresh reads it</small></div>' +
      '<span class="seg" data-g="bpp" role="group" aria-label="bits per pixel"><button data-v="1">1 bpp</button><button data-v="2">2</button><button data-v="4">4</button><button data-v="8">8</button><button data-v="16">16</button></span></div>' +
      '<div class="row"><span>VRAM word 0x<input name="word" aria-label="VRAM word, hexadecimal"></span>' + (opt.record ? '' : '<button data-a="rnd">Random</button>') +
      '<span class="opt lutw">colour from <select name="lut" aria-label="colour source"><option value="0">hardware tables</option><option value="1">programmable LUT (SW_LUT_EN)</option></select></span>' +
      '<span class="opt palw">HW_PALETTE <select name="pal" aria-label="HW_PALETTE">' + pg + '</select></span>' +
      '<span class="opt bgw">HW_BG <select name="bg" aria-label="HW_BG">' + cg + '</select></span><span class="opt fgw">HW_FG <select name="fg" aria-label="HW_FG">' + cg + '</select></span></div>' +
      '<div class="view"></div><div class="sr say" aria-live="polite"></div>' + (opt.record ? '<div class="foot">Belenos &middot; pixel path &middot; interactive on the documentation website</div>' : '');
    function q(n) { return el.querySelector('[name=' + n + ']'); }

    function draw() {
      q('word').value = h(S.word, 8); q('lut').value = String(S.lut); q('pal').value = String(S.pal); q('bg').value = String(S.bg); q('fg').value = String(S.fg);
      [].forEach.call(el.querySelectorAll('[data-g=bpp] button'), function (b) { b.classList.toggle('on', +b.getAttribute('data-v') === S.bpp); b.setAttribute('aria-pressed', String(!!(+b.getAttribute('data-v') === S.bpp))); });
      el.querySelector('.lutw').style.display = S.bpp === 16 ? 'none' : '';
      var idx = S.bpp < 16 && !S.lut;
      el.querySelector('.palw').style.display = idx && S.bpp === 2 ? '' : 'none';
      el.querySelector('.bgw').style.display = idx && S.bpp <= 2 ? '' : 'none';
      el.querySelector('.fgw').style.display = idx && S.bpp === 1 ? '' : 'none';
      var n = 32 / S.bpp, mask = S.bpp === 32 ? 0xFFFFFFFF : (1 << S.bpp) - 1;
      if (S.sel >= n) S.sel = 0;
      var vals = []; for (var k = 0; k < n; k++) vals.push((S.word >>> (k * S.bpp)) & mask);
      var hb = '<div class="lbl">The word, bit 31 on the left: pixel k is bits [k&middot;bpp + bpp &minus; 1 : k&middot;bpp]</div><div class="bits">';
      for (k = n - 1; k >= 0; k--) {
        hb += '<div class="px' + (k === S.sel ? ' on' : '') + '" title="pixel ' + k + '" style="flex:' + S.bpp + '">';
        for (var b = S.bpp - 1; b >= 0; b--) { var bit = (vals[k] >> b) & 1; hb += '<span class="' + (bit ? 'one' : '') + '" style="flex:1;width:auto">' + bit + '</span>'; }
        hb += '</div>';
      }
      hb += '</div><div class="bn"><span>31</span><span>0</span></div>';
      hb += '<div class="lbl">On screen, pixel 0 first (the lowest bits are the leftmost pixel, with no X or CL swap)</div><div class="scr"' + (opt.record ? '' : ' role="radiogroup" aria-label="pixels on screen: arrow keys choose one"') + '>';
      var cfg = { lut: S.lut && S.bpp < 16, pal: S.pal, bg: S.bg, fg: S.fg };
      for (k = 0; k < n; k++) {
        var st = convert(vals[k], S.bpp, cfg), c = st[st.length - 1].c;
        hb += '<div class="sw' + (k === S.sel ? ' on' : '') + '" data-k="' + k + '" title="pixel ' + k + '" style="background:#' + h(c, 6) + '"' +
          (opt.record ? '' : ' role="radio" data-f="k' + k + '" tabindex="' + (k === S.sel ? 0 : -1) + '" aria-checked="' + (k === S.sel) + '" aria-label="pixel ' + k + ', #' + h(c, 6) + '"') + '>' + (n <= 16 ? '<i>' + k + '</i>' : '') + '</div>';
      }
      hb += '</div>';
      var sp = convert(vals[S.sel], S.bpp, cfg), last = sp[sp.length - 1].c;
      hb += '<div class="lbl">Pixel ' + S.sel + ' on its way to the display</div><div class="path">';
      sp.forEach(function (s, i) { hb += (i ? '<span class="ar">&rarr;</span>' : '') + '<div class="stg"><b>' + s.k + '</b><span>' + s.t + '</span></div>'; });
      hb += '<span class="ar">&rarr;</span><div class="out" style="background:#' + h(last, 6) + '"></div></div>';
      if (cfg.lut) hb += '<div class="note">The LUT holds whatever software loads; this one is an example colour ramp.</div>';
      var foc = document.activeElement, fi = foc && el.contains(foc) && foc.getAttribute('data-f');
      el.querySelector('.view').innerHTML = hb;
      if (fi) { var nf = el.querySelector(fi[0] === 'k' ? '.sw.on' : '[data-f="' + fi + '"]'); if (nf) nf.focus(); }
      el.querySelector('.say').textContent = 'Pixel ' + S.sel + ': ' + sp.map(function (x) { return x.k + ' ' + x.t; }).join(', then ');
    }
    el.addEventListener('click', function (e) {
      var t = e.target.closest('[data-k],[data-v],[data-a]'); if (!t) return;
      if (t.hasAttribute('data-k')) S.sel = +t.getAttribute('data-k');
      else if (t.hasAttribute('data-v')) { S.bpp = +t.getAttribute('data-v'); S.sel = 0; }
      else if (t.getAttribute('data-a') === 'rnd') S.word = (Math.random() * 0x100000000) >>> 0;
      draw();
    });
    el.addEventListener('keydown', function (e) {
      if (!e.target.classList.contains('sw')) return;
      var n = 32 / S.bpp, k = S.sel, key = e.key;
      if (key === 'ArrowRight' || key === 'ArrowDown') k = (k + 1) % n; else if (key === 'ArrowLeft' || key === 'ArrowUp') k = (k + n - 1) % n;
      else if (key === 'Home') k = 0; else if (key === 'End') k = n - 1; else return;
      e.preventDefault(); S.sel = k; draw();
    });
    q('word').addEventListener('change', function () { var v = parseInt(q('word').value, 16); if (!isNaN(v)) S.word = v >>> 0; draw(); });
    ['lut', 'pal', 'bg', 'fg'].forEach(function (n) { q(n).addEventListener('change', function () { S[n] = +q(n).value; draw(); }); });
    if (opt.record && opt.count) root.setAttribute('data-count', DEMOS.length);
    draw();
  }

  function init() {
    var qs = {};
    location.search.replace(/[?&]([^=&]+)=([^&]*)/g, function (x, k, v) { qs[k] = decodeURIComponent(v); });
    [].forEach.call(document.querySelectorAll('[data-arv-anim="pixel-path"]'), function (root) {
      if (root.getAttribute('data-mounted')) return;
      root.setAttribute('data-mounted', '1');
      mount(root, qs.record ? { record: 1, frame: +qs.frame || 0, count: !!qs.count } : {});
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
