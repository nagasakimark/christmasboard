// Minimal Flash (AS1/AS2-style) display runtime on top of PixiJS v8.
// Plays the timelines exported from a game's SWF (assets/library.js, window.SWF_LIB) and exposes
// MovieClip-like objects (_x, _y, _xscale, gotoAndPlay, attachMovie, hitTest...) so the game's
// ActionScript can be ported to game.js almost line by line. See tools/PORTING.md.
// (es-lower.mjs) String.prototype.matchAll for browsers before ES2020: the matches as an array
function __matchAll(s, re) { var r = new RegExp(re.source, re.flags.indexOf('g') < 0 ? re.flags + 'g' : re.flags), out = [], m; s = String(s); while ((m = r.exec(s)) !== null) { out.push(m); if (m[0] === '') r.lastIndex++; } return out; }
(function () {
  const LIB = window.SWF_LIB || window.BELLS_LIB;
  // (author request 2026-11-19) pictures used by several shapes are stored once in LIB.images, the
  // shapes saying href="@<key>" (tools/lib-images.mjs: wings' library was half repeated copies); each
  // shape's SVG gets its pictures back here, before anything reads it
  const fillPictures = table => { for (const s of Object.values(LIB.shapes || {})) if (s.svg.includes('href="@')) s.svg = s.svg.replace(/href="@(\w+)"/g, (m, k) => table[k] ? `href="${table[k]}"` : m); };
  if (LIB && LIB.images) fillPictures(LIB.images);
  // (author request 2026-11-19) a library whose pictures are in a file of their own (LIB.pictures:
  // tools/split-pictures.mjs - the main menu): the page is drawn at once with those shapes empty, the
  // file is loaded meanwhile, and once it is in, all those shapes' images are made and fade in together
  // (see lazyShape: PICS.held)
  const PICS = { wait: false, held: new Map(), ready: null };
  const picsWaiting = s => PICS.wait && s.svg.includes('href="@');
  if (LIB && LIB.pictures) {
    const got = () => {
      fillPictures(window.SWF_PICS || {});
      PICS.wait = false;
      PICS.arrivedAt = performance.now();   // (before the first picture: fast - no fades, see lazyReady)
      if (PICS.ready) PICS.ready();
    };
    const inject = () => {
      const sc = document.createElement('script');
      sc.src = LIB.pictures.file + '?v=' + LIB.pictures.v;
      sc.onload = got;
      // (review fix 2026-11-21: the file not loaded - the held shapes were never made, blank for good:
      // they are made now, without their pictures, and the waiting clips get them)
      sc.onerror = () => {
        console.warn('pictures not loaded:', sc.src); got();
        // (review fix 2026-11-22: and the page's loader says so, with a Reload link - the tiles stayed blank unsaid)
        try { if (window.FL_FAIL) window.FL_FAIL(); } catch (e) { /* no loader */ }
      };
      document.head.appendChild(sc);
    };
    if (window.SWF_PICS) got();
    else {
      PICS.wait = true;
      // (the page's loader - tools/pages.mjs - fetches the file at the start, with the scripts: taken
      // from there; without it, or if that failed, loaded here)
      const early = window.SWF_PICS_PENDING;
      if (early && early.then) early.then(() => (window.SWF_PICS ? got() : inject()), inject);
      else inject();
    }
  }
  const TIMELINE_DEPTH = -16384; // timeline depths sit below script-created depths, as in Flash

  // ---------------------------------------------------------------- textures
  const textures = {};   // shape id (or "morphId@ratio") -> { tex, res, x, y, b }
  const vecContexts = {};   // shape id -> the PIXI.GraphicsContext its vector copies share (ShapeObj.useVector)
  const glyphTex = {};   // fontId -> { char -> texture, res }
  const bitmapTex = {};  // shape id -> { tex, m } for shapes listed in rt.bitmapShapes

  function svgToTexture(svg, w, h, res, mipmaps = true) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => { try { draw(); } catch (e) { resolve(PIXI.Texture.EMPTY); } };
      // (review fix 2026-11-17: a browser out of canvas memory - iOS Safari past its total - gives no
      // 2D context; drawing then threw inside onload and the promise never settled: the game stayed
      // on "loading" for good. Now that one shape is left empty and loading finishes.)
      const draw = () => {
        const cw = Math.max(1, Math.ceil(w * res)), ch = Math.max(1, Math.ceil(h * res));
        const cv = document.createElement('canvas');
        cv.width = cw; cv.height = ch;
        // willReadFrequently = a CPU (software) canvas. Chrome keeps ordinary 2D canvases on the
        // GPU, and a GPU reset (driver timeout, GPU process crash) wipes them: after WebGL's
        // context was restored, Pixi re-uploaded the empty canvases and most graphics vanished
        // while the game kept running. A CPU canvas keeps its pixels and uses no GPU memory itself.
        const cx = cv.getContext('2d', { willReadFrequently: true });
        if (!cx) { resolve(PIXI.Texture.EMPTY); return; }
        cx.drawImage(img, 0, 0, cw, ch);
        // mipmaps: shapes drawn much smaller than their raster (art scaled down in the game) stay
        // smooth instead of aliased and shimmering
        // maxAnisotropy: a raster squashed along one axis (silentwater's title text, 3.2 x 0.93)
        // otherwise picks its mipmap level from the squashed axis and blurs the other one
        const canvasTex = () => new PIXI.Texture({ source: new PIXI.CanvasSource({ resource: cv, autoGenerateMipmaps: mipmaps, maxAnisotropy: mipmaps ? 16 : 1 }) });
        // Canvas renderer (no WebGL, e.g. LibreWolf): the CPU canvas above was copied to Firefox's
        // GPU-drawn page canvas again on every draw (high's 17.6 megapixels of art per refresh, about
        // 10 fps). An ImageBitmap is made once and stays ready to draw. (WebGL keeps the CPU canvas:
        // it survives a GPU reset.)
        if (rt.canvasMode && window.createImageBitmap) {
          createImageBitmap(cv).then(bmp => resolve(new PIXI.Texture({ source: new PIXI.ImageSource({ resource: bmp }) })), () => resolve(canvasTex()));
          return;
        }
        resolve(canvasTex());
      };
      img.onerror = () => resolve(PIXI.Texture.EMPTY);
      // the SVG's own size is set to the raster size: the browser renders the vectors at that size
      // (no rescaling), and each resolution is a different image. Firefox reused its cached raster
      // of the same SVG text from the load-time (larger) rasterization, shrunk - spring's title stayed
      // soft in LibreWolf after its re-rasterization at the shown size, while Chrome sharpened it
      const pw = Math.max(1, Math.ceil(w * res)), ph = Math.max(1, Math.ceil(h * res));
      const sized = svg.replace(/^<svg\b([^>]*)>/, (m, at) => '<svg' + at.replace(/\swidth="[^"]*"/, '').replace(/\sheight="[^"]*"/, '').replace(/\spreserveAspectRatio="[^"]*"/, '') + ` width="${pw}" height="${ph}" preserveAspectRatio="none">`);
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(sized);
    });
  }

  // A glyph's outline can reach outside its advance box (0..adv), e.g. the round "0" of frog's
  // Kravitz font: rasterize the whole outline (ox = where the raster starts, in em units) so the
  // ink is not clipped. Glyphs inside their box keep their SVG unchanged.
  // (review fix 2026-11-22: also above the ascent and below the descent - the box was always 0 to
  // ascent + descent high, and tails were cut: tea's "g", snowrider's "y", constellations' "A"; oy = where
  // the raster starts vertically, h = its height, both in em units)
  function glyphRaster(g) {
    if (g._r) return g._r;
    const vb = /viewBox="0 0 [^ "]+ ([^"]+)"/.exec(g.svg), H = vb ? +vb[1] : 0;
    let x0 = 0, x1 = g.adv, y0 = 0, y1 = H;
    const d = /\sd="([^"]*)"/.exec(g.svg);
    const nums = d ? d[1].match(/-?\d*\.?\d+(?:e[-+]?\d+)?/g) || [] : [];
    for (let i = 0; i + 1 < nums.length; i += 2) {
      const x = +nums[i], y = +nums[i + 1];
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    if (!vb || (x0 >= 0 && x1 <= g.adv && y0 >= 0 && y1 <= H)) return (g._r = { svg: g.svg, w: g.adv, ox: 0, oy: 0, h: H || undefined });
    x0 = Math.min(0, Math.floor(x0)); x1 = Math.max(g.adv, Math.ceil(x1));
    y0 = Math.min(0, Math.floor(y0)); y1 = Math.max(H, Math.ceil(y1));
    const w = x1 - x0, h = y1 - y0;
    const svg = g.svg.replace(/ width="[^"]*"/, ` width="${w}"`).replace(/ height="[^"]*"/, ` height="${h}"`).replace(vb[0], `viewBox="${x0} ${y0} ${w} ${h}"`);
    return (g._r = { svg, w, ox: x0, oy: y0, h });
  }

  // ---- mirrored halves: no seam on the centre line
  // Art drawn as one half placed twice in a frame, normally and mirrored about a common line (same
  // translation, a1 = -a2 or d1 = -d2: hatchings' eggs, chicks and hen; constellations, drift,
  // sunny, tea, wake): each half's raster anti-aliases its own edge on the line, so neither is
  // opaque there and a thin light line showed (Flash / Ruffle draw none). The half shapes ending on
  // the line get a copy of their art shifted MIRROR_SEAM units across it, clipped to that band and
  // drawn under the shape (its opaque parts only): the halves overlap on the line. Done once at load, before rasterizing
  // (opt-out: rt.noMirrorSeams = true in game.js). work/_seam/mirror-scan.mjs lists the shapes.
  const MIRROR_SEAM = 0.75;
  function fixMirrorSeams() {
    if (rt.noMirrorSeams) return;
    const near = (a, b, e = 0.01) => Math.abs(a - b) < e;
    const done = new Set(), seen = new Set();
    // the shapes of character id ending on the line (x or y 0 of its own space); m: shape -> character
    const visit = (id, axis, m, depth) => {
      const sh = LIB.shapes[id];
      if (sh) {
        if (!sh.b || m[1] || m[2] || done.has(id + axis)) return;
        const s = axis === 'x' ? m[0] : m[3], t = axis === 'x' ? m[4] : m[5];
        const lo = s * (axis === 'x' ? sh.b[0] : sh.b[1]) + t, hi = s * (axis === 'x' ? sh.b[2] : sh.b[3]) + t;
        const mn = Math.min(lo, hi), mx = Math.max(lo, hi);
        const toward = Math.abs(mx) < 0.05 ? 1 : Math.abs(mn) < 0.05 ? -1 : 0;  // across the line, in character space
        if (!toward || !s) return;
        const m2 = /^(<svg[^>]*>)([\s\S]*)<\/svg>\s*$/.exec(sh.svg), vb = /viewBox="([^"]*)"/.exec(sh.svg);
        if (!m2 || !vb) return;
        const [vx, vy, vw, vh] = vb[1].split(/[\s,]+/).map(Number);
        const line = -t / s, d = Math.sign(s) * toward * MIRROR_SEAM / Math.abs(s);  // line and shift in shape space
        const b0 = Math.min(line, line + d), bw = Math.abs(d);
        const rect = axis === 'x' ? `x="${b0}" y="${vy}" width="${bw}" height="${vh}"` : `x="${vx}" y="${b0}" width="${vw}" height="${bw}"`;
        const shift = axis === 'x' ? `${d} 0` : `0 ${d}`;
        // (the copy keeps only its (nearly) opaque parts, alpha >= 0.9: where the art is translucent -
        // constellations' fading glows - an overlap made the line denser instead (two layers of 50%
        // alpha are 75%). Measured against the pair drawn at 8x: opaque art 21 -> 6 levels of error on
        // the line, translucent art unchanged; work/_seam/alpha-test.mjs)
        sh.svg = `${m2[1]}<defs><clipPath id="mirrorseam"><rect ${rect}/></clipPath>` +
          `<filter id="mirrorseamsolid" x="-50%" y="-50%" width="200%" height="200%"><feComponentTransfer><feFuncA type="linear" slope="10" intercept="-9"/></feComponentTransfer></filter></defs>` +
          `<g clip-path="url(#mirrorseam)"><g filter="url(#mirrorseamsolid)" transform="translate(${shift})">${m2[2]}</g></g>${m2[2]}</svg>`;
        done.add(id + axis);
        return;
      }
      const sp = LIB.sprites[id];
      if (!sp || depth > 3) return;
      for (const fr of sp.frames) for (const e of fr) {
        if (e.c == null || !e.m || e.m[1] || e.m[2]) continue;
        visit(e.c, axis, [m[0] * e.m[0], 0, 0, m[3] * e.m[3], m[0] * e.m[4] + m[4], m[3] * e.m[5] + m[5]], depth + 1);
      }
    };
    for (const tl of [...Object.values(LIB.sprites || {}), LIB.main]) {
      if (!tl) continue;
      for (const fr of tl.frames || []) {
        for (let i = 0; i < fr.length; i++) for (let j = i + 1; j < fr.length; j++) {
          const p = fr[i], q = fr[j];
          if (p.c == null || p.c !== q.c || !p.m || !q.m) continue;
          const [a1, b1, c1, d1, x1, y1] = p.m, [a2, b2, c2, d2, x2, y2] = q.m;
          if (b1 || c1 || b2 || c2 || !near(x1, x2) || !near(y1, y2)) continue;
          const axis = near(a1, -a2) && near(d1, d2) && Math.abs(a1) > 0.01 ? 'x' : near(d1, -d2) && near(a1, a2) && Math.abs(d1) > 0.01 ? 'y' : null;
          if (!axis || seen.has(p.c + axis)) continue;
          seen.add(p.c + axis);
          visit(p.c, axis, [1, 0, 0, 1, 0, 0], 0);
        }
      }
    }
  }

  // Opt-in rt.thinStrokes (set in game.js before rt.boot): strokes thinner than 1 px (the exporter
  // draws them 1 px wide in shape units and keeps the real width in data-w) are rasterized 1
  // raster pixel wide, i.e. about 1 screen pixel at the size the shape is shown, as Flash draws
  // them; otherwise a shape shown 9x enlarged got 9 px wide outlines.
  function shapeSvg(s, res) {
    if (!rt.thinStrokes || !s.svg.includes('data-w=')) return s.svg;
    return s.svg.replace(/stroke-width="[\d.]+" data-w="([\d.]+)"/g, (m, w) => `stroke-width="${Math.max(+w, 1 / res)}" data-w="${w}"`);
  }

  // Glyph raster resolution of a font: its largest text size times how much that text is scaled
  // up on screen (cats' counter is a 48 px field placed at 2.87x: rasterized at 48 px it was
  // stretched and blurry). scale = { textId: factor }; capped so a glyph raster stays <= 2048 px.
  function glyphResFor(fid, screenRes, scale) {
    const f = LIB.fonts[fid];
    let px = 12;
    for (const [tid, t] of Object.entries(LIB.texts)) if (String(t.font) === fid) px = Math.max(px, t.size * Math.max(1, scale[tid] || 1));
    return Math.min(px / f.em * screenRes, 2048 / (f.ascent + f.descent));
  }
  // largest scale each character is placed at through the timelines from the main one (clips
  // attached by code are not seen here; checkGlyphResolutions measures the real on-screen scale)
  function placedTextScale() {
    const out = {};
    const walk = (def, ks, depth) => {
      for (const fr of (def && def.frames) || []) for (const r of fr || []) {
        if (!r || r.c === undefined) continue;
        const k = r.m ? Math.max(Math.hypot(r.m[0], r.m[1]), Math.hypot(r.m[2], r.m[3])) : 1;
        const kc = Math.min(16, ks * k);
        if (kc <= (out[r.c] || 0) * 1.01) continue;
        out[r.c] = kc;
        if (depth < 20 && LIB.sprites[r.c]) walk(LIB.sprites[r.c], kc, depth + 1);
      }
    };
    walk(LIB.main, 1, 0);
    return out;
  }

  // Frames (author request 2026-11-18): the big border shapes the original games put around the
  // stage to hide what lies outside it - about 2000x1900 with a hole over the stage. The engine clips
  // everything to the stage already, so they are not drawn and get no image (they were about a third
  // of all image memory, 14 megapixels each with rt.sharpStill). Recognised by shape: at least 1.4x
  // the stage both ways, and a stage-sized area at its middle is empty (a 3x3 grid of points, none inside;
  // a filled background, however big, has its middle filled). rt.keepFrames = true (game.js) keeps them.
  function isFrame(id, s) {
    if (rt.keepFrames || !s.b || /[?&]keepframes\b/.test(location.search)) return false;   // (?keepframes: comparing)
    const [x0, y0, x1, y1] = s.b, w = x1 - x0, h = y1 - y0;
    if (w < LIB.stage.w * 1.4 || h < LIB.stage.h * 1.4) return false;
    if (!pathsOf(id).length) return false;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, sw = LIB.stage.w, sh = LIB.stage.h;
    for (const fx of [-0.4, 0, 0.4]) for (const fy of [-0.4, 0, 0.4]) if (pointInShape(id, cx + sw * fx, cy + sh * fy)) return false;
    return true;
  }

  // Big shapes cropped to the stage (author request 2026-11-18): frames whose opening shows inside the
  // stage as a border (around, bugs, cupid ...), and other shapes at least 1.4x the stage both ways,
  // get an image of only the part that can show - worked out from where the game's timelines place
  // them (all their placements, through clips up to 4 deep). A shape placed only by code, or one
  // whose visible part is most of it, keeps its whole image. If an instance is ever shown so that
  // more of it would be visible, the whole image is made then (checkShapeResolutions).
  const matMul = (M, m) => [M[0] * m[0] + M[2] * m[1], M[1] * m[0] + M[3] * m[1], M[0] * m[2] + M[2] * m[3], M[1] * m[2] + M[3] * m[3],
    M[0] * m[4] + M[2] * m[5] + M[4], M[1] * m[4] + M[3] * m[5] + M[5]];
  // the box in a shape's own coordinates that the stage rectangle (plus a margin) covers, placed by M
  function stageBoxIn(M, margin) {
    const [a, b, c, d, tx, ty] = M, det = a * d - b * c;
    if (Math.abs(det) < 1e-9) return null;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [X, Y] of [[-margin, -margin], [LIB.stage.w + margin, -margin], [-margin, LIB.stage.h + margin], [LIB.stage.w + margin, LIB.stage.h + margin]]) {
      const px = X - tx, py = Y - ty, x = (d * px - c * py) / det, y = (-b * px + a * py) / det;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    return [x0, y0, x1, y1];
  }
  // every placement of every big shape (at least 1.4x the stage both ways) by the timelines, through
  // clips up to 4 deep: shape id -> Map(matrix key -> stage matrix). One pass for all shapes, each
  // clip's placements worked out once and reused (review fix 2026-11-19: walking all the timelines
  // again for each big shape took bugs 4.5 s at start)
  let bigPlaced = null;
  function bigPlacements() {
    if (bigPlaced) return bigPlaced;
    const want = new Set(Object.entries(LIB.shapes).filter(([, s]) => s.b && s.w >= LIB.stage.w * 1.4 && s.h >= LIB.stage.h * 1.4).map(([id]) => id));
    const memo = new Map(), I = [1, 0, 0, 1, 0, 0];
    // a clip's placements of the wanted shapes, in the clip's own coordinates
    const local = (cid, def, depth) => {
      const mk = cid + '|' + depth;
      if (memo.has(mk)) return memo.get(mk);
      const out = new Map(), refs = new Set();
      memo.set(mk, out);
      const add = (id, M) => { let m = out.get(id); if (!m) out.set(id, m = new Map()); m.set(M.map(v => v.toFixed(3)).join(','), M); };
      for (const fr of (def && def.frames) || []) for (const r of fr || []) {
        if (!r || r.c === undefined) continue;
        const m = r.m || I, c = String(r.c), rk = c + '|' + m.join(',');
        if (refs.has(rk)) continue;
        refs.add(rk);
        if (want.has(c)) add(c, m);
        else if (depth < 4 && LIB.sprites[r.c]) for (const [id, ms] of local(c, LIB.sprites[r.c], depth + 1)) for (const M of ms.values()) add(id, matMul(m, M));
      }
      return out;
    };
    return (bigPlaced = want.size ? local('main', LIB.main, 0) : new Map());
  }
  function cropOf(id, s) {
    if (rt.keepFrames || /[?&]keepframes\b/.test(location.search) || !s.b) return null;
    if (s.w < LIB.stage.w * 1.4 || s.h < LIB.stage.h * 1.4) return null;
    const mats = bigPlacements().get(String(id));
    if (!mats || !mats.size) return null;
    // a frame whose opening is off the shape's centre (isFrame misses it): wherever it is placed, it
    // covers none of the stage (points every 4 px; a 1 px edge line between them doesn't count)
    let covered = false;
    for (const [a, b, c, d, tx, ty] of mats.values()) {
      const det = a * d - b * c;
      if (Math.abs(det) < 1e-9) { covered = true; break; }
      for (let Y = 2; Y < LIB.stage.h - 1 && !covered; Y += 4) for (let X = 2; X < LIB.stage.w - 1 && !covered; X += 4) {
        const px = X - tx, py = Y - ty;
        if (pointInShape(id, (d * px - c * py) / det, (-b * px + a * py) / det)) covered = true;
      }
      if (covered) break;
    }
    if (!covered) return 'frame';
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const M of mats.values()) {
      const bx = stageBoxIn(M, 4);
      if (!bx) return null;
      x0 = Math.min(x0, bx[0]); y0 = Math.min(y0, bx[1]); x1 = Math.max(x1, bx[2]); y1 = Math.max(y1, bx[3]);
    }
    x0 = Math.floor(Math.max(x0, s.x)); y0 = Math.floor(Math.max(y0, s.y));
    x1 = Math.ceil(Math.min(x1, s.x + s.w)); y1 = Math.ceil(Math.min(y1, s.y + s.h));
    if (x1 <= x0 || y1 <= y0 || (x1 - x0) * (y1 - y0) > 0.6 * s.w * s.h) return null;
    return [x0, y0, x1, y1];
  }
  // a shape's image at res: the whole shape, or the crop [x0, y0, x1, y1] of it
  function rasterShape(s, res, mipmaps, crop) {
    if (!crop) return svgToTexture(shapeSvg(s, res), s.w, s.h, res, mipmaps);
    const w = crop[2] - crop[0], h = crop[3] - crop[1];
    const svg = shapeSvg(s, res).replace(/viewBox="[^"]*"/, `viewBox="${crop[0]} ${crop[1]} ${w} ${h}"`);
    return svgToTexture(svg, w, h, res, mipmaps);
  }

  // (author rule 2026-11-18: bitmaps are kept as they are, never enlarged) a shape that is only a
  // bitmap (an <image>, perhaps clipped) is never rasterized above the bitmap's own pixel density -
  // more pixels than the bitmap has add memory, not detail. Pixels per shape unit, or Infinity.
  const nativeResCache = {};
  function nativeRes(id) {
    if (id in nativeResCache) return nativeResCache[id];
    const s = LIB.shapes[id];
    let r = Infinity;
    if (s && s.svg.includes('<image') && !s.svg.replace(/<clipPath[\s\S]*?<\/clipPath>/g, '').includes('<path')) {
      r = 0;
      for (const m of __matchAll(s.svg, /<image\b[^>]*>/g)) {
        const t = /transform="matrix\(([^)]*)\)"/.exec(m[0]);
        const [a, b] = t ? t[1].split(/[\s,]+/).map(Number) : [1, 0];
        const k = Math.hypot(a, b);
        if (k > 0) r = Math.max(r, 1 / k);
      }
      if (!r) r = Infinity;
    }
    return (nativeResCache[id] = r);
  }
  // shapes the engine draws another way (rt.hairlineShapes: 1 px lines, rt.vectorShapes: vector fills)
  // need no image - crab's 2000 px diagonal line was a 3348x3348 raster nobody saw. Not for a shape
  // used as a mask somewhere (a mask uses the image).
  let maskShapeIds = null;
  // (author request 2026-11-18) big plain shapes - solid colour fills only (no gradient, bitmap or
  // line), each outline a single closed path (no holes), at most 64 segments, 150,000+ shape pixels:
  // mostly stage-sized background rectangles. Drawn as vector fills (rt.vectorShapes): no image at
  // all, crisp edges at any zoom.
  function autoVector(id, s) {
    if (s.w * s.h < 150000 || /<image|Gradient|stroke=|url\(#|<g\b/.test(s.svg)) return false;
    if ((rt.hairlineShapes && rt.hairlineShapes.has(+id)) || (rt.bitmapShapes && rt.bitmapShapes.has(+id)) || rt.noAutoVector) return false;
    if (/[?&]novector\b/.test(location.search)) return false;   // (?novector: comparing)
    const ps = [...__matchAll(s.svg, /<path([^>]*)\/>/g)];
    if (!ps.length) return false;
    let seg = 0;
    for (const m of ps) {
      const d = (/\sd="([^"]*)"/.exec(m[1]) || [])[1] || '';
      if (!/fill="rgb\(/.test(m[1]) || (d.match(/M/g) || []).length !== 1) return false;
      seg += (d.match(/[LQ]/g) || []).length;
    }
    return seg <= 64;
  }
  // (author request 2026-11-25) screen-wide fades: a shape that is one plain solid rectangle - what the games'
  // fade clips (and stage backgrounds) are made of - is noted here: { color: [r, g, b] 0..1, alpha, b: [x0, y0,
  // x1, y1] } or null. While such a rectangle covers the whole game stage, it is drawn over the whole canvas and
  // the page around the canvas takes its colour (see screenFade in boot): the fades reach the screen's edges.
  const coverInfoCache = {};
  function coverInfo(id) {
    if (id in coverInfoCache) return coverInfoCache[id];
    let r = null;
    const s = LIB.shapes[id];
    if (s && s.b && !/<image|Gradient|stroke=|url\(#|<g\b/.test(s.svg)) {
      const ps = [...__matchAll(s.svg, /<path([^>]*)\/>/g)];
      const m = ps.length === 1 && /fill="rgb\((\d+),(\d+),(\d+)\)"/.exec(ps[0][1]);
      const d = ps.length === 1 && ((/\sd="([^"]*)"/.exec(ps[0][1]) || [])[1] || '');
      if (m && d && /^M[-\d.\s]+(L[-\d.\s]+){3,4}Z?$/.test(d.trim())) {
        const n = d.match(/-?\d*\.?\d+/g).map(Number), [x0, y0, x1, y1] = s.b;
        let rect = true;
        for (let i = 0; i < n.length; i += 2) {
          const onX = Math.abs(n[i] - x0) < 0.2 || Math.abs(n[i] - x1) < 0.2, onY = Math.abs(n[i + 1] - y0) < 0.2 || Math.abs(n[i + 1] - y1) < 0.2;
          if (!onX || !onY) rect = false;
        }
        const op = /fill-opacity="([\d.]+)"/.exec(ps[0][1]);
        if (rect && x1 > x0 && y1 > y0) r = { color: [m[1] / 255, m[2] / 255, m[3] / 255], alpha: op ? +op[1] : 1, b: s.b };
      }
    }
    return (coverInfoCache[id] = r);
  }
  const coverShapes = new Set();   // the ShapeObjs showing such a rectangle (pruned in screenFade)
  function isMaskShape(id) {
    if (!maskShapeIds) {
      maskShapeIds = new Set();
      for (const def of [LIB.main, ...Object.values(LIB.sprites)]) for (const fr of (def && def.frames) || []) for (const r of fr || []) if (r && r.clip) maskShapeIds.add(+r.c);
    }
    return maskShapeIds.has(+id);
  }
  function drawnOtherwise(id) {
    if (!(rt.hairlineShapes && rt.hairlineShapes.has(+id)) && !(rt.vectorShapes && rt.vectorShapes.has(+id))) return false;
    return !isMaskShape(id);
  }

  // (author request 2026-11-18) the largest scale each shape is placed at, from the main timeline
  // and every exported clip (code attaches those at their own size) down through the clips they
  // place: a shape only ever placed small gets its image at that size at load. Metal's level art
  // (20 frames of 290x290) is placed at 1.5-3.3% - its full-size images were 22 megapixels for
  // pictures 10 px wide. A shape shown bigger later is still re-made at its size (checkShapeResolutions).
  function placedShapeScales() {
    const out = {}, seen = new Set();
    const walk = (def, M, depth) => {
      for (const fr of (def && def.frames) || []) for (const r of fr || []) {
        if (!r || r.c === undefined) continue;
        const Mr = matMul(M, r.m || [1, 0, 0, 1, 0, 0]);
        const sc = Math.max(Math.hypot(Mr[0], Mr[1]), Math.hypot(Mr[2], Mr[3]));
        if (LIB.shapes[r.c] !== undefined || LIB.morphs && LIB.morphs[r.c]) { if (sc > (out[r.c] || 0)) out[r.c] = sc; continue; }
        const key = r.c + '|' + sc.toFixed(3);
        if (depth < 12 && LIB.sprites[r.c] && !seen.has(key)) { seen.add(key); walk(LIB.sprites[r.c], Mr, depth + 1); }
        else if (LIB.buttons && LIB.buttons[r.c]) for (const k of ['up', 'over', 'down']) for (const br of LIB.buttons[r.c][k] || []) {
          const Mb = matMul(Mr, br.m || [1, 0, 0, 1, 0, 0]), sb = Math.max(Math.hypot(Mb[0], Mb[1]), Math.hypot(Mb[2], Mb[3]));
          if (LIB.shapes[br.c] !== undefined) { if (sb > (out[br.c] || 0)) out[br.c] = sb; }
          else if (LIB.sprites[br.c] && !seen.has(br.c + '|' + sb.toFixed(3))) { seen.add(br.c + '|' + sb.toFixed(3)); walk(LIB.sprites[br.c], Mb, depth + 1); }
        }
      }
    };
    walk(LIB.main, [1, 0, 0, 1, 0, 0], 0);
    for (const id of new Set(Object.values(LIB.exports || {}))) if (LIB.sprites[id]) walk(LIB.sprites[id], [1, 0, 0, 1, 0, 0], 0);
    return out;
  }

  // a shape id, or a morph frame "morphId@ratio" (its morph's id), in a Set of numeric ids
  const idIn = (set, id) => !!set && set.has(+String(id).split('@')[0]);
  // rt.closeUpRes: one factor for every shape, or { shapeId: factor } for some (wake's title background)
  const closeUpOf = id => typeof rt.closeUpRes === 'number' ? rt.closeUpRes : rt.closeUpRes && rt.closeUpRes[String(id).split('@')[0]];

  // Shape images made after start (author request 2026-11-19: constellations made 716 images, about
  // 2 s, before its title showed). buildTextures only lists them, with their sizes worked out; they
  // are made a few at a time in the background, those a clip has asked for (setShape) first, and
  // swapped into the clips waiting for them. The first picture is drawn once every shape on the
  // screen has its image (rt.start), so the title appears complete; the rest is usually done before
  // play starts. A shape not made yet shows nothing until it is.
  const LAZY_AT_ONCE = 12;
  const lazy = { jobs: new Map(), busy: 0, first: new Set(), waiters: new Map(), wanted: new Set(), shown: false };
  // (a shape whose pictures are still in the picture file being loaded: held until it is in - PICS)
  function lazyShape(id, make) { (picsWaiting(LIB.shapes[id]) ? PICS.held : lazy.jobs).set(String(id), make); }
  // the picture file is in: the held shapes' images are made (those on screen first), kept back until
  // all are made, then given to their clips at once, fading in together (PICS_FADE)
  const PICS_FADE = 500;   // ms
  // how long the first picture may wait for the picture file and its images (fast or saved: no empty
  // tiles, no fade; slower: drawn with them empty, fading in when they are in)
  const PICS_GRACE = 300;   // ms
  // rt.bitmapShapes: a shape's bitmap itself, drawn as a sprite (ShapeObj.useBitmap)
  function loadBitmapShape(id) {
    const s = LIB.shapes[id];
    const m = s && /<image href="([^"]+)" width="([\d.]+)" height="([\d.]+)" transform="matrix\(([^)]*)\)"/.exec(s.svg);
    // (review fix 2026-11-21: a picture still "@key" - its picture file failed to load - isn't asked
    // for as an address, which only gave a 404)
    if (!m || m[1].charAt(0) === '@') return Promise.resolve();
    return new Promise(resolve => {
      const img = new Image();
      img.onload = () => {
        const [a, b, c, d, e, f] = m[4].split(',').map(Number), sx = +m[2] / img.naturalWidth, sy = +m[3] / img.naturalHeight;
        bitmapTex[id] = { tex: new PIXI.Texture({ source: new PIXI.ImageSource(Object.assign({}, { resource: img }, rt.snapBitmaps ? { scaleMode: 'nearest' } : {})) }), m: [a * sx, b * sx, c * sy, d * sy, e, f] };
        resolve();
      };
      img.onerror = () => resolve();
      img.src = m[1];
    });
  }
  PICS.bitmaps = [];   // rt.bitmapShapes ids whose bitmap is in the picture file
  PICS.ready = () => {
    if (!PICS.held.size && !PICS.bitmaps.length) return;
    PICS.late = new Map();
    PICS.bmpLeft = PICS.bitmaps.length;
    for (const [id, make] of PICS.held) { PICS.late.set(id, null); lazy.jobs.set(id, make); if (lazy.waiters.has(id)) lazy.first.add(id); }
    PICS.held.clear();
    for (const id of PICS.bitmaps.splice(0)) loadBitmapShape(id).then(() => { PICS.bmpLeft--; lateDone(); });
    pumpLazy();
    lateDone();
  };
  // all the late images and bitmaps made: shown together
  const lateDone = () => { if (PICS.late && !PICS.bmpLeft && [...PICS.late.values()].every(Boolean)) showLatePictures(); };
  function showLatePictures() {
    const fade = [];
    for (const [id, tex] of PICS.late) {
      const t = textures[id];
      if (t) { t.tex = tex; delete t.pending; }
      const ws = lazy.waiters.get(id);
      lazy.waiters.delete(id);
      if (ws) for (const o of ws) if (!o.destroyed && String(o.shapeId) === id) {
        o.sprite.texture = tex;
        // (rt.bitmapShapes: the bitmap sprite, as setShape gives it when the bitmap is there)
        if (rt.bitmapShapes && rt.bitmapShapes.has(+id) && bitmapTex[id] && !o.bmp) o.useBitmap(id);
        const sp = o.bmp || o.sprite;
        sp.alpha = 0;
        fade.push([o, id, sp]);
      }
    }
    PICS.late = null;
    // (in before the first picture was drawn - a fast connection or saved copies, see PICS_GRACE: shown
    // as they are, no fade)
    // (also when the file was in before the first picture but its images took longer: PICS.arrivedAt)
    if (!rt._shownAt || (PICS.arrivedAt && PICS.arrivedAt <= rt._shownAt)) { for (const [, , sp] of fade) sp.alpha = 1; return; }
    const t0 = performance.now();
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / PICS_FADE);
      for (const [o, id, sp] of fade) if (!o.destroyed && !sp.destroyed && String(o.shapeId) === id) sp.alpha = k;
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  function pumpLazy() {
    while (lazy.busy < LAZY_AT_ONCE && lazy.jobs.size) {
      let id = null;
      for (const w of lazy.first) { lazy.first.delete(w); if (lazy.jobs.has(w)) { id = w; break; } }
      if (id === null) id = lazy.jobs.keys().next().value;
      const make = lazy.jobs.get(id);
      lazy.jobs.delete(id);
      lazy.busy++;
      make().then(tex => {
        lazy.busy--;
        if (PICS.late && PICS.late.has(id)) {   // (a held shape: kept back until all are made)
          PICS.late.set(id, tex);
          lateDone();
          pumpLazy();
          return;
        }
        const t = textures[id];
        if (t) { t.tex = tex; delete t.pending; }
        const ws = lazy.waiters.get(id);
        lazy.waiters.delete(id);
        lazy.wanted.delete(id);
        if (ws) for (const o of ws) if (!o.destroyed && String(o.shapeId) === id) o.sprite.texture = tex;
        pumpLazy();
      });
    }
  }
  // a clip shows a shape whose image isn't made yet: made next, and given to the clip when done
  function wantLazy(id, o) {
    id = String(id);
    let ws = lazy.waiters.get(id);
    if (!ws) lazy.waiters.set(id, ws = new Set());
    ws.add(o);
    // (a shape held for the picture file - or made after it, PICS.late - doesn't hold the picture:
    // the page shows with it empty)
    if (PICS.held.has(id) || (PICS.late && PICS.late.has(id))) return;
    lazy.wanted.add(id);
    lazy.first.add(id);
  }

  async function buildTextures(baseRes, screenRes, onProgress) {
    const jobs = [];
    rt._frames = [];   // (debugging: the shapes taken as frames)
    rt._crops = {};    // (debugging: shapes cropped to the stage)
    const placed = rt.noPlacedScale || /[?&]noplaced\b/.test(location.search) ? {} : placedShapeScales();   // (?noplaced: comparing)
    for (const [id, s] of Object.entries(LIB.shapes)) {
      // (placed only small: the image at that size - at least a quarter; shapes not found keep 1)
      const pk = placed[id] !== undefined ? Math.max(0.25 / Math.max(1, baseRes), Math.min(1, placed[id] * 1.1)) : 1;
      // (no image: never drawn - see isFrame. The entry keeps the shape's bounds for hit tests and sizes;
      // checkShapeResolutions makes the image after all if an instance ever covers part of the stage)
      // (review fix 2026-11-19: drawn as a vector - no image - instead of skipped: a frame's inner edge
      // also covered the soft edge of the art at the stage's border; without it bugs showed a thin line
      // round the game in play)
      if (isFrame(id, s) && !isMaskShape(id)) { rt._frames.push(+id); ((rt.vectorShapes || (rt.vectorShapes = new Set()))).add(+id); textures[id] = { tex: PIXI.Texture.EMPTY, res: 1, x: s.x, y: s.y, b: s.b }; continue; }
      if (autoVector(id, s) && !isMaskShape(id)) ((rt.vectorShapes || (rt.vectorShapes = new Set()))).add(+id);
      if (drawnOtherwise(id)) { textures[id] = { tex: PIXI.Texture.EMPTY, res: 1, x: s.x, y: s.y, b: s.b }; continue; }
      const crop = cropOf(id, s);
      if (crop === 'frame' && !isMaskShape(id)) { rt._frames.push(+id); ((rt.vectorShapes || (rt.vectorShapes = new Set()))).add(+id); textures[id] = { tex: PIXI.Texture.EMPTY, res: 1, x: s.x, y: s.y, b: s.b }; continue; }   // (covers none of the stage where placed: drawn as a vector, see above)
      if (crop) {
        rt._crops[id] = crop;
        const w = crop[2] - crop[0], h = crop[3] - crop[1];
        const res = Math.max(0.25, Math.min(baseRes * pk, idIn(rt.normalResShapes, id) ? screenRes : Infinity, nativeRes(id), 4096 / Math.max(w, h)));
        textures[id] = { tex: PIXI.Texture.EMPTY, res, x: crop[0], y: crop[1], b: s.b, crop, pending: true };
        lazyShape(id, () => rasterShape(s, res, true, crop));
        continue;
      }
      // keep huge shapes within safe texture limits
      // (opt-in rt.enlargedShapes = { shapeId: scale }: shapes a game always shows hugely enlarged
      // get their big raster at load - otherwise they show blurry until the resolution check about a
      // second later swaps in a sharp one: wake's title background, a small blob shown 36.6x)
      const big = rt.enlargedShapes && rt.enlargedShapes[id];   // (scale shown at; with a rt.closeUpRes factor, that fraction of it)
      const want = big ? Math.max(baseRes, Math.min(rt.maxShapeRes || MAX_SHAPE_RES, screenRes * big * (closeUpOf(id) || 1) * 1.25)) : baseRes;
      const normal = idIn(rt.normalResShapes, id) ? screenRes : Infinity;   // (see rt.normalResShapes: the shown size, no headroom)
      const res = Math.max(0.25, Math.min(want * pk, normal, nativeRes(id), 4096 / Math.max(s.w, s.h)));
      textures[id] = { tex: PIXI.Texture.EMPTY, res, x: s.x, y: s.y, b: s.b, pending: true };
      lazyShape(id, () => svgToTexture(shapeSvg(s, res), s.w, s.h, res));
    }
    pumpLazy();
    const textScale = placedTextScale();
    for (const [fid, f] of Object.entries(LIB.fonts)) {
      // Rasterize glyphs at the size they appear on screen (largest text field using the font).
      // Shrinking big glyph images down at draw time gives jagged, aliased text.
      const res = glyphResFor(fid, screenRes, textScale);
      glyphTex[fid] = { res };
      for (const [ch, g] of Object.entries(f.glyphs)) {
        jobs.push(svgToTexture(glyphRaster(g).svg, glyphRaster(g).w, glyphRaster(g).h || f.ascent + f.descent, res).then(tex => { glyphTex[fid][ch] = tex; }));
      }
    }
    // opt-in rt.bitmapShapes: the bitmap of each listed shape (one image filling its rectangle)
    // (a shape whose picture is still in the picture file being loaded: loaded with it - PICS.ready)
    for (const id of rt.bitmapShapes || []) {
      if (LIB.shapes[id] && picsWaiting(LIB.shapes[id])) { PICS.bitmaps.push(id); continue; }
      jobs.push(loadBitmapShape(id));
    }
    let done = 0;
    jobs.forEach(p => p.then(() => onProgress && onProgress(++done / jobs.length)));
    await Promise.all(jobs);
  }

  // ---------------------------------------------------------------- helpers
  function applyMatrix(obj, m) {
    obj.setFromMatrix(new PIXI.Matrix(m[0], m[1], m[2], m[3], m[4], m[5]));
  }

  // ---------------------------------------------------------------- blend modes (Flash 8+)
  // Placement `bl` from the exporter: layer multiply screen lighten darken difference add subtract
  // invert alpha erase overlay hardlight. multiply/screen/add/erase are Pixi's own (native) modes;
  // lighten, darken, difference, subtract, overlay and hardlight are drawn by blend shaders below
  // (Pixi advanced blend modes, which read the renderer's back buffer: rt.start turns it on only
  // when the library uses one of them). layer/invert/alpha are drawn normally.
  const BLEND_NATIVE = { multiply: 'multiply', screen: 'screen', add: 'add', erase: 'erase' };
  // per-channel result from the backdrop b and the object's color f: [GLSL, WGSL if different]
  const BLEND_ADV = {
    lighten: ['max(b, f)'],
    darken: ['min(b, f)'],
    difference: ['abs(b - f)'],
    subtract: ['max(b - f, vec3(0.0))', 'max(b - f, vec3<f32>(0.0))'],
    // OVERLAY: multiply or screen by the backdrop; HARDLIGHT: by the object
    overlay: ['mix(2.0 * b * f, 1.0 - 2.0 * (1.0 - b) * (1.0 - f), step(0.5, b))', 'mix(2.0 * b * f, 1.0 - 2.0 * (1.0 - b) * (1.0 - f), step(vec3<f32>(0.5), b))'],
    hardlight: ['mix(2.0 * b * f, 1.0 - 2.0 * (1.0 - b) * (1.0 - f), step(0.5, f))', 'mix(2.0 * b * f, 1.0 - 2.0 * (1.0 - b) * (1.0 - f), step(vec3<f32>(0.5), f))'],
  };
  const pixiBlendName = m => 'flash-' + m;
  let blendsRegistered = false;
  function registerBlendModes() {
    if (blendsRegistered || !PIXI.BlendModeFilter) return;
    blendsRegistered = true;
    for (const [mode, [gl, gpu]] of Object.entries(BLEND_ADV)) {
      class FlashBlend extends PIXI.BlendModeFilter {
        constructor() {
          super({
            gl: {
              functions: 'vec3 flashBlend(vec3 b, vec3 f) { return ' + gl + '; }',
              main: 'finalColor = vec4(flashBlend(back.rgb, front.rgb) * front.a + back.rgb * (1.0 - front.a), blendedAlpha) * uBlend;',
            },
            gpu: {
              functions: 'fn flashBlend(b: vec3<f32>, f: vec3<f32>) -> vec3<f32> { return ' + (gpu || gl) + '; }',
              main: 'out = vec4<f32>(flashBlend(back.rgb, front.rgb) * front.a + back.rgb * (1.0 - front.a), blendedAlpha) * blendUniforms.uBlend;',
            },
          });
        }
      }
      FlashBlend.extension = { name: pixiBlendName(mode), type: PIXI.ExtensionType.BlendMode };
      PIXI.extensions.add(FlashBlend);
    }
  }
  // Pixi's 2D canvas renderer (no WebGL, e.g. LibreWolf) can't run the blend shaders above, so those
  // modes drew as normal (wings' ocean layer: overlay). The canvas has most of them as composite
  // operations: the renderer's blend table maps the 'flash-*' names to them where supported
  // ('subtract' has none and stays normal).
  const CANVAS_BLEND = { lighten: 'lighten', darken: 'darken', difference: 'difference', overlay: 'overlay', hardlight: 'hard-light' };
  const canvasBlends = {};
  function registerCanvasBlends(renderer) {
    const cc = renderer && renderer.canvasContext;
    if (!cc || !cc.blendModes) return;
    const ctx = document.createElement('canvas').getContext('2d');
    for (const [mode, op] of Object.entries(CANVAS_BLEND)) {
      ctx.globalCompositeOperation = 'source-over'; ctx.globalCompositeOperation = op;
      if (ctx.globalCompositeOperation !== op) continue;
      cc.blendModes[pixiBlendName(mode)] = op;
      canvasBlends[mode] = true;
    }
  }
  function libUsesAdvancedBlend() {
    const has = list => (list || []).some(e => e.bl && BLEND_ADV[e.bl]);
    if (LIB.main && LIB.main.frames.some(has)) return true;
    for (const sp of Object.values(LIB.sprites)) if (sp.frames.some(has)) return true;
    for (const b of Object.values(LIB.buttons)) if (['up', 'over', 'down'].some(k => has(b[k]))) return true;
    return false;
  }
  function applyBlend(obj, mode) {
    if ((obj._bl || '') === (mode || '')) return;
    obj._bl = mode || '';
    obj.blendMode = BLEND_NATIVE[mode] || (BLEND_ADV[mode] && (blendsRegistered || canvasBlends[mode]) ? pixiBlendName(mode) : 'normal');
  }

  // ---------------------------------------------------------------- display filters (Flash 8+)
  // Descriptors come from the exporter (placement `f`) or from game.js (mc.setFilters):
  //   { t: 'blur', x, y, q }                                  BlurFilter (box blur, q passes)
  //   { t: 'glow', c, a, x, y, s, q, inner, knockout }        GlowFilter (color, alpha, blur, strength)
  //   { t: 'shadow', ...glow fields, angle (deg), dist }      DropShadowFilter
  //   { t: 'matrix', m: [20 numbers, offsets 0..255] }        ColorMatrixFilter
  //   { t: 'bevel', hc, ha, sc, sa, x, y, s, q, angle, dist, type: 'inner'|'outer'|'full', knockout }  BevelFilter
  // Blur sizes are stage pixels, as in Flash (not scaled by the object's own transform).
  const FILTER_VERT = `in vec2 aPosition;
out vec2 vTextureCoord;
uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform vec4 uOutputTexture;
void main(void) {
  vec2 position = aPosition * uOutputFrame.zw + uOutputFrame.xy;
  position.x = position.x * (2.0 / uOutputTexture.x) - 1.0;
  position.y = position.y * (2.0 * uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;
  gl_Position = vec4(position, 0.0, 1.0);
  vTextureCoord = aPosition * (uOutputFrame.zw * uInputSize.zw);
}`;
  // one box-blur pass along uStep (texels per tap), uTaps taps
  const BLUR_FRAG = `in vec2 vTextureCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform highp vec4 uInputPixel;
uniform highp vec4 uInputClamp;
uniform vec2 uStep;
uniform float uTaps;
void main(void) {
  vec4 sum = vec4(0.0);
  for (int i = 0; i < 64; i++) {
    if (float(i) >= uTaps) break;
    vec2 uv = vTextureCoord + uStep * uInputPixel.zw * (float(i) - (uTaps - 1.0) * 0.5);
    sum += texture(uTexture, clamp(uv, uInputClamp.xy, uInputClamp.zw));
  }
  finalColor = sum / uTaps;
}`;
  // glow / drop shadow: box-blurred alpha (uTaps.x * uTaps.y taps), strength, color, offset
  const GLOW_FRAG = `in vec2 vTextureCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform highp vec4 uInputPixel;
uniform highp vec4 uInputClamp;
uniform vec2 uStep;
uniform vec2 uTaps;
uniform vec2 uOffset;
uniform vec4 uColor;
uniform float uStrength;
uniform vec2 uMode;
void main(void) {
  vec4 src = texture(uTexture, vTextureCoord);
  float sum = 0.0;
  for (int j = 0; j < 24; j++) {
    if (float(j) >= uTaps.y) break;
    for (int i = 0; i < 24; i++) {
      if (float(i) >= uTaps.x) break;
      vec2 o = (vec2(float(i), float(j)) - (uTaps - 1.0) * 0.5) * uStep - uOffset;
      sum += texture(uTexture, clamp(vTextureCoord + o * uInputPixel.zw, uInputClamp.xy, uInputClamp.zw)).a;
    }
  }
  float avg = sum / (uTaps.x * uTaps.y);
  if (uMode.x > 0.5) {
    float k = clamp((1.0 - avg) * uStrength, 0.0, 1.0) * uColor.a * src.a;
    vec4 g = vec4(uColor.rgb * k, k);
    finalColor = uMode.y > 0.5 ? g : vec4(src.rgb * (1.0 - k) + uColor.rgb * k, src.a);
  } else {
    float k = clamp(avg * uStrength, 0.0, 1.0) * uColor.a;
    vec4 g = vec4(uColor.rgb * k, k);
    finalColor = uMode.y > 0.5 ? g * (1.0 - src.a) : src + g * (1.0 - src.a);
  }
}`;
  // bevel: box-blurred alpha sampled `dist` toward and away from the light (uOffset = the angle's
  // direction); a higher alpha down-light than up-light = a lit edge (highlight), the reverse = shadow
  const BEVEL_FRAG = `in vec2 vTextureCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform highp vec4 uInputPixel;
uniform highp vec4 uInputClamp;
uniform vec2 uStep;
uniform vec2 uTaps;
uniform vec2 uOffset;
uniform vec4 uHighlight;
uniform vec4 uShadow;
uniform float uStrength;
uniform vec3 uMode;
void main(void) {
  vec4 src = texture(uTexture, vTextureCoord);
  float s1 = 0.0, s2 = 0.0;
  for (int j = 0; j < 24; j++) {
    if (float(j) >= uTaps.y) break;
    for (int i = 0; i < 24; i++) {
      if (float(i) >= uTaps.x) break;
      vec2 o = (vec2(float(i), float(j)) - (uTaps - 1.0) * 0.5) * uStep;
      s1 += texture(uTexture, clamp(vTextureCoord + (o - uOffset) * uInputPixel.zw, uInputClamp.xy, uInputClamp.zw)).a;
      s2 += texture(uTexture, clamp(vTextureCoord + (o + uOffset) * uInputPixel.zw, uInputClamp.xy, uInputClamp.zw)).a;
    }
  }
  float d = (s2 - s1) / (uTaps.x * uTaps.y) * uStrength;
  vec4 c = d > 0.0 ? uHighlight : uShadow;
  float k = clamp(abs(d), 0.0, 1.0) * c.a;
  // uMode: x = inner, y = outer, z = knockout
  float kin = k * src.a * uMode.x, kout = k * (1.0 - src.a) * uMode.y;
  vec4 inner = vec4(c.rgb * kin, kin), outer = vec4(c.rgb * kout, kout);
  if (uMode.z > 0.5) finalColor = inner * (1.0 - kout) + outer;
  else finalColor = vec4(src.rgb * (1.0 - kin) + inner.rgb, src.a) + outer * (1.0 - src.a);
}`;
  let blurProgram = null, glowProgram = null, bevelProgram = null;
  // a filter whose sizes are given in stage pixels; texel sizes are set when it is applied
  class FlashFilter extends PIXI.Filter {
    apply(fm, input, output, clear) {
      const res = (input && input.source && input.source._resolution) || (input && input.source && input.source.resolution) || 1;
      this.setTexels(res);
      fm.applyFilter(this, input, output, clear);
    }
  }
  function makeFlashFilter(d) {
    const u8 = v => v / 255;
    if (d.t === 'matrix') {
      const f = new PIXI.ColorMatrixFilter({ resolution: 'inherit' });
      const m = d.m.slice();
      for (const i of [4, 9, 14, 19]) m[i] = m[i] / 255;
      f.matrix = m;
      return [f];
    }
    if (d.t === 'blur') {
      (blurProgram || (blurProgram = PIXI.GlProgram.from({ vertex: FILTER_VERT, fragment: BLUR_FRAG, name: 'flash-blur' })));
      const out = [];
      for (let p = 0; p < Math.max(1, d.q || 1); p++) {
        for (const [dx, dy, w] of [[1, 0, d.x], [0, 1, d.y]]) {
          if (!(w > 1)) continue;
          const f = new FlashFilter({ glProgram: blurProgram, resolution: 'inherit', padding: Math.ceil(w / 2 * (d.q || 1)) + 2,
            resources: { fx: { uStep: { value: new Float32Array(2), type: 'vec2<f32>' }, uTaps: { value: 1, type: 'f32' } } } });
          f.setTexels = res => {
            const texels = w * res, taps = Math.max(1, Math.min(64, Math.ceil(texels)));
            const u = f.resources.fx.uniforms;
            u.uTaps = taps; u.uStep[0] = dx * texels / taps; u.uStep[1] = dy * texels / taps;
          };
          out.push(f);
        }
      }
      return out;
    }
    if (d.t === 'glow' || d.t === 'shadow') {
      (glowProgram || (glowProgram = PIXI.GlProgram.from({ vertex: FILTER_VERT, fragment: GLOW_FRAG, name: 'flash-glow' })));
      const rad = (d.angle || 0) * Math.PI / 180, dist = d.t === 'shadow' ? ((d.dist != null ? d.dist : (4))) : 0;
      const ox = Math.cos(rad) * dist, oy = Math.sin(rad) * dist;
      // passes widen a box blur: approximate q passes of width w by one box of width w * sqrt(q)
      const q = Math.sqrt(Math.max(1, d.q || 1)), bx = ((d.x != null ? d.x : (6))) * q, by = ((d.y != null ? d.y : (6))) * q;
      const c = d.c || 0;
      const f = new FlashFilter({ glProgram: glowProgram, resolution: 'inherit', padding: Math.ceil(Math.max(bx, by) / 2 + Math.abs(dist)) + 2,
        resources: { fx: {
          uStep: { value: new Float32Array(2), type: 'vec2<f32>' }, uTaps: { value: new Float32Array(2), type: 'vec2<f32>' },
          uOffset: { value: new Float32Array(2), type: 'vec2<f32>' },
          uColor: { value: new Float32Array([u8((c >> 16) & 255), u8((c >> 8) & 255), u8(c & 255), (d.a != null ? d.a : (1))]), type: 'vec4<f32>' },
          uStrength: { value: (d.s != null ? d.s : (2)), type: 'f32' }, uMode: { value: new Float32Array([d.inner ? 1 : 0, d.knockout ? 1 : 0]), type: 'vec2<f32>' },
        } } });
      f.setTexels = res => {
        const u = f.resources.fx.uniforms;
        const tx = Math.max(1, bx * res), ty = Math.max(1, by * res);
        const nx = Math.max(1, Math.min(24, Math.ceil(tx))), ny = Math.max(1, Math.min(24, Math.ceil(ty)));
        u.uTaps[0] = nx; u.uTaps[1] = ny; u.uStep[0] = tx / nx; u.uStep[1] = ty / ny;
        u.uOffset[0] = ox * res; u.uOffset[1] = oy * res;
      };
      return [f];
    }
    if (d.t === 'bevel') {
      (bevelProgram || (bevelProgram = PIXI.GlProgram.from({ vertex: FILTER_VERT, fragment: BEVEL_FRAG, name: 'flash-bevel' })));
      const rad = ((d.angle != null ? d.angle : (45))) * Math.PI / 180, dist = (d.dist != null ? d.dist : (4));
      const ox = Math.cos(rad) * dist, oy = Math.sin(rad) * dist;
      const q = Math.sqrt(Math.max(1, d.q || 1)), bx = ((d.x != null ? d.x : (4))) * q, by = ((d.y != null ? d.y : (4))) * q;
      const rgba = (c, a) => new Float32Array([u8((c >> 16) & 255), u8((c >> 8) & 255), u8(c & 255), a]);
      const type = d.type || 'inner';
      const f = new FlashFilter({ glProgram: bevelProgram, resolution: 'inherit', padding: Math.ceil(Math.max(bx, by) / 2 + Math.abs(dist)) + 2,
        resources: { fx: {
          uStep: { value: new Float32Array(2), type: 'vec2<f32>' }, uTaps: { value: new Float32Array(2), type: 'vec2<f32>' },
          uOffset: { value: new Float32Array(2), type: 'vec2<f32>' },
          uHighlight: { value: rgba((d.hc != null ? d.hc : (0xffffff)), (d.ha != null ? d.ha : (1))), type: 'vec4<f32>' },
          uShadow: { value: rgba((d.sc != null ? d.sc : (0)), (d.sa != null ? d.sa : (1))), type: 'vec4<f32>' },
          uStrength: { value: (d.s != null ? d.s : (1)), type: 'f32' },
          uMode: { value: new Float32Array([type !== 'outer' ? 1 : 0, type !== 'inner' ? 1 : 0, d.knockout ? 1 : 0]), type: 'vec3<f32>' },
        } } });
      f.setTexels = res => {
        const u = f.resources.fx.uniforms;
        const tx = Math.max(1, bx * res), ty = Math.max(1, by * res);
        const nx = Math.max(1, Math.min(24, Math.ceil(tx))), ny = Math.max(1, Math.min(24, Math.ceil(ty)));
        u.uTaps[0] = nx; u.uTaps[1] = ny; u.uStep[0] = tx / nx; u.uStep[1] = ty / ny;
        u.uOffset[0] = ox * res; u.uOffset[1] = oy * res;
      };
      return [f];
    }
    return [];
  }
  // obj.filters = display filters (obj._fx) followed by the color-transform filter
  function syncFilters(obj) {
    if (rt.canvasMode) { obj.filters = null; syncCanvasFx(obj); return; }
    const list = [...(obj._fx || []), ...(obj._ctFilter ? [obj._ctFilter] : [])];
    obj.filters = list.length ? list : null;
  }
  function applyFilters(obj, descs) {
    const key = descs && descs.length ? JSON.stringify(descs) : '';
    if ((obj._fxKey || '') === key) return;
    obj._fxKey = key;
    obj._fxDescs = key ? descs : null;
    obj._fx = key && !rt.canvasMode ? [].concat.apply([], descs.map(makeFlashFilter)) : null;
    syncFilters(obj);
  }

  // ct = [rMult, gMult, bMult, aMult, rAdd, gAdd, bAdd, aAdd] (mults 0..1, adds -255..255)
  // opt-in rt.ctOverlay = new Set([charIds]): clips whose content is one opaque picture filling a
  // rectangle get a color transform with non-negative adds as tint (the mults) + an additive solid
  // rectangle over the picture, instead of a ColorMatrixFilter: the filter's offscreen pass drew
  // small pictures soft next to Ruffle (sunshine's faded menu icons). Same result: x * m + add.
  function setCtOverlay(obj, ct) {
    if (!ct) { if (obj._ctOv) { obj._ctOv.destroy(); obj._ctOv = null; } return; }
    const [rm, gm, bm, , ra, ga, ba] = ct;
    if (!obj._ctOv) {
      const b = obj.getLocalBounds();
      const g = new PIXI.Graphics().rect(b.x - 1.5, b.y - 1.5, b.width + 3, b.height + 3).fill(0xffffff);  // (+1.5: the clip may show another frame's picture a fraction off, and covers anti-aliased edges)
      g.blendMode = 'add'; g.roundPixels = true; g.zIndex = 1e9; g._ctOverlay = true;
      obj.addChild(g); obj._ctOv = g;
    }
    const c = (a, m) => Math.round(Math.max(0, Math.min(255, m > 0 ? a / m : 0)));
    obj._ctOv.tint = (c(ra, rm) << 16) | (c(ga, gm) << 8) | c(ba, bm);  // (the clip's tint multiplies it back)
  }
  // ---- colour transforms and display filters under Pixi's 2D canvas renderer (LibreWolf's defaults)
  // That renderer skips all filters, so the ColorMatrixFilter used for colour-transform add terms
  // and the glow / shadow / blur / bevel filters did nothing: fades to white and silhouettes were
  // lost (hatchings' title chicks white instead of brown), glows and shadows missing. There, such a
  // clip is drawn each refresh into its own canvas texture (in the clip's local space, at screen
  // resolution, padded for the filters), then: colour multiply, the filters in order (canvas
  // `filter: blur()` plus composite operations), colour add terms, and a sprite of the result is
  // drawn in the clip's place. Composite operations only, no pixel readback (fingerprint protection
  // poisons getImageData). Inner clips first, so nested effects combine. Colour transforms and all
  // filters are SVG filters drawn through the canvas `filter` property (exact maths, see below).
  const canvasFx = new Set();
  function setCanvasCt(obj, ct) { obj._cctCt = ct || null; syncCanvasFx(obj); }
  function dropCanvasFx(obj) {
    canvasFx.delete(obj);
    if (obj._cct) { obj._cct.sprite.destroy(); if (obj._cct.tex) obj._cct.tex.destroy(true); obj._cct = null; }
  }
  // a clip (re)added to the display list in canvas mode: its own and its children's canvas effects
  // and masks come back
  function reattachCanvasState(root) {
    if (!rt.canvasMode) return;
    (function walk(o) {
      if (o.flCtProxy) return;
      if (!o._cct && (o._cctCt || (o._fxDescs && o._fxDescs.length))) syncCanvasFx(o);
      const m = o.mask;
      if (m && m.flCanvasMask && !canvasMasks.has(m) && !m.destroyed) { canvasMasks.add(m); rt.app.stage.addChild(m); m.flCanvasMask.key = null; }
      for (const c of o.children || []) walk(c);
    })(root);
  }
  function syncCanvasFx(obj) {
    const need = rt.canvasMode && !!(obj._cctCt || (obj._fxDescs && obj._fxDescs.length));
    if (!need) {
      dropCanvasFx(obj);
      return;
    }
    if (!obj._cct) { const sprite = new PIXI.Sprite(); sprite.flCtProxy = true; obj._cct = { sprite, tex: null }; canvasFx.add(obj); }
  }
  // scratch canvases, one set per size (resizing a canvas reallocates it: with one shared set,
  // every clip of another size paid that for each of its effects)
  const fxPools = new Map();
  function fxCanvas(i, w, h) {
    const key = w + 'x' + h;
    let pool = fxPools.get(key);
    if (!pool) {
      if (fxPools.size >= 6) fxPools.clear();   // (review fix: 16 sizes of up to 4096-px canvases was too much memory)
      fxPools.set(key, pool = []);
    } else if (fxPools.size > 1) { fxPools.delete(key); fxPools.set(key, pool); }  // (most recent last)
    let c = pool[i];
    if (!c) { c = pool[i] = document.createElement('canvas'); c.width = w; c.height = h; }
    // (CPU canvases: Firefox drew SVG-filtered pictures on GPU-backed canvases with red and blue
    // swapped - hatchings' brown hen came out blue; it uses those for larger canvases only)
    const x = c.getContext('2d', { willReadFrequently: true });
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.filter = 'none';
    x.clearRect(0, 0, w, h);
    return [c, x];
  }
  const rgbStr = c => `rgb(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255})`;
  // Flash box blur of width w (stage px), q passes ~ a gaussian of this sigma (device px)
  const fxSigma = (d, defx, k) => Math.sqrt(Math.max(1, d.q || 1)) * ((((d.x != null ? d.x : (defx))) + ((d.y != null ? d.y : (defx)))) / 2) * k / Math.sqrt(12);
  // glow / shadow / bevel / blur as SVG filters (canvas `filter: url(#id)`), one native pass each and
  // the same maths as the WebGL shaders: Flash box blurs as gaussians (sigma per axis), strength as an
  // alpha slope (clamped), the bevel from the exact difference of the blurred alpha sampled toward and
  // away from the light. (The earlier composite-operation version subtracted alphas with
  // destination-out, which spread a bevel over the whole of a semi-transparent shape: hatchings'
  // Start button came out grey.) One <filter> per descriptor, scale and canvas size.
  const fxAxisSigma = (w, q, k) => Math.max(0, Math.sqrt(Math.max(1, q || 1)) * w * k / Math.sqrt(12));
  const hex6 = c => '#' + (c & 0xffffff).toString(16).padStart(6, '0');
  const r4 = v => +(+v).toFixed(4);
  function fxFilterMarkup(d, k) {
    if (d.t === 'blur') {
      return `<feGaussianBlur in="SourceGraphic" stdDeviation="${r4(fxAxisSigma((d.x != null ? d.x : (4)), d.q, k))} ${r4(fxAxisSigma((d.y != null ? d.y : (4)), d.q, k))}"/>`;
    }
    if (d.t === 'glow' || d.t === 'shadow') {
      const rad = (d.angle || 0) * Math.PI / 180, dist = d.t === 'shadow' ? ((d.dist != null ? d.dist : (4))) : 0;
      const ox = r4(Math.cos(rad) * dist * k), oy = r4(Math.sin(rad) * dist * k);
      const sd = `${r4(fxAxisSigma((d.x != null ? d.x : (6)), d.q, k))} ${r4(fxAxisSigma((d.y != null ? d.y : (6)), d.q, k))}`;
      const base = d.inner
        ? `<feComponentTransfer in="SourceAlpha" result="inv"><feFuncA type="table" tableValues="1 0"/></feComponentTransfer><feGaussianBlur in="inv" stdDeviation="${sd}" result="b"/>`
        : `<feGaussianBlur in="SourceAlpha" stdDeviation="${sd}" result="b"/>`;
      const glow = `${base}<feOffset in="b" dx="${ox}" dy="${oy}" result="o"/>` +
        `<feComponentTransfer in="o" result="s"><feFuncA type="linear" slope="${r4((d.s != null ? d.s : (2)))}"/></feComponentTransfer>` +
        `<feFlood flood-color="${hex6(d.c || 0)}" flood-opacity="${r4((d.a != null ? d.a : (1)))}" result="f"/><feComposite in="f" in2="s" operator="in" result="g"/>`;
      if (d.inner) return glow + `<feComposite in="g" in2="SourceAlpha" operator="in" result="gi"/>` +
        (d.knockout ? '' : `<feComposite in="gi" in2="SourceGraphic" operator="atop"/>`);
      return glow + (d.knockout ? `<feComposite in="g" in2="SourceAlpha" operator="out"/>`
        : `<feMerge><feMergeNode in="g"/><feMergeNode in="SourceGraphic"/></feMerge>`);
    }
    if (d.t === 'bevel') {
      const rad = ((d.angle != null ? d.angle : (45))) * Math.PI / 180, dist = (d.dist != null ? d.dist : (4));
      const ox = r4(Math.cos(rad) * dist * k), oy = r4(Math.sin(rad) * dist * k), S = r4((d.s != null ? d.s : (1)));
      const sd = `${r4(fxAxisSigma((d.x != null ? d.x : (4)), d.q, k))} ${r4(fxAxisSigma((d.y != null ? d.y : (4)), d.q, k))}`;
      const type = d.type || 'inner';
      // s2 = blurred alpha at p + offset (image moved by -offset), s1 = at p - offset
      let m = `<feGaussianBlur in="SourceAlpha" stdDeviation="${sd}" result="b"/>` +
        `<feOffset in="b" dx="${-ox}" dy="${-oy}" result="s2"/><feOffset in="b" dx="${ox}" dy="${oy}" result="s1"/>` +
        `<feComposite in="s2" in2="s1" operator="arithmetic" k2="${S}" k3="${-S}" result="ha"/>` +
        `<feComposite in="s1" in2="s2" operator="arithmetic" k2="${S}" k3="${-S}" result="sa"/>` +
        `<feFlood flood-color="${hex6((d.hc != null ? d.hc : (0xffffff)))}" flood-opacity="${r4((d.ha != null ? d.ha : (1)))}"/><feComposite in2="ha" operator="in" result="h"/>` +
        `<feFlood flood-color="${hex6((d.sc != null ? d.sc : (0)))}" flood-opacity="${r4((d.sa != null ? d.sa : (1)))}"/><feComposite in2="sa" operator="in" result="sh"/>` +
        `<feMerge result="e"><feMergeNode in="h"/><feMergeNode in="sh"/></feMerge>`;
      const inner = type !== 'outer', outer = type !== 'inner';
      if (inner) m += `<feComposite in="e" in2="SourceAlpha" operator="in" result="ei"/>`;
      if (outer) m += `<feComposite in="e" in2="SourceAlpha" operator="out" result="eo"/>`;
      if (d.knockout) return m + `<feMerge>${outer ? '<feMergeNode in="eo"/>' : ''}${inner ? '<feMergeNode in="ei"/>' : ''}</feMerge>`;
      if (inner) m += `<feComposite in="ei" in2="SourceGraphic" operator="atop" result="t"/>`;
      return m + `<feMerge>${outer ? '<feMergeNode in="eo"/>' : ''}<feMergeNode in="${inner ? 't' : 'SourceGraphic'}"/></feMerge>`;
    }
    return '';
  }
  function fxSvgFilter(markup, w, h) {
    const key = markup + '|' + w + 'x' + h;
    let id = fxFilterIds.get(key);
    if (!id) {
      const NS = 'http://www.w3.org/2000/svg';
      ensureFxSvg();
      if (fxFilterIds.size >= 512) { fxFilterIds.clear(); while (fxSvg.firstChild) fxSvg.firstChild.remove(); }
      id = 'flash-fx-' + Math.random().toString(36).slice(2, 10);
      const f = document.createElementNS(NS, 'filter');
      f.setAttribute('id', id); f.setAttribute('color-interpolation-filters', 'sRGB');
      f.setAttribute('filterUnits', 'userSpaceOnUse');
      f.setAttribute('x', '0'); f.setAttribute('y', '0'); f.setAttribute('width', String(w)); f.setAttribute('height', String(h));
      f.innerHTML = markup;
      fxSvg.appendChild(f);
      fxFilterIds.set(key, id);
    }
    return `url(#${id})`;
  }
  // the canvas filter for one descriptor (markup cached on the descriptor per scale)
  function fxFilterFor(d, k, w, h) {
    if (d.t === 'matrix') {
      const m = d.m;
      return colorMatrixFilter([m[0], m[1], m[2], m[3], m[4] / 255, m[5], m[6], m[7], m[8], m[9] / 255, m[10], m[11], m[12], m[13], m[14] / 255, m[15], m[16], m[17], m[18], m[19] / 255]);
    }
    if (!d._mk || d._mk.k !== k) d._mk = { k, markup: fxFilterMarkup(d, k) };
    return d._mk.markup ? fxSvgFilter(d._mk.markup, w, h) : null;
  }
  // colour transforms / colour matrices on a canvas through an SVG feColorMatrix filter (canvas
  // `filter: url(#id)`): exact x * mult + add on unpremultiplied colours. (Composite operations
  // work on premultiplied colours: semi-transparent pixels - soft gradients - came out too dark,
  // casanova's bonus glows.) One <filter> per distinct matrix, kept in a hidden <svg>.
  let fxSvg = null;
  const fxFilterIds = new Map();
  function ensureFxSvg() {
    if (fxSvg) return;
    fxSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    fxSvg.setAttribute('width', '0'); fxSvg.setAttribute('height', '0'); fxSvg.setAttribute('aria-hidden', 'true');
    fxSvg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none';
    document.body.appendChild(fxSvg);
  }
  function colorMatrixFilter(v) {
    const key = v.map(x => +(+x).toFixed(5)).join(' ');
    let id = fxFilterIds.get(key);
    if (!id) {
      const NS = 'http://www.w3.org/2000/svg';
      ensureFxSvg();
      if (fxFilterIds.size >= 512) { fxFilterIds.clear(); while (fxSvg.firstChild) fxSvg.firstChild.remove(); }
      id = 'flash-cm-' + Math.random().toString(36).slice(2, 10);
      const f = document.createElementNS(NS, 'filter');
      f.setAttribute('id', id); f.setAttribute('color-interpolation-filters', 'sRGB');
      f.setAttribute('x', '0'); f.setAttribute('y', '0'); f.setAttribute('width', '1'); f.setAttribute('height', '1');
      const fe = document.createElementNS(NS, 'feColorMatrix');
      fe.setAttribute('type', 'matrix'); fe.setAttribute('values', key);
      f.appendChild(fe); fxSvg.appendChild(f);
      fxFilterIds.set(key, id);
    }
    return `url(#${id})`;
  }
  // a cheap signature of what a clip's subtree looks like (FNV-style hash of the numbers that change it)
  function subtreeSig(root) {
    let h = 2166136261;
    if (root._gfxVer) h = Math.imul(h ^ root._gfxVer, 16777619);
    const mix = v => { h = Math.imul(h ^ (Math.round(v * 1000) | 0), 16777619); };
    (function walk(o) {
      for (const c of o.children || []) {
        mix(c.visible ? 1 : 2);
        if (!c.visible) continue;
        mix(c.x); mix(c.y); mix(c.scale.x); mix(c.scale.y); mix(c.rotation); mix(c.skew.x); mix(c.skew.y);
        mix(c.alpha); mix(c.tint === undefined ? 0 : c.tint); mix(c.renderable ? 1 : 0);
        if (c.shapeId !== undefined) mix(+c.shapeId || String(c.shapeId).length);
        if (c.texture) mix(c.texture.uid || 0);
        if (c.text !== undefined) for (let i = 0; i < c.text.length; i++) mix(c.text.charCodeAt(i));
        if (c._gfxVer) mix(c._gfxVer);
        // an inner effect clip's sprite: its texture is redrawn in place, so use its redraw key
        if (c.flCtProxy && c.flKey) for (let i = 0; i < c.flKey.length; i++) mix(c.flKey.charCodeAt(i));
        walk(c);
      }
    })(root);
    return h >>> 0;
  }
  // the drawn content of a clip in its own space: the union of its visible pieces, skipping objects
  // not drawn (mask sources and inner effect clips: renderable false; an inner effect clip's proxy
  // sprite counts). Pixi's getLocalBounds clips a masked group by its mask, and canvas masks live on
  // app.stage in screen space: clouds' balloon (a masked group in the coloured title clip) was cut.
  function contentBounds(o) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    (function walk(n) {
      for (const c of n.children) {
        if (!c.visible || c.renderable === false) continue;
        if (c.children && c.children.length && !c.flCtProxy) { walk(c); continue; }
        const lb = c.getLocalBounds();
        if (!(lb.width > 0 && lb.height > 0)) continue;
        const m = matrixTo(c, o);
        for (const [px, py] of [[lb.x, lb.y], [lb.x + lb.width, lb.y], [lb.x, lb.y + lb.height], [lb.x + lb.width, lb.y + lb.height]]) {
          const x = m.a * px + m.c * py + m.tx, y = m.b * px + m.d * py + m.ty;
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
      }
    })(o);
    return x0 === Infinity ? null : { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
  }
  // before each render: returns a function that undoes the temporary hiding after it
  function renderCanvasFx(renderer) {
    const list = [];
    for (const o of canvasFx) {
      // (a clip off the display list keeps its colour / filters: its proxy is dropped and it is
      // re-registered by reattachCanvasState when added again)
      if (o.destroyed || o.removed || !onAppStage(o)) { dropCanvasFx(o); continue; }
      let d = 0; for (let n = o; n; n = n.parent) d++;
      list.push([o, d]);
    }
    list.sort((a, b) => b[1] - a[1]);  // innermost first
    const prev = list.map(([o]) => o.renderable);
    for (const [o] of list) o.renderable = false;
    const SM = rt.stage ? matrixTo(rt.stage, rt.app.stage) : new PIXI.Matrix();
    const k = renderer.resolution * Math.sqrt(Math.abs(SM.a * SM.d - SM.b * SM.c)) || 1;  // device px per stage px
    // (review fix 2026-11-22: an error part way - a canvas too big for memory - puts everything back before
    // passing it on: the clips were left hidden for good, the one being drawn with alpha 1 and no tint)
    let cur = null, curA = 1, curT = 0xffffff, curMasks = null;
    for (let i = 0; i < list.length; i++) {
    try {
      const o = list[i][0], c = o._cct, sp = c.sprite;
      // the sprite sits right after the clip (same zIndex): at the end of the parent's children it
      // covered later siblings where nothing sorts by zIndex (starry's Start button: the over
      // state's coloured shapes hid the text above them)
      sp.zIndex = o.zIndex;
      const op = o.parent;
      if (sp.parent !== op || op.getChildIndex(sp) !== op.getChildIndex(o) + 1) {
        if (sp.parent) sp.parent.removeChild(sp);
        op.addChildAt(sp, op.getChildIndex(o) + 1);
      }
      let vis = prev[i] !== false; for (let n = o; n && vis; n = n.parent) vis = n.visible;
      if (!vis) { sp.visible = false; continue; }
      const W = matrixTo(o, rt.app.stage);
      const s = Math.max(0.05, Math.min(8, renderer.resolution * Math.sqrt(Math.abs(W.a * W.d - W.b * W.c)) || 1));
      const descs = o._fxDescs || [];
      let pad = 0;
      for (const d of descs) {
        const dist = d.t === 'glow' || d.t === 'blur' ? 0 : ((d.dist != null ? d.dist : (4)));
        pad += Math.ceil(3 * fxSigma(d, d.t === 'glow' || d.t === 'shadow' ? 6 : 4, k) + Math.abs(dist) * k) + 2;
      }
      pad = Math.min(pad, 512);
      const a0 = o.alpha, t0 = o.tint;
      // redrawn only when something inside changed: the clip's colour / filters / scale, or any
      // descendant's transform, alpha, tint, visibility or shape (positions are interpolated between
      // game frames, so a moving child needs every refresh; a still clip none)
      const P = rt.fxProf, pn = P ? performance.now() : 0;
      if (P) { let wa = 1; for (let n = o; n; n = n.parent) wa *= n.alpha; if (wa <= 0.001) P.alpha0++; }
      // only the part on screen (plus the filters' reach) is drawn: a clip wider than the screen
      // (sunny's blurred fence, two 1000 px copies side by side) needed a texture over the 4096 px
      // cap at high zoom / pixel density, and its far part was cut off
      const full = contentBounds(o);
      if (!full) { sp.visible = false; c.key = null; continue; }
      const inv = W.clone().invert(), scr = rt.app.screen, padL = (pad + 2) / s;
      let lx0 = Infinity, ly0 = Infinity, lx1 = -Infinity, ly1 = -Infinity;
      for (const [px, py] of [[scr.x, scr.y], [scr.x + scr.width, scr.y], [scr.x, scr.y + scr.height], [scr.x + scr.width, scr.y + scr.height]]) {
        const lx = inv.a * px + inv.c * py + inv.tx, ly = inv.b * px + inv.d * py + inv.ty;
        lx0 = Math.min(lx0, lx); ly0 = Math.min(ly0, ly); lx1 = Math.max(lx1, lx); ly1 = Math.max(ly1, ly);
      }
      const nx0 = Math.max(full.x, lx0 - padL), ny0 = Math.max(full.y, ly0 - padL);
      const nx1 = Math.min(full.x + full.width, lx1 + padL), ny1 = Math.min(full.y + full.height, ly1 + padL);
      if (!(nx1 > nx0 && ny1 > ny0)) { sp.visible = false; c.key = null; continue; }  // off screen
      // (author report 2026-11-24: sunny stuttered in canvas mode - its blurred fence, scrolling, was cut
      // to a new on-screen part, so redrawn and re-blurred, on every refresh) The whole clip is drawn when
      // it fits in one texture; otherwise a part with spare room around the screen, kept while it still
      // covers the screen. Either way a clip that only moves keeps its picture. (Only while what is inside
      // stays still: a clip redrawn every refresh anyway - cow's bands of moving cows - draws just the
      // on-screen part, as before.)
      // (review fix 2026-11-24: "still" = nothing changed for 3 refreshes in a row, the clip's own colour and
      // filters included - a clip changing once per game frame flipped between the two ways, two redraws per
      // change, one of them big; and a big clip fading was redrawn whole every refresh)
      const sig = subtreeSig(o), look = (o._cctCt || []).join() + '|' + t0 + '|' + o._fxKey + '|' + pad;
      c.stillN = c.sig === sig && c.look === look ? (c.stillN || 0) + 1 : 0;
      c.sig = sig; c.look = look;
      const still = c.stillN >= 3;
      const room = (4096 - 2 * pad - 40) / s;   // (clip units one texture holds)
      let bx0, by0, bx1, by1;
      if (!still) { bx0 = nx0; by0 = ny0; bx1 = nx1; by1 = ny1; c.crop = null; }
      else if (full.width <= room && full.height <= room) { bx0 = full.x; by0 = full.y; bx1 = full.x + full.width; by1 = full.y + full.height; c.crop = null; }
      else {
        let q = c.crop;
        if (!(q && q.s === s && q.pad === pad && q.x0 <= nx0 && q.y0 <= ny0 && q.x1 >= nx1 && q.y1 >= ny1)) {
          const ex = Math.max(0, (room - (nx1 - nx0)) / 2), ey = Math.max(0, (room - (ny1 - ny0)) / 2);
          q = c.crop = { s, pad, x0: Math.max(full.x, nx0 - ex), y0: Math.max(full.y, ny0 - ey), x1: Math.min(full.x + full.width, nx1 + ex), y1: Math.min(full.y + full.height, ny1 + ey) };
        }
        bx0 = q.x0; by0 = q.y0; bx1 = q.x1; by1 = q.y1;
      }
      const cropped = bx0 > full.x || by0 > full.y || bx1 < full.x + full.width || by1 < full.y + full.height;
      const b = { x: bx0, y: by0, width: bx1 - bx0, height: by1 - by0 };
      const ctKey = (o._cctCt || []).join() + '|' + t0 + '|' + o._fxKey + '|' + sig +
        (cropped ? `|${Math.round(bx0 * s)},${Math.round(by0 * s)},${Math.round(bx1 * s)},${Math.round(by1 * s)}` : '');
      if (P) P.sig += performance.now() - pn;
      if (c.tex && c.s === s && c.key === ctKey) {
        sp.setFromMatrix(localMatrix(o).append(new PIXI.Matrix(1 / s, 0, 0, 1 / s, c.x0 / s, c.y0 / s)));
        sp.alpha = a0; sp.blendMode = o.blendMode; sp.visible = true;
        if (P) P.skipped++;
        continue;
      }
      c.s = s; c.key = ctKey; sp.flKey = ctKey + '|' + s; c.redraws = (c.redraws || 0) + 1;
      o.renderable = true; o.alpha = 1; o.tint = 0xffffff;
      cur = o; curA = a0; curT = t0;
      const x0 = Math.floor(b.x * s) - 1 - pad, y0 = Math.floor(b.y * s) - 1 - pad;
      c.x0 = x0; c.y0 = y0;
      // (sizes rounded up to 32 px: a moving child changes the bounds every refresh, and each new size
      // meant a new texture, scratch canvases and SVG filters)
      const r32 = v => Math.ceil(v / 32) * 32;
      const tw = Math.min(4096, r32(Math.ceil((b.x + b.width) * s) + 1 + pad - x0)), th = Math.min(4096, r32(Math.ceil((b.y + b.height) * s) + 1 + pad - y0));
      if (!(tw > 0 && th > 0) || !isFinite(tw + th) || !(b.width > 0 && b.height > 0)) { o.alpha = a0; o.tint = t0; o.renderable = false; sp.visible = false; c.key = null; continue; }
      if (!c.tex || c.tex.width !== tw || c.tex.height !== th) {
        if (c.tex) c.tex.destroy(true);
        c.tex = PIXI.RenderTexture.create({ width: tw, height: th, resolution: 1 });
      }
      // canvas masks inside the clip are placed for the screen: re-place them relative to the clip
      // for this texture (the canvas mask clip path uses the mask Graphics' groupTransform, under
      // the render's transform like the clip's own content)
      const T = new PIXI.Matrix(s, 0, 0, s, -x0, -y0), savedMasks = [];
      for (const g of canvasMasks) {
        const src = g.flCanvasMask.src;
        let n = src; while (n && n !== o) n = n.parent;
        if (!n || src.destroyed) continue;
        savedMasks.push([g, g.groupTransform.clone()]); curMasks = savedMasks;
        g.groupTransform.copyFrom(matrixTo(src, o));  // (the render's transform T is applied on top)
      }
      let pt = P ? performance.now() : 0;
      renderer.render({ container: o, target: c.tex, clear: true, transform: T });
      if (P) { P.render += performance.now() - pt; P.redrawn++; P.px += tw * th; pt = performance.now(); }
      for (const [g, m] of savedMasks) g.groupTransform.copyFrom(m);
      curMasks = null;
      o.alpha = a0; o.tint = t0; o.renderable = false;
      cur = null;
      const cv = c.tex.source.resource;
      const ct = o._cctCt;
      const tr = ((t0 >> 16) & 255) / 255, tg = ((t0 >> 8) & 255) / 255, tb = (t0 & 255) / 255;
      // one filtered copy: the clip's tint (multiply-only colour) under the filters, a colour transform
      // with add terms over them (the WebGL order), chained as one canvas filter list
      // fast path - a fade toward a colour (same multiplier m < 1 on r, g, b, alpha untouched, adds
      // 0..255(1-m)): x*m + add = mix(x, add/(1-m), 1-m), exact on premultiplied pixels as one
      // source-atop fill of that colour at alpha 1-m on the clip's canvas. No SVG filter and no copy
      // through a CPU canvas: cow's five hazy distance bands (moving cows, redrawn every refresh)
      // went through both, slow in Firefox.
      const fade = ct && !descs.length && t0 === 0xffffff && ct[0] === ct[1] && ct[1] === ct[2] && ct[0] >= 0 && ct[0] < 0.999 && !ct[7] &&
        [ct[4], ct[5], ct[6]].every(v => v >= 0 && v <= 255 * (1 - ct[0]) + 0.5);
      if (fade) {
        const f = 1 - ct[0], cl = v => Math.max(0, Math.min(255, Math.round(v / f)));
        const cx = cv.getContext('2d');
        cx.save(); cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalAlpha = f; cx.globalCompositeOperation = 'source-atop';
        cx.fillStyle = `rgb(${cl(ct[4])},${cl(ct[5])},${cl(ct[6])})`;
        cx.fillRect(0, 0, tw, th);
        cx.restore();
      }
      const chain = [];
      if (tr !== 1 || tg !== 1 || tb !== 1) chain.push(colorMatrixFilter([tr, 0, 0, 0, 0, 0, tg, 0, 0, 0, 0, 0, tb, 0, 0, 0, 0, 0, 1, 0]));
      for (const d of descs) { const f = fxFilterFor(d, k, tw, th); if (f) chain.push(f); }
      if (ct && !fade) chain.push(colorMatrixFilter([ct[0], 0, 0, 0, ct[4] / 255, 0, ct[1], 0, 0, ct[5] / 255, 0, 0, ct[2], 0, ct[6] / 255, 0, 0, 0, 1, (ct[7] || 0) / 255]));
      if (chain.length) {
        // the filters run on a CPU scratch canvas (see fxCanvas), then the result is copied back
        const [sc, sx] = fxCanvas(0, tw, th);
        sx.filter = chain.join(' ');
        sx.drawImage(cv, 0, 0);
        sx.filter = 'none';
        const cx = cv.getContext('2d');
        cx.save(); cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalAlpha = 1; cx.globalCompositeOperation = 'copy';
        cx.drawImage(sc, 0, 0);
        cx.restore();
      }
      if (P) { P.fx.chain = (P.fx.chain || 0) + performance.now() - pt; }
      if (c.tex.source.update) c.tex.source.update();
      sp.texture = c.tex;
      sp.setFromMatrix(localMatrix(o).append(new PIXI.Matrix(1 / s, 0, 0, 1 / s, x0 / s, y0 / s)));
      sp.alpha = a0;
      sp.blendMode = o.blendMode;
      sp.visible = true;
    } catch (err) {
      // (that clip is put back and left out of this refresh - the rest of the picture is still drawn)
      if (curMasks) for (const [g, m] of curMasks) g.groupTransform.copyFrom(m);
      curMasks = null;
      if (cur) { cur.alpha = curA; cur.tint = curT; cur = null; }
      const eo = list[i][0], ec = eo._cct;
      eo.renderable = false;
      if (ec) { ec.key = null; if (ec.sprite) ec.sprite.visible = false; }
      reportScriptError(err, 'drawing a colour effect');
    }
    }
    return () => { list.forEach(([o], i) => { o.renderable = prev[i]; }); };
  }

  function applyColorTransform(obj, ct) {
    obj._ctNow = ct;   // (the one now applied, timeline or script: duplicateMovieClip copies it)
    // opt-in rt.canvasShadeCt = new Set([charIds]): in canvas mode, a grey colour multiply on these
    // clips is drawn as a fade toward black on the clip's own canvas (renderCanvasFx fast path)
    // instead of a Pixi tint - the canvas renderer draws a tinted sprite from a tinted copy per tint
    // value, and Firefox handled flight's road stripes (2182 px wide, 5 at once, 40 tints) at ~10 fps
    const shade = rt.canvasMode && rt.canvasShadeCt && rt.canvasShadeCt.has(+obj._cid) && ct && ct[0] === ct[1] && ct[1] === ct[2] && ct[0] < 0.999 && !ct[4] && !ct[5] && !ct[6] && !ct[7];
    if (rt.canvasMode && !shade && !(ct && (ct[4] || ct[5] || ct[6] || ct[7]))) setCanvasCt(obj, null);
    if (rt.ctOverlay && rt.ctOverlay.has(+obj._cid)) {
      const ok = ct && ct[4] >= 0 && ct[5] >= 0 && ct[6] >= 0 && !ct[7] && ct[0] > 0 && ct[1] > 0 && ct[2] > 0;
      setCtOverlay(obj, ok && (ct[4] || ct[5] || ct[6]) ? ct : null);
      if (ok) {
        if (obj._ctFilter) { obj._ctFilter = null; syncFilters(obj); }
        if (obj._cctCt) setCanvasCt(obj, null);
        const c = v => Math.round(Math.max(0, Math.min(1, v)) * 255);
        obj.alpha = ct[3];
        obj.tint = (c(ct[0]) << 16) | (c(ct[1]) << 8) | c(ct[2]);
        return;
      }
    }
    if (!ct) {
      if (obj._ctFilter) { obj._ctFilter = null; syncFilters(obj); }
      obj.alpha = 1;
      obj.tint = 0xffffff;
      return;
    }
    const [rm, gm, bm, am0, ra, ga, ba, aa] = ct;
    // a button placed with alpha 0 is still clickable in Flash; Pixi stops updating the transforms
    // of alpha-0 objects (hit tests would use a stale position), so keep it barely above 0
    const am = am0 === 0 && obj instanceof Button ? 1e-4 : am0;
    if (rt.canvasMode && (ra || ga || ba || aa || shade)) {
      if (obj._ctFilter) { obj._ctFilter = null; syncFilters(obj); }
      setCanvasCt(obj, ct);
      obj.alpha = am;
      obj.tint = 0xffffff;
    } else if (ra || ga || ba || aa) {
      // (resolution 'inherit': Pixi filters default to resolution 1, which drew color-transformed
      // clips blurry whenever the game is shown bigger than its stage size)
      const f = obj._ctFilter || new PIXI.ColorMatrixFilter({ resolution: 'inherit' });
      f.matrix = [rm, 0, 0, 0, ra / 255, 0, gm, 0, 0, ga / 255, 0, 0, bm, 0, ba / 255, 0, 0, 0, 1, aa / 255];
      if (!obj._ctFilter) { obj._ctFilter = f; syncFilters(obj); }
      obj.alpha = am;
      obj.tint = 0xffffff;
    } else {
      if (obj._ctFilter) { obj._ctFilter = null; syncFilters(obj); }
      obj.alpha = am;
      const c = v => Math.round(Math.max(0, Math.min(1, v)) * 255);
      obj.tint = (rm !== 1 || gm !== 1 || bm !== 1) ? (c(rm) << 16) | (c(gm) << 8) | c(bm) : 0xffffff;
    }
  }

  // local matrix of a Pixi container (computed directly so it works for invisible objects too)
  function localMatrix(o) {
    const a = Math.cos(o.rotation + o.skew.y) * o.scale.x;
    const b = Math.sin(o.rotation + o.skew.y) * o.scale.x;
    const c = -Math.sin(o.rotation - o.skew.x) * o.scale.y;
    const d = Math.cos(o.rotation - o.skew.x) * o.scale.y;
    return new PIXI.Matrix(a, b, c, d, o.x - (o.pivot.x * a + o.pivot.y * c), o.y - (o.pivot.x * b + o.pivot.y * d));
  }
  function matrixTo(o, space) {
    const m = new PIXI.Matrix();
    for (let n = o; n && n !== space; n = n.parent) m.prepend(localMatrix(n));
    return m;
  }

  // Flash-like Number -> String (15 significant digits)
  function numToString(v) {
    if (typeof v === 'boolean') return String(v);
    if (typeof v !== 'number') return v === undefined || v === null ? '' : String(v);
    if (!isFinite(v)) return String(v);
    if (Number.isInteger(v) && Math.abs(v) < 1e15) return String(v);
    let s = v.toPrecision(15);
    if (s.includes('e')) {
      let [mant, exp] = s.split('e');
      if (mant.includes('.')) mant = mant.replace(/0+$/, '').replace(/\.$/, '');
      return mant + 'e' + (exp[0] === '-' ? '' : '+') + exp.replace('+', '');
    }
    if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
    return s;
  }

  // ---------------------------------------------------------------- runtime
  const rt = {
    lib: LIB,
    root: null,
    scripts: {},        // charId|'main' -> { frame: fn(mc) }
    buttonActions: {},  // button charId -> fn(btn, parentMC) (release) or { release, press, rollOver, rollOut, releaseOutside, dragOver, dragOut, 'key:<code>' }
    clipEvents: {},     // placement id (pid) -> { load, enterFrame, unload, mouseDown, mouseUp, mouseMove, keyDown, keyUp }
    classes: {},        // AS3 class name -> hook (mc, ...constructorArgs) (see runClassHook)
    queue: [],
    mouse: { x: 0, y: 0, down: false },
    stage: null,
    frameCount: 0,
    storage: 'game',    // localStorage key prefix (the SWF's SharedObject name)
  };

  function queueFrameScript(mc, at) {
    const tbl = rt.scripts[mc.charId];
    const fn = tbl && tbl[mc._frame];
    if (fn) rt.queue.splice(at === undefined ? rt.queue.length : at, 0, [mc, fn, mc._frame]);
  }
  // (review fix 2026-11-22) an error in one game script is logged (once per message) and the game goes on -
  // it stopped Pixi's ticker for good, the game frozen on its last picture
  const scriptErrors = new Set();
  function reportScriptError(err, where) {
    const key = String(err && err.message) + '|' + where;
    if (scriptErrors.has(key)) return;
    scriptErrors.add(key);
    console.error('[flash.js] error in ' + where + ':', err);
    if (rt._stat) rt._stat('err');   // (play statistics: games that break - see toPage)
  }
  rt.reportScriptError = reportScriptError;
  function flushQueue() {
    let guard = 0;
    // (Flash order: a queued frame script runs even if its clip has jumped to another frame since,
    // as in Ruffle; the legacy order skipped it)
    const fo = flashOrder();
    while (rt.queue.length && guard++ < 100000) {
      const [mc, fn, frame] = rt.queue.shift();
      // (review fix 2026-11-22: AS3 - a clip off the display list still runs its frame scripts, as in Flash)
      if ((!mc.removed || IS_AS3) && (frame === null || fo || mc._frame === frame)) {
        try { fn(mc); } catch (err) { reportScriptError(err, 'frame script (clip ' + mc.charId + ' frame ' + frame + ')'); }
      }
    }
  }
  // AVM1 per-frame execution order (see "Frame execution order" in tools/PORTING.md). The
  // default for ActionScript 1/2 SWFs is Flash's (Ruffle's) order; rt.frameOrder = 'legacy' (set
  // in game.js before rt.boot) keeps the engine's old order. AS3 SWFs keep their own order.
  function flashOrder() { return !IS_AS3 && rt.frameOrder !== 'legacy'; }
  let clipSeq = 0; // creation order of clips (Flash's execution list runs the newest clip first)
  function loadEntry(mc) { return [mc, m => clipEvent(m, 'load'), null]; }
  function efEntry(mc) {
    return [mc, m => {
      clipEvent(m, 'enterFrame');
      if (!m.removed && m._oef) { try { m._oef.call(m, m); } catch (err) { reportScriptError(err, 'onEnterFrame on clip ' + m.charId); } }
    }, null];
  }
  function clipEvent(mc, name, arg) {
    const ev = mc._pid && rt.clipEvents[mc._pid];
    if (ev && ev[name] && !mc.removed) {
      try { ev[name].call(mc, mc, arg); } catch (err) { reportScriptError(err, 'onClipEvent(' + name + ') on clip ' + mc.charId); }
    }
  }

  // (review fix 2026-11-19: high's walls, cropped from where the timeline puts them, were moved by the
  // game and showed only their cropped piece - this ran in the once-a-second image check, which now runs
  // on still screens only.) Every game frame, for the shapes on screen that are cropped to the stage or
  // skipped as frames - only those (cropWatch, filled by setShape): one shown so that more of it would
  // be visible gets its whole image at once.
  const cropWatch = new Set();
  const onStageNow = o => { for (let n = o; n; n = n.parent) if (n === rt.stage) return true; return false; };
  // (inside a movie clip removed with removeMovieClip / by its timeline: it won't come back)
  const inRemovedClip = o => { for (let n = o; n; n = n.parent) if (n.removed) return true; return false; };
  function checkCropsAndFrames() {
    if (!cropWatch.size) return;
    const rr = rt.app.renderer.resolution;
    // a shape cropped to the stage (cropOf) shown so that more of it could be visible (moved or scaled
    // by code): its whole image from now on
    const uncrop = new Set(), unframe = new Set();
    {
      for (const c of cropWatch) {
        const t = textures[c.shapeId];
        if (c.destroyed || !t || (!t.crop && !t.frame)) { cropWatch.delete(c); continue; }
        // (review fix 2026-11-22: a clip inside a removed movie clip - removed, not destroyed - is dropped:
        // kept, each held its whole detached clip tree and was checked every frame for the session)
        // (not in AS3 games: addChild can bring a removed object back, and setShape wouldn't re-add it here)
        if (!IS_AS3 && !onStageNow(c) && inRemovedClip(c)) { cropWatch.delete(c); continue; }
        if (t.pending || !c.visible || !onStageNow(c)) continue;
        {
          // (review fix 2026-11-18) a shape skipped as a frame that now covers part of the stage (a big
          // piece of scenery parked off stage on the timeline and moved in by code): its image after all
          if (t && t.frame && !unframe.has(String(c.shapeId))) {
            const fm = matrixTo(c, rt.stage), det = fm.a * fm.d - fm.b * fm.c;
            if (Math.abs(det) > 1e-9) {
              let hit = false;
              for (let j = 0; j < 6 && !hit; j++) for (let i = 0; i < 6 && !hit; i++) {
                const px = LIB.stage.w * (i + 0.5) / 6 - fm.tx, py = LIB.stage.h * (j + 0.5) / 6 - fm.ty;
                hit = pointInShape(c.shapeId, (fm.d * px - fm.c * py) / det, (-fm.b * px + fm.a * py) / det);
              }
              if (hit) unframe.add(String(c.shapeId));
            }
            continue;
          }
          if (!t || !t.crop || uncrop.has(String(c.shapeId))) continue;
          const m = matrixTo(c, rt.stage), bx = stageBoxIn([m.a, m.b, m.c, m.d, m.tx, m.ty], 0);
          const src = LIB.shapes[c.shapeId];
          const need = bx && [Math.max(bx[0], src.x), Math.max(bx[1], src.y), Math.min(bx[2], src.x + src.w), Math.min(bx[3], src.y + src.h)];
          if (!need || need[0] < t.crop[0] - 1 || need[1] < t.crop[1] - 1 || need[2] > t.crop[2] + 1 || need[3] > t.crop[3] + 1) uncrop.add(String(c.shapeId));
        }
      }
    }
    for (const id of unframe) {
      const t = textures[id], src = LIB.shapes[id];
      if (!t || !src || upgrading.has(id) || upgradeWait(id)) continue;
      upgrading.add(id);
      const res = Math.max(0.25, Math.min(rr, 4096 / Math.max(src.w, src.h)));
      rasterShape(src, res, true, null).then(tex => {
        upgrading.delete(id);
        if (tex === PIXI.Texture.EMPTY) { upgradeFailed.set(id, performance.now()); return; }
        upgradeFailed.delete(id);
        t.tex = tex; t.res = res; t.frame = false;
        rt._frames = rt._frames.filter(x => String(x) !== id);
        const swap = o => { for (const c of o.children) { if (c instanceof ShapeObj && String(c.shapeId) === id) { c.sprite.texture = tex; c.sprite.scale.set(1 / res); c.sprite.position.set(t.x, t.y); } if (c.children && c.children.length) swap(c); } };
        swap(rt.stage);
      });
    }
    for (const id of uncrop) {
      const t = textures[id], src = LIB.shapes[id];
      if (!t || upgrading.has(id) || upgradeWait(id)) continue;
      upgrading.add(id);
      const res = Math.max(0.25, Math.min(t.res, 4096 / Math.max(src.w, src.h)));
      rasterShape(src, res, true, null).then(tex => {
        upgrading.delete(id);
        if (tex === PIXI.Texture.EMPTY) { upgradeFailed.set(id, performance.now()); return; }
        upgradeFailed.delete(id);
        const old = t.tex;
        t.tex = tex; t.res = res; t.crop = null; t.x = src.x; t.y = src.y;
        delete rt._crops[id];
        const swap = o => { for (const c of o.children) { if (c instanceof ShapeObj && String(c.shapeId) === id) { c.sprite.texture = tex; c.sprite.scale.set(1 / res); c.sprite.position.set(t.x, t.y); } if (c.children && c.children.length) swap(c); } };
        swap(rt.stage);
        dropMips(old);
        if (old !== PIXI.Texture.EMPTY) old.source.unload();
      });
    }
  }

  // ---------------------------------------------------------------- resolution upgrades
  // Shapes are rasterized once at load for normal scale. When a game shows a shape much bigger
  // than that (timeline zooms, enlarged clips), re-rasterize it at the size it is displayed at,
  // so enlarged shapes stay sharp instead of being a stretched small image, and shapes that are
  // only ever shown small get a raster at that size (sharper than a big raster shrunk; textures
  // also have mipmaps for shapes that shrink in between). Checked about once a second for
  // visible shapes only, taking the largest size any instance is shown at.
  // highest raster resolution (device pixels per shape pixel); a game that shows small shapes
  // hugely enlarged can raise it with rt.maxShapeRes (set in game.js before rt.boot)
  const MAX_SHAPE_RES = 8;
  const upgrading = new Set();
  // (review fix 2026-11-29: a whole picture that couldn't be made - EMPTY, e.g. iOS out of canvas memory - was tried
  // again every game frame, a full rasterization each time just when memory is short: wait 5 s before trying again)
  const upgradeFailed = new Map();
  const upgradeWait = id => performance.now() - (upgradeFailed.get(id) || -1e9) < 5000;
  function checkShapeResolutions() {
    const rr = rt.app.renderer.resolution; // device pixels per stage pixel
    // (rt.sharpStill at an uneven zoom: rasters at twice the screen size - the still-screen picture is
    // drawn at 2x; at screen size its lettering came out softer than drawn live)
    // (review fix 2026-11-18: not on phones / tablets - their drawing size is capped to save memory)
    const k2 = (rt.sharpStill === true || rt.sharpStill === 'rasters') && !rt.canvasMode && !rt.touchDevice && Math.abs(rr - Math.round(rr)) > 0.01 ? 2 : 1;
    const need = {};
    const visit = o => {
      for (const c of o.children) {
        if (!c.visible || c.alpha <= 0.01) continue;
        if (c instanceof ShapeObj) {
          if (c.shapeId === undefined || c.vec || c.hair || c.bmp || !textures[c.shapeId] || textures[c.shapeId].frame || textures[c.shapeId].pending) continue;
          const m = matrixTo(c, rt.stage);
          // (opt-in rt.normalResShapes = Set of shape ids, game.js: kept at the shown size, without the
          // 2x of rt.sharpStill - metal's ground and level art)
          const k = k2 > 1 && idIn(rt.normalResShapes, c.shapeId) ? 1 : k2;
          // (MZ.z: a menu screen shown zoomed - only for the shapes its measuring counted: review fix 2026-11-27, every
          // shape's raster, backgrounds too, grew and stayed big into play on phones)
          const s = Math.max(Math.hypot(m.a, m.b), Math.hypot(m.c, m.d)) * rr * k * (MZ.counted && MZ.counted.has(c) ? MZ.z : 1); // device px per shape px
          if (s > (need[c.shapeId] || 0)) need[c.shapeId] = s;
        } else if (c.children && c.children.length && !(c instanceof DynText)) visit(c);
      }
    };
    visit(rt.stage);
    // (opt-in rt.closeUpRes = factor, game.js; author request 2026-11-18) shapes the game shows
    // enlarged get a raster at that fraction of their shown size, never below their normal size:
    // cow's cows and flight's leaves rushing up close, fast enough that a softer close-up isn't seen
    // (cow's close-up cow was a 1416x1016 raster)
    if (rt.closeUpRes) for (const id in need) { const f = closeUpOf(id); if (!f) continue; const n1 = rr * (k2 > 1 && idIn(rt.normalResShapes, id) ? 1 : k2); if (need[id] > n1) need[id] = Math.max(n1, need[id] * f); }
    const log = [];
    for (const [id, disp] of Object.entries(need)) {
      log.push(id + ':' + disp.toFixed(2) + '/' + (textures[id] && textures[id].res));
      const t = textures[id], src = LIB.shapes[id];
      if (!src || upgrading.has(id)) continue;
      // up: shown bigger than its raster. down: shown clearly smaller (art scaled down in the game)
      // for two checks in a row - a raster at the displayed size is sharper than a big one shrunk.
      // "Smaller" compares with the largest size of the last 10 checks, so a shape shown at
      // changing sizes (cow's cows walking up close, then new small ones) keeps its big raster
      // instead of being re-rasterized up and down every few seconds.
      t.hist = [...(t.hist || []).slice(-9), disp];
      const up = disp > t.res * 1.05 && t.res < Math.min(rt.maxShapeRes || MAX_SHAPE_RES, nativeRes(id));     // raster is being stretched
      // raster bigger than needed (by over 10%): also the load-time rasters, made with headroom,
      // for shapes shown at their normal size - drawn 1:1 they are sharper than shrunk. Not within
      // 10 s of an enlargement (a growing shape would be re-rasterized up and down).
      const small = Math.max(...t.hist) * 1.1 < t.res && !(t.upAt && rt.frameCount - t.upAt < 10 * LIB.stage.fps);
      t.small = small ? (t.small || 0) + 1 : 0;
      // (rt.enlargedShapes keep their big raster: shown small in between - wake's sun icon is the
      // same shape - they would be blurry again the next time they are shown big)
      const down = small && t.small >= 2 && !(rt.enlargedShapes && rt.enlargedShapes[id]);
      if (!up && !down) continue;
      // shrunk shapes get a raster at exactly the displayed size and no mipmaps (drawn ~1:1,
      // mipmap blending would only soften them); enlarged ones keep headroom and mipmaps
      const cw = t.crop ? t.crop[2] - t.crop[0] : src.w, ch = t.crop ? t.crop[3] - t.crop[1] : src.h;
      const res = Math.max(0.25, Math.min(rt.maxShapeRes || MAX_SHAPE_RES, down ? disp : disp * 1.25, nativeRes(id), 4096 / Math.max(cw, ch)));
      if (up && res <= t.res * 1.1) continue;
      if (up) t.upAt = rt.frameCount;
      upgrading.add(id);
      rasterShape(src, res, !down, t.crop).then(tex => {
        upgrading.delete(id);
        if (tex === PIXI.Texture.EMPTY) return; // rasterizing failed: keep the current raster
        const old = t.tex;
        t.tex = tex; t.res = res;
        // (shapeId is a number, or a "morph@ratio" string; the keys here are strings)
        const swap = o => { for (const c of o.children) { if (c instanceof ShapeObj && String(c.shapeId) === id && (c.sprite.texture === old || c.sprite.texture.flMipOf === old)) { c.sprite.texture = tex; c.sprite.scale.set(1 / res); c.sprite.position.set(t.x, t.y); } if (c.children && c.children.length) swap(c); } };
        swap(rt.stage);
        dropMips(old);
        // free the old raster's GPU memory now instead of after Pixi's 60 s idle check (clips
        // off the display list may still hold it: Pixi uploads it again if they are shown)
        if (old !== PIXI.Texture.EMPTY) old.source.unload();
      });
    }
    return log;
  }

  // ---- mip levels under the canvas renderer (no WebGL: no GPU mipmaps)
  // A raster drawn much smaller than itself was shrunk from its full size on every draw: cow's
  // cows share one 1082x777 raster (made for the cow walking up close) and the far ones are drawn
  // at 27x19, the background is two 3202x2680 rasters - about 30 megapixels shrunk per refresh,
  // slow in Firefox. Each shape raster drawn below half size uses a copy halved as often as
  // needed (made once, in the background; the full raster is drawn until it is ready).
  const MIP_MAX = 6;
  function dropMips(tex) {
    if (!tex || !tex.flMips) return;
    for (const m of tex.flMips) if (m && m !== 'pending') { const r = m.source.resource; m.destroy(true); if (r && r.close) r.close(); }
    tex.flMips = null;
  }
  function mipOf(base, L) {
    const mips = base.flMips || (base.flMips = []);
    if (mips[L] && mips[L] !== 'pending') return mips[L];
    if (mips[L] === 'pending') return null;
    // made from the next level up (each one a 2x shrink - smooth in every browser)
    const up = L === 1 ? base : mipOf(base, L - 1);
    if (!up) return null;
    const src = up.source.resource, w = Math.max(1, Math.round(up.width / 2)), h = Math.max(1, Math.round(up.height / 2));
    if (!src || up.width < 2 || up.height < 2) return null;
    mips[L] = 'pending';
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const x = cv.getContext('2d');
    if (!x) { mips[L] = null; return null; }   // (review fix: no canvas memory left - no mip)
    x.imageSmoothingQuality = 'high';
    x.drawImage(src, 0, 0, w, h);
    createImageBitmap(cv).then(bmp => {
      if (base.flMips !== mips || base.destroyed) { bmp.close(); return; }
      const t = new PIXI.Texture({ source: new PIXI.ImageSource({ resource: bmp }) });
      t.flMipOf = base;
      mips[L] = t;
    }, () => { mips[L] = null; });
    return null;
  }
  // Also culls: a shape raster entirely off screen is not drawn (the canvas renderer draws
  // everything; cow's shadows of far cows, scaled up 3x, sat thousands of pixels off screen).
  // Placements are computed here from the current transforms (worldTransform is last refresh's, or
  // an effect clip's texture space).
  // (author report 2026-11-24: sunny stuttered in canvas mode) Not inside an effect clip (inFx): that is
  // drawn into its own picture, kept while nothing inside changes - culling its pieces by the screen
  // changed it whenever one crossed the screen's edge (sunny's blurred fence posts: a new blur nearly
  // every refresh), and a culled piece would be missing from the kept picture.
  function pickCanvasMips() {
    const rr = rt.app.renderer.resolution, scr = rt.app.screen, MG = 64;
    const sx0 = scr.x - MG, sy0 = scr.y - MG, sx1 = scr.x + scr.width + MG, sy1 = scr.y + scr.height + MG;
    const visit = (o, M, inFx) => {
      for (const c of o.children) {
        if (!c.visible || c.alpha <= 0) continue;
        if (c instanceof ShapeObj) {
          // (author report 2026-11-26, LibreWolf: menu icons off centre in their frames) a bitmap drawn as itself
          // (rt.bitmapShapes) with rt.snapBitmaps: its corner put on a whole device pixel here too, as the
          // snapped rasters below - the canvas renderer's own roundPixels doesn't, and the menu's icon frames
          // (whole pixels) and their pictures (half a pixel off on some icons) came apart by a pixel
          if (c.bmp && c.bmp.roundPixels) {
            const b = c.bmp;
            if (b._snapOf !== b.texture) { b._snapOf = b.texture; b._ox = b.position.x; b._oy = b.position.y; }
            const m = M.clone().append(localMatrix(c));
            if (m.b === 0 && m.c === 0 && m.a !== 0 && m.d !== 0) {
              const X = (m.a * b._ox + m.tx) * rr, Y = (m.d * b._oy + m.ty) * rr;
              b.position.set(b._ox + (Math.round(X) - X) / rr / m.a, b._oy + (Math.round(Y) - Y) / rr / m.d);
            }
            continue;
          }
          if (c.vec || c.hair || c.bmp) continue;
          const t = textures[c.shapeId], sp = c.sprite;
          if (!t || !sp.visible) continue;
          const base = t.tex;
          let cur = sp.texture;
          // (review fix 2026-11-17: a clip off the display list when its raster was replaced kept a
          // destroyed small copy of the old raster, and was skipped here for good: blank art)
          if (cur !== base && cur.destroyed && cur.flMipOf) { sp.texture = base; cur = base; }
          if (cur !== base && cur.flMipOf !== base) continue;
          if (!(base.source && base.source.resource instanceof ImageBitmap)) continue;
          const m = M.clone().append(localMatrix(c));
          // on screen? (the raster's rectangle in shape units: t.x, t.y + size / res)
          const x0 = t.x, y0 = t.y, x1 = t.x + base.width / t.res, y1 = t.y + base.height / t.res;
          let ax = Infinity, ay = Infinity, bx = -Infinity, by = -Infinity;
          for (const [px, py] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) {
            const X = m.a * px + m.c * py + m.tx, Y = m.b * px + m.d * py + m.ty;
            if (X < ax) ax = X; if (X > bx) bx = X; if (Y < ay) ay = Y; if (Y > by) by = Y;
          }
          sp.renderable = inFx || !(bx < sx0 || ax > sx1 || by < sy0 || ay > sy1);
          if (!sp.renderable) continue;
          // device pixels per full-raster pixel
          const k = Math.max(Math.hypot(m.a, m.b), Math.hypot(m.c, m.d)) * rr / t.res;
          let L = k > 0 && k <= 0.5 ? Math.min(MIP_MAX, Math.floor(Math.log2(1 / k))) : 0;
          let tex = base;
          for (; L > 0; L--) { const mt = mipOf(base, L); if (mt) { tex = mt; break; } }
          // a big raster mostly off screen is drawn from its visible part only (a texture frame,
          // snapped to 64 px): flight / cow's background, two 2745x2297 rasters of which about a
          // screen shows, were 12.6 megapixels per refresh for Firefox
          const rx = tex.width / base.width, ry = tex.height / base.height;  // tex px per base px
          const ux = t.res * rx, uy = t.res * ry;  // tex px per shape unit
          let fr = null;
          if (!inFx && tex.width * tex.height > 600000) {
            const inv = m.clone().invert();
            let qx0 = Infinity, qy0 = Infinity, qx1 = -Infinity, qy1 = -Infinity;
            for (const [px, py] of [[sx0, sy0], [sx1, sy0], [sx0, sy1], [sx1, sy1]]) {
              const X = inv.a * px + inv.c * py + inv.tx, Y = inv.b * px + inv.d * py + inv.ty;
              if (X < qx0) qx0 = X; if (X > qx1) qx1 = X; if (Y < qy0) qy0 = Y; if (Y > qy1) qy1 = Y;
            }
            const G = 64;
            const fx0 = Math.max(0, Math.floor((qx0 - t.x) * ux / G) * G), fy0 = Math.max(0, Math.floor((qy0 - t.y) * uy / G) * G);
            const fx1 = Math.min(tex.width, Math.ceil((qx1 - t.x) * ux / G) * G), fy1 = Math.min(tex.height, Math.ceil((qy1 - t.y) * uy / G) * G);
            if (fx1 > fx0 && fy1 > fy0 && (fx1 - fx0) * (fy1 - fy0) < tex.width * tex.height * 0.7) fr = [fx0, fy0, fx1 - fx0, fy1 - fy0];
          }
          let show = tex;
          if (fr) {
            const key = fr.join();
            const cc = c._cropTex;
            if (cc && cc.of === tex && cc.key === key) show = cc.tex;
            else {
              show = new PIXI.Texture({ source: tex.source, frame: new PIXI.Rectangle(...fr) });
              show.flMipOf = base; show.flCropOf = tex;
              c._cropTex = { of: tex, key, tex: show };
              // (review fix 2026-11-17: the replaced crop is freed - each one also listened to the shared
              // source's resizes: a scrolling big background piled them up)
              if (cc && cc.tex !== show) { const oldCrop = cc.tex; Promise.resolve().then(() => { if (!oldCrop.destroyed && sp.texture !== oldCrop) oldCrop.destroy(false); }); }
            }
          }
          if (show !== cur) sp.texture = show;
          // (set every time: a resolution upgrade swaps in the full raster and resets the scale only)
          sp.scale.set(1 / ux, 1 / uy);
          sp.position.set(t.x + (fr ? fr[0] / ux : 0), t.y + (fr ? fr[1] / uy : 0));
          // snapped shapes (rt.snapShapes): put the raster's corner on a whole device pixel here - the
          // canvas renderer's own roundPixels did not take in LibreWolf (spring's title stayed pale)
          if (sp.roundPixels && m.b === 0 && m.c === 0 && m.a > 0 && m.d > 0) {
            const X = (m.a * sp.position.x + m.tx) * rr, Y = (m.d * sp.position.y + m.ty) * rr;
            sp.position.set(sp.position.x + (Math.round(X) - X) / rr / m.a, sp.position.y + (Math.round(Y) - Y) / rr / m.d);
          }
        } else if (c.children && c.children.length && !(c instanceof DynText)) visit(c, M.clone().append(localMatrix(c)), inFx || canvasFx.has(c));
      }
    };
    visit(rt.app.stage, localMatrix(rt.app.stage), false);
  }


  // Text glyphs are rasterized at load for the text sizes on screen; when the game gets shown
  // bigger (window enlarged, fullscreen), re-rasterize a font's glyphs at the new size and redraw
  // the text fields using it. Called with the shape check, about once a second.
  const glyphUpgrading = new Set();
  function checkGlyphResolutions() {
    const rr = rt.app.renderer.resolution;
    // on-screen scale of the visible glyph text fields (parents included), by text id
    const shown = {};
    const visit = o => {
      for (const c of o.children) {
        if (!c.visible || c.alpha <= 0.01) continue;
        if (c instanceof DynText) {
          if (!c.def.glyphs) continue;
          const m = matrixTo(c, rt.stage), k = Math.max(Math.hypot(m.a, m.b), Math.hypot(m.c, m.d)) * (MZ.key ? MZ.z : 1);   // (MZ.z: a menu screen shown zoomed)
          if (k > (shown[c.textId] || 0)) shown[c.textId] = k;
        } else if (c.children && c.children.length) visit(c);
      }
    };
    visit(rt.stage);
    for (const [fid, f] of Object.entries(LIB.fonts)) {
      const cur = glyphTex[fid];
      if (!cur || glyphUpgrading.has(fid)) continue;
      const res = glyphResFor(fid, rr, shown);
      if (res <= cur.res * 1.1) continue;
      glyphUpgrading.add(fid);
      const next = { res };
      Promise.all(Object.entries(f.glyphs).map(([ch, g]) => svgToTexture(glyphRaster(g).svg, glyphRaster(g).w, glyphRaster(g).h || f.ascent + f.descent, res).then(tex => { next[ch] = tex; }))).then(() => {
        const oldSet = glyphTex[fid];
        glyphTex[fid] = next;
        const redraw = o => { for (const c of o.children) { if (c instanceof DynText) { if (String(c.def.font) === fid) { c.shown = null; c.update(); } } else if (c.children && c.children.length) redraw(c); } };
        redraw(rt.stage);
        // (review fix 2026-11-17: the replaced glyph set's GPU memory is freed now - each enlarging of
        // the window kept another set; as for shapes, a text off the display list re-uploads it if shown)
        if (oldSet) for (const k in oldSet) { const tx = oldSet[k]; if (tx && tx.source && tx !== PIXI.Texture.EMPTY && tx.source.unload) tx.source.unload(); }
        glyphUpgrading.delete(fid);
      });
    }
  }

  // ---------------------------------------------------------------- display objects
  // ---- masks under Pixi's 2D canvas renderer (no WebGL/WebGPU, e.g. LibreWolf's defaults)
  // That renderer only clips by Graphics masks and skips sprite / container masks (with a console
  // warning), so every Flash mask (clipDepth layers, AS3 clip.mask) drew its content unmasked
  // (bells' title). There, a mask is a vector Graphics rebuilt from the mask object's shapes (the
  // object itself, or every shape inside a mask clip, at their current shapes and transforms) and
  // kept on the mask object's stage transform before each render; the mask object is not drawn.
  // Hard edges (canvas clip paths), fills only. WebGL/WebGPU keep the alpha sprite masks.
  const canvasMasks = new Set();
  // (review fix 2026-11-29, round 5) a clip used as a mask (WebGL / WebGPU): Pixi limits clicks under a mask by asking
  // the mask containsPoint() - a container has none, so every point failed and nothing under it could be clicked. It
  // answers from its content (pointInContent; the point comes in the mask's own coordinates)
  const hitMask = o => { if (o && !(o instanceof ShapeObj) && !o.containsPoint && !(o instanceof PIXI.Sprite) && !(o instanceof PIXI.Graphics)) o.containsPoint = p => pointInContent(o, p.x, p.y); return o; };
  function maskFor(obj) {
    if (!rt.canvasMode) {
      if (obj instanceof ShapeObj) obj.sprite.flIsMask = true;   // (setShape keeps it undrawn)
      return { mask: obj instanceof ShapeObj ? obj.sprite : hitMask(obj), channel: 'alpha' };
    }
    const g = new PIXI.Graphics();
    g.flCanvasMask = { src: obj, key: null, wasRenderable: obj.renderable };
    obj.renderable = false;
    rt.app.stage.addChild(g);
    canvasMasks.add(g);
    updateCanvasMask(g);
    return { mask: g };
  }
  function releaseMask(m) {
    if (!m || !m.flCanvasMask) return;
    const e = m.flCanvasMask;
    canvasMasks.delete(m);
    if (!e.src.destroyed) e.src.renderable = e.wasRenderable;
    m.destroy();
  }
  const maskPathCache = {};
  function maskPaths(id) {
    if (maskPathCache[id]) return maskPathCache[id];
    const out = [];
    const s = LIB.shapes[id];
    // paths can sit in <g transform="matrix(...)"> groups (text drawn from font files: clouds' title
    // lettering, used as a mask, is shifted 105 px by one): the group matrices are applied to the points
    if (s) {
      const stack = [[1, 0, 0, 1, 0, 0]];
      for (const t of __matchAll(s.svg, /<(\/?)(g|path)\b([^>]*?)(\/?)>/g)) {
        const [, close, tag, attrs, selfClose] = t;
        if (tag === 'g') {
          if (close) { if (stack.length > 1) stack.pop(); continue; }
          const tm = /transform="matrix\(([^)]*)\)"/.exec(attrs), top = stack[stack.length - 1];
          let m = top;
          if (tm) { const [a, b, c, d, e, f] = tm[1].split(/[\s,]+/).map(Number); m = [top[0] * a + top[2] * b, top[1] * a + top[3] * b, top[0] * c + top[2] * d, top[1] * c + top[3] * d, top[0] * e + top[2] * f + top[4], top[1] * e + top[3] * f + top[5]]; }
          if (!selfClose) stack.push(m);
          continue;
        }
        const d = /\sd="([^"]*)"/.exec(attrs);
        if (!d || !/\sfill="(?!none)/.test(attrs)) continue;
        const [a, b, c, dd, e, f] = stack[stack.length - 1];
        const pt = (x, y) => [a * x + c * y + e, b * x + dd * y + f];
        out.push([...__matchAll(d[1], /([MLQZ])([^MLQZ]*)/g)].map(cm => {
          const n = cm[2].trim() ? cm[2].trim().split(/[\s,]+/).map(Number) : [];
          const r = [cm[1]];
          for (let i = 0; i + 1 < n.length; i += 2) r.push(...pt(n[i], n[i + 1]));
          return r;
        }));
      }
    }
    return (maskPathCache[id] = out);
  }
  function updateCanvasMask(g) {
    const { src } = g.flCanvasMask;
    if (src.destroyed) return;
    const gm = matrixTo(src, rt.app.stage);
    g.setFromMatrix(gm);
    // (the canvas mask clip reads groupTransform, which Pixi does not refresh for a mask Graphics
    // left out of the build: set it here - g is a direct child of app.stage, the root group. Clouds'
    // instructions balloon, masked in the main render, was clipped by a stale placement.)
    // The clip is drawn in the masked object's render group space (group world matrix x mask
    // groupTransform): a masked object inside another render group (clouds' instructions clip 31,
    // made one by a render-to-texture) got its mask placed twice and clipped everything away.
    const own = g.flCanvasMask.owner, rg = own && !own.destroyed && own.parentRenderGroup;
    if (rg && rg.root && rg.root !== rt.app.stage && !rg.root.destroyed && onAppStage(rg.root)) {
      g.groupTransform.copyFrom(matrixTo(rg.root, rt.app.stage).invert().append(gm));
    } else g.groupTransform.copyFrom(gm);
    const shapes = [];
    (function walk(o, inSrc) {
      if (o !== src && !o.visible) return;
      if (o instanceof ShapeObj) { shapes.push([o, o === src ? new PIXI.Matrix() : matrixTo(o, src)]); return; }
      for (const c of o.children || []) walk(c, true);
    })(src, false);
    const key = shapes.map(([o, m]) => `${o.shapeId}:${m.a},${m.b},${m.c},${m.d},${m.tx},${m.ty}`).join('|');
    if (key === g.flCanvasMask.key) return;
    g.flCanvasMask.key = key;
    g.clear();
    for (const [o, m] of shapes) {
      g.setTransform(m.a, m.b, m.c, m.d, m.tx, m.ty);
      for (const cmds of maskPaths(o.shapeId)) {
        for (const c of cmds) {
          if (c[0] === 'M') g.moveTo(c[1], c[2]);
          else if (c[0] === 'L') g.lineTo(c[1], c[2]);
          else if (c[0] === 'Q') g.quadraticCurveTo(c[1], c[2], c[3], c[4]);
          else g.closePath();
        }
        g.fill(0xffffff);
      }
    }
    // a mask with nothing in it hides everything (as in Flash), not nothing
    if (!shapes.length || g.context.instructions.length === 0) g.rect(0, 0, 0.001, 0.001).fill(0xffffff);
  }
  const onAppStage = o => { for (let n = o; n; n = n.parent) if (n === rt.app.stage) return true; return false; };
  // a mask whose source left the display list is parked (off app.stage, out of the update set) and
  // comes back with reattachCanvasState when the clip is added again; a destroyed source releases it
  function updateCanvasMasks() {
    for (const g of [...canvasMasks]) {
      const e = g.flCanvasMask, src = e.src;
      if (src.destroyed) {
        if (e.owner && !e.owner.destroyed && e.owner.mask === g) e.owner.mask = null;
        releaseMask(g);
      } else if (src.removed || !onAppStage(src)) {
        canvasMasks.delete(g);
        if (g.parent) g.parent.removeChild(g);
        e.key = null;
      } else updateCanvasMask(g);
    }
  }

  // (instruction guard, see rt.guardInput) the shapes with phone wording (rt.touchText) made so far, on touch screens
  const ttShapes = new Set();
  // (review fix 2026-11-29) buttons and button-like clips held down by a press, each with its "let go" (no release
  // fired): a touch the system took away (pointercancel - Pixi has no listener for it) or a reset (blur, page hidden,
  // the turn-your-device hold) lets them go. A button left "down" took a later finger sliding onto it as a click.
  const pressedBtns = new Set();
  // (review fix 2026-11-29, round 4: touchOnly - a blur or a hidden page lets go of finger presses only; a mouse held on a
  // button through Alt-Tab still gets its release - replayUp delivers it - and lost its click when let go here)
  rt._unpressAll = touchOnly => { for (const f of [...pressedBtns]) if (!touchOnly || f.touch) { f(); pressedBtns.delete(f); } };
  // (review fix 2026-11-29, later: a press that took its own button away - a Start button - never got its release, and its
  // entry kept the old screen in memory until a blur: entries of buttons no longer on the stage are dropped at each press)
  const prunePressed = () => { for (const f of pressedBtns) if (detached(f.btn)) pressedBtns.delete(f); };
  // (review fix 2026-11-29) taken off the stage, or inside a removed clip - a button is never marked removed itself,
  // so the 2026-11-28 check of this.removed never held
  const detached = o => { for (let q = o; q; q = q.parent) { if (q.removed) return true; if (rt.app && q === rt.app.stage) return false; } return true; };
  class ShapeObj extends PIXI.Container {
    constructor(id) {
      super();
      this.sprite = new PIXI.Sprite();
      this.addChild(this.sprite);
      this.setShape(id);
    }
    setShape(id) {
      if (this.shapeId === id) return;
      const t = textures[id];
      this.shapeId = id;
      if (rt.touchDevice && rt.touchText && rt.touchText[id]) ttShapes.add(this);
      if (coverInfo(id)) coverShapes.add(this);   // (screen-wide fades: see screenFade)
      if (!t) { this.sprite.texture = PIXI.Texture.EMPTY; this.bounds4 = null; return; }
      this.bounds4 = t.b;
      this.sprite.texture = t.tex;
      if (this.sprite.alpha !== 1) this.sprite.alpha = 1;   // (a late picture's fade-in: showLatePictures)
      if (t.pending) wantLazy(id, this);   // (image not made yet: see lazyShape)
      if (t.crop || t.frame) cropWatch.add(this);   // (see checkCropsAndFrames)
      // (canvas mode: pickCanvasMips culls it again if off screen. A sprite in use as a mask stays
      // undrawn - Pixi hides a sprite mask with renderable = false: bear's instructions showed the
      // red morphing mask of the bungee rope whenever its shape changed, author report 2026-11-17)
      this.sprite.renderable = !this.sprite.flIsMask;
      this.sprite.position.set(t.x, t.y);
      this.sprite.scale.set(1 / t.res);
      // (opt-in rt.snapShapes: shape rasters land on whole device pixels instead of being resampled
      // at a fractional offset - sharper static text and art on a still page; sunshine. true for every
      // shape, or a Set of shape ids: spring's title lettering sat half a pixel off and its hairlines
      // came out pale, while moving art stays smooth)
      this.sprite.roundPixels = rt.snapShapes === true || (rt.snapShapes instanceof Set && rt.snapShapes.has(+id));
      if (this.vec) { this.vec.destroy(); this.vec = null; this.sprite.visible = true; }
      // (old bitmap/vector drawing dropped first: the hairline/vector branches below hide the sprite again)
      if (this.bmp) { this.bmp.destroy(); this.bmp = null; this.sprite.visible = true; }
      if (rt.hairlineShapes && rt.hairlineShapes.has(+id)) this.useHairlines(id);
      else if (this.hair) { this.hair.g.destroy(); this.hair = null; this.onRender = null; this.sprite.visible = true; }
      if (rt.vectorShapes && rt.vectorShapes.has(+id)) this.useVector(id);
      if (rt.bitmapShapes && rt.bitmapShapes.has(+id) && bitmapTex[id]) this.useBitmap(id);
    }
    // Shapes listed in rt.bitmapShapes (each one bitmap fill exactly covering the shape's
    // rectangle) are drawn as a sprite of the bitmap itself instead of a raster of the shape: the
    // raster's anti-aliased border let a light seam show between copies placed edge to edge
    // (slide's scrolling background), which Flash draws seamlessly.
    useBitmap(id) {
      const t = bitmapTex[id];
      const sp = new PIXI.Sprite(t.tex);
      sp.setFromMatrix(new PIXI.Matrix(...t.m));
      // (opt-in rt.snapBitmaps: drawn on whole screen pixels, as Flash/Ruffle draw unscaled
      // bitmaps; at a fractional position the filtering blurred small pictures - sunshine icons)
      if (rt.snapBitmaps) sp.roundPixels = true;
      // (opt-in rt.bitmapOverlap, author report 2026-11-27: slide) copies placed edge to edge still showed a thin
      // light line where they meet: with the canvas's anti-aliasing (MSAA) each copy covers only part of the
      // pixels on a shared edge that falls mid-pixel, and the page shows through. Each copy is drawn this many
      // stage pixels wider, under the next copy (drawn on top), so the edge never shows.
      if (rt.bitmapOverlap > 0) { const w = t.tex.width * Math.abs(t.m[0]); if (w > 0) sp.scale.x *= (w + rt.bitmapOverlap) / w; }
      this.sprite.visible = false;
      this.addChild(sp);
      this.bmp = sp;
    }
    // Fill-only shapes listed in rt.vectorShapes are drawn as vector Graphics instead of a bitmap,
    // for shapes a game scales hugely (a 1 px tall bar stretched to a whole row would smear its
    // anti-aliased edge rows into wide gradients).
    // (review fix 2026-11-18) one drawing (GraphicsContext) per shape, shared by all its copies: Pixi
    // keeps every context that has been drawn, even after its Graphics is removed or destroyed - with
    // the big plain shapes now drawn this way (autoVector), each new copy (every screen change) added
    // one for good. A shared context is kept once per shape.
    useVector(id) {
      let ctx = vecContexts[id];
      if (!ctx) { ctx = vecContexts[id] = new PIXI.GraphicsContext(); this.drawVectorPaths(ctx, id); }
      if (this.vec) this.vec.destroy();   // (a Graphics on a shared context leaves the context alone)
      const v = new PIXI.Graphics(ctx);
      this.sprite.visible = false;
      this.addChild(v);
      this.vec = v;
    }
    // the fill-only paths of shape id drawn into g (a GraphicsContext)
    drawVectorPaths(g, id) {
      for (const m of __matchAll(LIB.shapes[id].svg, /<path([^>]*)\/>/g)) {
        const fi = /fill="rgb\((\d+),(\d+),(\d+)\)"/.exec(m[1]), d = /\sd="([^"]*)"/.exec(m[1]);
        if (!fi || !d) continue;
        const op = /fill-opacity="([\d.]+)"/.exec(m[1]);
        // the outlines of the path (each starting with M); with several (a frame: the border and the
        // hole over the stage, even-odd), the one with the biggest box is filled and the others cut out
        const subs = [];
        for (const c of __matchAll(d[1], /([MLQZ])([^MLQZ]*)/g)) {
          const n = c[2].trim() ? c[2].trim().split(/[\s,]+/).map(Number) : [];
          if (c[1] === 'M' || !subs.length) subs.push([]);
          subs[subs.length - 1].push([c[1], n]);
        }
        const area = s => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [, n] of s) for (let i = 0; i + 1 < n.length; i += 2) { x0 = Math.min(x0, n[i]); x1 = Math.max(x1, n[i]); y0 = Math.min(y0, n[i + 1]); y1 = Math.max(y1, n[i + 1]); } return (x1 - x0) * (y1 - y0) || 0; };
        const outer = subs.length > 1 ? subs.reduce((a, b) => (area(b) > area(a) ? b : a)) : subs[0];
        const trace = s => {
          for (const [cmd, n] of s) {
            if (cmd === 'M') g.moveTo(n[0], n[1]);
            else if (cmd === 'L') g.lineTo(n[0], n[1]);
            else if (cmd === 'Q') g.quadraticCurveTo(n[0], n[1], n[2], n[3]);
            else g.closePath();
          }
        };
        trace(outer);
        g.fill({ color: (+fi[1] << 16) | (+fi[2] << 8) | +fi[3], alpha: op ? +op[1] : 1 });
        for (const s of subs) if (s !== outer) { trace(s); g.cut(); }
      }
    }
    // Stroke-only shapes listed in rt.hairlineShapes are drawn with lines 1 stage pixel wide
    // whatever the shape's scale, as Flash shows thin lines in hugely / unevenly scaled shapes
    // (a bitmap of the shape would smear them into wide bands).
    useHairlines(id) {
      const paths = [];
      for (const m of __matchAll(LIB.shapes[id].svg, /<path([^>]*)\/>/g)) {
        const st = /stroke="rgb\((\d+),(\d+),(\d+)\)"/.exec(m[1]), d = /\sd="([^"]*)"/.exec(m[1]);
        // (rt.snapHairlines: solid fills of the shape are drawn here too, snapped like the lines)
        const fl = rt.snapHairlines && /\sfill="rgb\((\d+),(\d+),(\d+)\)"/.exec(m[1]);
        if (!(st || fl) || !d) continue;
        const cmds = [...__matchAll(d[1], /([MLQ])([^MLQ]*)/g)].map(c => [c[1], ...c[2].trim().split(/[\s,]+/).map(Number)]);
        if (st) paths.push({ color: (+st[1] << 16) | (+st[2] << 8) | +st[3], cmds });
        else paths.unshift({ fill: (+fl[1] << 16) | (+fl[2] << 8) | +fl[3], cmds });
      }
      this.sprite.visible = false;
      if (this.hair) this.hair.g.destroy();
      const g = new PIXI.Graphics();
      this.addChild(g);
      this.hair = { g, paths };
      this.onRender = () => {
        // draw in stage space (the child undoes this shape's transform), 1 px wide
        const m = matrixTo(this, rt.stage);
        const r0 = rt.snapHairlines ? rt.app.renderer.resolution : 0;
        const hk = m.a + ',' + m.b + ',' + m.c + ',' + m.d + ',' + m.tx + ',' + m.ty + ',' + r0 + ',' + MZ.z + ',' + MZ.x + ',' + MZ.y;   // (MZ: a zoomed menu screen)
        if (hk === this.hair.key) return;  // (unchanged placement: the lines are already drawn)
        this.hair.key = hk;
        const det = m.a * m.d - m.b * m.c;
        if (!det || !isFinite(det)) { g.clear(); return; }
        g.setFromMatrix(m.clone().invert());
        g.clear();
        // opt-in rt.snapHairlines: 1 device pixel lines on device pixel centres (fills to whole
        // device pixels), as Flash draws hairlines: crisp instead of a soft 2 px line (sunshine)
        const r = rt.snapHairlines ? rt.app.renderer.resolution : 0;
        // (a zoomed menu screen - MZ: rt.stage is scaled by MZ.z and moved by MZ.x / MZ.y, so a device pixel is
        // 1 / (r * MZ.z) of a stage pixel, and the grid is shifted)
        const z = MZ.z, sn = (v, o, t) => r ? ((Math.round((v * z + t) * r - o) + o) / r - t) / z : v;
        let off = 0;
        const P = (x, y) => [sn(m.a * x + m.c * y + m.tx, off, MZ.x), sn(m.b * x + m.d * y + m.ty, off, MZ.y)];
        for (const p of paths) {
          off = p.fill !== undefined ? 0 : 0.5;
          for (const c of p.cmds) {
            if (c[0] === 'M') g.moveTo(...P(c[1], c[2]));
            else if (c[0] === 'L') g.lineTo(...P(c[1], c[2]));
            else g.quadraticCurveTo(...P(c[1], c[2]), ...P(c[3], c[4]));
          }
          if (p.fill !== undefined) g.fill({ color: p.fill });
          else g.stroke({ width: (r ? 1 / r : 1) / z, color: p.color });
        }
      };
    }
  }

  // Text field (DefineEditText). Shows its bound variable, or .text when it has none.
  // Embedded fonts use glyph textures; device fonts use Pixi text.
  class DynText extends PIXI.Container {
    constructor(id) {
      super();
      this.def = LIB.texts[id];
      this.textId = id;
      this.bounds4 = this.def.b;
      this.glyphs = new PIXI.Container();
      this.addChild(this.glyphs);
      this.shown = null;
      this._text = this.def.text;
      this.render(this._text);
    }
    get text() { return this.def.variable ? numToString(this.resolve()) : this._text; }
    set text(v) {
      if (this.def.variable) this.assign(v); else this._text = numToString(v);
      this.update();
    }
    scope() {
      let scope = this.parent instanceof MovieClip ? this.parent : this.parent && this.parent.flOwner;
      // (review fix 2026-11-17: a field in a button's state - its owner is the Button, which has no
      // variables: the clip the button sits on, as Button.fire does; resolve() threw every frame)
      if (scope && !(scope instanceof MovieClip)) { let p = scope.parent; while (p && !(p instanceof MovieClip)) p = p.parent; scope = p; }
      if (this.def.variable[0] === '/') scope = rt.root; // slash path from the root: "/:score", "/clip:x"
      const parts = this.def.variable.match(/\.\.|[^.:\/]+/g) || []; // keeps "../" (parent) steps
      for (let i = 0; i < parts.length - 1 && scope; i++) scope = parts[i] === '_parent' || parts[i] === '..' ? scope._parent : parts[i] === '_root' ? rt.root : scope.$[parts[i]];
      return [scope, parts[parts.length - 1]];
    }
    resolve() { const [s, k] = this.scope(); return s ? s.v[k] : undefined; }
    assign(v) { const [s, k] = this.scope(); if (s) s.v[k] = v; }
    update() {
      const s = this.def.variable ? numToString(this.resolve()) : this._text;
      if (s !== this.shown) this.render(s);
    }
    render(s) {
      this.shown = s;
      this.glyphs.removeChildren().forEach(c => c.destroy());
      const d = this.def;
      if (d.html) s = s.replace(/<br\s*\/?>|<\/p>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
      const lines = d.multiline ? s.split(/\r\n|\r|\n/) : [s.replace(/\r\n|\r|\n/g, ' ')];
      const left = d.b[0] + 2 + d.marginLeft, width = d.b[2] - d.b[0] - 4 - d.marginLeft - d.marginRight;
      const font = d.glyphs && LIB.fonts[d.font];
      if (font) {
        const k = d.size / font.em, tex = glyphTex[d.font], lh = (font.ascent + font.descent) * k + (d.leading || 0);
        lines.forEach((line, li) => {
          const row = new PIXI.Container();
          let x = 0;
          for (const ch of line) {
            const g = font.glyphs[ch];
            if (!g) { if (ch === ' ') x += d.size * 0.3; continue; }
            const sp = new PIXI.Sprite(tex[ch]);
            sp.scale.set(k / tex.res); sp.x = x + glyphRaster(g).ox * k; sp.y = glyphRaster(g).oy * k; sp.tint = d.color;   // (oy: a tail above the ascent)
            row.addChild(sp);
            x += g.adv * k;
          }
          row.x = d.align === 1 ? left + width - x : d.align === 2 ? left + (width - x) / 2 : left;
          row.y = d.b[1] + 2 + li * lh;
          this.glyphs.addChild(row);
        });
      } else {
        const name = (d.fontName || '_sans').toLowerCase();
        const family = name === '_serif' || /times|georgia|serif/.test(name) && !/sans/.test(name) ? 'Times New Roman, serif'
          : name === '_typewriter' || /courier|mono/.test(name) ? 'Courier New, monospace' : (d.fontName && !d.fontName.startsWith('_') ? `"${d.fontName}", ` : '') + 'Arial, Helvetica, sans-serif';
        const txt = new PIXI.Text({
          text: lines.join('\n'),
          style: { fontFamily: family, fontSize: d.size, fill: d.color, align: ['left', 'right', 'center', 'justify'][d.align] || 'left', wordWrap: d.wordWrap, wordWrapWidth: Math.max(1, width), lineHeight: d.size * 1.15 + (d.leading || 0) },
        });
        txt.alpha = (d.alpha != null ? d.alpha : (1));
        txt.x = d.align === 1 ? left + width - txt.width : d.align === 2 ? left + (width - txt.width) / 2 : left;
        txt.y = d.b[1] + 2;
        this.glyphs.addChild(txt);
      }
    }
  }

  // Flash key codes for button keyPress conditions
  const BUTTON_KEYS = { ArrowLeft: 1, ArrowRight: 2, Home: 3, End: 4, Insert: 5, Delete: 6, Backspace: 8, Enter: 13, ArrowUp: 14, ArrowDown: 15, PageUp: 16, PageDown: 17, Tab: 18, Escape: 19 };

  // (review fix 2026-11-17) Flash has one mouse: only the left button presses (a right or middle
  // click did too), and on a touch screen only the first finger (a second one made a dragged clip
  // jump between fingers and sent a release while the first was still down)
  // (author report 2026-11-24: sunny on a phone stopped reacting to taps) The game's finger is the first one
  // on the game itself (mainTouch), not the browser's "primary" one: a finger already on the screen elsewhere -
  // a thumb resting on its edge while holding the phone - made every tap on the game a "second finger" (Space).
  // Set in the capture listener in the input section below; cleared just after that finger's release.
  let mainTouch = null;
  const isMainTouch = e => e.pointerId === mainTouch;
  function mainPointer(e) {
    if (!e) return true;
    if (e.pointerType === 'mouse' && e.button > 0) return false;
    if (e.pointerType === 'touch' && !isMainTouch(e)) return false;
    return true;
  }

  class Button extends PIXI.Container {
    constructor(id) {
      super();
      this.charId = id;
      this.def = LIB.buttons[id];
      this.states = {};
      for (const k of ['up', 'over', 'down']) {
        const c = new PIXI.Container();
        c.flOwner = this;
        // (records are drawn in depth order, as Flash: a state may list them out of order)
        for (const r of [...this.def[k]].sort((a, b) => (a.d || 0) - (b.d || 0))) { const o = createChar(r.c); applyMatrix(o, r.m); applyColorTransform(o, r.ct); if (r.f) applyFilters(o, r.f); if (r.bl) applyBlend(o, r.bl); c.addChild(o); }
        c.visible = k === 'up';
        this.states[k] = c; this.addChild(c);
      }
      // hit area: the hit-state characters' shapes (as in Flash), tested inside their union's
      // bounds. Ports may still replace btn.hitArea with their own (e.g. a stage-sized Rectangle).
      const hitC = new PIXI.Container();
      for (const r of this.def.hit) { const o = createChar(r.c); applyMatrix(o, r.m); hitC.addChild(o); }
      const rect = boundsIn(hitC, hitC);
      const parts = hitParts(hitC);
      hitC.destroy({ children: true });
      this.bounds4 = rect ? [rect.x0, rect.y0, rect.x1, rect.y1] : [0, 0, 0, 0];
      this.hitArea = new ShapeHitArea({ x0: this.bounds4[0], y0: this.bounds4[1], x1: this.bounds4[2], y1: this.bounds4[3] }, (x, y) => pointInParts(parts, x, y));
      this.eventMode = 'static';
      this.cursor = 'pointer';
      this.flOwner = this;
      let over = false, down = false;
      const unpress = () => { if (down) { down = false; show(); } };
      unpress.btn = this;
      const show = () => { rt._btnEvt = true; for (const k in this.states) this.states[k].visible = k === (down && over ? 'down' : over ? 'over' : 'up'); };
      // DefineButtonSound: sounds on the idle->over (rollOver), over->idle (rollOut),
      // over->down (press) and down->over (release) state changes
      const snd = ev => { const e = this.def.sounds && this.def.sounds[ev]; if (e && !detached(this)) startTimelineSound(e); };
      this.on('pointerover', () => { over = true; show(); if (!down) snd('rollOver'); this.fire(down ? 'dragOver' : 'rollOver'); });
      this.on('pointerout', () => { over = false; show(); if (!down) snd('rollOut'); this.fire(down ? 'dragOut' : 'rollOut'); });
      this.on('pointerdown', e => { if (!mainPointer(e) || rt._blockPress) return; down = true; prunePressed(); unpress.touch = e.pointerType === 'touch'; pressedBtns.add(unpress); show(); snd('press'); this.fire('press'); });   // (_blockPress: the instruction guard)
      // (review fix 2026-11-22: releases only from the pressing pointer, as presses - a second finger's lift released a held button)
      this.on('pointerupoutside', e => { if (!mainPointer(e)) return; pressedBtns.delete(unpress); const was = down; down = false; show(); if (was && !rt._blockRelease && !rt._guardRelease) this.fire('releaseOutside'); });
      this.on('pointerup', e => { if (!mainPointer(e)) return; pressedBtns.delete(unpress); const was = down; down = false; show(); if (was && !rt._blockRelease && !rt._guardRelease) { snd('release'); this.fire('release'); } });
      this.simPress = () => { snd('press'); this.fire('press'); };   // (rt.extraFingerButtons)
      // (tap anywhere, see rt.advance) a click on this button, as a press and release on it would make
      this.simClick = () => { snd('press'); this.fire('press'); if (detached(this)) return; snd('release'); this.fire('release'); };
    }
    fire(ev) {
      // per-instance handlers (AS2 btn.onRelease = ..., AS3 addEventListener on a SimpleButton):
      // btn.onPress / onRelease / onRollOver / onRollOut / onReleaseOutside / onDragOver / onDragOut.
      // btn.enabled = false turns them off (symbol actions in rt.buttonActions still run).
      if ((ev === 'release' || ev === 'releaseOutside') && detached(this)) return;   // (review fix 2026-11-28/29: a button its press took away isn't released)
      const inst = ev.startsWith('key:') ? null : this['on' + ev[0].toUpperCase() + ev.slice(1)];
      const a = rt.buttonActions[this.charId];
      const fn = !a ? null : typeof a === 'function' ? (ev === 'release' ? a : null) : a[ev];
      if (!fn && !(inst && this.enabled !== false)) return;
      if (ev === 'press' || ev === 'release' || ev === 'releaseOutside') rt._touchActed = true;   // (tap anywhere: a button did something)
      restoreLogical();
      let owner = this.parent;
      while (owner && !(owner instanceof MovieClip)) owner = owner.flOwner && owner.flOwner !== owner ? owner.flOwner : owner.parent;
      // (review fix 2026-11-29: a handler's error is reported and the rest goes on - flushQueue / commitLogical below
      // were skipped, and the next restoreLogical undid the moves earlier handlers made)
      try { if (fn) fn(this, owner); } catch (err) { reportScriptError(err, 'button ' + this.charId + ' ' + ev); }
      try { if (inst && this.enabled !== false && !detached(this)) inst.call(this, this, owner); } catch (err) { reportScriptError(err, 'button ' + this.charId + ' on' + ev); }
      flushQueue();
      commitLogical();
      // the action may have replaced or moved buttons under the (unmoved) mouse: Flash shows the
      // new button's over state at once, Pixi only re-hit-tests on the next pointer move
      if (!ev.startsWith('roll') && !ev.startsWith('drag')) rt._hoverRecheck = 2;
    }
  }

  function createChar(id, ratio) {
    if (LIB.morphs && LIB.morphs[id]) return new ShapeObj(LIB.morphs[id][(ratio != null ? ratio : (0))] || Object.values(LIB.morphs[id])[0]);
    if (LIB.sprites[id]) return new MovieClip(id);
    if (LIB.shapes[id]) return new ShapeObj(id);
    if (LIB.texts[id]) return new DynText(id);
    if (LIB.buttons[id]) return new Button(id);
    console.warn('unknown character', id);
    return new PIXI.Container();
  }

  // axis-aligned bounds of `root`'s content in the space of `space`
  function boundsIn(root, space, shapeRects) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const add = (o, b) => {
      const m = matrixTo(o, space);
      let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
      for (const [px, py] of [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]]) {
        const x = m.a * px + m.c * py + m.tx, y = m.b * px + m.d * py + m.ty;
        if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y;
      }
      if (shapeRects) shapeRects.push([bx0, by0, bx1, by1]);
      x0 = Math.min(x0, bx0); y0 = Math.min(y0, by0); x1 = Math.max(x1, bx1); y1 = Math.max(y1, by1);
    };
    const visit = (o) => {
      if (o instanceof Button) { if (o.bounds4) add(o, o.bounds4); return; }
      if (o.bounds4 && !(o instanceof MovieClip)) { add(o, o.bounds4); return; }
      if (o instanceof PIXI.Graphics) { const b = o.getLocalBounds(); if (b.width || b.height) add(o, [b.minX, b.minY, b.maxX, b.maxY]); return; }
      for (const c of o.children) visit(c);
    };
    visit(root);
    return x0 === Infinity ? null : { x0, y0, x1, y1 };
  }

  // Exact hitTest(x, y, true) (opt-in: rt.shapeHitTest = true): is the stage point inside the
  // filled area (or a stroke) of one of the shapes under `root`? Uses the shapes' SVG paths.
  const shapePaths = {};
  let hitCtx = null;
  function pathsOf(id) {
    if (shapePaths[id]) return shapePaths[id];
    const out = [];
    const s = LIB.shapes[id];
    if (s) for (const m of __matchAll(s.svg, /<path([^>]*)\/>/g)) {
      const d = /\sd="([^"]*)"/.exec(m[1]);
      if (!d) continue;
      const sw = /stroke-width="([\d.]+)"/.exec(m[1]);
      const filled = !/fill="none"/.test(m[1]);
      out.push({ p: new Path2D(d[1]), fill: filled, stroke: /stroke="/.test(m[1]) && sw ? +sw[1] : 0 });
    }
    return (shapePaths[id] = out);
  }
  // is the point (in the shape's own coordinates) inside one of the shape's fills or strokes?
  // (a shape without paths counts by its bounds)
  function pointInShape(id, lx, ly) {
    const ps = pathsOf(id);
    if (!ps.length) { const t = textures[id], b = t && t.b; return !!b && lx >= b[0] && lx <= b[2] && ly >= b[1] && ly <= b[3]; }
    (hitCtx || (hitCtx = document.createElement('canvas').getContext('2d')));
    return ps.some(q => (q.fill && hitCtx.isPointInPath(q.p, lx, ly, 'evenodd')) ||
      (q.stroke && (hitCtx.lineWidth = q.stroke, hitCtx.isPointInStroke(q.p, lx, ly))));
  }
  function pointInShapes(root, x, y) {
    const visit = o => {
      if (o instanceof ShapeObj) {
        const m = matrixTo(o, rt.stage);
        const det = m.a * m.d - m.b * m.c;
        if (!det) return false;
        const lx = (m.d * (x - m.tx) - m.c * (y - m.ty)) / det, ly = (m.a * (y - m.ty) - m.b * (x - m.tx)) / det;
        return pointInShape(o.shapeId, lx, ly);
      }
      if (o instanceof Button || o instanceof DynText) {
        const r = boundsIn(o, rt.stage);
        return !!r && x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;
      }
      return o.children.some(visit);
    };
    return visit(root);
  }

  // Mouse hit areas as in Flash: a button reacts only where its hit-state shapes are filled (or
  // stroked), and a clip with onPress/onRelease/... handlers only where its content is, not
  // anywhere in their bounding boxes (e.g. pig's round jump button reacted just outside the
  // circle). Pixi calls hitArea.contains(x, y) with the pointer in the object's own coordinates;
  // the box (the Rectangle part) is tested first, so the exact test only runs inside it.
  class ShapeHitArea extends PIXI.Rectangle {
    constructor(r, test) { super(); this.setBounds(r); this.test = test; }
    setBounds(r) { this.x = r.x0; this.y = r.y0; this.width = r.x1 - r.x0; this.height = r.y1 - r.y0; }
    contains(x, y) { return super.contains(x, y) && this.test(x, y); }
  }
  const inBox = (b, x, y) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3];
  // A button's hit state, flattened at creation: its shapes with the matrix from the
  // button's coordinates into theirs, and boxes for text fields / bitmaps-without-paths / drawings.
  function hitParts(root) {
    const out = [];
    const visit = o => {
      if (!o.visible) return;
      if (o instanceof ShapeObj || o instanceof Button) {
        const m = matrixTo(o, root);
        if (!(m.a * m.d - m.b * m.c)) return;
        m.invert();
        if (o instanceof ShapeObj) { if (o.bounds4) out.push({ id: o.shapeId, m }); } else out.push({ area: o.hitArea, m });
        return;
      }
      if (o instanceof DynText || (o.bounds4 && !(o instanceof MovieClip)) || o instanceof PIXI.Graphics) {
        const r = boundsIn(o, root);
        if (r) out.push({ b: [r.x0, r.y0, r.x1, r.y1] });
        return;
      }
      for (const c of o.children) visit(c);
    };
    visit(root);
    return out;
  }
  function pointInParts(parts, x, y) {
    for (const p of parts) {
      if (p.b) { if (inBox(p.b, x, y)) return true; continue; }
      const m = p.m, lx = m.a * x + m.c * y + m.tx, ly = m.b * x + m.d * y + m.ty;
      if (p.area ? p.area.contains(lx, ly) : pointInShape(p.id, lx, ly)) return true;
    }
    return false;
  }
  // is the point (in o's coordinates) on o's visible content? Shapes exactly, buttons and nested
  // button-clips by their own hit areas, text fields by their boxes; clipDepth masks limit their group.
  function pointInContent(o, x, y) {
    let maskKid = null;
    if (o.mask) {
      // (review fix 2026-11-29, round 5: in canvas mode o.mask is the stage Graphics - its source is the child)
      const mref = o.mask.flCanvasMask ? o.mask.flCanvasMask.src : o.mask;
      maskKid = o.children.find(c => c === mref || c === mref.parent) || null;
      if (maskKid && !pointInContent({ children: [maskKid] }, x, y)) return false;
    }
    for (const c of o.children) {
      if (!c.visible || c === maskKid) continue;
      const m = localMatrix(c), det = m.a * m.d - m.b * m.c;
      if (!det) continue;
      const lx = (m.d * (x - m.tx) - m.c * (y - m.ty)) / det, ly = (m.a * (y - m.ty) - m.b * (x - m.tx)) / det;
      if (c instanceof ShapeObj) { if (c.bounds4 && pointInShape(c.shapeId, lx, ly)) return true; continue; }
      if (c.hitArea && c.hitArea.contains) { if (c.hitArea.contains(lx, ly)) return true; continue; }
      if (c instanceof DynText || (c.bounds4 && !(c instanceof MovieClip))) { if (c.bounds4 && inBox(c.bounds4, lx, ly)) return true; continue; }
      if (c instanceof PIXI.Graphics) { if (c.containsPoint(new PIXI.Point(lx, ly))) return true; continue; }
      if (c.children && c.children.length && pointInContent(c, lx, ly)) return true;
    }
    return false;
  }

  const toRGB = c => [(c >> 16) & 255, (c >> 8) & 255, c & 255];

  // ---------------------------------------------------------------- AS3 support
  // rt.classes[className] = (mc, ...args) => {} is the class hook: it runs for every clip of a
  // symbol whose linked class (LIB.classes) is className, and for rt.create(className, ...args).
  function runClassHook(mc, args) {
    const cls = mc._className || (LIB.classes && LIB.classes[mc.charId === 'main' ? 0 : mc.charId]);
    if (!cls) return;
    mc._className = cls;
    const hook = rt.classes[cls];
    if (hook) hook(mc, ...(args || []));
  }
  function onStage(o) {
    for (let p = o; p; p = p.parent) if (p === rt.stage) return true;
    return false;
  }
  function detachAS(child) {
    const p = child._parent;
    if (p) {
      for (const [d, cur] of p.timeline) if (cur.obj === child) { p.timeline.delete(d); p._maskDirty = true; }
      for (const [d, m] of p.dynamic) if (m === child) p.dynamic.delete(d);
      relinkName(p, child._name);
    }
    if (child.parent) child.parent.removeChild(child);
  }
  function eachClipAS(o, fn) {
    if (o instanceof MovieClip) fn(o);
    for (const c of o.children) if (c instanceof MovieClip || c.flOwner) eachClipAS(c, fn);
  }
  function setRemovedAS(mc, flag) {
    eachClipAS(mc, m => { m.removed = flag; if (flag && rt.drag && rt.drag.mc === m) rt.drag = null; });
  }
  function fireAddedAS(o) { eachClipAS(o, m => { if (m.onAddedToStage && !m.removed) m.onAddedToStage.call(m, m); }); }
  function fireRemovedAS(o) { eachClipAS(o, m => { if (m.onRemovedFromStage) m.onRemovedFromStage.call(m, m); }); }
  const IS_AS3 = !!(LIB.classes && Object.keys(LIB.classes).length);
  // AS3 ENTER_FRAME order (opt-in: rt.enterFrameOrder = 'registration', set in game.js before
  // rt.boot). AS3 dispatches ENTER_FRAME to objects in the order they first got a listener, not
  // in display-list order. Checked in Ruffle: an object keeps its place while it lives, also
  // after its listener is removed and added again (e.g. the document class on replay); objects
  // that get their first listener during the dispatch wait until the next frame; a listener
  // removed before its turn is not called. A destroyed clip leaves the list (it could never be
  // registered again anyway). (review fix 2026-11-22: was weak references - WeakRef is ES2021, missing
  // in Safari before 14.1, where the five games using this order stopped at their first frame)
  const efOrder = [];

  // Name lookups (mc.$[name], paths, tellTarget): when several children share a name, Flash/Ruffle
  // find the one with the lowest depth (timeline depths come before script depths), whatever the
  // creation order; removing it exposes the next one (probe: work/_dupname). relinkName points
  // p.$[name] at that child again after any placement, removal, depth or name change.
  function relinkName(p, name) {
    if (!p || !name) return;
    let best = null, bd = Infinity;
    for (const [, cur] of p.timeline) { const o = cur.obj; if (o._name === name && !o.removed && o._depth < bd) { best = o; bd = o._depth; } }
    for (const [, o] of p.dynamic) if (o._name === name && !o.removed && o._depth < bd) { best = o; bd = o._depth; }
    if (best) p.$[name] = best; else delete p.$[name];
  }
  function isLinked(p, o) {
    if (o._depth !== undefined && p.dynamic.get(o._depth) === o) return true;
    for (const [, cur] of p.timeline) if (cur.obj === o) return true;
    return false;
  }

  // a number for a clip property write, or null when Flash ignores the write (see "Flash properties")
  // (AS3 SWFs keep the old coercion: _x/_y to 0, the rest unchanged)
  function propNum(v, kind) {
    const ver = LIB.stage.version || 6;
    if (ver >= 9) return kind === 'xy' ? +v || 0 : v;
    if (v === undefined || v === null) return kind === 'rot' && ver < 5 ? 0 : null;
    v = +v;
    return v === v ? v : ver < 5 ? 0 : null;
  }
  class MovieClip extends PIXI.Container {
    constructor(charId, def) {
      super();
      this._seq = ++clipSeq;
      const newArgs = rt._newArgs; rt._newArgs = null; // constructor arguments from rt.create
      if (rt._newClass) { this._className = rt._newClass; rt._newClass = null; }
      this.charId = charId;
      this.def = def || LIB.sprites[charId] || { frames: [[]], labels: {}, sounds: {} };
      this.sortableChildren = true;
      this.v = {};           // ActionScript variables of this clip
      this.$ = {};           // named child instances
      this.timeline = new Map(); // depth -> { p: placeId, obj }
      this.maskGroups = new Map();
      this.dynamic = new Map();  // script depth -> clip
      this.onEnterFrame = null;
      this.onMouseDown = null;
      this.onMouseUp = null;
      this.onMouseMove = null;
      this.playing = true;
      this.removed = false;
      this.justCreated = true;
      this._frame = 0;
      this._scripted = false;
      this.__name = '';
      this.gotoFrame(1, false);
      // AS3 class hook: the symbol's linked class runs after the clip's first frame is built
      // (named children exist) and before its frame-1 script (the root's hook runs in rt.start)
      if (charId !== 'main') runClassHook(this, newArgs);
    }

    // ---- Flash properties
    // writes Flash ignores (Ruffle probe work/_nanprop): undefined/null always (SWF 4 _rotation: 0),
    // and from SWF 5 also values that are not numbers (NaN); SWF 4 turns those into 0
    // a removed clip reads as undefined, like a dangling reference in Flash
    // (opt-in rt.twipPositions: _x/_y are kept in whole twips, 1/20 px, truncated toward zero as
    // Flash/Ruffle store them, so scripts that read positions back see the same values)
    get _x() { return this.removed ? undefined : this.x; } set _x(v) { if ((v = propNum(v, 'xy')) === null) return; this.x = rt.twipPositions ? Math.trunc(v * 20) / 20 : v; this._scripted = true; }
    get _y() { return this.removed ? undefined : this.y; } set _y(v) { if ((v = propNum(v, 'xy')) === null) return; this.y = rt.twipPositions ? Math.trunc(v * 20) / 20 : v; this._scripted = true; }
    get _xscale() { return this.scale.x * 100; } set _xscale(v) { if ((v = propNum(v)) === null) return; this.scale.x = v / 100; this._scripted = true; }
    get _yscale() { return this.scale.y * 100; } set _yscale(v) { if ((v = propNum(v)) === null) return; this.scale.y = v / 100; this._scripted = true; }
    get _rot() { return this.angle; } set _rot(v) { if ((v = propNum(v, 'rot')) === null) return; this.angle = v; this._scripted = true; }
    get _alpha() { return this.alpha * 100; } set _alpha(v) { if ((v = propNum(v)) === null) return; this.alpha = v / 100; this._scripted = true; }
    get _visible() { return this.visible; } set _visible(v) { if (typeof v === 'boolean') { this.visible = v; return; } const n = propNum(v); if (n !== null) this.visible = typeof v === 'string' ? !!n : !!v; }
    // setProperty(clip, _name, n): the parent's name lookups follow the new name
    get _name() { return this.__name; }
    set _name(v) {
      const old = this.__name; this.__name = v;
      const p = this._parent;
      if (p && old !== v && isLinked(p, this)) { relinkName(p, old); relinkName(p, v); }
    }
    get _currentframe() { return this._frame; }
    get _totalframes() { return this.def.frames.length; }
    get _parent() { let p = this.parent; while (p && !(p instanceof MovieClip)) p = p.flOwner && p.flOwner !== p ? p.flOwner : p.parent; return p; }
    get _xmouse() { return this.toLocal(new PIXI.Point(rt.mouse.x, rt.mouse.y), rt.stage).x; }
    get _ymouse() { return this.toLocal(new PIXI.Point(rt.mouse.x, rt.mouse.y), rt.stage).y; }
    // _width/_height: bounds in the parent's space, like Flash
    get _width() { const r = boundsIn(this, this.parent); return r ? r.x1 - r.x0 : 0; }
    // (review fix 2026-11-22: a NaN / undefined write is ignored, as in Flash - it set the scale to NaN;
    // and a clip squashed to 0 can be sized again, from its size at scale 1 - it stayed at 0 for good)
    set _width(v) {
      v = +v; if (!isFinite(v)) return;
      const w = this._width;
      if (w) { this.scale.x *= v / w; this._scripted = true; return; }
      const sx = this.scale.x; this.scale.x = 1; const w1 = this._width;
      this.scale.x = w1 ? v / w1 : sx; this._scripted = true;
    }
    get _height() { const r = boundsIn(this, this.parent); return r ? r.y1 - r.y0 : 0; }
    set _height(v) {
      v = +v; if (!isFinite(v)) return;
      const h = this._height;
      if (h) { this.scale.y *= v / h; this._scripted = true; return; }
      const sy = this.scale.y; this.scale.y = 1; const h1 = this._height;
      this.scale.y = h1 ? v / h1 : sy; this._scripted = true;
    }

    // ---- playback
    play() { this.playing = true; }
    stop() { this.playing = false; }
    // (review fix 2026-11-22: frame numbers are whole, as in Flash - 2.5 emptied the clip and stepped
    // through 3.5, 4.5 ...; and a removed clip - a stale reference - ignores gotos: it rebuilt its frame,
    // running its new children's frame scripts and sounds)
    frameOf(f) { const n = typeof f === 'string' ? (this.def.labels[f] || (isFinite(+f) ? +f : undefined)) : f; return typeof n === 'number' ? Math.floor(n) : n; }
    gotoAndPlay(f) { if (this.removed && !IS_AS3) return;   // (review fix 2026-11-22: AS3 - a clip off the display list still takes gotos)
    const n = this.frameOf(f); if (n) { this.gotoFrame(n, true); this.playing = true; } }
    gotoAndStop(f) { if (this.removed && !IS_AS3) return; const n = this.frameOf(f); if (n) { this.gotoFrame(n, true); this.playing = false; } }
    nextFrame() { this.gotoAndStop(Math.min(this._frame + 1, this._totalframes)); }
    prevFrame() { this.gotoAndStop(Math.max(this._frame - 1, 1)); }

    advance() {
      if (!this.playing || this.removed) return;
      const total = this._totalframes;
      if (total <= 1) return;
      const next = this._frame >= total ? 1 : this._frame + 1;
      this.gotoFrame(next, next !== this._frame + 1);
    }

    gotoFrame(n, jump) {
      n = Math.max(1, Math.min(n, this._totalframes));
      if (jump && n === this._frame) return; // goto to the current frame is a no-op
      if (jump) this.__goto = true; // (render interpolation: see gotoSnaps)
      const qi = rt.queue.length;
      const list = this.def.frames[n - 1] || [];
      const keep = new Set();
      for (const e of list) {
        const cur = this.timeline.get(e.d);
        if (cur && cur.p === e.p) {
          keep.add(e.d);
          if ((e.u || jump) && !cur.obj._scripted) { this.placeProps(cur.obj, e); if (jump) cur.obj.__jump = true; }
          if (e.r !== undefined && cur.obj instanceof ShapeObj) cur.obj.setShape(LIB.morphs[e.c][e.r]);
        }
      }
      // remove timeline objects not present in the target frame
      let removedAny = false;
      for (const [d, cur] of this.timeline) {
        if (!keep.has(d)) { this.removeTimelineObj(cur.obj); this.timeline.delete(d); relinkName(this, cur.obj._name); removedAny = true; }
      }
      // create new objects
      let created = false;
      for (const e of list) {
        if (keep.has(e.d)) continue;
        const li = rt.queue.length; // (Flash order: the new clip's load runs before its frame 1)
        const obj = createChar(e.c, e.r);
        obj._cid = e.c;
        obj.zIndex = TIMELINE_DEPTH + e.d;
        obj._depth = e.d - 16384;
        if (e.n) { obj._name = e.n; this.$[e.n] = obj; }
        this.placeProps(obj, e);
        obj._scripted = false;
        this.addChild(obj);
        this.timeline.set(e.d, { p: e.p, obj, clip: e.clip });
        if (e.n) relinkName(this, e.n);
        if (e.ev && obj instanceof MovieClip) { obj._pid = e.p; if (rt.clipEvents[e.p] && rt.clipEvents[e.p].load) rt.queue.splice(flashOrder() ? li : rt.queue.length, 0, loadEntry(obj)); }
        created = true;
        if (IS_AS3 && obj instanceof MovieClip) ((this._newKids || (this._newKids = []))).push(obj);
      }
      // (mask groups follow the timeline's membership: regrouped only when it changed - every frame
      // rebuilt them, a full scene instruction rebuild per game frame in WebGL)
      if (created || removedAny || this._maskDirty) { this._maskDirty = false; this.updateMasks(); }
      if (this._newKids) { const kids = this._newKids; this._newKids = null; if (onStage(this)) kids.forEach(fireAddedAS); }
      this._frame = n;
      const snd = this.def.sounds && this.def.sounds[n];
      if (snd && !this.removed) snd.forEach(s => (rt.onStartSound ? rt.onStartSound(s, this) : startTimelineSound(s)));   // (not for a clip already removed)
      queueFrameScript(this, qi);
    }

    placeProps(obj, e) {
      applyMatrix(obj, e.m);
      if (!obj._ctScripted) applyColorTransform(obj, e.ct);
      if (!obj._fxScripted && (e.f || obj._fx)) applyFilters(obj, e.f);
      if (e.bl || obj._bl) applyBlend(obj, e.bl);
    }

    removeTimelineObj(obj) {
      if (obj._name && this.$[obj._name] === obj) delete this.$[obj._name];
      if (obj instanceof MovieClip) { clipEvent(obj, 'unload'); obj.markRemoved(); }
      obj.parent && obj.parent.removeChild(obj);
    }

    // clipDepth masks: group the masked depths under a container masked by the mask object
    updateMasks() {
      for (const [, g] of this.maskGroups) {
        while (g.children.length) { const c = g.children[0]; this.addChild(c); }
        releaseMask(g.mask); g.mask = null; g.destroy();
      }
      this.maskGroups.clear();
      for (const [d, cur] of this.timeline) {
        if (!cur.clip) continue;
        const g = new PIXI.Container();
        g.flOwner = this;
        g.sortableChildren = true;
        g.zIndex = TIMELINE_DEPTH + d;
        this.addChild(g);
        g.addChild(cur.obj);
        for (const [d2, c2] of this.timeline) if (d2 > d && d2 <= cur.clip) g.addChild(c2.obj);
        // use the shape's sprite itself so Pixi does an alpha mask rather than a rectangle, masking
        // by the alpha channel: Pixi's default is the red channel, so a mask drawn in a dark or
        // bluish color showed the masked content partly transparent (Flash masks by coverage)
        g.setMask(maskFor(cur.obj));
        if (g.mask && g.mask.flCanvasMask) g.mask.flCanvasMask.owner = g;
        this.maskGroups.set(d, g);
      }
    }

    // ---- script API: clips
    attachMovie(linkage, name, depth, init) {
      const id = LIB.exports[linkage];
      if (!id) return undefined;
      const mc = new MovieClip(id);
      this.placeDynamic(mc, name, depth);
      if (init) for (const k in init) mc[k] = init[k];
      return mc;
    }
    createEmptyMovieClip(name, depth) {
      const mc = new MovieClip(null);
      this.placeDynamic(mc, name, depth);
      return mc;
    }
    duplicateMovieClip(name, depth, init) {
      const p = this._parent;
      if (!p) return undefined;
      const li = rt.queue.length;
      const mc = new MovieClip(this.charId, this.def);
      mc.setFromMatrix(localMatrix(this));
      mc.alpha = this.alpha; mc.tint = this.tint; // not _visible: Flash copies are visible (work/_dupvis)
      // (review fix 2026-11-17: the colour transform now applied - also one from the timeline, which
      // _ct (script-set only) missed: copies of a clip placed faded or tinted came out at full colour)
      if (this._ctNow || this._ct) { applyColorTransform(mc, this._ctNow || this._ct); mc.alpha = this.alpha; }   // (_alpha may have been set since)
      mc._pid = this._pid;
      p.placeDynamic(mc, name, depth);
      if (init) for (const k in init) mc[k] = init[k];
      if (mc._pid && rt.clipEvents[mc._pid] && rt.clipEvents[mc._pid].load) rt.queue.splice(flashOrder() ? li : rt.queue.length, 0, loadEntry(mc));
      return mc;
    }
    get onEnterFrame() { return this._oef; }
    set onEnterFrame(f) {
      this._oef = f;
      if (f && !this._efIn && rt.enterFrameOrder === 'registration') { this._efIn = true; efOrder.push(this); }
    }
    placeDynamic(mc, name, depth) {
      const old = this.dynamic.get(depth);
      if (old) old.removeMovieClip();
      mc._depth = depth; mc.zIndex = depth;
      this.dynamic.set(depth, mc);
      mc._name = name;
      relinkName(this, name);
      this.addChild(mc);
    }
    removeMovieClip() {
      const p = this._parent;
      if (!p || this.removed || this._depth === undefined || p.dynamic.get(this._depth) !== this) return;
      p.dynamic.delete(this._depth);
      clipEvent(this, 'unload');
      this.markRemoved();
      relinkName(p, this._name);
      this.parent.removeChild(this);
    }
    markRemoved() {
      this.removed = true;
      this.onEnterFrame = null;
      this.onMouseDown = this.onMouseUp = this.onMouseMove = null;
      if (rt.drag && rt.drag.mc === this) rt.drag = null;
      for (const c of this.children) if (c instanceof MovieClip) c.markRemoved();
      for (const [, g] of this.maskGroups) for (const c of g.children) if (c instanceof MovieClip) c.markRemoved();
    }
    getDepth() { return this._depth; }

    // ---- script API: AS3 display list (see "ActionScript 3 games" in tools/PORTING.md)
    // addChildAS(child): child goes on top of all this clip's children (script depth one above
    // the highest in use); re-adding a child of this clip moves it to the top, and a child of
    // another clip is moved here. When this clip is on the stage, onAddedToStage(mc) runs for
    // the child and each clip under it (parents first), as AS3's ADDED_TO_STAGE.
    addChildAS(child) {
      const wasOn = onStage(child);
      detachAS(child);
      let top = -1;
      for (const d of this.dynamic.keys()) if (d > top) top = d;
      child._depth = top + 1; child.zIndex = top + 1;
      this.dynamic.set(top + 1, child);
      relinkName(this, child._name);
      this.addChild(child);
      if (child instanceof MovieClip && child.removed) setRemovedAS(child, false);
      // (review fix 2026-11-22: a re-added clip whose handler left efOrder - pruned while it was off the
      // list - is listed again, at the end)
      if (rt.enterFrameOrder === 'registration' && child instanceof MovieClip) {
        eachClipAS(child, c => { if (c._oef && !c._efIn && !c.removed) { c._efIn = true; efOrder.push(c); } });
      }
      reattachCanvasState(child);
      // (review fix 2026-11-26: its screen-wide fade rectangles listed again - screenFade lets go of shapes off the
      // stage, and a shape is listed only when its picture is set; a fade clip made, or taken off, and added later
      // stayed inside the stage)
      (function walk(o) {
        if (o instanceof ShapeObj) { if (o.shapeId != null && coverInfo(o.shapeId)) coverShapes.add(o); return; }
        for (const c of o.children || []) walk(c);
      })(child);
      if (!wasOn && onStage(this)) fireAddedAS(child);
      return child;
    }
    // removeChildAS(child): takes it off the display list (its handlers stay, as in AS3, but a
    // clip off the display list gets no enterFrame / mouse events); onRemovedFromStage(mc) runs
    // for the child and each clip under it. It can be added again with addChildAS.
    removeChildAS(child) {
      if (!child || child._parent !== this) return child;
      const wasOn = onStage(child);
      detachAS(child);
      if (child instanceof MovieClip) { if (wasOn) fireRemovedAS(child); setRemovedAS(child, true); }
      return child;
    }
    removeAllChildrenAS() {
      for (const [, cur] of [...this.timeline]) this.removeChildAS(cur.obj);
      for (const [, c] of [...this.dynamic]) this.removeChildAS(c);
    }
    get numChildrenAS() { return this.timeline.size + this.dynamic.size; }
    // swapDepths(depth) or swapDepths(otherClip). A swapped timeline clip becomes script-managed.
    swapDepths(target) {
      const p = this._parent;
      if (!p) return;
      const detach = mc => {
        for (const [d, cur] of p.timeline) if (cur.obj === mc) { p.timeline.delete(d); mc._scripted = true; p._maskDirty = true; }
        for (const [d, m] of p.dynamic) if (m === mc) p.dynamic.delete(d);
        // (review fix 2026-11-17: masks are regrouped on the parent's next frame change - a stopped
        // parent never had one, and the swapped clip stayed inside its old mask group)
        if (p._maskDirty) Promise.resolve().then(() => { if (p._maskDirty && !p.removed) { p._maskDirty = false; p.updateMasks(); } });
      };
      const place = (mc, depth) => { mc._depth = depth; mc.zIndex = depth < 0 ? TIMELINE_DEPTH + depth + 16384 : depth; p.dynamic.set(depth, mc); };
      if (target instanceof MovieClip) {
        const d1 = this._depth, d2 = target._depth;
        detach(this); detach(target);
        place(this, d2); place(target, d1);
        relinkName(p, this._name); relinkName(p, target._name);
      } else {
        const other = p.dynamic.get(target);
        const mine = this._depth;
        detach(this);
        if (other && other !== this) { detach(other); place(other, mine); }
        place(this, target);
        relinkName(p, this._name); if (other && other !== this) relinkName(p, other._name);
      }
    }

    // ---- script API: geometry
    getRect(space) { return boundsIn(this, space || rt.stage); }
    getBounds(space) {
      const r = boundsIn(this, space === undefined ? this : space === rt.root ? rt.root : space);
      return r ? { xMin: r.x0, yMin: r.y0, xMax: r.x1, yMax: r.y1 } : { xMin: 6710886.4, yMin: 6710886.4, xMax: 6710886.4, yMax: 6710886.4 };
    }
    // (review fix 2026-11-22: Stage coordinates, as in Flash - they used _root's, wrong once the root clip
    // is moved: the menu's icons, root._x shifted on narrow screens, popped up at the wrong spot)
    localToGlobal(pt) { const m = matrixTo(this, rt.stage); const x = pt.x, y = pt.y; pt.x = m.a * x + m.c * y + m.tx; pt.y = m.b * x + m.d * y + m.ty; return pt; }
    globalToLocal(pt) { const m = matrixTo(this, rt.stage).invert(); const x = pt.x, y = pt.y; pt.x = m.a * x + m.c * y + m.tx; pt.y = m.b * x + m.d * y + m.ty; return pt; }
    // hitTest(clip) - bounding boxes; hitTest(x, y, shapeFlag) - stage point in bounds / in a shape's box
    hitTest(a, b, shapeFlag) {
      if (this.removed) return false;
      if (typeof a === 'number') {
        const p = rt.root ? matrixTo(rt.root, rt.stage) : new PIXI.Matrix();
        const x = p.a * a + p.c * b + p.tx, y = p.b * a + p.d * b + p.ty;
        const rects = [];
        const r = boundsIn(this, rt.stage, rects);
        if (!r) return false;
        if (!shapeFlag) return x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;
        if (rt.shapeHitTest) return x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1 && pointInShapes(this, x, y);
        return rects.some(q => x >= q[0] && x <= q[2] && y >= q[1] && y <= q[3]);
      }
      const other = a;
      if (!other || other.removed) return false;
      const r1 = this.getRect(), r2 = other.getRect ? other.getRect() : boundsIn(other, rt.stage);
      return !!(r1 && r2 && r1.x0 <= r2.x1 && r2.x0 <= r1.x1 && r1.y0 <= r2.y1 && r2.y0 <= r1.y1);
    }

    // ---- script API: dragging
    startDrag(lock, left, top, right, bottom) {
      const p = this.parent;
      const local = p.toLocal(new PIXI.Point(rt.mouse.x, rt.mouse.y), rt.stage);
      // (review fix 2026-11-22: the bounds put in order, as Flash does - left > right stuck the clip to one edge)
      const b = left !== undefined ? [+left, +top, +right, +bottom] : null;
      rt.drag = { mc: this, dx: lock ? 0 : this.x - local.x, dy: lock ? 0 : this.y - local.y, bounds: b ? [Math.min(b[0], b[2]), Math.min(b[1], b[3]), Math.max(b[0], b[2]), Math.max(b[1], b[3])] : null };
      this._scripted = true;
      updateDrag();
    }
    stopDrag() { rt.drag = null; }

    // ---- script API: color (Color object / setRGB)
    setColorTransform(ct) { this._ct = ct; this._ctScripted = true; applyColorTransform(this, ct); }
    // display filters (AS3 mc.filters = [...]): descriptors as in applyFilters, null clears.
    // A script-set list replaces the timeline's filters for this clip from then on.
    setFilters(list) { this._fxScripted = true; applyFilters(this, list); }
    setRGB(rgb) { const [r, g, b] = toRGB(rgb); this.setColorTransform([0, 0, 0, this.alpha, r, g, b, 0]); }
    // AS3 `clip.mask = maskClip` (masked by the mask's alpha channel, as Flash does when both
    // clips are cached as bitmaps; for opaque masks this equals Flash's coverage mask); null clears.
    // The mask clip stays where it is on the display list (it is not drawn itself). Pixi only
    // alpha-masks by a Sprite (a Container mask is a stencil: hard edges), so a mask clip that
    // holds a single shape masks by that shape's sprite.
    setMaskAS(m) {
      // (review fix 2026-11-22: the same mask again is left as it is - undone below, then given back to
      // Pixi, which ignores an unchanged mask: the mask shape was drawn on screen as well)
      if (m && !rt.canvasMode) {
        let t = m;
        while (!(t instanceof ShapeObj) && t.children && t.children.length === 1) t = t.children[0];
        if ((t instanceof ShapeObj ? (t.vec || t.sprite) : m) === this.mask) return;
      }
      // (review fix 2026-11-18) the shape that was the mask is drawn again (Pixi leaves a sprite mask hidden)
      const prev = this.mask;
      if (prev && prev.flIsMask) { prev.flIsMask = false; prev.renderable = true; }
      // (review fix 2026-11-22: and a vector or clip mask - Pixi keeps those out of drawing, includeInBuild)
      else if (prev && !rt.canvasMode && prev.includeInBuild === false) { prev.includeInBuild = true; prev.renderable = true; }
      releaseMask(this.mask);
      if (!m) { this.mask = null; return; }
      let o = m;
      while (!(o instanceof ShapeObj) && o.children && o.children.length === 1) o = o.children[0];
      // (review fix 2026-11-18: a shape drawn as a vector fill - rt.vectorShapes, now also the big plain
      // shapes - has an empty sprite: masking by it hid everything; its vector drawing masks instead.
      // The sprite is marked as a mask so setShape keeps it undrawn, as for timeline masks.)
      const isShape = o instanceof ShapeObj;
      // (review fix 2026-11-29, round 5: not in canvas mode - the canvas Graphics is the mask there, and unmasking left this
      // mark on, so the next setShape hid the sprite)
      if (isShape && !o.vec && !rt.canvasMode) o.sprite.flIsMask = true;
      this.setMask(rt.canvasMode ? maskFor(m) : { mask: isShape ? (o.vec || o.sprite) : hitMask(m), channel: 'alpha' });
      if (this.mask && this.mask.flCanvasMask) this.mask.flCanvasMask.owner = this;
    }

    // ---- script API: drawing (lineStyle / beginFill / moveTo / lineTo / curveTo / endFill / clear)
    get gfx() {
      this._gfxVer = (this._gfxVer || 0) + 1;  // (canvas effects: drawing changed the clip, see subtreeSig)
      if (!this._gfx) { this._gfx = new PIXI.Graphics(); this._gfx.zIndex = -1e9; this.addChild(this._gfx); this._pen = { x: 0, y: 0, path: [], fill: null, line: null }; }
      return this._gfx;
    }
    lineStyle(thickness, rgb, alpha) { this.gfx; this.flushLines(); this._pen.line = thickness === undefined ? null : { width: Math.max(thickness, 1), color: rgb || 0, alpha: alpha === undefined ? 1 : alpha / 100 }; }
    beginFill(rgb, alpha) { this.gfx; this.endFill(); this._pen.fill = { color: rgb || 0, alpha: alpha === undefined ? 1 : alpha / 100 }; this._pen.path = [['M', this._pen.x, this._pen.y]]; }
    beginGradientFill(type, colors, alphas) { this.beginFill(colors && colors[0], alphas && alphas[0]); }
    moveTo(x, y) { this.gfx; this.flushLines(); this._pen.x = x; this._pen.y = y; this._pen.path.push(['M', x, y]); }
    lineTo(x, y) { this.gfx; this._pen.path.push(['L', x, y]); this._pen.x = x; this._pen.y = y; this._dirty = true; }
    curveTo(cx, cy, x, y) { this.gfx; this._pen.path.push(['Q', cx, cy, x, y]); this._pen.x = x; this._pen.y = y; this._dirty = true; }
    // AS3 Graphics.drawRect / drawCircle (closed subpaths; filled by the current beginFill)
    drawRect(x, y, w, h) { this.moveTo(x, y); this.lineTo(x + w, y); this.lineTo(x + w, y + h); this.lineTo(x, y + h); this.lineTo(x, y); }
    drawCircle(x, y, r) {
      this.moveTo(x + r, y);
      for (let i = 1; i <= 8; i++) {
        const a = i * Math.PI / 4, m = a - Math.PI / 8;
        this.curveTo(x + r * Math.cos(m) / Math.cos(Math.PI / 8), y + r * Math.sin(m) / Math.cos(Math.PI / 8), x + r * Math.cos(a), y + r * Math.sin(a));
      }
    }
    tracePath(g) {
      for (const c of this._pen.path) {
        if (c[0] === 'M') g.moveTo(c[1], c[2]); else if (c[0] === 'L') g.lineTo(c[1], c[2]); else g.quadraticCurveTo(c[1], c[2], c[3], c[4]);
      }
    }
    endFill() {
      if (!this._gfx) return;
      const pen = this._pen, g = this._gfx;
      if (pen.fill && pen.path.length > 1) { this.tracePath(g); g.fill(pen.fill); }
      if (pen.line && pen.path.length > 1) { this.tracePath(g); g.stroke(pen.line); }
      pen.fill = null; pen.path = [['M', pen.x, pen.y]]; this._dirty = false;
    }
    // lines drawn without a fill show up at the end of the frame (Flash draws them immediately)
    flushLines() {
      if (!this._gfx || this._pen.fill) return;
      const pen = this._pen;
      if (pen.line && pen.path.length > 1) { this.tracePath(this._gfx); this._gfx.stroke(pen.line); }
      pen.path = [['M', pen.x, pen.y]]; this._dirty = false;
    }
    clear() { this._gfxVer = (this._gfxVer || 0) + 1; if (this._gfx) { this._gfx.clear(); this._pen.path = [['M', 0, 0]]; this._pen.fill = null; this._pen.line = null; this._pen.x = this._pen.y = 0; } }   // (review fix 2026-11-29, round 4: the line style too, as Flash)

    // ---- script API: button-like clips (AS2 onPress/onRelease/onRollOver/onRollOut)
    wireButtonEvents() {
      if (this._wired) return;
      this._wired = true;
      this.eventMode = 'static';
      this.cursor = this.useHandCursor === false ? 'default' : 'pointer';
      let down = false;
      const unpress = () => { down = false; };
      unpress.btn = this;
      const call = (name) => { rt._btnEvt = true; if (this[name] && !detached(this)) { if (name === 'onPress' || name === 'onRelease' || name === 'onReleaseOutside') rt._touchActed = true; restoreLogical(); try { this[name].call(this, this); } catch (err) { reportScriptError(err, name); } flushQueue(); commitLogical(); } };
      this.on('pointerover', () => call(down ? 'onDragOver' : 'onRollOver'));
      this.on('pointerout', () => call(down ? 'onDragOut' : 'onRollOut'));
      // (rt._blockPress / _blockRelease: the instruction guard - an ignored press leaves the clip unpressed)
      this.on('pointerdown', e => { if (!mainPointer(e) || rt._blockPress) return; down = true; prunePressed(); unpress.touch = e.pointerType === 'touch'; pressedBtns.add(unpress); call('onPress'); });
      this.simClick = () => { call('onPress'); if (!detached(this)) call('onRelease'); };   // (tap anywhere, see rt.advance)
      this.on('pointerup', e => { if (!mainPointer(e)) return; pressedBtns.delete(unpress); if (down) { down = false; if (!rt._blockRelease && !rt._guardRelease) call('onRelease'); } });
      this.on('pointerupoutside', e => { if (!mainPointer(e)) return; pressedBtns.delete(unpress); if (down) { down = false; if (!rt._blockRelease && !rt._guardRelease) call('onReleaseOutside'); } });
    }
  }

  // ---------------------------------------------------------------- sound
  // Sounds come from LIB.sounds (id -> { name, file }). Web Audio when the page is served over
  // http(s) (seamless loops, volume on iOS, low latency); <audio> elements from file://.
  // ---------------------------------------------------------------- pointer id normalisation
  // Firefox on Windows reports a pen as pointerType 'mouse' with a new pointerId on almost every
  // event (a press as id 35, its release as id 59, a pointerover for every new id). Pixi pairs a
  // release with the pointer that pressed (bauns' ball never let go) and sends rollOver for every
  // new pointer (cats' touched cat stood up again). There is only one mouse: every 'mouse' pointer
  // event with another id is replaced, before anything else sees it, by a copy with pointerId 1.
  // (Registered when this file loads, before Pixi's own window listeners.)
  const normalizePointer = e => {
    if (e.flNorm || e.pointerType !== 'mouse' || e.pointerId === 1 || !e.target || !e.target.dispatchEvent) return;
    e.stopImmediatePropagation();
    const c = new PointerEvent(e.type, {
      bubbles: e.bubbles, cancelable: e.cancelable, composed: e.composed, view: e.view, detail: e.detail,
      screenX: e.screenX, screenY: e.screenY, clientX: e.clientX, clientY: e.clientY, movementX: e.movementX, movementY: e.movementY,
      ctrlKey: e.ctrlKey, shiftKey: e.shiftKey, altKey: e.altKey, metaKey: e.metaKey, button: e.button, buttons: e.buttons,
      relatedTarget: e.relatedTarget, pointerId: 1, width: e.width, height: e.height, pressure: e.pressure,
      tangentialPressure: e.tangentialPressure, tiltX: e.tiltX, tiltY: e.tiltY, twist: e.twist, pointerType: 'mouse', isPrimary: true,
    });
    c.flNorm = true;
    e.target.dispatchEvent(c);
    if (c.defaultPrevented) e.preventDefault();
  };
  for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'pointerover', 'pointerout', 'pointerenter', 'pointerleave']) window.addEventListener(t, normalizePointer, true);
  // (author request 2026-11-26, every game) a finger on the page's background around the game - the bands above
  // and below it on an upright phone, beside it sideways - acts as on the game: each of its pointer events is
  // replaced, before anything else sees it, by a copy on the canvas at the nearest point of the game's edge (its
  // x kept above / below the game, its y beside it). Not with rt.touchAnywhere (stars: the mouse follows the
  // finger out there itself), nor on the page's own controls (links, the panel, notes).
  const bandPointer = e => {
    if (e.flBand || e.pointerType !== 'touch' || !rt.app || rt.touchAnywhere || rt.pageKeys) return;   // (pageKeys: the front page, which scrolls)
    const t = e.target;
    if (t !== document.documentElement && t !== document.body && !(t && t.id === 'game')) return;
    const c = rt.app.canvas, r = c.getBoundingClientRect();
    if (!(r.width > 0 && r.height > 0)) return;
    e.stopImmediatePropagation();
    if (e.cancelable) e.preventDefault();
    const cx = Math.max(r.left + 0.5, Math.min(r.right - 0.5, e.clientX)), cy = Math.max(r.top + 0.5, Math.min(r.bottom - 0.5, e.clientY));
    const n = new PointerEvent(e.type, {
      bubbles: e.bubbles, cancelable: e.cancelable, composed: e.composed, view: e.view, detail: e.detail,
      screenX: e.screenX + cx - e.clientX, screenY: e.screenY + cy - e.clientY, clientX: cx, clientY: cy,
      button: e.button, buttons: e.buttons, pointerId: e.pointerId, width: e.width, height: e.height, pressure: e.pressure,
      pointerType: 'touch', isPrimary: e.isPrimary,
    });
    n.flBand = true;
    n.flRawX = e.clientX; n.flRawY = e.clientY;   // (where the finger really is: for swipes - see touch gestures)
    c.dispatchEvent(n);
  };
  // (pointerleave too - review 2026-11-26: Pixi ends a pointer's hover on its leave, not its out; a band tap that
  // landed on a button left it "over" for good)
  for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'pointerover', 'pointerout', 'pointerleave']) window.addEventListener(t, bandPointer, true);

  const AC = window.AudioContext || window.webkitAudioContext;
  const actx = AC ? new AC() : null;
  const buffers = {};
  const sounds = {};
  const soundIdByName = {};
  for (const [id, s] of Object.entries(LIB.sounds || {})) soundIdByName[s.name] = id;
  const soundUrl = id => 'assets/' + LIB.sounds[id].file;
  let soundsLoaded = false;
  let soundsReady = Promise.resolve();
  // MP3 sounds: Flash skips the SeekSamples delay and plays exactly SampleCount samples (export.mjs
  // writes them as trim: [skipSec, lenSec]); the browser decodes whole frames with that silence and
  // padding, which made short looped sounds (cats' counting beep) loop several times too slowly
  function trimSound(buf, trim) {
    if (!trim) return buf;
    const r = buf.sampleRate, from = Math.min(buf.length, Math.round(trim[0] * r));
    const len = Math.max(1, Math.min(buf.length - from, Math.round(trim[1] * r)));
    if (from === 0 && len === buf.length) return buf;
    const out = actx.createBuffer(buf.numberOfChannels, len, r);
    // (review fix 2026-11-30, round 6: getChannelData().set, not copyToChannel - Safari before 14.1 has no copyToChannel,
    // and the sound fell back to <audio> for the session)
    for (let c = 0; c < buf.numberOfChannels; c++) out.getChannelData(c).set(buf.getChannelData(c).subarray(from, from + len));
    return out;
  }
  // (author request 2026-11-19: on a slow connection the music started 10+ s late - it waited for
  // every sound, all downloading at once and sharing the line) Each sound has its own "ready" promise
  // (soundWait); they download SOUND_AT_ONCE at a time, and a sound the game asks for before it is in
  // goes to the front of the queue (wantSound)
  const SOUND_AT_ONCE = 2;
  const soundWait = {}, soundDone = {}, soundQueue = [];
  let soundBusy = 0;
  const pumpSounds = () => {
    while (soundBusy < SOUND_AT_ONCE && soundQueue.length) {
      const { id, done } = soundQueue.shift();
      soundBusy++;
      fetch(soundUrl(id))
        .then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
        .then(data => new Promise((res, rej) => actx.decodeAudioData(data, res, rej)))
        .then(buf => { buffers[id] = trimSound(buf, LIB.sounds[id].trim); })
        .catch(() => { /* fall back to <audio> for this sound */ })
        .then(() => { soundBusy--; soundDone[id] = true; done(); pumpSounds(); });
    }
  };
  const wantSound = id => { const i = soundQueue.findIndex(q => q.id === String(id)); if (i > 0) soundQueue.unshift(soundQueue.splice(i, 1)[0]); };
  function loadSounds() {
    if (!actx || location.protocol === 'file:') { soundsLoaded = true; return; }
    for (const id of Object.keys(LIB.sounds || {})) soundWait[id] = new Promise(done => soundQueue.push({ id, done }));
    soundsReady = Promise.all(Object.values(soundWait)).then(() => { soundsLoaded = true; });
    pumpSounds();
  }
  // <audio> fallback sounds the browser refused to start before any user gesture (autoplay rules:
  // sea's menu bubbles from file://) still count as playing; they start on the first gesture
  const blockedAudio = new Set();
  const playAudio = a => { const r = a.play(); if (r && r.catch) r.catch(() => { blockedAudio.add(a); }); };
  const unlockAudio = () => {
    // (review fix 2026-11-22: not while the tab is hidden or the page holds the game - the sound came back
    // behind the "turn your device" message)
    if (document.hidden || pageHold) return;
    if (actx && actx.state !== 'running') actx.resume().catch(() => {});
    if (blockedAudio.size) { const list = [...blockedAudio]; blockedAudio.clear(); for (const a of list) if (!a._stopped) playAudio(a); }
  };
  // (audioGesture: the visitor has clicked, tapped or pressed a key - the browser lets sound start)
  let audioGesture = false;
  ['pointerdown', 'touchend', 'keydown'].forEach(ev => window.addEventListener(ev, () => { audioGesture = true; unlockAudio(); }, true));
  // (review fix 2026-11-22) rt.now(): milliseconds like performance.now(), but not counting time in a
  // background tab - the game is frozen there, and the games' getTimer() clocks ran on (flight's 32 s
  // round ended while hidden, metal's countdown lost the time, finish times grew)
  // Also not while the page holds the game (rt.setHold, below). hiddenSince: when the clock stopped (a hidden
  // tab or a hold), 0 while it runs.
  let pageHold = false;
  let hiddenSince = document.hidden ? performance.now() : 0, hiddenTotal = 0;
  const updateClock = () => {
    const stop = document.hidden || pageHold;
    if (stop) { if (!hiddenSince) hiddenSince = performance.now(); }
    else if (hiddenSince) { hiddenTotal += performance.now() - hiddenSince; hiddenSince = 0; }
  };
  // (and while the game waits for its pictures to be made - after a resize, under the cover: the logic ticker)
  let pausedTotal = 0;
  document.addEventListener('visibilitychange', updateClock);
  rt.now = () => (hiddenSince || performance.now()) - hiddenTotal - pausedTotal;
  // the game pauses in a background tab (no animation frames), so pause the sound too
  // (review fix 2026-11-22) and while the page holds the game - rt.setHold(true): the site page's "turn your
  // device" message hides it (an iPhone can't lock the screen's turn); the game ran on unseen, sound and all
  const applyAudioPause = () => {
    const off = document.hidden || pageHold;
    if (actx) { if (off) actx.suspend().catch(() => {}); else actx.resume().catch(() => {}); }
    // (<audio> fallback sounds - pages opened from disk - pause and resume with the tab too)
    for (const snd of Object.values(sounds)) for (const a of snd.active) if (a.pause) {
      if (off) { if (!a.paused) { a._hiddenPause = true; a.pause(); } }
      else if (a._hiddenPause) { a._hiddenPause = false; playAudio(a); }
    }
  };
  document.addEventListener('visibilitychange', applyAudioPause);
  rt.setHold = on => { if (pageHold === !!on) return; pageHold = !!on; if (pageHold && rt._resetTouches) rt._resetTouches(); updateClock(); applyAudioPause(); };

  // can an <audio> element's volume be set? (not on iOS: there it is always 1)
  let mediaVol = null;
  // (review fix 2026-11-22) an <audio> element's level; where it can't be set (iOS), silence at least: muted
  // (sounds started at volume 0 were dropped there before - and never heard when faded up)
  const setElVolume = (el, v) => { v = Math.max(0, Math.min(1, +v || 0)); el.volume = v; if (!mediaVolumeWorks()) el.muted = !(v > 0); };
  const mediaVolumeWorks = () => {
    if (mediaVol === null) {
      try { const t = document.createElement('audio'); t.volume = 0.5; mediaVol = Math.abs(t.volume - 0.5) < 0.01; } catch (e) { mediaVol = false; }
    }
    return mediaVol;
  };
  class Snd {
    constructor(id) {
      this.id = id;
      this.vol = 100;
      this.pan = 0;
      this.active = [];
      if (actx) { this.gain = actx.createGain(); this.gain.connect(actx.destination); }
    }
    get playing() { return this.active.length > 0; }
    // env: StartSound envelope [[seconds, gain], ...] (Web Audio only)
    start(offset, loops, env) {
      if (!LIB.sounds[this.id]) return;
      const loop = loops > 1;
      // (review fix 2026-11-22: not where an <audio> element's volume can't be set - iPhones and iPads:
      // the first pass played at full volume, through a fade-in or a mute; there the music waits for its
      // decoded copy, below)
      if (loop && soundWait[this.id] && !soundDone[this.id] && !env && mediaVolumeWorks()) {
        // (author request 2026-11-19) music requested before its file is in: its first pass streams
        // from the file (an <audio> element plays while it downloads - a 47 s loop is 770 KB, 6 s at
        // 1 Mbps), the repeats are the decoded copy, which loops seamlessly. The decoded copy's own
        // download waits until the stream has the whole file (the browser then has it saved), so a
        // slow line doesn't carry it twice.
        const id = this.id, a = new Audio(soundUrl(id));
        a._env = 1;
        a.volume = this.vol / 100;
        if (offset) a.currentTime = offset;
        // (review fix 2026-11-21: a job already queued again - stop() or a finished stream did it, waiting
        // for a download slot - is left in the queue: taken out here, nothing queued it again, and the
        // music never looped)
        const qi = soundQueue.findIndex(q => q.id === String(id) && !q.queued), job = qi >= 0 ? soundQueue.splice(qi, 1)[0] : null;
        const fetchNow = () => { if (job && !job.queued) { job.queued = true; soundQueue.unshift(job); pumpSounds(); } };
        a.addEventListener('progress', () => { const b = a.buffered; if (a.duration && b.length && b.end(b.length - 1) >= a.duration - 0.25) fetchNow(); });
        // (review fix 2026-11-21: stopped while streaming - the element then fires nothing more - its
        // decoded copy was never fetched, and the music never looped again: stop() fetches it, _fetchNow)
        a._fetchNow = fetchNow;
        const rest = loops >= 1000 ? loops : loops - 1, gen = this._gen = (this._gen || 0) + 1;
        const onEnd = () => {
          if (!this.active.includes(a)) return;   // (stopped meanwhile)
          this.active = this.active.filter(x => x !== a);
          fetchNow();
          // (not if stopped or started again before the decoded copy is in: _gen)
          if (rest > 0) soundWait[id].then(() => { if (this._gen === gen && !this.active.length) this.start(0, rest); });
        };
        a.addEventListener('ended', onEnd);
        // (review fix 2026-11-21: a stream that fails part way - no "ended" after an error - goes on to
        // the decoded copy, instead of staying "playing" in silence)
        a.addEventListener('error', onEnd);
        this.active.push(a);
        playAudio(a);
        return;
      }
      if (loop && soundWait[this.id] && !soundDone[this.id]) {
        // (with a StartSound envelope: started once its own file is decoded - soundWait)
        this.pending = [offset, loops, env];
        wantSound(this.id);
        soundWait[this.id].then(() => { const p = this.pending; this.pending = null; if (p) this.start(p[0], p[1], p[2]); });
        return;
      }
      if (soundWait[this.id] && !soundDone[this.id]) wantSound(this.id);   // (a one-off: played from its file meanwhile, fetched next)
      const buf = buffers[this.id];
      // (review fix 2026-11-22: a one-off sound before the browser lets sound start is skipped - Safari and
      // Firefox held them all, and the first click played them at once; loops still start when allowed)
      // (review fix 2026-11-30, round 6: also a sound whose file isn't decoded yet, or failed to decode - it went to the
      // <audio> path, was refused there and held, and played with the others at the first click. Not for file://,
      // where there is no soundWait: those still play from <audio>, as sea's bubbles need)
      if ((buf || soundWait[this.id]) && !loop && !audioGesture && actx && actx.state !== 'running') return;
      if (buf) {
        if (!document.hidden) unlockAudio();   // (review fix: a start queued while loading must not wake the audio of a hidden tab)
        const src = actx.createBufferSource();
        src.buffer = buf;
        if (env) {
          // envelope gain node; holds the last level after the last point (0 cuts the sound short)
          const g = actx.createGain(), t0 = actx.currentTime;
          g.gain.setValueAtTime(env[0][1], t0);
          for (let i = 1; i < env.length; i++) g.gain.linearRampToValueAtTime(env[i][1], t0 + env[i][0]);
          src.connect(g); g.connect(this.gain);
        } else src.connect(this.gain);
        if (loop && loops < 1000) {
          // finite loop count: play `loops` times back to back
          src.loop = true;
          src.onended = () => { this.active = this.active.filter(x => x !== src); };
          src.start(0, offset || 0);
          src.stop(actx.currentTime + buf.duration * loops - (offset || 0));
        } else {
          src.loop = loop;
          src.onended = () => { this.active = this.active.filter(x => x !== src); };
          src.start(0, offset || 0);
        }
        this.active.push(src);
        return;
      }
      // <audio> fallback (file://): a finite loop count replays the element that many times (it
      // looped forever, as `loop` - snowbowling's rumble never stopped); the StartSound envelope
      // is followed by setting the volume each animation frame
      // A short looped sound (cats' counting beep: 62 ms, 999 loops) can't loop just its cut part
      // in an <audio> element, and replaying the element on 'ended' took the whole file plus the
      // event delay each time (about one beep a second). It is retriggered on a timer at its own
      // length instead, from a few rotating elements, each started past the MP3's leading delay.
      // (review fix 2026-11-22: silenced - setVolume(0) - where an <audio> element can't be: iOS played it at full volume)
      const tr = LIB.sounds[this.id].trim;
      if (loop && tr && tr[1] > 0.01 && tr[1] < 0.5) {
        const url = soundUrl(this.id), pool = [new Audio(url), new Audio(url), new Audio(url), new Audio(url)];
        let left = loops >= 1000 ? Infinity : Math.max(1, Math.floor(loops) || 1), k = 0, timer = null;
        const h = {
          _env: 1, paused: false,
          set volume(v) { pool.forEach(x => setElVolume(x, v)); },
          pause: () => { h.paused = true; clearInterval(timer); timer = null; pool.forEach(x => x.pause()); },
          play: () => { h.paused = false; if (!timer && left > 0) timer = setInterval(fire, tr[1] * 1000); return Promise.resolve(); },
          removeAttribute() {}, load() {},
        };
        const fire = () => {
          if (left <= 0) { clearInterval(timer); timer = null; this.active = this.active.filter(x => x !== h); return; }
          left--;
          const a = pool[k++ % pool.length];
          try { a.currentTime = tr[0]; } catch (e) { /* not loaded yet */ }
          a.play().catch(() => {});
        };
        h.volume = this.vol / 100;
        this.active.push(h);
        fire();
        h.play();
        return;
      }
      const a = new Audio(soundUrl(this.id));
      a._env = 1;
      setElVolume(a, this.vol / 100);
      let left = loop && loops >= 1000 ? Infinity : Math.max(1, Math.floor(loops) || 1);
      a.loop = left === Infinity;
      if (offset) a.currentTime = offset;
      a.addEventListener('ended', () => {
        if (--left > 0) { a.currentTime = 0; playAudio(a); return; }
        this.active = this.active.filter(x => x !== a);
      });
      if (env) {
        const t0 = performance.now();
        const envAt = t => {
          if (t <= env[0][0]) return env[0][1];
          for (let i = 1; i < env.length; i++) if (t <= env[i][0]) { const [ta, va] = env[i - 1], [tb, vb] = env[i]; return tb > ta ? va + (vb - va) * (t - ta) / (tb - ta) : vb; }
          return env[env.length - 1][1];
        };
        const step = () => {
          if (!this.active.includes(a)) return;
          a._env = Math.max(0, Math.min(1, envAt((performance.now() - t0) / 1000)));
          setElVolume(a, this.vol / 100 * a._env);
          requestAnimationFrame(step);
        };
        this.active.push(a);
        step();
      } else this.active.push(a);
      playAudio(a);
    }
    stop() {
      this.pending = null;
      this._gen = (this._gen || 0) + 1;   // (a streamed first pass doesn't go on to its repeats: start)
      for (const s of this.active) {
        if (s.pause) { if (s._fetchNow) s._fetchNow(); s._stopped = true; blockedAudio.delete(s); s.pause(); s.removeAttribute('src'); s.load(); }
        else { try { s.stop(); } catch (e) { /* already stopped */ } }
      }
      this.active = [];
    }
    setVolume(v) {
      // (review fix 2026-11-22: not a number - an undefined variable in a fade - counts as 0: NaN threw
      // when given to the gain node, stopping the rest of that frame's scripts)
      v = +v;
      if (!isFinite(v)) v = 0;
      this.vol = Math.max(0, Math.min(100, v));
      if (this.gain) this.gain.gain.value = this.vol / 100;
      this.active.forEach(s => { if (s.pause) setElVolume(s, this.vol / 100 * ((s._env != null ? s._env : (1)))); });
    }
    getVolume() { return this.vol; }
    setPan() { /* not needed by the games so far */ }
  }
  // rt.sound(nameOrId): the linkage name (attachSound) or the SWF sound id
  let nullSnd = null;
  rt.sound = key => {
    const id = LIB.sounds[key] ? String(key) : soundIdByName[key];
    // (review fix 2026-11-17: one shared silent Snd for unknown names - a new one, with its own gain
    // node, was made on every call)
    if (!id) return nullSnd || (nullSnd = new Snd(null));
    return ((sounds[id] || (sounds[id] = new Snd(id))));
  };
  rt.stopAllSounds = () => Object.values(sounds).forEach(s => s.stop());
  // StartSound on a timeline frame
  function startTimelineSound(e) {
    const s = rt.sound(e.s);
    if (e.stop) { s.stop(); return; }
    if (e.nomulti && s.playing) return;
    s.start(0, e.loops || 1, e.env);
  }

  // ---------------------------------------------------------------- storage (SharedObject)
  rt.save = (key, value) => { try { localStorage.setItem(rt.storage + '.' + key, JSON.stringify(value)); } catch (e) { /* storage unavailable */ } };
  rt.load = key => {
    try { const v = localStorage.getItem(rt.storage + '.' + key); return v === null ? undefined : JSON.parse(v); } catch (e) { return undefined; }
  };

  // ---------------------------------------------------------------- keyboard
  const keysDown = new Set();
  const keyListeners = [];
  // Flash Key object: Key.isDown(Key.LEFT) etc. Codes are the classic keyCodes.
  rt.Key = {
    BACKSPACE: 8, TAB: 9, ENTER: 13, SHIFT: 16, CONTROL: 17, CAPSLOCK: 20, ESCAPE: 27, SPACE: 32, PGUP: 33, PGDN: 34, END: 35, HOME: 36,
    LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, INSERT: 45, DELETEKEY: 46,
    isDown: code => keysDown.has(code),
    getCode: () => rt.Key._last || 0,
    getAscii: () => rt.Key._ascii || 0,
    addListener: o => { if (!keyListeners.includes(o)) keyListeners.push(o); },
    removeListener: o => { const i = keyListeners.indexOf(o); if (i >= 0) keyListeners.splice(i, 1); },
  };
  function onKey(e, down) {
    // (review fix 2026-11-22: not for the page's own controls - Space on a button, arrows in a field - nor on
    // a page whose game takes no keys (rt.pageKeys: the menu, where Space and the arrows scroll the page))
    const own = e.target && e.target.closest && e.target.closest('input,textarea,select,button,a,[contenteditable]');
    if (!rt.pageKeys && !own && [32, 37, 38, 39, 40].includes(e.keyCode)) e.preventDefault();
    restoreLogical();
    if (down) {
      if (e.repeat && keysDown.has(e.keyCode)) { /* keep firing onKeyDown like Flash does on repeat */ }
      keysDown.add(e.keyCode);
      rt.Key._last = e.keyCode;
      rt.Key._ascii = e.key && e.key.length === 1 ? e.key.charCodeAt(0) : 0;
    } else keysDown.delete(e.keyCode);
    for (const o of keyListeners.slice()) { const fn = down ? o.onKeyDown : o.onKeyUp; if (fn) try { fn.call(o); } catch (err) { reportScriptError(err, down ? 'onKeyDown' : 'onKeyUp'); } }
    if (rt.root) {
      for (const mc of [rt.root, ...allClips(rt.root, [])]) clipEvent(mc, down ? 'keyDown' : 'keyUp');
      if (down) {
        // button keyPress handlers ("key:<flash code>")
        const code = BUTTON_KEYS[e.key] || (e.key && e.key.length === 1 ? e.key.charCodeAt(0) : 0);
        if (code) for (const b of allButtons(rt.root, [])) if (b.def.events.includes('key:' + code)) b.fire('key:' + code);
      }
    }
    flushQueue();
    commitLogical();
    if (!e.repeat) holdRender();   // (review fix 2026-11-29: not for auto-repeats - a held key held back every in-between refresh: motion juddered)
  }
  window.addEventListener('keydown', e => onKey(e, true));
  window.addEventListener('keyup', e => onKey(e, false));
  // (review fix 2026-11-29: keys held when the window loses focus are let go with their key-up - only isDown was cleared,
  // and a game tracking its own up / down kept the key held)
  window.addEventListener('blur', () => { for (const k of [...keysDown]) if (!(k === 32 && spaceFinger !== null)) onKey({ keyCode: k, key: '', repeat: false, target: null, preventDefault() {} }, false); keysDown.clear(); });
  // (review fix 2026-11-22) touch screens have no Space bar: a second finger's tap is Space - crab, around,
  // bear, friends and frog have Space-only actions (held as long as the finger stays down)
  const spaceKey = { keyCode: 32, key: ' ', repeat: false, preventDefault() {} };
  // (review fix 2026-11-29, rope) opt-in rt.extraFingerButtons (game.js): SWF button character ids that any finger
  // presses - not only the game's finger. Another finger landing on one of them presses it (its press action and
  // sound; the release isn't sent) instead of being Space. Rope's two-thumb play lost about half its taps.
  const extraFingerPress = e => {
    const ids = rt.extraFingerButtons;
    if (!ids || !ids.length) return false;   // (review fix 2026-11-29, later: the guard now - _blockPress is the last main press's)
    const c = rt.app.canvas, r = c.getBoundingClientRect(), sc = rt.app.screen;
    const gx = (e.clientX - r.left) * sc.width / (r.width || 1), gy = (e.clientY - r.top) * sc.height / (r.height || 1);
    let hit = null;
    const shown = o => { for (let q = o; q; q = q.parent) { if (!q.visible || q.removed) return false; if (q === rt.app.stage) return true; } return false; };
    const walk = o => {
      if (hit) return;
      if (o instanceof Button && ids.includes(o.charId) && o.hitArea && shown(o)) { const p = o.toLocal({ x: gx, y: gy }); if (o.hitArea.contains(p.x, p.y)) { hit = o; return; } }
      if (o.children) for (let i = o.children.length - 1; i >= 0; i--) walk(o.children[i]);   // (topmost first)
    };
    walk(rt.app.stage);
    if (!hit) return false;
    if (performance.now() < guardUntil) return true;   // (review fix 2026-11-29, round 4: the guard - the finger on a listed button is swallowed, not Space)
    hit.simPress();
    holdRender();
    return true;
  };
  let spaceFinger = null;
  // (the game's finger: the first on the game while none is - see mainTouch. Author report 2026-11-24: picked
  // at its pointerover too - a touch sends pointerover before pointerdown, and that over was thrown away as
  // another finger's: cats' cats, touched with a rollOver, never sat)
  // (review fixes 2026-11-25)
  // - mainEnded: the game's finger has lifted (noted at once; mainTouch itself is cleared a moment later, after
  //   that finger's last out / leave events). A new touch landing before that clear - fast taps on a slow frame -
  //   becomes the game's finger; it counted as another finger: the tap lost, Space pressed.
  // - a lift that never arrives (the screen turned, a system gesture, another app with a finger down) left
  //   mainTouch set for good: every later tap was "another finger" - no taps at all until a reload. A new
  //   primary touch means no other finger is on the screen, so the old one is gone: it takes over. And
  //   resetTouches (the page hidden, the window losing focus, the "turn your device" hold) lets everything go.
  let mainEnded = false;
  const dropStale = () => {
    rt._unpressAll(true);   // (review fix 2026-11-29, later: the old finger's pressed button too - a finger taking over from a band finger left it "down", and a later finger sliding onto it clicked it)
    if (spaceFinger !== null) { spaceFinger = null; onKey(spaceKey, false); }
    if (rt._dropPointer) rt._dropPointer();   // (the mouse button the lost finger was holding)
  };
  // opt-in rt.touchAnywhere (game.js; author request 2026-11-25, stars): a finger on the page around the game
  // (its empty bands on a phone) is the game's finger too - the mouse follows it there
  const onGame = t => !!rt.app && (t === rt.app.canvas || (!!rt.touchAnywhere && (t === document.documentElement || t === document.body || (t && t.id === 'game'))));
  // (review fix 2026-11-28: a thumb resting on the page band - its events copied onto the canvas, bandPointer - became
  // the game's finger, and a real finger on the game then counted as another finger: its taps lost, Space pressed.
  // A finger pressing on the game itself takes over from a band finger)
  let mainIsBand = false;
  const pickMainTouch = e => {
    if (e.pointerType !== 'touch' || !rt.app || !onGame(e.target) || e.pointerId === mainTouch) return;
    const live = mainTouch !== null && !mainEnded;
    if (live && !e.isPrimary && !(mainIsBand && !e.flBand && e.type === 'pointerdown')) return;
    if (live) dropStale();
    mainTouch = e.pointerId; mainEnded = false; mainIsBand = !!e.flBand;
  };
  window.addEventListener('pointerover', pickMainTouch, true);
  window.addEventListener('pointerdown', pickMainTouch, true);
  // (review fix 2026-11-25: the pointer's position is taken before Pixi hears the event - see takeFirst in boot.
  // Registered here, at load, so also before Pixi's own window listener for releases, added when it starts:
  // button releases ran with the position from before)
  for (const t of ['pointerdown', 'pointerup']) window.addEventListener(t, e => { if (rt._takeFirst) rt._takeFirst(e); }, true);
  const mainTouchUp = e => { if (e.pointerId === mainTouch) { const id = mainTouch; mainEnded = true; setTimeout(() => { if (mainTouch === id) { mainTouch = null; mainEnded = false; } }, 0); } };
  window.addEventListener('pointerup', mainTouchUp, true);
  window.addEventListener('pointercancel', mainTouchUp, true);
  // (review fix 2026-11-26: the touch gesture too - its finger's lift may never come, and games read
  // rt.touchGesture.down as "still held")
  const resetTouches = () => {
    rt._unpressAll(true);
    if (rt.touchGesture) rt.touchGesture.down = false;
    if (mainTouch !== null || spaceFinger !== null) { mainTouch = null; mainEnded = false; dropStale(); }
  };
  rt._resetTouches = resetTouches;
  window.addEventListener('blur', resetTouches);
  document.addEventListener('visibilitychange', () => { if (document.hidden) resetTouches(); });
  // ---------------------------------------------------------------- touch gestures (author request 2026-11-25)
  // For games whose mouse controls don't map well to a finger. Watches the game's finger (mainTouch):
  //   rt.touchGesture  - the current / last touch: { x0, y0 (stage units where it began), t0, down,
  //                      moved (CSS px, the farthest from the start), swiped ('up' | 'down' | ''),
  //                      tap (set on lifting: quick - under TAP_MS -, hardly moved - under TAP_PX - and no swipe) }
  //                      Read it in a game's own press / release / frame code: on a release it is already final.
  //   rt.onSwipe       - opt-in { up(), down() } (game.js): called once per touch when the finger flicks up / down
  //                      at least SWIPE_PX within SWIPE_MS, more up/down than sideways.
  // A mouse doesn't use these (rt.touchGesture stays null for it). (review fix 2026-11-28) A pen on a touch screen
  // (iPad Pencil, Android stylus) does: games there take their touch path (rt.touchDevice), which reads
  // rt.touchGesture - a pen got neither path (bear, stars, bubble, train couldn't be played with it).
  const SWIPE_PX = 40, SWIPE_MS = 400, TAP_PX = 15, TAP_MS = 300;
  rt.touchGesture = null;
  const rawX = e => (e.flRawX !== undefined ? e.flRawX : e.clientX), rawY = e => (e.flRawY !== undefined ? e.flRawY : e.clientY);
  window.addEventListener('pointerdown', e => {
    const pen = e.pointerType === 'pen' && rt.touchDevice && e.isPrimary && !!rt.app && e.target === rt.app.canvas;   // (review fix 2026-11-29, later: on the game only)
    if ((e.pointerType !== 'touch' || !isMainTouch(e)) && !pen || !rt.app) return;
    const r = rt.app.canvas.getBoundingClientRect(), s = rt.app.screen;
    // (cx / cy: where the finger really is - a touch on the page band comes as a copy at the game's edge, flRawX/Y
    // keep its own place, or every flick there measured 0 and became a tap; review fix 2026-11-26. x0 / y0: on
    // the game, as before)
    // (x0 / y0 in the game's stage pixels, as rt.mouse: undone a zoomed menu screen - MZ)
    rt.touchGesture = { id: e.pointerId, cx: rawX(e), cy: rawY(e), x0: ((e.clientX - r.left) * s.width / (r.width || 1) - MZ.x) / MZ.z, y0: ((e.clientY - r.top) * s.height / (r.height || 1) - MZ.y) / MZ.z, t0: performance.now(), down: true, moved: 0, swiped: '', tap: false };
  }, true);
  window.addEventListener('pointermove', e => {
    const g = rt.touchGesture;
    if (!g || !g.down || e.pointerId !== g.id) return;
    const dx = rawX(e) - g.cx, dy = rawY(e) - g.cy;
    g.moved = Math.max(g.moved, Math.hypot(dx, dy));
    if (g.swiped || performance.now() - g.t0 > SWIPE_MS || Math.abs(dy) < SWIPE_PX || Math.abs(dy) <= Math.abs(dx)) return;
    g.swiped = dy < 0 ? 'up' : 'down';
    const f = rt.onSwipe && rt.onSwipe[g.swiped];
    // (review fix 2026-11-28: run as key and mouse handlers are - logical positions restored, queued frame scripts run,
    // and the change drawn at once)
    if (f) { try { restoreLogical(); f(); flushQueue(); commitLogical(); holdRender(); } catch (err) { reportScriptError(err, 'swipe'); } }
  }, true);
  const gestureEnd = e => {
    const g = rt.touchGesture;
    if (!g || !g.down || e.pointerId !== g.id) return;
    g.down = false;
    g.moved = Math.max(g.moved, Math.hypot(rawX(e) - g.cx, rawY(e) - g.cy));
    g.tap = e.type === 'pointerup' && !g.swiped && g.moved < TAP_PX && performance.now() - g.t0 < TAP_MS;
  };
  window.addEventListener('pointerup', gestureEnd, true);
  window.addEventListener('pointercancel', gestureEnd, true);
  window.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch' || isMainTouch(e) || !rt.app || e.target !== rt.app.canvas) return;
    if (extraFingerPress(e)) return;
    if (spaceFinger !== null) return;
    spaceFinger = e.pointerId;
    onKey(spaceKey, true);
  }, true);
  const spaceUp = e => { if (e.pointerId === spaceFinger) { spaceFinger = null; onKey(spaceKey, false); } };
  window.addEventListener('pointerup', spaceUp, true);
  window.addEventListener('pointercancel', spaceUp, true);
  // Instruction guard (author request 2026-11-25: on a phone it was easy to skip the instructions by accident): on a
  // touch screen an instruction screen ignores presses and releases for its first 0.6 s (author request 2026-11-25: was 1 s) - the tap that opened it,
  // or a quick next one, doesn't skip it. Started (rt.guardInput) when the main timeline reaches an instructions
  // label, or a shape with phone wording (rt.touchText) comes into view; a game can call rt.guardInput() itself.
  // A press that was ignored has its release ignored too, whenever it comes. Mouse and pen are never held back.
  const GUARD_MS = 600, INS_LABEL = /^(ins\d*|instructions?|howto|keyboardhelp)$/i;
  let guardUntil = 0, guardId = null;
  rt.guardInput = (ms = GUARD_MS) => { guardUntil = Math.max(guardUntil, performance.now() + ms); rt._guards = (rt._guards || 0) + 1; };   // (_guards: a count, for tests)
  // (review fix 2026-11-28) a press the game got has its release delivered too - only buttons' releases and tap
  // anywhere are held back inside the guard (rt._guardRelease); it dropped the whole release, and the game's mouse
  // stayed down: a hold or a drag kept going until the next tap
  rt._blockPress = false; rt._blockRelease = false; rt._guardRelease = false;
  // (author report 2026-11-28, sunny: a tap on the title showed the instructions for a moment and the game started)
  // on a touch screen the engine's own made-up press (pressStart, for the page's "press" message - a mouse-type
  // event) is held back by the guard too: it came just after the player's own tap had opened the instructions
  const madeUpPress = e => rt.touchDevice && !e.isTrusted && !e.flBand && !e.flNorm;
  window.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch' && !madeUpPress(e)) { rt._blockPress = rt._blockRelease = rt._guardRelease = false; return; }
    if (e.pointerType === 'touch' && !isMainTouch(e)) return;
    guardId = e.pointerId;
    rt._blockPress = performance.now() < guardUntil;
    rt._blockRelease = rt._guardRelease = false;   // (set again at its release; review fix 2026-11-26: an ignored tap's left it on, and a later lift that never came (rotation, focus lost) wasn't sent)
  }, true);
  const guardUp = e => {
    if (e.pointerType !== 'touch' && !madeUpPress(e)) { rt._blockRelease = rt._guardRelease = false; return; }
    if (e.pointerId !== guardId) return;
    rt._blockRelease = rt._blockPress;
    rt._guardRelease = !rt._blockPress && performance.now() < guardUntil;
  };
  window.addEventListener('pointerup', guardUp, true);
  window.addEventListener('pointercancel', guardUp, true);
  // Tap anywhere (author request 2026-11-25): on a touch screen a title or instructions screen goes on with a tap
  // anywhere, not only on its button. Opt-in rt.advance (game.js): the buttons that go on from those screens -
  // SWF button character ids (numbers) or instance names (strings: SWF buttons, or clips with onPress / onRelease);
  // or a function, called for the tap. A quick tap (rt.touchGesture.tap) for which no button did anything (a
  // button with no action for it - e.g. a stage-sized one left from the title - doesn't count), outside the
  // instruction guard, clicks the first of them in view (simClick: as a press and release on it). Mouse and pen:
  // unchanged.
  rt.advance = null;
  rt._touchActed = false;
  window.addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && isMainTouch(e)) rt._touchActed = false; }, true);
  rt._advanceTargets = () => {
    const spec = rt.advance, out = [];
    if (!Array.isArray(spec) || !rt.app) return out;
    const shown = o => { for (let q = o; q; q = q.parent) { if (!q.visible || q.removed) return false; if (q === rt.app.stage) return true; } return false; };
    const walk = o => {
      if (o.simClick && shown(o)) {
        const k = spec.findIndex(v => (typeof v === 'number' && o instanceof Button && o.charId === v) || (typeof v === 'string' && o._name === v));
        if (k >= 0) out.push({ o, k });
      }
      if (o.children) for (const c of o.children) walk(c);
    };
    walk(rt.app.stage);
    return out.sort((a, b) => a.k - b.k).map(t => t.o);
  };
  const tapAnywhere = () => {
    const g = rt.touchGesture;
    if (!rt.advance || !g || !g.tap || rt._touchActed || rt._blockRelease || rt._guardRelease || !rt.root) return;
    // (review fix 2026-11-27) opt-in rt.advanceBefore (game.js): the root frame play starts at - tap anywhere only
    // on the screens before it (title, instructions). Games whose end screen reuses a listed button as its "play
    // again": one stray tap there started a new game, skipping the score.
    if (rt.advanceBefore && rt.root._currentframe >= rt.advanceBefore) return;
    try {
      if (typeof rt.advance === 'function') { rt.advance(); return; }
      const t = rt._advanceTargets()[0];
      if (t) { rt._advClicks = (rt._advClicks || 0) + 1; t.simClick(); holdRender(); }   // (fire / call do their own restoreLogical / commitLogical; _advClicks: a count, for tests)
    } catch (err) { reportScriptError(err, 'tap anywhere'); }
  };
  // (after the release's own handlers: the button the finger was on, if any, has had its say)
  window.addEventListener('pointerup', e => { if (e.pointerType === 'touch' && rt.touchGesture && e.pointerId === rt.touchGesture.id) setTimeout(tapAnywhere, 0); }, true);
  // (review fix 2026-11-22: other fingers are only Space - their over / out / moves reached the game's
  // buttons: in around a Space tap on a steering zone steered; kept from the page's own handlers here,
  // after the listeners above)
  for (const t of ['pointerover', 'pointerenter', 'pointermove', 'pointerout', 'pointerleave', 'pointerdown', 'pointerup', 'pointercancel']) {
    window.addEventListener(t, e => {
      if (e.pointerType === 'touch' && !isMainTouch(e) && rt.app && (e.target === rt.app.canvas || e.pointerId === spaceFinger || t === 'pointerup' || t === 'pointercancel')) e.stopImmediatePropagation();
    }, true);
  }

  // ---------------------------------------------------------------- frame loop
  function allClips(o, out) {
    for (const c of o.children) {
      if (c instanceof MovieClip) { if (!c.removed) { out.push(c); allClips(c, out); } }
      else if (c.flOwner) allClips(c, out);
    }
    return out;
  }
  function allButtons(o, out) {
    for (const c of o.children) {
      if (c instanceof Button) out.push(c);
      if ((c instanceof MovieClip && !c.removed) || c.flOwner) allButtons(c, out);
    }
    return out;
  }
  function allTexts(o, out) {
    for (const c of o.children) { if (c instanceof DynText) out.push(c); else if (c.children && c.children.length) allTexts(c, out); }
    return out;
  }
  function updateDrag() {
    const d = rt.drag;
    if (!d || d.mc.removed || !d.mc.parent) return;
    const p = d.mc.parent.toLocal(new PIXI.Point(rt.mouse.x, rt.mouse.y), rt.stage);
    let x = p.x + d.dx, y = p.y + d.dy;
    if (d.bounds) { x = Math.max(d.bounds[0], Math.min(d.bounds[2], x)); y = Math.max(d.bounds[1], Math.min(d.bounds[3], y)); }
    // (rt.twipPositions: the drag position is kept in whole twips, as Flash/Ruffle hold the mouse)
    if (rt.twipPositions) { x = Math.round(x * 20) / 20; y = Math.round(y * 20) / 20; }
    d.mc.x = x; d.mc.y = y;
  }

  function tick() {
    rt.frameCount++;
    let clips = [rt.root, ...allClips(rt.root, [])];
    if (flashOrder()) {
      // Flash/Ruffle AVM1 order: one pass over the clips, newest-created first (the root, the
      // oldest, last). For each clip: queue its onClipEvent(enterFrame) + onEnterFrame, then
      // advance its timeline (queues the new frame's script, and load + frame-1 script of clips it
      // places). Clips created during the frame are not in the pass (their frame 1 already ran).
      // Then everything queued runs in that order: so a handler already sees the new frame, and
      // each clip's handlers and frame script run before the next (older) clip's.
      clips.sort((a, b) => b._seq - a._seq);
      for (const mc of clips) {
        if (mc.removed) continue;
        rt.queue.push(efEntry(mc));
        mc.justCreated = false;
        // (review fix 2026-11-22: one clip's error - an AS3 class hook - doesn't stop the others' frames)
        try { mc.advance(); } catch (err) { reportScriptError(err, 'frame of clip ' + mc.charId); }
      }
      flushQueue();
      afterFrame();
      return;
    }
    // Legacy order (rt.frameOrder = 'legacy', and AS3 SWFs):
    // 1. onEnterFrame handlers (and onClipEvent(enterFrame))
    if (rt.enterFrameOrder === 'registration') {
      // AS3 order (see efOrder); still only for clips on the stage, as in display-list mode
      for (const mc of clips) if (!mc.removed) clipEvent(mc, 'enterFrame');
      const n = efOrder.length;
      for (let i = 0; i < n; i++) {
        const mc = efOrder[i];
        if (mc && mc._oef && !mc.removed && !mc.destroyed && onStage(mc)) { try { mc._oef.call(mc, mc); } catch (err) { reportScriptError(err, 'onEnterFrame on clip ' + mc.charId); } }
      }
      let k = 0;
      // (review fix 2026-11-22: and a clip off the display list with no handler left - clips are never
      // destroyed, so the list only grew: constellations' score boxes, thousands in a long game; it is
      // listed again if it sets a handler again)
      for (let i = 0; i < efOrder.length; i++) {
        const m = efOrder[i];
        if (!m.destroyed && !m.removed && (m._oef || m.parent)) efOrder[k++] = m;
        else m._efIn = false;
      }
      efOrder.length = k;
    } else {
      for (const mc of clips) {
        if (mc.removed) continue;
        clipEvent(mc, 'enterFrame');
        if (mc.onEnterFrame) { try { mc.onEnterFrame.call(mc, mc); } catch (err) { reportScriptError(err, 'onEnterFrame on clip ' + mc.charId); } }
      }
    }
    flushQueue();
    // 2. advance timelines (clips created this frame have already shown frame 1)
    clips = [rt.root, ...allClips(rt.root, [])];
    for (const mc of clips) {
      if (mc.justCreated) { mc.justCreated = false; continue; }
      try { mc.advance(); } catch (err) { reportScriptError(err, 'frame of clip ' + mc.charId); }
    }
    // 3. frame scripts
    flushQueue();
    afterFrame();
  }
  // ---------------------------------------------------------------- bigger menu screens on phones
  // (author request 2026-11-27: easier to read) On touch screens the title and instruction screens are shown bigger:
  // what a screen shows - its lines, pictures and buttons; not a background filling the stage, nor what its edges
  // cut off - is measured, and the whole stage is zoomed so that fills the visible stage (rt.stageW x rt.stageH, less
  // a small margin), centred, up to rt.menuZoomMax (default 2) times. Never smaller than normal.
  // Which screens: rt.menuFrames (game.js) - [[first, last], ...] main-timeline frames, each range one screen; or a
  // function giving a screen's name (any string) while one shows, nothing otherwise. Without it: the screens with one
  // of the rt.advance buttons in view, before rt.advanceBefore. rt.menuZoom = false: never. ?menuzoom in the
  // address: also with a mouse. A screen's content is gathered over its frames (what appears or moves later counts
  // too), so within a screen the zoom only ever eases down; from one screen to the next, and back to normal when
  // play starts, it eases (about 0.4 s). The zoom is rt.stage's own scale and position: everything measured
  // against rt.stage (the mouse, _xmouse, hit tests through Pixi) stays in the game's own stage pixels.
  const MZ = { z: 1, x: 0, y: 0, key: null, box: null, t: 0 };
  rt._menuZoom = MZ;   // (for tests)
  rt._menuContent = () => { const l = []; menuContent(l); return l; };
  rt._menuKey = () => menuKey();   // (for tests)
  const MZ_URL = typeof location !== 'undefined' && /[?&]menuzoom\b/.test(location.search);
  // (main-timeline labels, by frame: a label's frames run to the next label)
  let mzLabels = null;
  const labelAt = f => {
    if (!mzLabels) mzLabels = Object.entries(LIB.main.labels || {}).map(([n, k]) => [n, +k]).sort((a, b) => a[1] - b[1]);
    let n = null;
    for (const [name, k] of mzLabels) if (k <= f) n = name;
    return n;
  };
  const labelRange = name => {
    labelAt(1);
    const i = mzLabels.findIndex(([n]) => n === name);
    return i < 0 ? null : [mzLabels[i][1], i + 1 < mzLabels.length ? mzLabels[i + 1][1] - 1 : Infinity];
  };
  // (the end screens: never, though their "play again" may be one of the rt.advance buttons)
  const END_LABEL = /^(end\d*|fin|finis|finish|over|win|lose|perf|nope|ending|again)$/i;
  // (author request 2026-11-28) the results / game-over screens are zoomed too: the frames under an END_ZOOM label;
  // or a game's own rt.endFrames (as rt.menuFrames: ranges, labels or a function giving a screen's name). Not where a
  // game's results are a pop-up over the play scene, still there behind them (Winterbells): rt.endZoom = false
  const END_ZOOM = /^(end.*|fin|finis|finish|over|win|lose|perf|ending)$/i;
  const inFrames = (spec, f) => spec.findIndex(r => { const q = typeof r === 'string' ? labelRange(r) : r; return q && f >= q[0] && f <= (q[1] == null ? q[0] : q[1]); });
  function endKey(f) {
    if (rt.endZoom === false) return null;
    const spec = rt.endFrames;
    if (typeof spec === 'function') { let k = null; try { k = spec(); } catch (e) { /* not set up yet */ } return k ? 'end:' + k : null; }
    if (Array.isArray(spec)) { const i = inFrames(spec, f); return i >= 0 ? 'end:r' + i : null; }
    const lab = labelAt(f) || '';
    return END_ZOOM.test(lab) ? 'end:' + lab : null;
  }
  function menuKey() {
    if (rt.menuZoom === false || !rt.root || !(rt.touchDevice || MZ_URL)) return null;
    const spec = rt.menuFrames, f = rt.root._currentframe;
    const ek = endKey(f);
    if (ek) return ek;
    if (typeof spec === 'function') { let k = null; try { k = spec(); } catch (e) { /* the game's variables not set up yet */ } return k ? String(k) : null; }
    // ([first, last] frames, or a label - its frames up to the next label)
    if (Array.isArray(spec)) { const i = spec.findIndex(r => { const q = typeof r === 'string' ? labelRange(r) : r; return q && f >= q[0] && f <= (q[1] == null ? q[0] : q[1]); }); return i >= 0 ? 'r' + i : null; }
    if (!Array.isArray(rt.advance) || (rt.advanceBefore && f >= rt.advanceBefore) || END_LABEL.test(labelAt(f) || '')) return null;
    // (a button's alpha isn't checked: some titles' start buttons are drawn transparent over their art - High's)
    const t = rt._advanceTargets();
    return t.length ? (labelAt(f) || '') + ':' + t.map(o => o.charId !== undefined ? o.charId : o._name).join(',') : null;
  }
  // the screen's content now, in stage pixels (unzoomed): every drawn thing shown (alpha 0 too - about to fade in),
  // only its part inside the visible stage and inside the masks over it; not a background (nearly the whole stage,
  // or a fade), a thin full-width or full-height strip (ground, a border), nor art mostly cut off by the edges
  // a shape's box from its drawn outlines (cached): the stored bounds can be wider than the drawing - It Takes Two's
  // title lettering, 30 units. null (use the stored bounds): a morph, a picture, nothing to read.
  const inkBoxes = new Map();
  function inkBox(id) {
    if (inkBoxes.has(id)) return inkBoxes.get(id);
    let out = null;
    const s = typeof id !== 'string' || id.indexOf('@') < 0 ? LIB.shapes[id] : null;
    if (s && s.svg && !/<(image|use|text)\b/.test(s.svg)) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      const stack = [[1, 0, 0, 1, 0, 0]];
      // (review fix 2026-11-27: the transform optional inside the tag - as a lazy prefix it never captured it, and every
      // group was read as unmoved: lettering measured in the wrong place)
      const re = /<g\b(?:[^>]*?\stransform="matrix\(([^)]*)\)")?[^>]*>|<\/g>|<path[^>]*\sd="([^"]*)"/g;
      let m;
      while ((m = re.exec(s.svg))) {
        if (m[0] === '</g>') { if (stack.length > 1) stack.pop(); continue; }
        const t = stack[stack.length - 1];
        if (m[0].charAt(1) === 'g') {
          const n = m[1] ? m[1].split(',').map(Number) : [1, 0, 0, 1, 0, 0];
          stack.push([t[0] * n[0] + t[2] * n[1], t[1] * n[0] + t[3] * n[1], t[0] * n[2] + t[2] * n[3], t[1] * n[2] + t[3] * n[3], t[0] * n[4] + t[2] * n[5] + t[4], t[1] * n[4] + t[3] * n[5] + t[5]]);
          continue;
        }
        const v = m[2].match(/-?\d*\.?\d+(?:e-?\d+)?/g) || [];
        for (let k = 0; k + 1 < v.length; k += 2) {
          const px = +v[k], py = +v[k + 1], x = t[0] * px + t[2] * py + t[4], y = t[1] * px + t[3] * py + t[5];
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
      }
      // (only ever narrower than the stored bounds: a path with relative or H/V steps read as plain numbers stays in them)
      if (x1 > x0 && y1 > y0 && s.b) out = [Math.max(x0, s.b[0]), Math.max(y0, s.b[1]), Math.min(x1, s.b[2]), Math.min(y1, s.b[3])];
      if (out && !(out[2] > out[0] && out[3] > out[1])) out = null;
    }
    inkBoxes.set(id, out);
    return out;
  }
  // a box in an object's own pixels, in rt.stage's
  function boxIn(o, b) {
    const m = matrixTo(o, rt.stage);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [px, py] of [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]]) {
      const x = m.a * px + m.c * py + m.tx, y = m.b * px + m.d * py + m.ty;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    return { x0, y0, x1, y1 };
  }
  function menuContent(list, counted) {   // (list: an array to get each counted thing in, for debugging - rt._menuContent(); counted: a Set the counted things go in)
    const W = rt.stageW, H = rt.stageH;
    const masks = new Set();
    // (a mask is often a shape's own sprite: its ShapeObj too - review fix 2026-11-27, WebGL counted mask shapes)
    const findMasks = o => { if (o.mask && o.mask instanceof PIXI.Container) { masks.add(o.mask); if (o.mask.parent instanceof ShapeObj) masks.add(o.mask.parent); } if (o.children) for (const c of o.children) findMasks(c); };
    // (canvas mode: a mask drawn on app.stage - flCanvasMask - is measured by the object it was made from)
    // (WebGL: a one-shape mask is that shape's sprite - boundsIn reads its ShapeObj; review fix 2026-11-28)
    const maskBox = mk => boundsIn(mk.flCanvasMask && mk.flCanvasMask.src ? mk.flCanvasMask.src : mk.parent instanceof ShapeObj ? mk.parent : mk, rt.stage);
    findMasks(rt.root);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const cut = (b, r) => r ? { x0: Math.max(b.x0, r.x0), y0: Math.max(b.y0, r.y0), x1: Math.min(b.x1, r.x1), y1: Math.min(b.y1, r.y1) } : b;
    const walk = (o, clip) => {
      for (const c of o.children) {
        if (!c.visible || c.renderable === false || c.removed || masks.has(c)) continue;
        if (c instanceof ShapeObj && ((c.sprite && masks.has(c.sprite)) || (c.vec && masks.has(c.vec)))) continue;
        // (opt-in rt.menuIgnore, game.js: shape ids a screen's measuring leaves out - backgrounds it can't tell from
        // content, e.g. Bear's full-width panels)
        if (c instanceof ShapeObj && rt.menuIgnore && rt.menuIgnore.includes(+String(c.shapeId).split('@')[0])) continue;
        // (a masked thing shows only inside its mask - Winterbells' sky picture inside the snowflake)
        // (a clipDepth mask group - updateMasks: its first child is the mask object)
        const cl = c.flOwner && c.children.length ? cut(boundsIn(c.children[0], rt.stage) || clip, clip)
          : c.mask && c.mask instanceof PIXI.Container ? cut(maskBox(c.mask) || clip, clip) : clip;
        // (a button by what it shows - its states' art -, not its hit area: author request 2026-11-28, Sea's title - a
        // "tap anywhere" button as big as the stage, drawing nothing, kept the screen from zooming)
        if (c.children && c.children.length && !(c instanceof ShapeObj) && !(c instanceof DynText)) { walk(c, cl); continue; }
        // (in rt.stage's own pixels - the zoom is rt.stage's transform; a shape by its drawn outlines - inkBox)
        const ink = c instanceof ShapeObj && c.shapeId !== undefined ? inkBox(c.shapeId) : null;
        const b0 = ink ? boxIn(c, ink) : boundsIn(c, rt.stage);
        if (!b0) continue;
        const b = cut(b0, cl), w = b.x1 - b.x0, h = b.y1 - b.y0;
        // (art the stage's edges cut by over a fifth: scenery running off the screen - Fish's and Cow's sides, a
        // narrowed stage's background; just over the edge, it counts - Applegame's and Rope's title lettering)
        const w0 = b0.x1 - b0.x0, h0 = b0.y1 - b0.y0;
        const offX = w0 > 0 ? (Math.max(0, -b0.x0) + Math.max(0, b0.x1 - W)) / w0 : 0, offY = h0 > 0 ? (Math.max(0, -b0.y0) + Math.max(0, b0.y1 - H)) / h0 : 0;
        const why = !(w > 0.5 && h > 0.5) || !isFinite(w + h) ? 'empty'
          : offX > 0.2 || offY > 0.2 ? 'cut off'
          : (w >= 0.9 * W && h >= 0.8 * H) ? 'background'
            : (w >= 0.97 * W && h < 0.25 * H) || (h >= 0.97 * H && w < 0.25 * W) ? 'strip' : '';
        if (list) list.push({ what: c.constructor.name + (c.shapeId !== undefined ? '#' + c.shapeId : '') + (c.charId !== undefined ? '#' + c.charId : '') + (c.parent && c.parent._name ? ' in ' + c.parent._name : '') + (c.parent && c.parent.charId !== undefined ? ' in #' + c.parent.charId : ''), box: [b.x0, b.y0, b.x1, b.y1].map(v => Math.round(v)), skip: why });
        if (why) continue;
        if (counted) {
          counted.add(c);
          // (a button: its state shapes too - review fix 2026-11-28, start buttons stayed at their unzoomed raster;
          // hidden states cost nothing, the resolution check skips what isn't shown)
          if (c instanceof Button) { const add = o => { for (const q of o.children || []) { if (q instanceof ShapeObj) counted.add(q); add(q); } }; add(c); }
        }
        x0 = Math.min(x0, b.x0); y0 = Math.min(y0, b.y0); x1 = Math.max(x1, b.x1); y1 = Math.max(y1, b.y1);
      }
    };
    walk(rt.root, { x0: 0, y0: 0, x1: W, y1: H });
    return x1 > x0 ? { x0, y0, x1, y1 } : null;
  }
  // the zoom that fits a box into the visible stage, centred (kept so a stage-sized background still covers it)
  // (author request 2026-11-27) how big a menu screen may get, by the device's screen size: up to 2x on a 5-inch
  // screen, 1x on a 14-inch one, in a straight line between (always 1x..2x). Browsers don't tell a screen's real
  // size: its diagonal in CSS pixels is turned into inches at the CSS pixels per inch phones and tablets have
  // (phones about 150 - a 6.1" iPhone is 390 x 844 -, tablets about 132 - an 11" iPad is 820 x 1180; desktops 96).
  // ?screeninch=N in the address: as on an N-inch screen, for trying it.
  let mzLimit = null;
  function menuZoomLimit() {
    if (mzLimit !== null) return mzLimit;
    const q = typeof location !== 'undefined' && /[?&]screeninch=([\d.]+)/.exec(location.search);
    let inch;
    if (q) inch = +q[1];
    else {
      const w = screen.width, h = screen.height, d = Math.hypot(w, h);
      // (?menuzoom with a mouse: as on a phone - the desktop estimate always came to 1x, the switch did nothing)
      inch = !rt.touchDevice && MZ_URL ? 6 : d / (!rt.touchDevice ? 96 : Math.min(w, h) < 600 ? 150 : 132);
    }
    mzLimit = Math.max(1, Math.min(2, 2 - (inch - 5) / (14 - 5)));
    rt._menuZoomLimit = { inch: +inch.toFixed(1), limit: +mzLimit.toFixed(3) };   // (for tests)
    return mzLimit;
  }
  function menuFit(b) {
    const W = rt.stageW, H = rt.stageH, m = 0.04 * Math.min(W, H);
    // (sideways the zoom keeps the stage's middle where it is, fitting the side reaching furthest from it: the games
    // centre their screens on the stage, and a title box off-centre - It Takes Two's lettering - put the button and
    // the copyright line off-centre when the box was centred instead)
    const half = Math.max(W / 2 - b.x0, b.x1 - W / 2);
    const z = Math.max(1, Math.min(rt.menuZoomMax || 2, menuZoomLimit(), (W / 2 - m) / half, (H - 2 * m) / (b.y1 - b.y0)));
    const cx = W / 2;
    const cy = Math.min(Math.max((b.y0 + b.y1) / 2, H / (2 * z)), H - H / (2 * z));
    return { z, x: W / 2 - z * cx, y: H / 2 - z * cy };
  }
  function menuZoomStep() {
    if (!rt.stage) return;
    const key = menuKey();
    if (key !== MZ.key) { MZ.key = key; MZ.box = null; MZ.counted = null; }
    let goal = { z: 1, x: 0, y: 0 };
    if (key) {
      const seen = new Set(), b = menuContent(null, seen);
      MZ.counted = MZ.counted || new Set();
      for (const o of seen) MZ.counted.add(o);
      if (b) MZ.box = MZ.box ? { x0: Math.min(MZ.box.x0, b.x0), y0: Math.min(MZ.box.y0, b.y0), x1: Math.max(MZ.box.x1, b.x1), y1: Math.max(MZ.box.y1, b.y1) } : b;
      if (MZ.box) goal = menuFit(MZ.box);
    }
    // (eased by time, about 0.4 s; the very first frames at once - the first title shows already zoomed)
    const k = rt.frameCount <= 2 ? 1 : 1 - Math.exp(-1 / ((LIB.stage.fps || 30) * 0.12));
    const was = MZ.z + ',' + MZ.x + ',' + MZ.y;
    for (const p of ['z', 'x', 'y']) { MZ[p] += (goal[p] - MZ[p]) * k; if (Math.abs(goal[p] - MZ[p]) < (p === 'z' ? 0.002 : 0.2)) MZ[p] = goal[p]; }
    rt.stage.scale.set(MZ.z);
    rt.stage.position.set(MZ.x, MZ.y);
    // (review fix 2026-11-28: the mouse kept the old zoom's place while the zoom eased under a still pointer - put
    // again from where the pointer last was on the canvas, rt._rawMouse from toStage)
    const raw = rt._rawMouse;
    if (raw && was !== MZ.z + ',' + MZ.x + ',' + MZ.y) { rt.mouse.x = (raw.x - MZ.x) / MZ.z; rt.mouse.y = (raw.y - MZ.y) / MZ.z; rt.mouse.realY = (raw.realY - MZ.y) / MZ.z; }
  }
  function afterFrame() {
    // opt-in rt.afterFrame (game.js; author request 2026-11-25: high): called after each game frame's scripts -
    // a game placing its own content for a narrower stage (rt.flexWidth) there, where the in-between drawing
    // keeps it (set between game frames, it was put back)
    if (rt.afterFrame) { try { rt.afterFrame(); } catch (err) { reportScriptError(err, 'afterFrame'); } }
    try { menuZoomStep(); } catch (err) { reportScriptError(err, 'menu zoom'); }
    // 4. bound text fields, pending drawing, button-like clips, dragging
    for (const t of allTexts(rt.root, [])) t.update();
    for (const mc of [rt.root, ...allClips(rt.root, [])]) {
      if (mc._dirty) mc.flushLines();
      if (!mc._wired && (mc.onPress || mc.onRelease || mc.onRollOver || mc.onRollOut)) mc.wireButtonEvents();
      // button-like clips react where their content is (Flash tests the clip's shapes), inside its box
      if (mc._wired) {
        // (review fix 2026-11-17: a clip whose handlers were all removed stops catching the mouse
        // - 'passive': buttons inside it still work - and useHandCursor changes take effect)
        const has = !!(mc.onPress || mc.onRelease || mc.onRollOver || mc.onRollOut || mc.onReleaseOutside || mc.onDragOver || mc.onDragOut);
        const mode = has ? 'static' : 'passive';
        if (mc.eventMode !== mode) mc.eventMode = mode;
        const cur = has && mc.useHandCursor !== false ? 'pointer' : 'default';
        if (mc.cursor !== cur) mc.cursor = cur;
        const r = boundsIn(mc, mc);
        if (r) { if (mc.hitArea instanceof ShapeHitArea) mc.hitArea.setBounds(r); else mc.hitArea = new ShapeHitArea(r, (x, y) => pointInContent(mc, x, y)); }
      }
    }
    updateDrag();
  }

  // ---------------------------------------------------------------- render interpolation
  // Game logic runs at the SWF's frame rate. Between logic steps the display is interpolated
  // from the previous step's transforms to the current ones, so motion renders smoothly at
  // the screen's refresh rate while speeds and physics stay exactly as in the original.
  const IV = 8; // x, y, scale.x, scale.y, rotation, skew.x, skew.y, alpha
  function readT(o, a) {
    a[0] = o.x; a[1] = o.y; a[2] = o.scale.x; a[3] = o.scale.y;
    a[4] = o.rotation; a[5] = o.skew.x; a[6] = o.skew.y; a[7] = o.alpha;
    return a;
  }
  function writeT(o, a) {
    o.position.set(a[0], a[1]); o.scale.set(a[2], a[3]);
    o.rotation = a[4]; o.skew.set(a[5], a[6]); o.alpha = a[7];
  }
  function eachDisplay(o, fn) {
    for (const c of o.children) {
      fn(c);
      if (c.children.length && !(c instanceof ShapeObj) && !(c instanceof DynText)) eachDisplay(c, fn);
    }
  }
  // remember the logical state before a logic step
  // __l is the unmodified logical state before the step (__p, the blend start, may be changed by
  // captureCur: snaps, rebases); the step before (__pp) is taken from __l, so a snap does not make
  // the next step look like a start from rest (train's background: goto every frame, 18 px steps,
  // snapped once at its first wrap and then on every step, so it never blended)
  function capturePrev() {
    eachDisplay(rt.stage, o => {
      const t = o.__pp; o.__pp = o.__l; // (the step before, see captureCur)
      o.__l = readT(o, t || new Float64Array(IV));
      (o.__p || (o.__p = new Float64Array(IV))).set(o.__l); o.__pOk = true;
    });
  }
  // rt.noBlend(clip) (game.js, during a game frame): the clip and everything in it are shown at their new state at
  // once, not blended from the last one - for a pose change made by code in the middle of a frame (author report
  // 2026-11-26, train: the automatic jump, made in rt.afterFrame, showed the running pose's hair half-way into the
  // jump's for a refresh; a click's jump, made between frames, never did)
  rt.noBlend = o => { if (!o) return; o.__pOk = false; eachDisplay(o, c => { c.__pOk = false; }); };
  // remember the logical state after the logic steps
  function captureCur() {
    rt.interp = [];
    const broken = [], gotoMoved = new Set();
    eachDisplay(rt.stage, o => {
      o.__c = readT(o, o.__c || new Float64Array(IV));
      if (o.__pOk && o.__jump && o.__pp && jumpBreaks(o.__pp, o.__p, o.__c)) broken.push(o);
      if (o.__pOk) rt.interp.push(o);
      // a script wrap-around (train's background jumps back a picture width while moving a steady
      // step): blend from the new position minus the previous step, continuing the motion, instead
      // of snapping. Only when it was moving (a clip teleported from rest still snaps).
      if (o.__pOk && !o.__jump && o.__pp && teleportWraps(o.__pp, o.__p, o.__c)) {
        for (let i = 0; i < 2; i++) o.__p[i] = o.__c[i] - (o.__p[i] - o.__pp[i]);
      }
      // a clip that changed frame by a goto and moved out of step shows new content: don't slide it
      if (o.__pOk && o.__goto && gotoSnaps(o.__pp, o.__p, o.__c)) o.__p.set(o.__c);
      else if (o.__pOk && o.__goto && (o.__c[0] !== o.__p[0] || o.__c[1] !== o.__p[1])) gotoMoved.add(o);
      // a clip shown this step (hidden before) appears at its new state: blending would slide it
      // from wherever it was left while hidden (bugs: the bubble grew from the last blast's spot)
      // (hidden at the end of the last step: also when a handler showed it in between)
      const wasVis = o.__cVis; o.__cVis = o.visible;
      if (o.__pOk && wasVis === false && o.visible) o.__p.set(o.__c);
      o.__pOk = false; o.__jump = false; o.__goto = false;
    });
    // an object a timeline goto re-placed out of step is not slid backwards. Cow's road stripes
    // loop by jumping back one stripe spacing, so each stripe takes the place its neighbour had:
    // blend it from that neighbour's previous position (a sibling of the same character nearest to
    // where it is now, within about one step), which continues the motion exactly; otherwise from
    // its new position minus its previous step. Jumps over 150 px snap (applyInterpolation).
    // A walk cycle that loops by a goto while its script moves the clip by the same step the other
    // way (cupid's man and woman: the body drifts 5 px in the clip over the cycle, then the clip moves
    // 5 px as the body jumps back): in Flash both happen at once. Blending only the clip's move
    // showed the figure jumping back and forth by the step. When a clip's goto-replaced child jumped
    // and the clip's own move cancels that jump, both are shown at their new places at once.
    const snapped = new Set();
    for (const o of broken) {
      const P = o.parent && o.parent.flOwner ? o.parent.flOwner : o.parent;
      if (!P || !gotoMoved.has(P)) continue;
      let cancels = true;
      for (let i = 0; i < 2; i++) {
        const move = P.__c[i] - P.__p[i], jump = (o.__c[i] - o.__p[i]) * Math.abs(P.__c[2 + i] || 1);
        if (Math.abs(move + jump) > Math.max(1, 0.3 * Math.abs(move))) cancels = false;
      }
      if (!cancels) continue;
      P.__p.set(P.__c); o.__p.set(o.__c); snapped.add(o);
    }
    if (snapped.size) for (let i = broken.length - 1; i >= 0; i--) if (snapped.has(broken[i])) broken.splice(i, 1);
    const rebased = broken.map(o => {
      const p = o.__p, pp = o.__pp, c = o.__c, out = [c[0] - (p[0] - pp[0]), c[1] - (p[1] - pp[1])];
      const lim = Math.max(2, 2 * Math.hypot(p[0] - pp[0], p[1] - pp[1]));
      let best = lim;
      if (o.parent && o._cid !== undefined) for (const s of o.parent.children) {
        if (s === o || s._cid !== o._cid || !s.__p || !s.__c) continue;
        const dist = Math.hypot(c[0] - s.__p[0], c[1] - s.__p[1]);
        if (dist < best) { best = dist; out[0] = s.__p[0]; out[1] = s.__p[1]; }
      }
      return out;
    });
    broken.forEach((o, i) => { o.__p[0] = rebased[i][0]; o.__p[1] = rebased[i][1]; });
  }
  // koala: the jump clip ends with the koala drawn at the next tree, then the script sets the
  // sitting frame and moves the clip there (99 px): blending the move showed the koala again
  // between the trees for a refresh or two. Snap when the step changes by more than 16 px.
  function gotoSnaps(pp, p, c) {
    return gotoSnapsAxis(pp, p, c, 0) || gotoSnapsAxis(pp, p, c, 1);
  }
  function gotoSnapsAxis(pp, p, c, i) {
    const d0 = pp ? p[i] - pp[i] : 0, d = c[i] - p[i];
    if (Math.abs(d0) > 150 || Math.abs(d) > 150) return false; // teleports: see teleportWraps / applyInterpolation
    return Math.abs(d - d0) > Math.max(16, Math.abs(d0));
  }
  // a jump of over 150 px on an axis by a clip that moved a non-zero step (under 150 px) before,
  // with scale/rotation unchanged (no flip or new pose)
  function teleportWraps(pp, p, c) {
    let tele = false, moving = false;
    for (let i = 0; i < 2; i++) {
      const d0 = p[i] - pp[i];
      if (Math.abs(d0) > 150) return false;
      if (Math.abs(d0) > 0.01) moving = true;
      if (Math.abs(c[i] - p[i]) > 150) tele = true;
    }
    for (let i = 2; i < IV; i++) if (Math.abs(c[i] - p[i]) > 1e-6) return false;
    return tele && moving;
  }
  function jumpBreaks(pp, p, c) {
    for (let i = 0; i < 2; i++) {
      const d0 = p[i] - pp[i], d = c[i] - p[i];
      if (Math.abs(d - d0) > Math.max(2, Math.abs(d0))) return true;
    }
    return false;
  }
  // put logical values back before the game logic reads or changes anything
  function restoreLogical() {
    if (!rt.interp) return;
    for (const o of rt.interp) if (!o.destroyed) writeT(o, o.__c);
  }
  // after an event handler: transforms it changed become the logical state (shown at once),
  // otherwise the next restoreLogical / interpolation would put the old values back
  const tmpC = new Float64Array(IV);
  function commitLogical() {
    if (!rt.interp) return;
    for (const o of rt.interp) {
      if (o.destroyed) continue;
      readT(o, tmpC);
      let changed = false;
      for (let i = 0; i < IV; i++) if (tmpC[i] !== o.__c[i]) { changed = true; break; }
      if (changed) { o.__c.set(tmpC); o.__p = Float64Array.from(tmpC); if (o.__l) o.__l.set(tmpC); }
    }
  }
  const tmp = new Float64Array(IV);
  function applyInterpolation(f) {
    for (const o of rt.interp) {
      if (o.destroyed) continue;
      const p = o.__p, c = o.__c;
      // (opt-in rt.noBlendInside = Set of clip character ids, game.js) the pieces inside such a clip are
      // shown as each game frame has them, not blended - dog's run cycles: legs made of separately
      // turning pieces, blended apart at the joints (a foot came loose for a frame or two, author
      // report 2026-11-18). The clip itself still moves smoothly.
      if (rt.noBlendInside) {
        if (o.__nbi === undefined) { const P = o.parent && (o.parent.flOwner || o.parent); o.__nbi = !!P && (rt.noBlendInside.has(+P.charId) || P.__nbi === true); }
        if (o.__nbi) { writeT(o, c); continue; }
      }
      // don't blend through teleports: show the new state
      if (Math.abs(c[0] - p[0]) > 150 || Math.abs(c[1] - p[1]) > 150) { writeT(o, c); continue; }
      for (let i = 0; i < IV; i++) tmp[i] = p[i] + (c[i] - p[i]) * f;
      // flips and rotation wrap-around: the new scale / rotation / skew at once (a blend would squash
      // the object through zero width), while the position keeps blending. (Author report 2026-11-18:
      // winterbells' falling bunny, snapped whole on a turn, sat one fall-step ahead of the blended
      // scrolling world for a refresh - a jump down and back up on every turn.)
      if (c[2] * p[2] < 0 || c[3] * p[3] < 0 || Math.abs(c[4] - p[4]) > Math.PI / 2 ||
          Math.abs(c[5] - p[5]) > Math.PI / 2 || Math.abs(c[6] - p[6]) > Math.PI / 2) {
        for (let i = 2; i < 7; i++) tmp[i] = c[i];
      }
      writeT(o, tmp);
    }
  }

  function dispatchMouse(kind) {
    if ((kind === 'Down' && rt._blockPress) || (kind === 'Up' && rt._blockRelease)) return;   // (instruction guard)
    restoreLogical();
    const handler = 'onMouse' + kind; // onMouseDown / onMouseUp / onMouseMove
    for (const mc of [rt.root, ...allClips(rt.root, [])]) {
      if (mc.removed) continue;
      clipEvent(mc, 'mouse' + kind);
      if (mc[handler]) try { mc[handler].call(mc, mc); } catch (err) { reportScriptError(err, handler); }   // (review fix 2026-11-29: one handler's error stopped the rest)
    }
    flushQueue();
    commitLogical();
    if (kind !== 'Move') holdRender(); else rt._btnEvt = false;
  }
  // Flash/Ruffle run mouse and key handlers between frames but draw their changes only at the next
  // frame (Ruffle redraws at once only for a button state change or a drag). The port draws every
  // screen refresh, so a clip a handler shows (bugs: the bubble made visible on press, sized and
  // placed by the next onEnterFrame) appeared for a refresh at its old state. After such an event
  // keep the last picture until the next logic step.
  function holdRender() {
    // (not before the first picture: nothing to keep yet - the canvas would show for a refresh undrawn)
    if (!rt._btnEvt && rt._shownAt) rt._hold = true;
    rt._btnEvt = false;
  }

  // ---------------------------------------------------------------- boot
  // opts: container, globals (object used as the root's variables), onProgress, onReady
  rt.start = async function (opts) {
    const app = new PIXI.Application();
    const W0 = LIB.stage.w, H0 = LIB.stage.h;
    // (H: the stage height now - H0 unless the game lets it grow, rt.flexTall below)
    let H = H0;
    rt.stageH = H;
    // (W: the stage width now - W0 unless the game lets it narrow, rt.flexWidth below)
    let W = W0;
    rt.stageW = W;
    // advanced blend modes (overlay, ...) read the back buffer: only libraries that use them turn it on
    const backBuffer = libUsesAdvancedBlend();
    if (backBuffer) registerBlendModes();
    // (opt-in rt.transparentStage, set in game.js before rt.boot: no stage colour - a clip shown as a
    // decoration over a page, e.g. the pig on the Share panel; cleared to transparent black - WebGL's
    // premultiplied canvas showed a 'transparent white' clear as white)
    await app.init(Object.assign({}, { width: W, height: H, background: rt.transparentStage ? '#000000' : LIB.stage.bg || '#fff' }, rt.transparentStage ? { backgroundAlpha: 0 } : {}, { antialias: true, resolution: window.devicePixelRatio || 1, autoDensity: true }, backBuffer ? { useBackBuffer: true } : {}));
    opts.container.appendChild(app.canvas);
    // (review fix 2026-11-19) hidden until its first picture is drawn (lazyReady): the first picture
    // waits for its images, and an undrawn WebGL canvas shows black meanwhile - a black flash
    app.canvas.style.visibility = 'hidden';
    // (author report 2026-11-24: on a phone, pressing and holding on the game selected the whole game, like
    // text) Nothing on the game's page can be selected, and no long-press menu or tap flash; text boxes the
    // games add (truth's name, flowers' card) can still be typed in and selected.
    try {
      const st = document.createElement('style');
      st.textContent = 'html,body{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}' +
        (rt.pageKeys ? '' : 'html,body,#game{touch-action:none}') +   // (no page panning under a finger: the page around the game acts as the game - bandPointer; not the scrolling front page)
        'input,textarea,[contenteditable]{-webkit-user-select:text;user-select:text;-webkit-touch-callout:default}';
      document.head.appendChild(st);
    } catch (e) { /* no document head */ }
    fixCanvasProbe(app.renderer);
    if (app.renderer.canvasContext) bitmapTints();
    registerCanvasBlends(app.renderer);
    rt.app = app;
    rt.canvasMode = !!app.renderer.canvasContext;
    // tell the site page (the game runs in its frame) so it can apply the game's canvasMaxScale
    if (rt.canvasMode && window.parent !== window) { try { window.parent.postMessage({ orisinal: 'canvas' }, location.origin); } catch (err) { /* no parent page */ } }
    rt._canvasMasks = canvasMasks; rt._canvasFx = canvasFx;  // (for debugging)
    // After a GPU reset (WebGL context lost and restored) Pixi re-uploads textures from their
    // canvases, but device-font text (PIXI.Text) textures are gone: redraw every text field.
    app.canvas.addEventListener('webglcontextrestored', () => {
      if (rt.stage) for (const t of allTexts(rt.stage, [])) { t.shown = null; t.update(); }
      // (review fix 2026-11-22: the sharp still picture's texture is gone too - a still screen stayed
      // blank until something moved: drawn live again, and a new picture made when it is still)
      try { showLive(); SS.forced = true; SS.frame = rt.frameCount; } catch (e) { /* not set up yet */ }
    });
    loadSounds();

    // Scale the stage to fit the window. The renderer resolution follows the displayed
    // size, so the canvas is drawn at full screen resolution instead of being stretched.
    // Fit the canvas to the window, drawing exactly as many pixels as the screen shows it at:
    // pick a CSS width that maps to a whole number of device pixels (display scaling of 125% or
    // 150% makes most widths fractional), render that many, and size the CSS from the result.
    // Otherwise the browser re-scales every finished frame by a fraction, which softens it.
    const TOUCH = !!(window.matchMedia && matchMedia('(hover: none) and (pointer: coarse)').matches), TOUCH_RES = 2;
    rt.touchDevice = TOUCH;
    // opt-in rt.touchText (game.js, written by tools/touch-text.mjs; author requests 2026-11-24: wings, bells):
    // touch-screen wording for instruction lines drawn as outlines - { shapeId: [{ line, d, box }] }: path number
    // `line` of the shape gets the outline d; the shape's box grows to hold it. Done here, before any picture is made.
    // (author request 2026-11-25: around) opt-in rt.mouseText, the same for screens without touch - a game whose
    // mouse controls changed too.
    const swapText = TOUCH ? rt.touchText : rt.mouseText;
    if (swapText) {
      for (const id in swapText) {
        const s = LIB.shapes[id];
        if (!s || !s.svg) continue;
        for (const t of swapText[id]) {
          let n = -1;
          // (any attributes before d - fill, fill-rule - kept)
          s.svg = s.svg.replace(/<path ([^>]*?)d="([^"]*)"\/>/g, (m, attrs) => (++n === t.line ? `<path ${attrs}d="${t.d}"/>` : m));
          if (t.hide) continue;   // (an outline drawn as nothing - { line, d: '', hide }: the box stays)
          // (the path's coordinates are inside the group's move)
          const g = /<g transform="matrix\(1,0,0,1,([-\d.]+),([-\d.]+)\)">/.exec(s.svg), gx = g ? +g[1] : 0, gy = g ? +g[2] : 0;
          const x0 = Math.min(s.x, t.box.x0 + gx - 1), y0 = Math.min(s.y, t.box.y0 + gy - 1);
          const x1 = Math.max(s.x + s.w, t.box.x1 + gx + 1), y1 = Math.max(s.y + s.h, t.box.y1 + gy + 1);
          s.x = x0; s.y = y0; s.w = x1 - x0; s.h = y1 - y0;
          // (review fix 2026-11-25: and the shape's measured bounds - _width, hit tests - not only its picture's box)
          if (s.b) s.b = [Math.min(s.b[0], t.box.x0 + gx), Math.min(s.b[1], t.box.y0 + gy), Math.max(s.b[2], t.box.x1 + gx), Math.max(s.b[3], t.box.y1 + gy)];
          s.svg = s.svg.replace(/width="[\d.]+" height="[\d.]+" viewBox="[-\d. ]+"/, `width="${s.w}" height="${s.h}" viewBox="${s.x} ${s.y} ${s.w} ${s.h}"`);
        }
      }
    }
    // (instruction guard, see rt.guardInput) what starts it, checked every refresh on touch screens: the main
    // timeline entering an instructions label; a shape with phone wording coming into view (on the stage, shown,
    // at all opaque - from the first frame of a fade-in: author report 2026-11-26, two's instructions, fading in,
    // were guarded only once half in, about 0.4 s late, and a quick second tap skipped them) that wasn't in view
    // for 3 s
    if (TOUCH) {
      let lastLabel = null; const ttSeen = new Map();   // (shape id -> when last in view)
      const labelNow = () => {
        const r = rt.root, L = r && r.def && r.def.labels;
        if (!L) return null;
        let best = null, bf = -1;
        for (const k in L) if (L[k] <= r._currentframe && L[k] > bf) { bf = L[k]; best = k; }
        return best;
      };
      const shown = o => {
        let a = 1;
        for (let q = o; q; q = q.parent) { if (!q.visible) return false; a *= q.alpha; if (q === app.stage) return a > 0.02; }
        return false;
      };
      app.ticker.add(() => {
        const lab = labelNow();
        if (lab !== lastLabel) { lastLabel = lab; if (lab && INS_LABEL.test(lab)) rt.guardInput(); }
        // (a shape id not in view for 3 s: a new page, e.g. panda's second instructions page - not a line of an
        // animated page blinking back, as dog's do)
        const t = performance.now(), now = new Set();
        // (review fix 2026-11-28: dropped when no longer on the stage at all - a shape inside a removed clip keeps its
        // parent, and stayed in the set with its whole removed tree)
        const onStage = o => { for (let q = o; q; q = q.parent) if (q === app.stage) return true; return false; };
        for (const o of ttShapes) { if (o.destroyed || !onStage(o)) { ttShapes.delete(o); continue; }
          if (!now.has(o.shapeId) && shown(o)) now.add(o.shapeId); }
        let fresh = false;
        for (const id of now) { const last = ttSeen.get(id); if (last === undefined || t - last > 3000) fresh = true; ttSeen.set(id, t); }
        if (fresh) rt.guardInput();
      });
    }
    // (author report 2026-11-24: sunny stuttered in LibreWolf) A browser that hides its timing from
    // fingerprinting (LibreWolf, Firefox / Tor's resistFingerprinting) rounds the clock to 16.7 ms or more:
    // refreshes then look 0 or 33 ms apart, and the game stood still for one, then jumped two. It also
    // reports a fake pixel density of 2 - on an ordinary screen four times the pixels to draw.
    // COARSE_CLOCK: the clock's smallest step, measured once, is 4 ms or more.
    // (review fix 2026-11-24: the smallest of 4 steps - one step read while the page was busy could make a
    // fine clock look coarse)
    const COARSE_CLOCK = (() => {
      let min = Infinity;
      for (let k = 0; k < 4 && min >= 4; k++) { const a = performance.now(); let b = a, i = 0; while (b === a && i++ < 5e6) b = performance.now(); if (b > a) min = Math.min(min, b - a); }
      return min >= 4 && min !== Infinity;
    })();
    rt.coarseClock = COARSE_CLOCK;
    // There the ticker gets an evened-out time: each refresh counts as the average gap, and what that leaves
    // over or short (debt) is paid back a little at a time, so the game keeps real time; a gap well over
    // the average (a real pause, a hidden tab) counts as it is. (Pixi skips a refresh whose time has not
    // moved - nothing was drawn in it - and the next one moved twice as far.)
    if (COARSE_CLOCK) {
      const tk = app.ticker, upd = tk.update.bind(tk);
      let last = null, smooth = 0, est = 1000 / 60, debt = 0;
      tk.update = (now = performance.now()) => {
        if (last === null) { last = smooth = now; return upd(now); }
        const raw = now - last; last = now;
        if (raw < 0 || raw > est * 2.5 + 17) { smooth += Math.max(0, raw); debt = 0; }
        else {
          est = est * 0.98 + raw * 0.02;
          debt += raw - est;
          // (only beyond 25 ms either way: the clock's own rounding swings the debt by up to one step, and
          // paying that back made the speed wobble a few % from refresh to refresh)
          const over = Math.abs(debt) > 25 ? debt - Math.sign(debt) * 25 : 0;
          const pay = Math.max(-est * 0.5, Math.min(est * 0.5, over * 0.1));
          debt -= pay;
          smooth += est + pay;
        }
        return upd(smooth);
      };
    }
    // opt-in rt.flexWidth (game.js, before rt.boot; author request 2026-11-25: cats): on phones and tablets the
    // stage narrows to the screen's shape - its height stays, its width goes down to rt.flexWidth stage pixels
    // (never wider than the game's own). rt.stageW is the width now; rt.onStageWidth(w) is called when it
    // changes (the screen turned, the browser's bars came or went). ?flexw in the address: also with a mouse.
    const FLEX = rt.flexWidth > 0 && rt.flexWidth < W0 && (TOUCH || /[?&]flexw\b/.test(location.search));
    // (author request 2026-11-28: on a 14 inch tablet Winterbells came out far too big) On tablets (the screen's short
    // side 600 CSS px or more) the narrowing stops at the scale that shows the game's own height at rt.flexMaxInches
    // inches (default 7: about a big phone's) - never smaller than the whole stage fitted, as without rt.flexWidth.
    // CSS px per inch estimated as on the front page's menu (sunshine/js/game.js): iPads 132, Android and other
    // tablets 125 (incl. Chrome asking for the computer site: Linux + touch), other touch screens 96. Phones unchanged.
    const FLEX_UA = navigator.userAgent;
    const FLEX_IPAD = /iPad/.test(FLEX_UA) || (/Macintosh/.test(FLEX_UA) && navigator.maxTouchPoints > 1);
    const FLEX_MOBILE = FLEX_IPAD || /Android|iPhone|iPod|Mobile/.test(FLEX_UA) || (/Linux/.test(FLEX_UA) && !/CrOS/.test(FLEX_UA) && navigator.maxTouchPoints > 1);
    const FLEX_PPI = FLEX_IPAD ? 132 : FLEX_MOBILE ? 125 : 96;
    const flexTablet = () => Math.min(screen.width, screen.height) >= 600;
    const flexW = () => {
      const vw = window.innerWidth, vh = window.innerHeight;
      if (!FLEX || !(vw > 0 && vh > 0)) return W;
      // (opt-in rt.flexShrink, e.g. 0.8 - author request 2026-11-25, high: the game is first shown smaller, down to
      // that part of the screen's height, before its sides are cut; the rest of the height is left empty)
      const k = rt.flexShrink > 0 && rt.flexShrink < 1 ? rt.flexShrink : 1;
      let s = vh * k / H0;   // (the scale the narrowed stage is shown at)
      if (flexTablet()) s = Math.min(s, Math.max(Math.min(vw / W0, vh / H0), (rt.flexMaxInches > 0 ? rt.flexMaxInches : 7) * FLEX_PPI / H0));
      return Math.round(Math.max(rt.flexWidth, Math.min(W0, vw / s)));
    };
    rt._flexPpi = FLEX_PPI;   // (for debugging)
    // opt-in rt.flexTall (with rt.flexWidth, e.g. 0.3 - author request 2026-11-25, sea): a screen taller than the
    // narrowed stage gets a taller stage, up to that much more of its height - the scale stays the one the width
    // sets, and the game decides where the extra height goes (rt.stageH; rt.onStageWidth(w, h) is called)
    const flexH = w => {
      const vw = window.innerWidth, vh = window.innerHeight;
      if (!FLEX || !(rt.flexTall > 0) || !(vw > 0 && vh > 0)) return H0;
      return Math.round(Math.max(H0, Math.min(H0 * (1 + rt.flexTall), w * vh / vw)));
    };
    const fit = () => {
      const nw = flexW(), nh = flexH(nw);
      if (nw !== W || nh !== H) {
        W = rt.stageW = nw;
        H = rt.stageH = nh;
        MZ.box = null;   // (review fix 2026-11-27: a menu screen's content measured again for the new stage size)
        if (rt._stageMask) rt._stageMask.clear().rect(0, 0, W, H).fill(0xffffff);
        if (rt.onStageWidth) { try { rt.onStageWidth(W, H); } catch (e) { console.error(e); } }
      }
      // (rt.fixedScale, set in game.js before rt.boot: always show the stage at that scale, e.g. 1)
      const s = rt.fixedScale || Math.min(window.innerWidth / W, window.innerHeight / H);
      const dpr = window.devicePixelRatio || 1;
      let cssW = Math.max(1, Math.floor(W * s));
      for (let i = 0; i < 8 && cssW > 1 && Math.abs(cssW * dpr - Math.round(cssW * dpr)) > 0.01; i++) cssW--;
      // (at most 4 renderer pixels per stage pixel; a game with a tiny stage shown big can raise
      // the cap with rt.maxRenderRes, set in game.js before rt.boot)
      let res = Math.round(cssW * dpr) / W;
      // opt-in rt.canvasRenderRes (game.js, before rt.boot): in canvas mode (no WebGL) draw at most
      // that many pixels per stage pixel and let the browser stretch the picture to the shown size -
      // softer, but Firefox's canvas mode could not draw cow / flight at full resolution in time
      // (review fix 2026-11-22: the maxRenderRes cap is one of these too - the picture stretched to the
      // fitted size; applied to res alone, the canvas came out smaller than the window fit)
      let cap = Math.min(rt.maxRenderRes || 4, rt.canvasMode && rt.canvasRenderRes ? rt.canvasRenderRes : Infinity);
      // (author request 2026-11-18) phones and tablets: at most TOUCH_RES pixels per stage pixel, the
      // browser stretching the picture to the screen - high-density screens (3 device pixels per CSS
      // pixel) made images about 9x the pixels of a desktop, past iPhone Safari's canvas memory for
      // the biggest games; the difference on a small screen is hard to see
      // (never below one device pixel per CSS pixel: metal's 200x120 stage shown 3.3x enlarged was
      // stretched 5x and blurry - such games look as on a normal-density screen)
      if (TOUCH) cap = Math.min(cap, Math.max(TOUCH_RES, s));
      // (canvas mode in a browser hiding its details - COARSE_CLOCK - one canvas pixel per CSS pixel: its
      // pixel density of 2 is made up, and LibreWolf drew sunny at 18 ms a refresh at it, 3.4 ms without)
      if (rt.canvasMode && COARSE_CLOCK && !TOUCH) cap = Math.min(cap, Math.max(s, 1e-3));
      const low = res > cap;
      if (low) res = cap;
      app.renderer.resize(W, H, res);
      app.canvas.style.width = (low ? cssW : app.canvas.width / dpr) + 'px';
      app.canvas.style.height = (low ? cssW * H / W : app.canvas.height / dpr) + 'px';
      return s;
    };
    const scale = fit();
    window.addEventListener('resize', fit);

    // Texture resolution: displayed scale x pixel density, with headroom for clips the game
    // enlarges, capped to keep memory reasonable.
    // (?sharpstill in the URL: the sharp still-screen picture on, for trying it on any game;
    // ?nosharp: off, whatever game.js says - comparing)
    if (/[?&]sharpstill\b/.test(location.search)) rt.sharpStill = true;
    if (/[?&]nosharp\b/.test(location.search)) rt.sharpStill = false;
    // (device pixels per stage pixel as drawn: the renderer's, capped on phones - not the screen's)
    const shown = app.renderer.resolution;
    let res = Math.max(1, Math.min(4, shown * ((rt.sharpStill === true || rt.sharpStill === 'rasters') && !rt.canvasMode ? 2 : (opts.textureHeadroom || 1.6))));
    if (TOUCH) res = Math.max(1, Math.min(res, shown));   // (phones: images at the drawn size from the start, no headroom)
    fixMirrorSeams();
    await buildTextures(res, Math.min(4, shown), opts.onProgress);

    const stage = new PIXI.Container();
    rt.stage = stage;
    app.stage.addChild(stage);
    // clip everything to the Flash stage rectangle
    const mask = new PIXI.Graphics().rect(0, 0, W, H).fill(0xffffff);
    rt._stageMask = mask;
    app.stage.addChild(mask);
    stage.mask = mask;

    // Global mouse tracking goes through DOM events: making the Pixi stage interactive
    // would make every shape hit-testable and they would swallow clicks meant for buttons.
    // (review fix 2026-11-22: the pointer leaving the game's page forgets its last position - replayed every
    // frame by rehoverNow - rt.hoverEveryFrame - a button under it turned "over" again with the mouse gone)
    document.addEventListener('pointerout', e => { if (!e.relatedTarget) rt._lastPointer = null; });
    const toStage = e => {
      // (review fix 2026-11-24: not the phone first-tap Start press - pressStart's made-up mouse events: replayed
      // by rehoverNow, they kept a button under that spot "over" until the first real touch)
      // (review fix 2026-11-27: and a pen / mouse copy (normalizePointer's flNorm - its trusted original is stopped):
      // a Firefox pen never set it, so a release at 0,0 wasn't put back where the pen was)
      if (e.isTrusted || e.flNorm) rt._lastPointer = e;
      const r = app.canvas.getBoundingClientRect();
      rt.mouse.x = (e.clientX - r.left) * W / r.width;
      rt.mouse.y = (e.clientY - r.top) * H / r.height;
      // opt-in rt.touchAimGap (game.js; author request 2026-11-24 - bugs, hatchings, roperunner, rainmaker, wings):
      // on touch screens the game sees the finger a little higher than it is, so what follows the finger isn't
      // hidden under it. The gap is the same on the glass everywhere - true: 60 CSS px on phones (the screen's
      // short side under 600 CSS px, where a finger covers more of the game), 40 on tablets; or
      // { phone, tablet } in CSS px. It shrinks to nothing over the last two gaps above the bottom edge, so a
      // finger at the bottom still reaches it. Buttons are hit where the finger really is (Pixi's own events).
      rt.mouse.realY = rt.mouse.y;   // (where the finger really is, for a game's own checks)
      if (rt.touchAimGap && e.pointerType === 'touch' && r.width > 0) {
        const g = rt.touchAimGap, phone = Math.min(screen.width, screen.height) < 600;
        const gap = (phone ? (g.phone != null ? g.phone : 60) : (g.tablet != null ? g.tablet : 40)) * W / r.width;
        if (gap > 0) rt.mouse.y -= gap * Math.max(0, Math.min(1, (H - rt.mouse.y) / (2 * gap)));
      }
      // (a menu screen shown zoomed - menuZoomStep: the mouse in the game's own stage pixels; the canvas place kept
      // in rt._rawMouse, to put the mouse again while the zoom eases)
      rt._rawMouse = { x: rt.mouse.x, y: rt.mouse.y, realY: rt.mouse.realY };
      if (MZ.z !== 1 || MZ.x || MZ.y) { rt.mouse.x = (rt.mouse.x - MZ.x) / MZ.z; rt.mouse.y = (rt.mouse.y - MZ.y) / MZ.z; rt.mouse.realY = (rt.mouse.realY - MZ.y) / MZ.z; }
    };
    // a dragged clip follows the mouse at once (as in Flash/Ruffle): its new position is committed as
    // the logical one, so a button action before the next frame reads it
    // Pens (Wacom / Windows Ink) can end a press with pointercancel or with no event at all, which
    // left buttons and drags held (bauns' ball). Pixi and this runtime only listen for pointerup, so
    // a missed release is replayed as a real pointerup dispatched on the element under the pointer
    // (Pixi then tells release from releaseOutside as usual): on pointercancel, and on a move whose
    // buttons no longer include the one that pressed.
    let downMask = 0, downId = null, replaying = false;
    const replayUp = e => {
      if (replaying || !rt.mouse.down) return;
      replaying = true;
      try {
        // (a cancel event's position can be 0,0: use the last known position then)
        const lp = rt._lastPointer, bad = e.type === 'pointercancel' && !e.clientX && !e.clientY && lp;
        const cx = bad ? lp.clientX : e.clientX, cy = bad ? lp.clientY : e.clientY;
        const t = document.elementFromPoint(cx, cy) || document.body;
        t.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, composed: true, cancelable: true, clientX: cx, clientY: cy, screenX: e.screenX, screenY: e.screenY, pointerId: e.pointerId, pointerType: e.pointerType, isPrimary: e.isPrimary, button: 0, buttons: 0 }));
      } finally { replaying = false; }
      if (rt.mouse.down) { rt.mouse.down = false; dispatchMouse('Up'); }
    };
    window.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch' && !isMainTouch(e)) return;   // (other fingers: see mainPointer)
      if (rt.mouse.down && downMask && e.pointerType !== 'touch' && e.pointerId === downId && !(e.buttons & downMask)) replayUp(e);
      toStage(e); if (rt.root) { restoreLogical(); updateDrag(); commitLogical(); dispatchMouse('Move'); }
    });
    // (review fix 2026-11-24, author report: on a phone, shots went to the previous tap) Pixi hears a press on the
    // canvas, and a release on the window, in the capture phase - before the listeners here - so button presses /
    // releases ran with the pointer where it was before. A mouse moves there first (pointermove), a finger doesn't:
    // duck's wave, frog's jump, koala's tree, voyage's aim used the last tap. The position is taken first, here.
    const takeFirst = e => {
      if (!mainPointer(e) || (e.type === 'pointerdown' && e.target !== app.canvas)) return;
      toStage(e); if (rt.root) { restoreLogical(); updateDrag(); commitLogical(); }
    };
    // (review fix 2026-11-25: called from window listeners added when this file loads - before Pixi adds its own)
    rt._takeFirst = takeFirst;
    // (review fix 2026-11-25: a finger whose lift never arrived - see resetTouches - lets its mouse button go)
    rt._dropPointer = () => { if (rt.mouse.down) { rt.mouse.down = false; dispatchMouse('Up'); } };
    app.canvas.addEventListener('pointerdown', e => { if (!mainPointer(e)) return; window.focus(); toStage(e); downMask = e.buttons || 1; downId = e.pointerId; if (rt._blockPress) return; rt.mouse.down = true; dispatchMouse('Down'); });   // (a press the guard held back leaves the mouse up: no Up without its Down later)
    window.addEventListener('pointerup', e => { if (!mainPointer(e)) return; toStage(e); if (rt.mouse.down) { rt.mouse.down = false; dispatchMouse('Up'); } });
    // (review fix 2026-11-28: a touch the system took away - an edge swipe, the notification shade - is let go without a
    // release on what was under the finger: a made-up pointerup there clicked the button it was on)
    window.addEventListener('pointercancel', e => { if (e.pointerId !== downId) return; if (e.pointerType === 'touch') { rt._unpressAll(); if (rt._dropPointer) rt._dropPointer(); } else replayUp(e); });
    // A pen lifted out of hover range (or ending a tap on a tablet that reports no hover) makes the
    // browser send pointerout / pointerleave at the pen's position. Pixi took that as leaving every
    // button (rollOut), and the pen's next appearance as a new rollOver: cats' touched cat sat, then
    // stood up again. For pens, a leave inside the game canvas is ignored (the pen stays where it
    // was, as a mouse cursor would); moving off the canvas still leaves.
    // (its return, pointerover, is swallowed too while the pen still counts as inside: Pixi sends a
    // new rollOver for every pointerover)
    const penInside = new Set();
    const penOverOut = e => {
      // (pens and mouse-type pointers: Firefox's pen is 'mouse'; a real mouse enters / leaves the
      // canvas once, so this changes nothing for it)
      if (e.pointerType !== 'pen' && e.pointerType !== 'mouse') return;
      if (e.type === 'pointerover' || e.type === 'pointerenter') {
        if (penInside.has(e.pointerId)) e.stopImmediatePropagation();
        else if (e.target === app.canvas) penInside.add(e.pointerId);
        return;
      }
      const r = app.canvas.getBoundingClientRect();
      if (e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom) e.stopImmediatePropagation();
      else if (e.target === app.canvas) penInside.delete(e.pointerId);
    };
    for (const t of ['pointerover', 'pointerenter', 'pointerout', 'pointerleave']) window.addEventListener(t, penOverOut, true);
    // diagnostics: page URL with ?fps shows the screen refreshes and game frames per second, the
    // slowest refresh and the renderer (once a second, top left). Kept as light as possible: it
    // counts in the game's own ticker (after the render) and, in canvas mode, writes the numbers into
    // the game canvas - an element over the canvas put Firefox's canvas mode on a slow path.
    if (/[?&]fps\b/.test(location.search)) {
      const box = document.createElement('div');
      box.style.cssText = 'position:fixed;left:0;top:0;z-index:99999;background:#000;color:#fff;font:12px monospace;padding:3px 6px;pointer-events:none;white-space:pre';
      if (!rt.canvasMode) document.body.appendChild(box);
      let n = 0, worst = 0, last = performance.now(), t0 = last, f0 = rt.frameCount, lines = null, slow = 0;
      const fpsPrev = { n: 0, fx: 0, r: 0 };
      const diag = { miss: 0, n: 0, why: {} }, diagId = (/[?&]shape=([\w@.]+)/.exec(location.search) || [])[1];
      app.ticker.add(() => {
        const now = performance.now(); n++; worst = Math.max(worst, now - last); if (now - last > 20) slow++; last = now;
        if (diagId) {
          // every copy of the shape on stage: drawn this refresh?
          const copies = [];
          (function v(o) { for (const c of o.children) { if (c instanceof ShapeObj) { if (String(c.shapeId) === diagId) copies.push(c); } else if (c.children && c.children.length) v(c); } })(rt.stage);
          let bad = null;
          for (const c of copies) {
            const sp = c.sprite, m = sp.worldTransform, tx = sp.texture;
            let hidden = false, alpha = 1; for (let o = sp; o && o !== app.stage; o = o.parent) { if (!o.visible) hidden = true; if (o.renderable === false && o === sp) bad = bad || 'culled'; alpha *= o.alpha; }
            if (hidden) continue;  // (a copy not on show: not a blink)
            if (alpha <= 0.004) bad = bad || 'alpha0';
            else if (!tx || tx === PIXI.Texture.EMPTY || !(tx.width > 0)) bad = bad || 'notex';
            else if (tx.source && tx.source.resource && 'width' in tx.source.resource && !(tx.source.resource.width > 0)) bad = bad || 'closedbitmap';
            else if (![m.a, m.b, m.c, m.d, m.tx, m.ty].every(Number.isFinite) || Math.abs(m.a * m.d - m.b * m.c) < 1e-6) bad = bad || 'badmatrix';
          }
          diag.n++; if (bad) { diag.miss++; diag.why[bad] = (diag.why[bad] || 0) + 1; }
        }
        if (now - t0 >= 1000) {
          const sec = (now - t0) / 1000;
          lines = [`screen ${(n / sec).toFixed(0)} fps  game ${((rt.frameCount - f0) / sec).toFixed(1)}/${LIB.stage.fps} fps`, `slowest ${worst.toFixed(0)} ms  ${rt.canvasMode ? 'canvas' : app.renderer.name}${rt.coarseClock ? '  coarse clock' : ''}`];
          // (review fix 2026-11-24: "coarse clock" - the browser rounds its clock, LibreWolf to 16.7 ms: refreshes
          // then read 0 or 33 ms apart, so "slowest" and "slow" count some smooth refreshes as slow)
          // (canvas mode: average drawing time per refresh over the last second - effects (blur, glow,
          // colour) and the rest of the picture - and how many slow refreshes (over 20 ms))
          if (rt.canvasMode && rt.fxStats) {
            const st = rt.fxStats, p = fpsPrev, dn = st.n - p.n || 1;
            lines.push(`effects ${((st.fxMs - p.fx) / dn).toFixed(1)} ms  draw ${((st.renderMs - p.r) / dn).toFixed(1)} ms  slow ${slow}`);
            p.n = st.n; p.fx = st.fxMs; p.r = st.renderMs;
          }
          slow = 0;
          // ?fps&shape=<id>: also the first visible copy of that shape - raster resolution, device
          // pixels per raster pixel, device position (diagnosing soft text in one browser) - and, over
          // the last second, the refreshes in which a copy was not drawn (culled, hidden, faded out,
          // empty or broken texture, bad transform; diagnosing blinking art)
          const sid = (/[?&]shape=([\w@.]+)/.exec(location.search) || [])[1];
          if (sid) {
            let found = null;
            (function v(o) { for (const c of o.children) { if (found) return; if (c.visible === false) continue; if (c instanceof ShapeObj && String(c.shapeId) === sid) { found = c; return; } if (c.children && c.children.length) v(c); } })(rt.stage);
            const rr = app.renderer.resolution, dpr = window.devicePixelRatio || 1;
            if (found) {
              const sp = found.sprite, m = sp.worldTransform, P = sp.toGlobal({ x: 0, y: 0 }), t = textures[found.shapeId];
              lines.push(`shape ${sid} res ${t ? t.res.toFixed(3) : '-'} tex ${sp.texture.width}x${sp.texture.height} k ${(Math.hypot(m.a, m.b) * rr).toFixed(3)}`);
              lines.push(`  at ${(P.x * rr).toFixed(2)},${(P.y * rr).toFixed(2)} rr ${rr.toFixed(3)} dpr ${dpr}`);
            } else lines.push(`shape ${sid} not shown  rr ${rr.toFixed(3)} dpr ${dpr}`);
            lines.push(`  missing ${diag.miss}/${diag.n} refreshes ${Object.entries(diag.why).map(([k, v]) => k + ' ' + v).join(' ')}`);
            diag.miss = 0; diag.n = 0; diag.why = {};
          }
          if (!rt.canvasMode) box.textContent = lines.join('\n');
          n = 0; worst = 0; t0 = now; f0 = rt.frameCount;
        }
        if (rt.canvasMode && lines) {
          // (in CSS pixels: canvas pixels per CSS pixel - the stage may be shown magnified)
          const x = app.canvas.getContext('2d'), r = app.canvas.width / (app.canvas.clientWidth || app.canvas.width);
          x.save(); x.setTransform(r, 0, 0, r, 0, 0);
          x.font = '12px monospace'; x.fillStyle = '#000'; x.fillRect(0, 0, 12 + Math.max(...lines.map(l => x.measureText(l).width)), 4 + lines.length * 14);
          x.fillStyle = '#fff'; x.font = '12px monospace'; x.textBaseline = 'top';
          lines.forEach((l, i) => x.fillText(l, 6, 3 + i * 14));
          x.restore();
        }
      }, null, PIXI.UPDATE_PRIORITY.UTILITY);
    }
    // diagnostics: page URL with ?penlog shows every pointer / mouse / touch event the browser sends
    // (type, pointerType, id, button, buttons, position, target) in a box with a Copy button
    if (/[?&]penlog\b/.test(location.search)) {
      const box = document.createElement('div');
      box.style.cssText = 'position:fixed;left:0;top:0;z-index:99999;width:100%;max-height:22%;overflow:hidden;background:rgba(255,255,255,.75);font:10px monospace;color:#000;padding:2px 4px;box-sizing:border-box;pointer-events:none';  // (clicks go through to the game)
      const btn = document.createElement('button'); btn.textContent = 'Copy log'; btn.style.cssText = 'float:right;pointer-events:auto;font:12px sans-serif;padding:2px 8px';
      const pre = document.createElement('pre'); pre.style.margin = '0';
      box.append(btn, pre); document.body.appendChild(box);
      const lines = []; const t0 = performance.now();
      btn.onclick = () => { const t = navigator.userAgent + '\n' + lines.join('\n'); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => { btn.textContent = 'Copied'; }, () => { const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); btn.textContent = 'Copied'; }); };
      const cr = () => app.canvas.getBoundingClientRect();
      const log = e => {
        if (box.contains(e.target)) return;
        const r = cr(), sx = Math.round((e.clientX - r.left) * W / r.width), sy = Math.round((e.clientY - r.top) * H / r.height);
        const tg = e.target === app.canvas ? 'canvas' : (e.target && e.target.nodeName || '?').toLowerCase();
        lines.push(`${Math.round(performance.now() - t0)}ms ${e.type} ${e.pointerType || ''} id=${(e.pointerId != null ? e.pointerId : (''))} b=${e.button} bs=${e.buttons} @${sx},${sy} ${tg} down=${rt.mouse.down ? 1 : 0}`);
        if (lines.length > 600) lines.splice(0, 100);
        pre.textContent = lines.slice(-8).join('\n');
      };
      for (const t of ['pointerdown', 'pointerup', 'pointercancel', 'pointerover', 'pointerout', 'pointerenter', 'pointerleave', 'gotpointercapture', 'lostpointercapture', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'touchcancel', 'contextmenu', 'dragstart', 'selectstart']) window.addEventListener(t, log, true);
      let lastMove = 0; window.addEventListener('pointermove', e => { const n = performance.now(); if (n - lastMove > 120 || !e.buttons !== !rt.mouse.down) { lastMove = n; log(e); } }, true);
    }
    app.canvas.addEventListener('contextmenu', e => e.preventDefault());

    rt.root = new MovieClip('main', LIB.main);
    rt.root.v = opts.globals || rt.root.v;
    stage.addChild(rt.root);
    runClassHook(rt.root, null); // AS3 document class
    if (IS_AS3) fireAddedAS(rt.root);
    opts.onReady && opts.onReady(rt);
    flushQueue();

    // ---- sharp still screens (author request 2026-11-17)
    // At a zoom that isn't a whole number (the page's 1.045x, 1.3x ...) fine lettering and lines land
    // between screen pixels and come out soft. Once nothing on screen has changed for a moment (a title,
    // instructions or end screen waiting for a click), the stage is drawn once at twice the resolution
    // and shrunk to the screen's pixels with the browser's high-quality smoothing, and that picture is
    // shown instead. The stage stays in place, invisible (alpha 0: still found under the mouse), so
    // buttons work. Anything changing (animation, a button lighting up, a fade, a resize) switches
    // straight back to live drawing. WebGL only; not at whole-number zooms (already sharp). Opt-in:
    // rt.sharpStill = true (game.js) - games with fine lettering gain; soft painted art comes out a
    // touch softer, so those games leave it off. It also draws the shapes at twice the screen size
    // (the picture needs that detail); rt.sharpStill = 'rasters': only that - games whose live
    // drawing came out sharper that way than the picture (work/_survey, 2026-11-17). Pixi's own change tracking tells what changed:
    // each render group's lists of moved / redrawn objects and its structure flag, before rendering.
    // Fades (author request 2026-11-17): a fade is a box over the screen whose alpha changes each
    // frame. When the only thing changing is drawn on top of everything else, the picture stays (made
    // without it) and that object alone is drawn live above it (overlay mode): the screen stays sharp
    // through the fade.
    const SS = { pic: null, ov: null, ovPic: null, frame: -1, rr: 0, shown: false, alpha: 1, retry: 0, fadeT: new WeakMap(), lastChange: 0, set: null };
    // what changed since the last refresh, from Pixi's update lists (null: objects were added, removed
    // or reordered - not worked out)
    const changedObjs = (rg, out) => {
      if (!rg) return out;
      if (rg.structureDidChange) return null;
      for (const d in rg.childrenToUpdate) { const l = rg.childrenToUpdate[d]; for (let i = 0; i < l.index; i++) out.add(l.list[i]); if (out.size > 48) return null; }   // (many changes: an animated screen - not listed further)
      const r = rg.childrenRenderablesToUpdate;
      if (r) for (let i = 0; i < r.index; i++) out.add(r.list[i]);
      for (const c of rg.renderGroupChildren || []) if (!changedObjs(c, out)) return null;
      return out;
    };
    const underStage = o => { for (let n = o.parent; n; n = n.parent) if (n === stage) return true; return false; };
    // the objects drawn before / after o (its siblings and its parents' siblings, in drawing order);
    // null when more than 3 things are drawn after it (then it is not an overlay)
    const layers = o => {
      const below = [], above = [];
      for (let n = o; n && n !== stage; n = n.parent) {
        const p = n.parent;
        if (!p) return null;
        const ks = p.children, i = ks.indexOf(n);
        for (let j = 0; j < ks.length; j++) {
          const k = ks[j];
          if (k === n || !k.visible || k.alpha <= 0) continue;
          if (k.zIndex > n.zIndex || (k.zIndex === n.zIndex && j > i)) above.push(k); else below.push(k);
        }
      }
      return above.length > 3 ? null : { below, above };
    };
    // (review fix 2026-11-18: the images are freed when not shown - they were kept until the next one)
    const freeTex = sp => { if (!sp) return; const t = sp.texture; sp.texture = PIXI.Texture.EMPTY; if (t && t !== PIXI.Texture.EMPTY && !t.flKeep) t.destroy(true); };
    const hideOverlay = () => { if (SS.ov) { SS.ov = null; if (SS.ovPic) { SS.ovPic.visible = false; SS.ovPic.texture = PIXI.Texture.EMPTY; } if (SS.ovTex && !SS.ovTex.destroyed) SS.ovTex.destroy(true); SS.ovTex = null; } };
    const showLive = () => {
      hideOverlay();
      if (!SS.shown) return;
      SS.shown = false; stage.alpha = SS.alpha; SS.pic.visible = false; freeTex(SS.pic);
    };
    // the overlay drawn live above the picture: the stage rendered with everything drawn before o
    // hidden (o and whatever is drawn after it - e.g. arctic's border frame - in their own order), at the
    // screen's resolution, on a transparent background
    function drawOverlay(o, L) {
      const R = app.renderer;
      const saved = L.below.map(k => [k, k.alpha]), m = stage.mask, a = stage.alpha;
      // (review fix 2026-11-18) one render texture, drawn into again on every refresh of a fade - a new
      // texture per refresh was freed again, but churned GPU memory and Pixi's texture list
      if (!SS.ovTex || SS.ovTex.destroyed || SS.ovTex.source._resolution !== R.resolution || SS.ovTex.width !== W || SS.ovTex.height !== H) {
        if (SS.ovTex && !SS.ovTex.destroyed) SS.ovTex.destroy(true);
        SS.ovTex = PIXI.RenderTexture.create({ width: W, height: H, resolution: R.resolution, antialias: true });
      }
      let ok = true;
      try {
        for (const [k] of saved) k.alpha = 0;
        stage.mask = null;
        if (SS.shown) stage.alpha = SS.alpha;
        R.render({ container: stage, target: SS.ovTex, clear: true, clearColor: [0, 0, 0, 0], transform: new PIXI.Matrix() });
      } catch (e) { ok = false; } finally { for (const [k, ka] of saved) k.alpha = ka; stage.mask = m; stage.alpha = a; }
      if (!ok) return false;
      if (!SS.ovPic) { SS.ovPic = new PIXI.Sprite(); SS.ovPic.eventMode = 'none'; SS.ovPic.visible = false; app.stage.addChild(SS.ovPic); }
      SS.ovPic.texture = SS.ovTex;
      SS.ovPic.visible = true;
      SS.ov = o;
      return true;
    }
    // (review fix 2026-11-18: Winterbells stuttered for a frame now and then while scrolling) The
    // picture is drawn on the graphics card: the stage at twice the screen's pixels into a render
    // texture, shown at the screen's pixels - linear sampling at exactly 2:1 averages each 2x2 block
    // (a box shrink). It used to be read back to a canvas and shrunk there (higher quality), which
    // stalled the frame 10-30 ms: during play, every short still moment was a stutter.
    function makeStill(hide) {
      const R = app.renderer, cw = app.canvas.width;
      const res2 = 2 * cw / W;   // (exactly twice the canvas's pixels across)
      // (review fix 2026-11-22: not past the graphics card's largest texture - it fails without an error,
      // and the still screen showed an empty picture; drawn live instead)
      const maxT = (R.gl && R.gl.getParameter(R.gl.MAX_TEXTURE_SIZE)) || 4096;
      if (2 * cw > maxT || 2 * app.canvas.height > maxT) return false;
      if (!SS.big || SS.big.destroyed || Math.abs(SS.big.source._resolution - res2) > 1e-6 || SS.big.width !== W || SS.big.height !== H) {
        if (SS.big && !SS.big.destroyed) SS.big.destroy(true);
        SS.big = PIXI.RenderTexture.create({ width: W, height: H, resolution: res2, antialias: true });
        SS.big.flKeep = true;
      }
      const m = stage.mask, a = stage.alpha, saved = (hide || []).map(k => [k, k.alpha]);
      let ok = true;
      try {
        stage.mask = null;   // (the render texture is the stage rectangle already)
        if (SS.shown) stage.alpha = SS.alpha;   // (a new picture while the old one shows: the stage is at alpha 0)
        for (const [k] of saved) k.alpha = 0;   // (overlay mode: the picture without the overlay and what is above it)
        // (on the stage colour, opaque)
        const bg = new PIXI.Color(LIB.stage.bg || '#fff').toArray();
        R.render({ container: stage, target: SS.big, clear: true, clearColor: [bg[0], bg[1], bg[2], 1], transform: new PIXI.Matrix() });
      } catch (e) { ok = false; } finally { stage.mask = m; stage.alpha = a; for (const [k, ka] of saved) k.alpha = ka; }
      if (!ok) return false;
      if (!SS.pic) {
        SS.pic = new PIXI.Sprite(); SS.pic.roundPixels = true; SS.pic.eventMode = 'none'; SS.pic.visible = false;
        app.stage.addChildAt(SS.pic, app.stage.getChildIndex(stage) + 1);
      }
      SS.pic.texture = SS.big;
      SS.pic.scale.set(1);
      return true;
    }
    const showPic = () => { if (!SS.shown) { SS.shown = true; SS.alpha = stage.alpha; stage.alpha = 0; } SS.pic.visible = true; };
    // (author request 2026-11-18) what changed this refresh, for every game: the last game frame anything
    // on the stage changed (SS.lastChange) decides when the image size check may run - on still screens
    // only (titles, instructions, end screens), never during play, where re-making an image stuttered
    function noteActivity() {
      let set = changedObjs(app.stage.renderGroup, new Set());
      if (SS.forced) { SS.forced = false; set = null; }   // (changes noted earlier this refresh: see rt._noteChanges)
      SS.set = set;
      if (!set || [...set].some(o => o !== stage && underStage(o))) SS.lastChange = rt.frameCount;
    }
    // (debugging: what made the last refresh count as a change - the still-screen checks wait for none)
    rt._stillInfo = () => ({ frame: rt.frameCount, lastChange: SS.lastChange, changed: SS.set ? [...SS.set].filter(o => o !== stage && underStage(o)).map(o => o.constructor.name + (o.shapeId !== undefined ? '#' + o.shapeId : '') + (o._name ? ' ' + o._name : '') + (o.parent && o.parent.shapeId !== undefined ? ' in#' + o.parent.shapeId : '')).slice(0, 12) : '(structure or many)' });
    function stillStep() {
      const rr = app.renderer.resolution, now = performance.now();
      const on = rt.sharpStill === true && !rt.transparentStage && !rt.touchDevice && MZ.z === 1 && !MZ.x && !MZ.y && Math.abs(rr - Math.round(rr)) > 0.01;   // (not while a menu is zoomed - ?menuzoom: the picture is drawn unzoomed)
      if (!on) {
        SS.frame = rt.frameCount; SS.rr = rr; showLive();
        // (review fix 2026-11-22: the 2x picture's render texture freed while the feature is off - a resize
        // to a whole-number zoom kept about 14 megapixels of graphics memory for good)
        if (SS.big && !SS.big.destroyed) { if (SS.pic && SS.pic.texture === SS.big) SS.pic.texture = PIXI.Texture.EMPTY; SS.big.destroy(true); SS.big = null; }
        return;
      }
      const set = SS.set;
      let roots = null;
      if (set) {
        const under = [...set].filter(o => o !== stage && underStage(o));
        roots = under.filter(o => { for (let n = o.parent; n && n !== stage; n = n.parent) if (set.has(n)) return false; return true; });
      }
      const resized = rr !== SS.rr;
      SS.rr = rr;
      const still = rt.frameCount - SS.frame >= 3;   // nothing but an overlay changed for 3 game frames
      if (set && !resized && roots.length === 0) {
        // nothing changed: after 3 game frames, the picture
        if (SS.shown || now < SS.retry || !still) return;
        if (makeStill()) showPic(); else SS.retry = now + 5000;
        return;
      }
      // only one object changed (a fade box), with at most 3 things drawn after it: the picture without
      // them, they live above it
      // (review fix 2026-11-18: only a fade - an object covering at least half the stage - Winterbells'
      // bunny, the only thing moving, kept switching modes: a flicker as it turned)
      // (the engine's own bounds: clips replace Pixi's getBounds with Flash's)
      const big = o => { const bb = boundsIn(o, stage); return !!bb && Math.max(0, Math.min(bb.x1, W) - Math.max(bb.x0, 0)) * Math.max(0, Math.min(bb.y1, H) - Math.max(bb.y0, 0)) >= 0.5 * W * H; };
      // ... and whose only change is its alpha: same place, size and turn as at the last check (the
      // first refresh of a fade is drawn live). Winterbells' scrolling world - one big object moving -
      // otherwise counted as a fade.
      const fadeOnly = o => {
        const t = [o.x, o.y, o.scale.x, o.scale.y, o.rotation, o.skew.x, o.skew.y], prev = SS.fadeT.get(o);
        SS.fadeT.set(o, t);
        return !!prev && prev.every((v, i) => v === t[i]);
      };
      // (cheapest test first: the bounds of a whole scrolling world are costly to work out every refresh)
      const L = set && !resized && roots.length === 1 && fadeOnly(roots[0]) && big(roots[0]) ? layers(roots[0]) : null;
      if (L) {
        const o = roots[0];
        if (SS.ov === o && SS.shown) { if (!drawOverlay(o, L)) { SS.frame = rt.frameCount; showLive(); } return; }
        if (SS.shown || still) {
          if (makeStill([o, ...L.above]) && drawOverlay(o, L)) { showPic(); return; }
          SS.frame = rt.frameCount;   // (could not: live, try again later)
        }
        // (the rest is not still for 3 game frames yet: live; the overlay's own changes don't count -
        // a fade that starts with a new screen goes over the picture once the screen has settled)
        showLive(); return;
      }
      // anything else changed. One change after a still spell (a button lighting up, a resize, the fade
      // box going): a new picture at once, so the screen doesn't blink soft; changes that keep coming
      // (an animation) switch to live drawing.
      if (SS.shown && still) {
        SS.frame = rt.frameCount;
        hideOverlay();
        if (makeStill()) { showPic(); return; }
      }
      SS.frame = rt.frameCount; showLive();
    }
    // (something about to use up Pixi's change lists early - rehoverNow - calls this first)
    rt._noteChanges = () => { const c = changedObjs(app.stage.renderGroup, new Set()); if (!c || c.size) SS.forced = true; };
    rt._sharpStill = SS; rt._makeStill = makeStill;   // (debugging: SS.shown, a new picture)

    const step = 1000 / LIB.stage.fps;
    let acc = 0, lastResCheck = -1e9;
    const RES_CHECK = rt.resCheck === true || /[?&]rescheck\b/.test(location.search);   // (see the check below)
    const NO_INTERP = /[?&]nointerp\b/.test(location.search);
    // (a label in the corner while a test switch is on, so it is clear which version is running)
    if (NO_INTERP || RES_CHECK) {
      const tag = document.createElement('div');
      tag.textContent = [NO_INTERP && 'no interp', RES_CHECK && 'rescheck'].filter(Boolean).join(' + ') + ' · engine 2026-11-18';
      tag.style.cssText = 'position:fixed;left:4px;top:4px;z-index:2147483647;padding:2px 6px;font:12px/1.3 monospace;color:#fff;background:rgba(200,0,0,.8);border-radius:3px;pointer-events:none';
      document.body.appendChild(tag);
    }
    rt.interp = [];
    // (Pixi renders from its ticker at LOW priority, after this ticker callback: see holdRender)
    app.ticker.remove(app.render, app);
    // (see lazyShape) while shape images are still being made, a picture with a shape on it whose image
    // isn't ready is not drawn. The first picture waits for its images (at most 1.5 s; the page is
    // still blank). After that (author request 2026-11-19: a player clicking Start before all images
    // were made saw the title freeze): the last picture fades out to the stage colour - the reverse of
    // the games' fade-in - the game waits there, paused, until all the images are made, and
    // the cover fades away again (at most 15 s of waiting).
    const LAZY_FADE = 500;   // ms
    let lazyWait = 0;
    const lz = { el: null, on: false, t: 0, hold: false, acted: false };
    // (author request 2026-11-19: the menu faded out and in on every load) the cover is for a screen the
    // player asked for (a click or key before all images were made); a screen the game moves on to by
    // itself shortly after it starts (the menu building its tiles) just waits, paused, on the last
    // picture (lz.hold, at most 1.5 s)
    ['pointerdown', 'keydown', 'touchstart'].forEach(ev => window.addEventListener(ev, () => { if (rt._shownAt) lz.acted = true; }, true));
    const lzCover = () => {
      const r = app.canvas.getBoundingClientRect();
      Object.assign(lz.el.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    };
    const lazyReady = () => {
      if (lz.on) {
        const waited = performance.now() - lz.t;
        // (waits for all the images still to make, not only this screen's: one fade at most, not another on the next screen)
        if (((lazy.jobs.size || lazy.busy) && waited < 15000) || waited < LAZY_FADE) { lzCover(); return false; }
        lz.on = false;   // images made, screen fully covered: carry on, and uncover
        lazy.wanted.clear();   // (after the 15 s limit: shown without the late images, no new fade for them)
        lz.acted = false;   // (review fix 2026-11-21: the next wait needs a new click for a cover, not this one)
        const el = lz.el;
        el.style.opacity = '0';
        setTimeout(() => { if (!lz.on) el.style.display = 'none'; }, LAZY_FADE + 50);
        return true;
      }
      // The first picture: waits for the images of the shapes on it (at most 1.5 s), and - a library
      // with its pictures in a file of their own (PICS, the main menu) - up to PICS_GRACE for that file
      // and its images (author request 2026-11-19: on a fast connection or from the browser's saved
      // copies the file is in by then, and the page is drawn complete, without empty tiles or a fade).
      // (_shownAt: when the first picture is drawn - the loading ring and debugging)
      if (!rt._shownAt) {
        const now = performance.now();
        if (!lazyWait) lazyWait = now;
        // (review fix 2026-11-19: only the file's download is timed. Making its images is the computer's
        // work - right after a game page closed it took longer than PICS_GRACE now and then, and a fast
        // return to the menu faded in as if slow. With the file in, the first picture waits for them, up
        // to 1.5 s.)
        const w = now - lazyWait, pics = PICS.wait, making = !PICS.wait && !!PICS.late;
        if ((lazy.wanted.size && w <= 1500) || (pics && w <= PICS_GRACE) || (making && w <= 1500)) return false;
        lazyWait = 0; rt._shownAt = now;
        pageBridgeShown();
        app.canvas.style.visibility = '';   // (drawn in this refresh: shown with it)
        // (author request 2026-11-19) slow (the picture file not in by then): the page fades in, empty
        // tiles and all, and the pictures fade in after it when they are in; fast: shown at once
        // (stepped each refresh: a CSS transition on the canvas didn't run when set as it was first drawn)
        if (pics) {
          const cv = app.canvas, t0 = now;
          cv.style.opacity = '0';
          const step = () => {
            const k = Math.min(1, (performance.now() - t0) / PICS_FADE);
            cv.style.opacity = k < 1 ? String(k) : '';
            if (k < 1) requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        }
        return true;
      }
      if (!lazy.wanted.size) { lazyWait = 0; lz.hold = false; return true; }
      if (!lz.acted) {
        const now = performance.now();
        if (!lazyWait) lazyWait = now;
        lz.hold = now - lazyWait <= 1500;
        return !lz.hold;
      }
      lz.hold = false;
      if (!lz.el) {
        lz.el = document.createElement('div');
        lz.el.style.cssText = `position:fixed;pointer-events:none;z-index:2147483646;background:${LIB.stage.bg || '#fff'};opacity:0;transition:opacity ${LAZY_FADE}ms linear`;
        document.body.appendChild(lz.el);
      }
      lz.on = true; lz.t = performance.now(); rt._lazyFades = (rt._lazyFades || 0) + 1;   // (debugging: fades shown)
      lz.el.style.display = 'block';
      lzCover();
      void lz.el.offsetWidth;   // (the fade starts from transparent)
      lz.el.style.opacity = '1';
      return false;
    };
    // (review fix 2026-11-21: lazyReady runs on every refresh, also while a click holds the drawing
    // - rt._hold: only it ends a pause for images, and only the paused logic cleared rt._hold - one
    // click under the cover froze the game for good)
    // (review fix 2026-11-22: an error while drawing is logged and the next refresh tries again)
    let lastDrawMs = 0;
    // (review fix 2026-11-22: the canvas-mode effects are undone even after an error - their clips stayed hidden for good)
    // (author request 2026-11-25) screen-wide fades. The games fade with a plain rectangle the size of their stage
    // (a fade clip), which left the rest of a phone's screen - the stage's extra width or height (rt.flexWidth /
    // flexTall), a title screen made smaller, the page around the canvas - unfaded. Now, for every game: while a
    // plain solid rectangle (coverInfo) covers the whole game stage, it is drawn over the whole canvas instead, in
    // its own place among the layers, and the page around the canvas takes the colour all such rectangles give
    // over the stage's background. Not inside a button, a mask or a clip drawn through a canvas colour effect.
    let pageBg = '';
    // (the page's own colour, as its style sets it - not the stage's: around's page is green around a cream
    // stage, and its fade showed cream page bands that turned green at once when it ended)
    let baseBg = null;
    const pageColour = () => {
      if (baseBg) return baseBg;
      let c = null;
      try { const s = getComputedStyle(document.body).backgroundColor; if (s && !/rgba\(.*,\s*0\)$|transparent/.test(s)) c = new PIXI.Color(s).toArray(); } catch (e) { /* none */ }
      return (baseBg = c || new PIXI.Color(LIB.stage.bg || '#fff').toArray());
    };
    pageColour();   // (read before the fades change it)
    const unextend = o => {
      if (o._fadeExt && o._fadeExt.parent) o.removeChild(o._fadeExt);
      // (review fix 2026-11-26: a shape let go for good frees its rectangle - each new fade clip kept one)
      if (o._fadeExt && (o.destroyed || !o.parent)) { o._fadeExt.destroy(); o._fadeExt = null; }
      if (o._fadeHidden) { for (const c of o._fadeHidden) if (!c.destroyed && !c.flIsMask) c.renderable = true; o._fadeHidden = null; }
      // (review 2026-11-26) a rectangle shown again starts as still: its last strength and its fading are forgotten
      o._lastA = undefined; o._fader = false;
    };
    function screenFade() {
      const root = rt.root;
      if (!root || rt.transparentStage) return;
      const sw = app.screen.width, sh = app.screen.height, layers = [];
      for (const o of coverShapes) {
        // (review 2026-11-26: the engine never destroys removed timeline shapes - they piled up here; one taken off
        // the display list, by its timeline or with its clip, is let go)
        if (o.destroyed || !o.parent) { unextend(o); coverShapes.delete(o); continue; }
        // (review fix 2026-11-26: judged off the stage before anything else - the walk below stops early at a hidden
        // clip, a mask or a Button, and a removed one there (a Button state, rebuilt each time its screen shows)
        // was never let go)
        let topNow = o;
        while (topNow.parent) topNow = topNow.parent;
        if (topNow !== app.stage) { unextend(o); coverShapes.delete(o); continue; }
        const info = coverInfo(o.shapeId);
        // (not a mask's shape - setMaskAS marks only its sprite; review fix 2026-11-26)
        let ok = !!(info && o.parent) && !(o.sprite && o.sprite.flIsMask), a = info ? info.alpha : 0, col = info ? info.color.slice() : null, top = null;
        for (let n = o; ok && n; n = n.parent) {
          if (!n.visible || (n.mask && n !== rt.stage) || n.flIsMask || n instanceof Button || canvasFx.has(n)) ok = false;   // (the stage's own mask: the canvas)
          else if (n !== o && n.renderable === false) ok = false;
          else {
            // (review fix 2026-11-26: while the sharp still picture shows, the stage is at alpha 0 - its own alpha is
            // kept in SS.alpha; the fade was taken as gone and the page background stopped following it)
            a *= (n === stage && SS.shown) ? SS.alpha : n.alpha;
            const ct = n._ctNow;
            if (ct) for (let i = 0; i < 3; i++) col[i] = Math.max(0, Math.min(1, col[i] * ct[i] + (ct[4 + i] || 0) / 255));
            top = n;
          }
        }
        if (ok && top !== app.stage) { unextend(o); coverShapes.delete(o); continue; }   // (off the stage: removed with its clip)
        if (ok && a > 0.002) {
          // covers the game's stage (the root's 0..W0 x 0..H0), unrotated
          const m = matrixTo(o, root), [x0, y0, x1, y1] = info.b;
          if (Math.abs(m.b) > 1e-6 || Math.abs(m.c) > 1e-6) ok = false;
          else {
            const ax = m.a * x0 + m.tx, bx = m.a * x1 + m.tx, ay = m.d * y0 + m.ty, by = m.d * y1 + m.ty;
            ok = Math.min(ax, bx) <= 1 && Math.max(ax, bx) >= W0 - 1 && Math.min(ay, by) <= 1 && Math.max(ay, by) >= H0 - 1;
          }
        } else ok = false;
        if (!ok) { unextend(o); continue; }
        // the whole canvas in the shape's own coordinates
        const inv = matrixTo(o, null).invert();
        let lx0 = info.b[0], ly0 = info.b[1], lx1 = info.b[2], ly1 = info.b[3];
        for (const [px, py] of [[0, 0], [sw, 0], [0, sh], [sw, sh]]) {
          const x = inv.a * px + inv.c * py + inv.tx, y = inv.b * px + inv.d * py + inv.ty;
          lx0 = Math.min(lx0, x - 2); lx1 = Math.max(lx1, x + 2); ly0 = Math.min(ly0, y - 2); ly1 = Math.max(ly1, y + 2);
        }
        const g = o._fadeExt || (o._fadeExt = new PIXI.Graphics());
        // (the shape too: a shape tween on the rectangle changes its colour, not its box - review 2026-11-26)
        const key = o.shapeId + ':' + [lx0, ly0, lx1, ly1].map(v => Math.round(v * 4)).join();
        if (g._key !== key) {
          const [r, gg, b] = info.color.map(v => Math.round(v * 255));
          g.clear().rect(lx0, ly0, lx1 - lx0, ly1 - ly0).fill({ color: (r << 16) | (gg << 8) | b, alpha: info.alpha });
          g._key = key;
        }
        if (!g.parent) o.addChild(g);
        // (a Set: in canvas mode pickCanvasMips shows the raster again every refresh - it was added again each time)
        for (const c of o.children) if (c !== g && c.renderable) { c.renderable = false; (o._fadeHidden || (o._fadeHidden = new Set())).add(c); }
        // (author report 2026-11-26, roperunner: two greens around the title screen) the page takes the colour only
        // of a rectangle that fades - one whose strength has changed: a still one (roperunner's title screen has a
        // 10% dark tint over the whole stage) still fills the canvas, but leaves the page its own colour - it had
        // made the page around the canvas a darker green than the page outside the game's frame
        if (o._lastA !== undefined && Math.abs(o._lastA - a) > 0.001) o._fader = true;
        o._lastA = a;
        if (!o._fader) continue;
        const path = [];
        for (let n = o; n.parent; n = n.parent) path.unshift(n.parent.children.indexOf(n));
        layers.push({ path, col, a: Math.min(1, a) });
      }
      // the page around the canvas: the rectangles in drawing order over the stage's background
      layers.sort((p, q) => { for (let i = 0; i < Math.min(p.path.length, q.path.length); i++) if (p.path[i] !== q.path[i]) return p.path[i] - q.path[i]; return p.path.length - q.path.length; });
      let bg = '';
      if (layers.length) {
        const c = pageColour().slice(0, 3);
        for (const l of layers) for (let i = 0; i < 3; i++) c[i] = c[i] * (1 - l.a) + l.col[i] * l.a;
        bg = `rgb(${c.map(v => Math.round(v * 255)).join(',')})`;
      }
      if (bg !== pageBg) {
        pageBg = bg;
        document.documentElement.style.background = bg;
        document.body.style.background = bg;
      }
    }
    rt._screenFade = screenFade; rt._coverShapes = coverShapes;   // (for checking)
    app.ticker.add(() => { let undo = null; try { const ready = lazyReady(); if (!rt._hold && ready) { if (rt.canvasMode && !rt.noCanvasMips && window.createImageBitmap) pickCanvasMips(); if (canvasMasks.size) updateCanvasMasks(); if (!rt.noScreenFade) screenFade(); const t0 = performance.now(); undo = canvasFx.size ? renderCanvasFx(app.renderer) : null; const t1 = performance.now(); noteActivity(); if (!rt.canvasMode) stillStep(); app.render(); lastDrawMs = performance.now() - t0; if (undo) { const u = undo; undo = null; u(); } if (rt.canvasMode) { const st = rt.fxStats || (rt.fxStats = { fxMs: 0, renderMs: 0, n: 0, clips: 0 }); st.fxMs += t1 - t0; st.renderMs += performance.now() - t1; st.n++; st.clips = canvasFx.size; } } } catch (err) { reportScriptError(err, 'drawing'); } finally { if (undo) { try { undo(); } catch (e2) { /* already reported */ } } } }, null, PIXI.UPDATE_PRIORITY.LOW);
    let avgRefresh = 1000 / 60;   // (the screen's refresh interval, averaged; lastDrawMs: the last drawing's time)
    // (review fix 2026-11-22: the whole callback guarded - an error in a hover re-check (a button action)
    // still stopped Pixi's ticker for good)
    app.ticker.add(t => { try {
      // (paused - under the cover, or held on the last picture - while images are made: lazyReady; and,
      // review fix 2026-11-21, until the first picture is drawn: the game no longer runs unseen meanwhile,
      // its intro and sounds starting part way through)
      if (lz.on || lz.hold || !rt._shownAt || pageHold) { if (rt._shownAt && !hiddenSince) pausedTotal += Math.min(t.deltaMS, 250); return; }
      acc += Math.min(t.deltaMS, 250);
      avgRefresh = avgRefresh * 0.9 + Math.min(t.deltaMS, 100) * 0.1;
      let n = 0;
      if (acc >= step) {
        restoreLogical();
        // Flash-like: at most one game frame per screen refresh. When drawing can't keep up the game
        // slows down, as in Flash Player / Ruffle, instead of running several frames at once to keep
        // real time (which made a slow machine harder: constellations' fish arrived at full rate in
        // big jumps). Time beyond one more frame is dropped, so a hitch catches up by one frame at most.
        capturePrev();
        try { tick(); } catch (err) { reportScriptError(err, 'game frame'); }
        acc -= step; n++;
        // (review fix 2026-11-22: where the screen itself refreshes slower than the game's frame rate - a
        // 30 Hz display, Low Power Mode, Energy Saver - a second frame in the same refresh, so 32-35 fps
        // games keep their speed; not when drawing is what's slow)
        // (only for games faster than 30 fps, on a screen steadily at ~30 Hz, while drawing takes well under a
        // refresh - a slow machine also stretches the refreshes, and there the game should slow down)
        if (acc >= step && step < 31 && avgRefresh > 31 && avgRefresh < 36 && lastDrawMs < avgRefresh * 0.6) {
          capturePrev();
          try { tick(); } catch (err) { reportScriptError(err, 'game frame'); }
          acc -= step; n++;
        }
        if (acc >= step) acc = step * 0.999;
        captureCur();
        checkCropsAndFrames();
        rt._hold = false;
        // opt-in: Flash/Ruffle re-pick the button under the mouse after every frame, so a button
        // placed or moved under a still mouse gets its rollOver (walk: chicks keep jumping under it)
        // (the hit test runs at once, on the logical positions: world transforms are brought up to
        // date first; otherwise it saw the render-blended positions of the last refresh and a button
        // moving under the mouse got its rollOver 1-2 frames late - windy's drifting sky stars)
        if (rt.hoverEveryFrame) { rehoverNow(); if (!rt._hoverRecheck) rt._hoverRecheck = 2; }
        // The image size check (author request 2026-11-18): on still screens only - nothing on the stage
        // changed for 3 game frames (titles, instructions, end screens). During play it doesn't run:
        // re-making an image there was the suspected cause of Winterbells' rare one-frame stutter, so
        // art enlarged during play keeps its load-time image. ?rescheck in the URL or rt.resCheck = true:
        // always, as before.
        // (author report 2026-11-26, LibreWolf: silentwater's title blurry) in canvas mode the drawing set-up changes every
        // refresh, so no screen ever counted as still and enlarged art kept its load-time image: there it is checked
        // once a second regardless
        if ((RES_CHECK || rt.canvasMode || rt.frameCount - (SS.lastChange || 0) >= 3) && rt.frameCount - lastResCheck >= LIB.stage.fps) { lastResCheck = rt.frameCount; checkShapeResolutions(); checkGlyphResolutions(); }
      }
      // (?nointerp in the URL: no blending between game frames - each refresh shows the last game frame
      // as it is; for telling whether a visual glitch comes from the blending)
      // (rt.noInterp = rt.frameCount, set by a game's code on each game frame it wants it: no blending
      // for that frame - winterbells' fall from height, where the hard-chasing camera and the bunny's
      // turns made it jump. Not renewed - the clip setting it gone, say - and blending is back.)
      if (!NO_INTERP && !(rt.noInterp && rt.noInterp >= rt.frameCount)) applyInterpolation(acc / step);
      function rehoverNow() {
        const evs = app.renderer.events, e = rt._lastPointer;
        if (!(e && evs && evs._onPointerMove && e.pointerType !== 'touch' && window.PointerEvent)) return;
        // (review fix 2026-11-18: this uses up Pixi's lists of what changed, which the sharp-picture check
        // reads before drawing - note first that something changed, or a moving screen looked still)
        if (rt._noteChanges) rt._noteChanges();
        if (PIXI.updateRenderGroupTransforms && app.stage.renderGroup) PIXI.updateRenderGroupTransforms(app.stage.renderGroup, true);
        evs._onPointerMove(new PointerEvent('pointermove', { clientX: e.clientX, clientY: e.clientY, pointerId: e.pointerId, pointerType: e.pointerType, isPrimary: true, buttons: rt.mouse.down ? 1 : 0 }));
      }
      // after a button action: re-run Pixi's hover hit test at the unmoved pointer (see Button.fire),
      // one ticker call later so new buttons have been rendered (hit tests use world transforms)
      if (rt._hoverRecheck && --rt._hoverRecheck === 0) {
        const evs = app.renderer.events, e = rt._lastPointer;
        // (a synthetic move handed to Pixi only, not dispatched in the DOM: no onMouseMove)
        if (e && evs && evs._onPointerMove && e.pointerType !== 'touch' && window.PointerEvent) {
          evs._onPointerMove(new PointerEvent('pointermove', { clientX: e.clientX, clientY: e.clientY, pointerId: e.pointerId, pointerType: e.pointerType, isPrimary: true, buttons: rt.mouse.down ? 1 : 0 }));
        }
      }
    } catch (err) { reportScriptError(err, 'game frame'); } });
  };

  // ---------------------------------------------------------------- the site page <-> the game frame
  // (author request 2026-11-23, game protection) The engine isn't a global any more on protected pages
  // (the page loader keeps it private), so the game page around the frame talks to it by messages, same
  // site only:
  //   page -> game: {orisinal:'ask'} (answered with 'status'), {orisinal:'hold', on} (the "turn your device"
  //                 message: rt.setHold), {orisinal:'press', at: [x, y] | 'any'} (the first tap on a phone:
  //                 press the game's Start there, once it's on screen, unless the player taps first)
  //   game -> page: {orisinal:'ready'} (engine running), {orisinal:'canvas'} (no WebGL), {orisinal:'shown'},
  //                 {orisinal:'status', canvas, shown}
  // <html data-ori-shown> is set when the game shows (for the site's own test tools).
  const toPage = msg => { if (window.parent !== window) { try { window.parent.postMessage(msg, location.origin); } catch (e) { /* no page */ } } };
  // (author request 2026-11-27) play statistics: the page around the game (pages.mjs, tally) counts rounds from
  // these - 'in': the player's first press after the game opened or after a game over (a round begins), 'over': a
  // game over (rt.gameOver, called by the games), 'err': a script error. Nothing about the player is sent.
  let statArmed = true;
  rt._stat = (e, v) => toPage(v == null ? { orisinal: 'stat', e } : { orisinal: 'stat', e, v });   // (v: a game over's score)
  for (const t of ['pointerdown', 'keydown']) {
    window.addEventListener(t, ev => {
      // (a real press: trusted, or the engine's own copy of one - bandPointer / normalizePointer; not pressStart's)
      // (not a key's auto-repeat: a key held through the game over began the next round at once - review fix 2026-11-27)
      if (!statArmed || ev.repeat || !(ev.isTrusted || ev.flBand || ev.flNorm)) return;
      statArmed = false;
      rt._stat('in');
    }, true);
  }
  function pageBridgeShown() {
    try { document.documentElement.setAttribute('data-ori-shown', ''); } catch (e) { /* no document */ }
    toPage({ orisinal: 'shown' });
  }
  // (review fix 2026-11-24: one press at a time - a second 'press' message started a second one, and Start was
  // pressed twice, the second press landing on the next screen; it waits while the "turn your device" message
  // holds the game; and its two waits have their own limits)
  let pressCancel = null;
  // (author report 2026-11-28, sunny) the player's last real press: the page's "press" message can come just after the
  // player's own tap (the tap on the page around the game, copied in - bandPointer); that tap already pressed Start,
  // and the made-up press then landed on the next screen. A press message within PRESS_AFTER_TAP_MS of one: none.
  const PRESS_AFTER_TAP_MS = 1500;
  let lastRealPress = -Infinity;
  window.addEventListener('pointerdown', e => { if (e.isTrusted || e.flBand || e.flNorm) lastRealPress = performance.now(); }, true);
  function pressStart(at) {
    if (pressCancel) pressCancel();
    if (performance.now() - lastRealPress < PRESS_AFTER_TAP_MS) return;
    let cancelled = false, tries = 0, waits = 0;
    // (review fix 2026-11-27: its tap listener goes when it is replaced or done, not only on a tap)
    const mine = pressCancel = () => { cancelled = true; window.removeEventListener('pointerdown', own, true); };
    // (the player taps the game themselves first: no press - it could hit something else)
    // (review fix 2026-11-26: also a tap on the page around the game - bandPointer replaces it with a copy, not
    // "trusted"; that copy also used up the listener, so no later tap could cancel the press)
    // (flNorm: a pen / mouse copy - normalizePointer)
    const own = e => { if (e.isTrusted || e.flBand || e.flNorm) { cancelled = true; window.removeEventListener('pointerdown', own, true); } };
    window.addEventListener('pointerdown', own, true);
    const go = () => {
      if (cancelled) return;
      if (pageHold) { setTimeout(go, 100); return; }
      if (!rt.app || !rt.stage || !rt._shownAt) { if (++waits < 100) setTimeout(go, 100); else mine(); return; }
      const cv = rt.app.canvas, r = cv.getBoundingClientRect(), k = r.width / rt.app.screen.width;
      const sx = at === 'any' ? null : at;
      // (a stage that narrows - rt.flexWidth: the game places its own screens, the spot is in the root's pixels)
      const g = sx ? (rt.flexWidth && rt.root ? rt.root : rt.stage).toGlobal({ x: sx[0], y: sx[1] }) : { x: rt.app.screen.width / 2, y: rt.app.screen.height / 2 };
      const x = r.left + g.x * k, y = r.top + g.y * k;
      if (sx) {
        // wait (up to 5 s) until something clickable is there: titles that fade in
        // (review fix 2026-11-23: Pixi's hit test needs its root set - it is only after a first pointer event,
        // and without one it threw: the press silently never came in cow, crab and others)
        const eb = rt.app.renderer.events.rootBoundary;
        if (!eb.rootTarget) eb.rootTarget = rt.app.stage;
        let hit = null;
        try { hit = eb.hitTest(g.x, g.y); } catch (e) { hit = null; }
        let ok = false;
        for (let o = hit; o; o = o.parent) if (o.cursor === 'pointer') { ok = true; break; }
        if (!ok) { if (++tries < 150) setTimeout(go, 100); else mine(); return; }   // (never there: leave it to the player)
      }
      const ev = type => cv.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1 }));
      ev('pointermove');
      setTimeout(() => {
        if (cancelled) return;
        window.removeEventListener('pointerdown', own, true);   // (before its own made-up press - it carries no flag anyway)
        ev('pointerdown'); setTimeout(() => ev('pointerup'), 60);
        if (pressCancel === mine) pressCancel = null;
      }, 60);
    };
    setTimeout(go, 0);
  }
  window.addEventListener('message', e => {
    if (e.source !== window.parent || e.origin !== location.origin || !e.data || typeof e.data !== 'object') return;
    const d = e.data;
    if (d.orisinal === 'ask') toPage({ orisinal: 'status', canvas: !!rt.canvasMode, shown: !!rt._shownAt });
    else if (d.orisinal === 'hold') rt.setHold && rt.setHold(!!d.on);
    else if (d.orisinal === 'press' && (d.at === 'any' || (Array.isArray(d.at) && d.at.length === 2))) pressStart(d.at);
  });
  toPage({ orisinal: 'ready' });

  // ---------------------------------------------------------------- "from Orisinal" (copies on other sites)
  // (author request 2026-11-23) A copy of a game running on another site keeps working, but at each game
  // over it shows "This game is from Orisinal..." with the pig, linking to orisinal.com - copies become
  // adverts instead of something to "fix". Once per page it also tells orisinal.com the copying site's
  // address (others/seen.php: the address only, nothing about the player). Games call rt.gameOver() at
  // their game over. ?away in the game frame's address shows the popup at home too (for testing; no report).
  const HOME_HOST = /(^|\.)orisinal\.com$|(^|\.)ferryhalim\.com$|^localhost$|^127\.0\.0\.1$|^\[::1\]$/i;
  // (christmasboard copy, edited with the author's permission; credit is in the README) no "from Orisinal"
  // popup or address report - students' apps don't link out to other sites.
  const atHome = true;
  const away = false;
  let awayReported = false, awayBox = null;
  const PIG_SVG = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' version='1.1' xmlns:xlink='http://www.w3.org/1999/xlink' preserveAspectRatio='none' x='0px' y='0px' width='130px' height='123px' viewBox='0 0 130 123'%3E%3Cdefs%3E%3CradialGradient id='Gradient_1' gradientUnits='userSpaceOnUse' cx='0' cy='0' r='40.75' fx='0' fy='0' gradientTransform='matrix( 0%2C 1%2C -1.6564417177914113%2C 0%2C -18.2%2C20.55) ' spreadMethod='pad'%3E%3Cstop offset='0%25' stop-color='%23FFFFFF'/%3E%3Cstop offset='100%25' stop-color='%23E9C4C4'/%3E%3C/radialGradient%3E%3CradialGradient id='Gradient_2' gradientUnits='userSpaceOnUse' cx='0' cy='0' r='21.325000000000003' fx='0' fy='0' gradientTransform='matrix( 0.9999999999999999%2C 0%2C 0%2C 0.999413833528722%2C -40.15%2C44.5) ' spreadMethod='pad'%3E%3Cstop offset='0%25' stop-color='%23FFFFFF'/%3E%3Cstop offset='100%25' stop-color='%23E9C4C4'/%3E%3C/radialGradient%3E%3CradialGradient id='Gradient_3' gradientUnits='userSpaceOnUse' cx='0' cy='0' r='23.9125' fx='0' fy='0' gradientTransform='matrix( 1%2C 0%2C 0%2C 1%2C -51.6%2C47.4) ' spreadMethod='pad'%3E%3Cstop offset='0%25' stop-color='%23EED5D5'/%3E%3Cstop offset='100%25' stop-color='%23D59B9B'/%3E%3C/radialGradient%3E%3CradialGradient id='Gradient_4' gradientUnits='userSpaceOnUse' cx='0' cy='0' r='21.3' fx='0' fy='0' gradientTransform='matrix( -1%2C 0%2C 0%2C 0.9988262910798122%2C 40.2%2C44.45) ' spreadMethod='pad'%3E%3Cstop offset='0%25' stop-color='%23FFFFFF'/%3E%3Cstop offset='100%25' stop-color='%23E9C4C4'/%3E%3C/radialGradient%3E%3CradialGradient id='Gradient_5' gradientUnits='userSpaceOnUse' cx='0' cy='0' r='12.77444959675367' fx='0' fy='0' gradientTransform='matrix( 0.9657950353599023%2C -0.259306671094604%2C 0.526441468109045%2C 1.9638810901391326%2C -47.5%2C-29.45) ' spreadMethod='pad'%3E%3Cstop offset='0%25' stop-color='%23F4E3E3'/%3E%3Cstop offset='100%25' stop-color='%23E6B9B9'/%3E%3C/radialGradient%3E%3CradialGradient id='Gradient_6' gradientUnits='userSpaceOnUse' cx='0' cy='0' r='18.183758206157496' fx='0' fy='0' gradientTransform='matrix( 0.25915984729736585%2C -0.9658344441718808%2C 1.6278263087537463%2C 0.4358284965159946%2C -48.25%2C-51.2) ' spreadMethod='pad'%3E%3Cstop offset='0%25' stop-color='%23FFFFFF'/%3E%3Cstop offset='100%25' stop-color='%23E9C4C4'/%3E%3C/radialGradient%3E%3CradialGradient id='Gradient_7' gradientUnits='userSpaceOnUse' cx='0' cy='0' r='12.77444959675367' fx='0' fy='0' gradientTransform='matrix( -0.9657950353599023%2C -0.259306671094604%2C -0.526441468109045%2C 1.9638810901391326%2C 47.5%2C-29.45) ' spreadMethod='pad'%3E%3Cstop offset='0%25' stop-color='%23F4E3E3'/%3E%3Cstop offset='100%25' stop-color='%23E6B9B9'/%3E%3C/radialGradient%3E%3CradialGradient id='Gradient_8' gradientUnits='userSpaceOnUse' cx='0' cy='0' r='18.183758206157496' fx='0' fy='0' gradientTransform='matrix( -0.25915984729736585%2C -0.9658344441718808%2C -1.6278263087537463%2C 0.4358284965159946%2C 48.25%2C-51.2) ' spreadMethod='pad'%3E%3Cstop offset='0%25' stop-color='%23FFFFFF'/%3E%3Cstop offset='100%25' stop-color='%23E9C4C4'/%3E%3C/radialGradient%3E%3CradialGradient id='Gradient_9' gradientUnits='userSpaceOnUse' cx='0' cy='0' r='23.887500000000003' fx='0' fy='0' gradientTransform='matrix( -0.9999999999999999%2C 0%2C 0%2C 0.9994767137624279%2C 51.65%2C47.35) ' spreadMethod='pad'%3E%3Cstop offset='0%25' stop-color='%23EED5D5'/%3E%3Cstop offset='100%25' stop-color='%23D59B9B'/%3E%3C/radialGradient%3E%3CradialGradient id='Gradient_10' gradientUnits='userSpaceOnUse' cx='0' cy='0' r='11.857388255851285' fx='0' fy='0' gradientTransform='matrix( -0.985672371336289%2C 0.16867120792920454%2C 0.4121902643769936%2C 2.417269248635413%2C 27.05%2C35.1) ' spreadMethod='pad'%3E%3Cstop offset='0%25' stop-color='%23FFFFFF'/%3E%3Cstop offset='100%25' stop-color='%23E9C4C4'/%3E%3C/radialGradient%3E%3CradialGradient id='Gradient_11' gradientUnits='userSpaceOnUse' cx='0' cy='0' r='11.882030813375296' fx='0' fy='0' gradientTransform='matrix( 0.985732168512435%2C 0.1683213948367018%2C -0.4123874173499194%2C 2.4143600071889413%2C -26.95%2C35.15) ' spreadMethod='pad'%3E%3Cstop offset='0%25' stop-color='%23FFFFFF'/%3E%3Cstop offset='100%25' stop-color='%23E9C4C4'/%3E%3C/radialGradient%3E%3CradialGradient id='Gradient_12' gradientUnits='userSpaceOnUse' cx='0' cy='0' r='82.75' fx='0' fy='0' gradientTransform='matrix( 1%2C 0%2C 0%2C 1%2C -21.5%2C-30.95) ' spreadMethod='pad'%3E%3Cstop offset='0%25' stop-color='%23FFFFFF'/%3E%3Cstop offset='100%25' stop-color='%23E9C4C4'/%3E%3C/radialGradient%3E%3CradialGradient id='Gradient_13' gradientUnits='userSpaceOnUse' cx='0' cy='0' r='30.700450424220165' fx='0' fy='0' gradientTransform='matrix( 0.49999266420827804%2C 0.8660296390643383%2C -0.7617966406626125%2C 0.43973296200728035%2C -0.4%2C16.8) ' spreadMethod='pad'%3E%3Cstop offset='0%25' stop-color='%23EED5D5'/%3E%3Cstop offset='100%25' stop-color='%23D59B9B'/%3E%3C/radialGradient%3E%3Cg id='pig_0_Layer13_0_FILL'%3E%3Cpath fill='url(%23Gradient_1)' stroke='none' d=' M -40.95 14.3 Q -49.35 28.6 -43.95 46.55 -5.05 67.95 42.8 47.55 50.8 32.9 40.05 14.3 -1.3 -15.6 -40.95 14.3 Z'/%3E%3C/g%3E%3Cg id='pig_0_Layer12_0_FILL'%3E%3Cpath fill='url(%23Gradient_2)' stroke='none' d=' M -48 28.85 L -48 32.65 -57.95 29.6 -51.7 58.45 Q -34.75 57.7 -31.95 54.05 -23.95 43.45 -31.7 35.3 -35.2 31.65 -48 28.85 Z'/%3E%3C/g%3E%3Cg id='pig_0_Layer11_0_FILL'%3E%3Cpath fill='url(%23Gradient_3)' stroke='none' d=' M -48 28.85 L -51.7 40.3 Q -54.8 34.9 -57.95 29.55 -67.9 39.75 -63.1 49.55 -58.35 59.3 -50.25 58.35 -42.15 57.3 -39.1 46.55 -36.1 35.8 -48 28.85 Z'/%3E%3C/g%3E%3Cg id='pig_0_Layer10_0_FILL'%3E%3Cpath fill='url(%23Gradient_4)' stroke='none' d=' M 48.05 32.6 L 48.05 28.85 Q 35.25 31.6 31.75 35.25 24 43.4 32 54 34.8 57.65 51.75 58.4 L 57.95 29.6 48.05 32.6 Z'/%3E%3C/g%3E%3Cg id='pig_0_Layer9_0_FILL'%3E%3Cpath fill='url(%23Gradient_5)' stroke='none' d=' M -36.5 -31.5 Q -43.6 -46.25 -59.35 -55.2 -53.85 -32.85 -46.25 -26.1 -40.9 -27.7 -36.5 -31.5 Z'/%3E%3Cpath fill='url(%23Gradient_6)' stroke='none' d=' M -24.6 -50.2 Q -41.85 -59.75 -59.35 -55.2 -43.6 -46.25 -36.5 -31.5 -20.7 -42.85 -24.6 -50.2 Z'/%3E%3C/g%3E%3Cg id='pig_0_Layer8_0_FILL'%3E%3Cpath fill='url(%23Gradient_7)' stroke='none' d=' M 36.5 -31.5 Q 40.9 -27.7 46.25 -26.1 53.85 -32.85 59.35 -55.2 43.6 -46.25 36.5 -31.5 Z'/%3E%3Cpath fill='url(%23Gradient_8)' stroke='none' d=' M 59.35 -55.2 Q 41.85 -59.75 24.6 -50.2 20.7 -42.85 36.5 -31.5 43.6 -46.25 59.35 -55.2 Z'/%3E%3C/g%3E%3Cg id='pig_0_Layer7_0_FILL'%3E%3Cpath fill='url(%23Gradient_9)' stroke='none' d=' M 51.75 40.25 L 48.05 28.8 Q 36.2 35.8 39.2 46.5 42.2 57.2 50.3 58.25 58.4 59.25 63.1 49.5 67.9 39.7 58 29.55 54.85 34.9 51.75 40.25 Z'/%3E%3C/g%3E%3Cg id='pig_0_Layer6_0_FILL'%3E%3Cpath fill='url(%23Gradient_10)' stroke='none' d=' M 34.35 26.35 Q 19.25 16.3 15.3 26.15 11.45 36 21.8 56.25 29.8 66.35 34.9 54.8 38.65 39.2 34.35 26.35 Z'/%3E%3C/g%3E%3Cg id='pig_0_Layer5_0_FILL'%3E%3Cpath fill='url(%23Gradient_11)' stroke='none' d=' M -15.2 26.2 Q -19.15 16.35 -34.25 26.4 -38.6 39.25 -34.85 54.9 -29.7 66.45 -21.7 56.35 -11.3 36.05 -15.2 26.2 Z'/%3E%3C/g%3E%3Cg id='pig_0_Layer4_0_FILL'%3E%3Cpath fill='url(%23Gradient_12)' stroke='none' d=' M 51.5 -9.5 Q 51.5 -30.85 36.4 -45.95 21.35 -61 0 -61 -21.35 -61 -36.45 -45.95 -51.5 -30.85 -51.5 -9.5 -51.5 11.85 -36.45 26.9 -21.35 42 0 42 21.35 42 36.4 26.9 51.5 11.85 51.5 -9.5 Z'/%3E%3C/g%3E%3Cg id='pig_0_Layer3_0_FILL'%3E%3Cpath fill='url(%23Gradient_13)' stroke='none' d=' M 0 35.05 Q 7 35.05 11.95 30.1 16.9 25.15 16.9 18.15 16.9 11.15 11.95 6.2 7 1.25 0 1.25 -7 1.25 -11.95 6.2 -16.9 11.15 -16.9 18.15 -16.9 25.15 -11.95 30.1 -7 35.05 0 35.05 Z'/%3E%3C/g%3E%3Cg id='pig_0_Layer2_0_FILL'%3E%3Cpath fill='%23DAAEA9' stroke='none' d=' M -1.55 18.45 Q -1.55 17.15 -2.5 16.2 -3.4 15.3 -4.7 15.3 -6 15.3 -6.95 16.2 -7.85 17.15 -7.85 18.45 -7.85 19.75 -6.95 20.65 -6 21.6 -4.7 21.6 -3.4 21.6 -2.5 20.65 -1.55 19.75 -1.55 18.45 M 4.75 15.3 Q 3.45 15.3 2.5 16.2 1.6 17.15 1.6 18.45 1.6 19.75 2.5 20.65 3.45 21.6 4.75 21.6 6.05 21.6 6.95 20.65 7.9 19.75 7.9 18.45 7.9 17.15 6.95 16.2 6.05 15.3 4.75 15.3 Z'/%3E%3C/g%3E%3Cpath id='pig_0_Layer1_0_1_STROKES' stroke='%23D7A8A2' stroke-width='2' stroke-linejoin='round' stroke-linecap='round' fill='none' d=' M 12.15 -1.7 Q 12.8 -5.5 14.45 -7.95 14.75 -8.5 15.2 -8.95 15.65 -9.5 16.15 -9.95 M -12.15 -1.7 Q -12.8 -5.5 -14.4 -7.95 -14.75 -8.5 -15.15 -8.95 -15.65 -9.5 -16.15 -9.95'/%3E%3C/defs%3E%3Cg transform='matrix( 1%2C 0%2C 0%2C 1%2C 64.65%2C61) '%3E%3Cg transform='matrix( 1%2C 0%2C 0%2C 1%2C 0%2C0) '%3E%3Cuse xlink:href='%23pig_0_Layer13_0_FILL'/%3E%3C/g%3E%3Cg transform='matrix( 1%2C 0%2C 0%2C 1%2C 0%2C0) '%3E%3Cuse xlink:href='%23pig_0_Layer12_0_FILL'/%3E%3C/g%3E%3Cg transform='matrix( 1%2C 0%2C 0%2C 1%2C 0%2C0) '%3E%3Cuse xlink:href='%23pig_0_Layer11_0_FILL'/%3E%3C/g%3E%3Cg transform='matrix( 1%2C 0%2C 0%2C 1%2C 0%2C0) '%3E%3Cuse xlink:href='%23pig_0_Layer10_0_FILL'/%3E%3C/g%3E%3Cg transform='matrix( 1%2C 0%2C 0%2C 1%2C 0%2C0) '%3E%3Cuse xlink:href='%23pig_0_Layer9_0_FILL'/%3E%3C/g%3E%3Cg transform='matrix( 1%2C 0%2C 0%2C 1%2C 0%2C0) '%3E%3Cuse xlink:href='%23pig_0_Layer8_0_FILL'/%3E%3C/g%3E%3Cg transform='matrix( 1%2C 0%2C 0%2C 1%2C 0%2C0) '%3E%3Cuse xlink:href='%23pig_0_Layer7_0_FILL'/%3E%3C/g%3E%3Cg transform='matrix( 1%2C 0%2C 0%2C 1%2C 0%2C0) '%3E%3Cuse xlink:href='%23pig_0_Layer6_0_FILL'/%3E%3C/g%3E%3Cg transform='matrix( 1%2C 0%2C 0%2C 1%2C 0%2C0) '%3E%3Cuse xlink:href='%23pig_0_Layer5_0_FILL'/%3E%3C/g%3E%3Cg transform='matrix( 1%2C 0%2C 0%2C 1%2C 0%2C0) '%3E%3Cuse xlink:href='%23pig_0_Layer4_0_FILL'/%3E%3C/g%3E%3Cg transform='matrix( 1%2C 0%2C 0%2C 1%2C 0%2C0) '%3E%3Cuse xlink:href='%23pig_0_Layer3_0_FILL'/%3E%3C/g%3E%3Cg transform='matrix( 1%2C 0%2C 0%2C 1%2C 0%2C0) '%3E%3Cuse xlink:href='%23pig_0_Layer2_0_FILL'/%3E%3C/g%3E%3Cg transform='matrix( 1%2C 0%2C 0%2C 1%2C 0%2C0) '%3E%3Cuse xlink:href='%23pig_0_Layer1_0_1_STROKES'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E";
  function reportAway() {
    if (atHome || awayReported) return;
    awayReported = true;
    try {
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.src = 'https://orisinal.com/others/seen.php?h=' + encodeURIComponent((location.protocol === 'file:' ? 'file' : location.hostname).slice(0, 100));
    } catch (e) { /* offline */ }
  }
  if (away && !atHome) reportAway();
  // (author request 2026-11-27: the games pass their final score - rt.gameOver(score) - for the statistics' average
  // and best scores; a missing or odd value is sent as no score)
  rt.gameOver = score => {
    // (play statistics: a round ended - the next press begins another. Review fix 2026-11-27: once per round - two
    // endings in one round (starry, floats: the time running out as the last star fell) sent the score twice)
    if (!statArmed) {
      const sc = Number(score);
      rt._stat('over', isFinite(sc) && sc >= 0 && sc < 1e9 ? Math.round(sc) : null);
    }
    statArmed = true;
    if (!away || awayBox) return;
    const box = document.createElement('div');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'From Orisinal');
    box.style.cssText = 'position:fixed;top:0;right:0;bottom:0;left:0;z-index:2147483600;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,0);transition:background-color .5s;font:13px/1.45 Verdana,Geneva,sans-serif';
    box.innerHTML =
      '<div class="ori-card" style="position:relative;width:100%;max-width:300px;margin-top:70px;background:#fef7eb;color:#777;border-radius:8px;box-shadow:0 8px 32px rgba(0,0,0,.25);text-align:center;opacity:0;transform:translateY(8px);transition:opacity .5s,transform .5s">' +
      '<a class="ori-link" href="https://orisinal.com/" target="_blank" rel="noopener" style="display:block;padding:64px 18px 16px;color:inherit;text-decoration:none;border-radius:8px">' +
      '<img alt="" src="' + PIG_SVG + '" style="position:absolute;left:50%;top:-62px;width:122px;height:auto;margin-left:-61px;pointer-events:none">' +
      '<span style="display:block">This game is from <b style="color:#555">Orisinal</b>, check out more games at</span>' +
      '<span style="display:block;margin-top:4px;font-size:15px;color:#c76a00;text-decoration:underline">Orisinal.com</span></a>' +
      '<button type="button" class="ori-x" aria-label="Close" style="position:absolute;right:6px;top:4px;border:0;background:none;font-size:20px;line-height:1;cursor:pointer;color:#999;padding:2px 6px">×</button></div>';
    const card = box.firstChild;
    const close = () => {
      box.style.backgroundColor = 'rgba(0,0,0,0)'; card.style.opacity = '0';
      setTimeout(() => { box.remove(); if (awayBox === box) awayBox = null; }, 500);
    };
    box.querySelector('.ori-x').addEventListener('click', e => { e.stopPropagation(); close(); });
    box.addEventListener('click', e => { if (e.target === box) close(); });
    box.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') close(); });
    // (clicks on the popup don't reach the game under it. Review fix 2026-11-24: presses only - a finger or button
    // let go over the popup still reaches the game, which otherwise thought it was held down after Close)
    for (const t of ['pointerdown', 'mousedown', 'touchstart']) box.addEventListener(t, e => e.stopPropagation());
    document.body.appendChild(box);
    awayBox = box;
    // (review fix 2026-11-24: focus on the close button, so Escape closes it)
    try { box.querySelector('.ori-x').focus({ preventScroll: true }); } catch (e) { /* old browser */ }
    requestAnimationFrame(() => requestAnimationFrame(() => {
      box.style.backgroundColor = 'rgba(0,0,0,.35)'; card.style.opacity = '1'; card.style.transform = 'none';
    }));
    reportAway();
  };

  // Convenience boot used by game.js: shows "loading %" in #loading, then starts at opts.start
  // (a frame number or label; default: the first frame).
  // Pixi's 2D canvas renderer (used when WebGL and WebGPU are both unavailable, e.g. LibreWolf's
  // defaults) decides whether the browser can composite with multiply/screen by drawing two
  // colours and reading the pixel back. Fingerprint protection (LibreWolf/Firefox
  // resistFingerprinting, Brave, blocker extensions) poisons that readback, so the probe fails:
  // multiply/screen/... fall back to normal blending, and tints are done by a per-pixel loop over
  // getImageData, which is poisoned too - every tinted picture turned into stripes or noise
  // (sunshine's faded menu icons). Re-test by setting the mode instead, which reads no pixels.
  // Canvas renderer: a tinted sprite (colour multiply) is drawn from a tinted copy Pixi caches per
  // tint as a plain canvas, which Firefox copies to its GPU-drawn page canvas again on every draw
  // (flight's road stripes: a 2182x218 raster in 5 fading tints, every refresh - slow, like high
  // before its ImageBitmap rasters). Each tinted copy becomes an ImageBitmap once (the canvas copy
  // is drawn until it is ready, then freed).
  function bitmapTints() {
    const cu = PIXI.canvasUtils;
    if (!cu || !cu.getTintedCanvas || cu.flBitmapTints || !window.createImageBitmap) return;
    const orig = cu.getTintedCanvas;
    cu.flBitmapTints = true;
    // Exact tinted copies. Pixi fills the rectangle with the tint colour, multiplies the picture in
    // and cuts it back to the picture's alpha: on semi-transparent pixels the fill colour showed
    // through (stars' title picture, tinted 0x808080 and fading out at its top and bottom, got grey
    // bars). A grey tint (r = g = b = m) is a fade toward black: the picture, then a black fill at
    // alpha 1 - m drawn source-atop (exact on premultiplied pixels). Other tints: an SVG colour
    // matrix filter on a CPU canvas (see fxCanvas), exact as well.
    const pixiTint = cu.tintMethod;
    cu.tintMethod = (texture, color, canvas) => {
      const fr = texture.frame, res = (($n) => $n != null ? $n : (1))(texture.source._resolution != null ? texture.source._resolution : (texture.source.resolution));
      const src = cu.getCanvasSource && cu.getCanvasSource(texture);
      if (texture.rotate || !src) return pixiTint(texture, color, canvas);
      const x = fr.x * res, y = fr.y * res, w = fr.width * res, h = fr.height * res;
      canvas.width = Math.ceil(w); canvas.height = Math.ceil(h);
      const c = canvas.getContext('2d');
      const r = ((color >> 16) & 255) / 255, g = ((color >> 8) & 255) / 255, b = (color & 255) / 255;
      c.save();
      if (r === g && g === b) {
        c.drawImage(src, x, y, w, h, 0, 0, w, h);
        if (r < 1) { c.globalCompositeOperation = 'source-atop'; c.globalAlpha = 1 - r; c.fillStyle = '#000'; c.fillRect(0, 0, w, h); }
      } else {
        const [sc, sx] = fxCanvas(0, canvas.width, canvas.height);
        sx.filter = colorMatrixFilter([r, 0, 0, 0, 0, 0, g, 0, 0, 0, 0, 0, b, 0, 0, 0, 0, 0, 1, 0]);
        sx.drawImage(src, x, y, w, h, 0, 0, w, h);
        sx.filter = 'none';
        c.drawImage(sc, 0, 0);
      }
      c.restore();
    };
    cu.getTintedCanvas = (sprite, color) => {
      const tex = sprite.texture, hex = PIXI.Color.shared.setValue(color).toHex();
      const key = hex + '|' + tex.source._resourceId;
      const m = tex.flTintBmp || (tex.flTintBmp = new Map());
      const e = m.get(key);
      if (e && e !== 'pending') return e;
      const cv = orig(sprite, color);
      if (!e && cv && 'getContext' in cv) {
        m.set(key, 'pending');
        createImageBitmap(cv).then(bmp => {
          if (tex.destroyed) { bmp.close(); return; }
          m.set(key, bmp);
          // (review fix 2026-11-17: at most 24 tinted copies per texture - an animated tint made one per
          // tint value, up to 256 full-size bitmaps; the oldest go)
          if (m.size > 24) for (const [k0, b0] of m) { if (m.size <= 24) break; if (b0 !== 'pending' && k0 !== key) { if (b0.close) b0.close(); m.delete(k0); } }
          if (tex.tintCache && tex.tintCache[hex] === cv) delete tex.tintCache[hex];
        }, () => m.delete(key));
      }
      return cv;
    };
  }
  function fixCanvasProbe(renderer) {
    const cu = PIXI.canvasUtils, cc = renderer && renderer.canvasContext;
    if (!cu || !cc || cu.canUseMultiply) return;
    const ctx = document.createElement('canvas').getContext('2d');
    const ok = m => { ctx.globalCompositeOperation = 'source-over'; ctx.globalCompositeOperation = m; return ctx.globalCompositeOperation === m; };
    if (!ok('multiply')) return;
    cu.canUseMultiply = true;
    cu.tintMethod = cu.tintWithMultiply;
    // (the same table Pixi builds when its probe succeeds)
    const modes = { multiply: 'multiply', screen: 'screen', overlay: 'overlay', darken: 'darken', lighten: 'lighten',
      'color-dodge': 'color-dodge', 'color-burn': 'color-burn', 'hard-light': 'hard-light', 'soft-light': 'soft-light',
      difference: 'difference', exclusion: 'exclusion', saturation: 'saturation', color: 'color', luminosity: 'luminosity',
      'linear-burn': 'color-burn', 'linear-dodge': 'color-dodge', 'linear-light': 'hard-light', 'pin-light': 'hard-light',
      'vivid-light': 'hard-light', negation: 'difference', 'screen-npm': 'screen' };
    for (const k in modes) if (cc.blendModes && cc.blendModes[k] === 'source-over' && ok(modes[k])) cc.blendModes[k] = modes[k];
  }
  rt.boot = function (opts) {
    const loading = document.getElementById('loading');
    if (opts.storage) rt.storage = opts.storage;
    // (review fix 2026-11-22: a failed start is logged - it went unseen, an uncaught promise)
    return rt.start({
      container: document.getElementById('game'),
      globals: opts.globals,
      textureHeadroom: opts.textureHeadroom,
      onProgress: f => { if (loading) loading.textContent = 'loading ' + Math.round(f * 100) + '%'; },
      onReady: () => {
        if (loading) loading.remove();
        if (opts.start !== undefined && opts.start !== 1) {
          // the skipped first frame's script never runs (the Flash frame order would otherwise run
          // it after the jump, as it runs queued scripts of clips that moved on)
          rt.queue = rt.queue.filter(e => !(e[0] === rt.root && e[2] === 1));
          rt.root.gotoAndPlay(opts.start);
        }
        opts.onReady && opts.onReady(rt);
      },
    }).catch(err => { reportScriptError(err, 'start'); });
  };

  // AS3 `new X(args)`: a clip of the symbol exported/linked as X (LIB.exports), or an empty clip
  // for a code-only class or no name (`new MovieClip()`); the class hook runs with args. The clip
  // is not on the display list yet: add it with parent.addChildAS(mc).
  rt.create = (name, ...args) => {
    const id = name == null ? null : LIB.exports[name];
    rt._newArgs = args;
    rt._newClass = id ? null : name || null;
    const mc = new MovieClip(id || null);
    return mc;
  };
  rt.filter = makeFlashFilter;
  rt.MovieClip = MovieClip;
  rt.Button = Button;
  rt.DynText = DynText;
  rt.random = n => Math.floor(Math.random() * n);
  rt.numToString = numToString;
  rt._lazyLeft = () => lazy.jobs.size + lazy.busy;   // (debugging: shape images still to make)
  rt.textureRes = id => (textures[id] ? textures[id].res : undefined); // debugging: current raster resolution of a shape
  rt.glyphRes = fid => (glyphTex[fid] ? glyphTex[fid].res : undefined); // debugging: current glyph raster resolution of a font
  rt._checkShapeResolutions = () => checkShapeResolutions(); // debugging
  window.FlashRT = rt;
})();
