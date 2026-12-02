(function () {
  // Decorations and the advent calendar day that unlocks each one.
  const DECOS = [
    { name: "dec-baub-red1", day: 1, en: "red ball", jp: "あかい ボール" },
    { name: "dec-bell", day: 2, en: "bell", jp: "ベル" },
    { name: "dec-candy", day: 3, en: "candy cane", jp: "キャンディケイン" },
    { name: "dec-baub-blue", day: 4, en: "blue ball", jp: "あおい ボール" },
    { name: "dec-ginger", day: 5, en: "gingerbread man", jp: "ジンジャーブレッドマン" },
    { name: "dec-star", day: 6, en: "gold star", jp: "きんいろの ほし" },
    { name: "dec-baub-gold1", day: 7, en: "orange ball", jp: "オレンジの ボール" },
    { name: "dec-holly", day: 8, en: "holly", jp: "ヒイラギ" },
    { name: "dec-teddy", day: 9, en: "teddy bear", jp: "くまの ぬいぐるみ" },
    { name: "dec-baub-green1", day: 10, en: "green ball", jp: "みどりの ボール" },
    { name: "dec-snowflake", day: 11, en: "snowflake", jp: "ゆきの けっしょう" },
    { name: "dec-bow", day: 12, en: "ribbon", jp: "リボン" },
    { name: "dec-rudolph", day: 13, en: "reindeer", jp: "トナカイ" },
    { name: "dec-baub-red2", day: 14, en: "red ornament", jp: "あかい かざり" },
    { name: "dec-snowman", day: 15, en: "snowman", jp: "ゆきだるま" },
    { name: "dec-sack", day: 16, en: "Santa's bag", jp: "サンタの ふくろ" },
    { name: "dec-baub-gold2", day: 17, en: "orange ornament", jp: "オレンジの かざり" },
    { name: "dec-santa", day: 18, en: "Santa", jp: "サンタさん" },
    { name: "dec-baub-green2", day: 19, en: "green ornament", jp: "みどりの かざり" },
    { name: "dec-stocking", day: 20, en: "stocking", jp: "くつした" },
    { name: "dec-star2", day: 21, en: "orange star", jp: "オレンジの ほし" },
    { name: "dec-baub-green3", day: 22, en: "striped ball", jp: "しましまの ボール" },
    { name: "top-angel", day: 23, en: "angel", jp: "てんし" },
    { name: "top-star", day: 24, en: "star", jp: "ほし" },
  ];
  const DECO = {};
  DECOS.forEach((d) => (DECO[d.name] = d));
  window.XTREE_DECOS = DECOS;

  // ?advent=<advent item id>&tree=<tree item id>&month=2026-12  (&all=1 unlocks everything, for the teacher)
  const params = new URLSearchParams(location.search);
  const ADVENT = params.get("advent");
  const SAVE_KEY = params.get("tree") ? "deb-xtree-" + params.get("tree") : null;
  const ALL = params.get("all") === "1" || !ADVENT;
  const [MY, MM] = (params.get("month") || "2026-12").split("-").map(Number);
  let opened = [];
  try { opened = JSON.parse(localStorage.getItem("deb-advent-" + ADVENT) || "[]"); } catch (err) {}
  function isUnlocked(name) { return ALL || opened.includes(DECO[name].day); }
  function dayReady(day) { return new Date() >= new Date(MY, MM - 1, day); }

  function e(e, a) {
    const {
        Bootstrap: t,
        Container: n,
        Pic: o,
        Button: d,
        Rectangle: r,
        Circle: c,
        Easing: s,
        Text: i,
        Tween: l,
        Sound: p,
        Polygon: u,
        Bounds: g,
        radialGradient: w,
        Emitter: m,
        Path: h,
        Beads: y,
      } = e,
      f = 2 / 3,
      x = (function () {
        const order = DECOS.map((d) => d.name);
        const cols = [1307, 1400, 1493, 1586];
        return order.map((name, i) => {
          if (name === "top-angel") return { name, x: 1355, y: 262, small: !0 };
          if (name === "top-star") return { name, x: 1540, y: 262, small: !0 };
          const j = order.filter((n) => !n.startsWith("top-")).indexOf(name);
          return { name, x: cols[j % 4], y: 352 + Math.floor(j / 4) * 90 };
        });
      })();
    let T,
      b,
      v,
      F,
      B,
      C,
      R,
      M,
      S,
      z,
      A,
      _,
      k,
      E,
      V,
      P,
      L = null,
      X = !1,
      Y = !1,
      D = 0,
      G = !1,
      O = null,
      U = !1;
    const j = new t("gameContainer", !0, "assets/");
    function q() {
      (P.pause(), A?.pause(), _?.pause(), k?.pause());
    }
    function H() {
      (P.start(), A?.resume(), _?.resume(), k?.resume());
    }
    function I(e) {
      return new o(e + ".webp").centerReg().sca(f);
    }
    function $(e) {
      const a = (e.width * e.scaleX) / 2,
        t = (e.height * e.scaleY) / 2;
      return new g(a, t, 1660 - 2 * a, 1080 - 2 * t);
    }
    function N(e) {
      new l(e)
        .to({ scaleX: 0.01, scaleY: 0.01, alpha: 0.1 }, 0.2)
        .call(() => e.destroy())
        .start();
    }
    function W(e) {
      const a = (e.width * e.scaleX) / 2,
        t = (e.height * e.scaleY) / 2,
        n = e.x - a,
        o = e.x + a,
        d = e.y + t;
      return o >= 1248 || (n <= 160 && d >= 900);
    }
    function J(e) {
      const a = (e.width * e.scaleX) / 2,
        t = (e.height * e.scaleY) / 2,
        n = e.x - a,
        o = e.x + a,
        d = e.y - t,
        r = e.y + t;
      return o >= 190 && n <= 370 && r >= 711 && d <= 870;
    }
    function K(e) {
      const a = 0.5 * Math.max(0, 870 - e.y);
      (new l(e).to({ y: e.y + a }, 0.8, s.quadOut).start(),
        new l(e)
          .to(
            { alpha: 0.3, scaleX: 0.5 * e.scaleX, scaleY: 0.5 * e.scaleY },
            0.6,
          )
          .to({ scaleX: 0.01, scaleY: 0.01, alpha: 0 }, 0.2)
          .call(() => e.destroy())
          .start());
      const t = new m({
        maxParticles: 20,
        emitRate: 20,
        particleLife: 1.5,
        speed: 80,
        speedVariance: 40,
        angle: -90,
        angleVariance: 100,
        sizeMin: 4,
        sizeMax: 8,
        random: { color: ["#FF6600", "#FF3300", "#FFAA00", "#FFD700"] },
        emitBounds: { x: -15, y: -10, width: 30, height: 20 },
        forces: [{ type: "directional", angle: 90, strength: 10 }],
        decayStart: 0.4,
        decayTime: 0.6,
      });
      (t.pos(e.x, e.y).addTo(S),
        a > 0 && new l(t).to({ y: e.y + a }, 0.8, s.quadOut).start(),
        t.spurtFor(1),
        setTimeout(() => t.destroy(), 3e3));
    }
    (j.preloader.add([
        "music",
        "bg.webp",
        "bin.webp",
        "sky.webp",
        "log-front.webp",
        ...x.map((e) => e.name + ".webp"),
      ]),
      (j.onReady = async (a) => {
        (({ stage: T, bg: b, ui: v } = a),
          (P = (function (
            { Circle: e, Container: a, Path: t, Polygon: n, Rectangle: o },
            d,
            r,
          ) {
            const c = "#626272";
            let s,
              i = !0,
              l = !1;
            const p = new a().pos(r - 155, 46);
            (new e(36, "#fff").addTo(p),
              new o(16, 18, c).pos(-24, -9).addTo(p),
              new n(
                [
                  [-22, 0],
                  [-1, -14],
                  [-1, 14],
                ],
                c,
              ).addTo(p));
            const u = new a().addTo(p);
            (new t("S8,-16_14.67,-5.33;8,16|14.67,5.33", null, c, 4).addTo(u),
              new t("S14,-20_22,-6.67;14,20|22,6.67", null, c, 4).addTo(u));
            const g = new a().vis(!1).addTo(p);
            (new o(36, 4, c).centerReg().pos(15, 0).rot(60).addTo(g),
              new o(36, 4, c).centerReg().pos(15, 0).rot(-60).addTo(g));
            const w = new e(40, "transparent").addTo(p);
            function m() {
              document.hidden ||
                (clearTimeout(s), i && !l && (d.play(!0), (l = !0)));
            }
            function h() {
              (clearTimeout(s), d.stop(), (l = !1));
            }
            return (
              (w.interactive = !0),
              (w.cursor = "pointer"),
              w.on("pointerdown", () => {
                ((i = !i), u.vis(i), g.vis(!i), i ? m() : h());
              }),
              {
                button: p,
                start: m,
                pause: function () {
                  (clearTimeout(s),
                    (s = setTimeout(() => {
                      document.hidden && h();
                    }, 200)));
                },
                stop: h,
                get enabled() {
                  return i;
                },
              }
            );
          })(e, new p("music"), 1660)),
          T.on("pause", q),
          T.on("resume", H),
          (E = (
            await o.fromSVG(
              '<svg xmlns="http://www.w3.org/2000/svg" width="21" height="21"><path fill="#e3b700" d="M10.5 20.5a10 10 0 0 1-10-10 10 10 0 0 1 10-10 10 10 0 0 1 10 10 10 10 0 0 1-10 10"/><path fill="#fed239" d="M11.3.5a10 10 0 0 1 9.2 9.2A8.5 8.5 0 1 1 11.3.5"/><path fill="#fef8d3" d="M12.9 8.9a3 3 0 0 1-3-3 3 3 0 0 1 3-3 3 3 0 0 1 3 3 3 3 0 0 1-3 3"/></svg>',
            )
          ).image),
          (F = new n().addTo(b)),
          (C = new n().addTo(b)),
          (B = new n().addTo(b)),
          (R = new n().addTo(b)),
          (M = new n().addTo(v)),
          (S = new n().addTo(T)),
          new o("bg.webp").addTo(C).pos(0, 0),
          P.button.addTo(v),
          new o("bin.webp").addTo(v).sca(f).pos(46, 900),
          new r(400, 46, "#495B12").addTo(M).pos(1249, 114),
          new r(400, 740, "#538A1C").addTo(M).pos(1249, 160),
          new i({
            text: "かざり",
            size: 34,
            color: "#FFF",
            align: "center",
          })
            .addTo(M)
            .pos(1449, 127),
          (function () {
            const e = new n().addTo(M).pos(1297, 166);
            ((e.interactive = !0),
              (e.cursor = "pointer"),
              new r(48, 48, "#FFF").addTo(e),
              new r(34, 34, null, "#000", 5).addTo(e).pos(7, 7),
              (V = new n().addTo(e).alp(0)),
              new u(
                [
                  [14, 21],
                  [11, 25],
                  [22, 35],
                  [37, 17],
                  [33, 13],
                  [22, 27],
                ],
                "#333",
              ).addTo(V),
              new y(new h("S-70,15_52,73;150,15"), 18, () =>
                new o(E).centerReg().sca(f),
              )
                .addTo(e)
                .pos(145, 0),
              (e.hitTest = (e, a) => e >= 0 && e <= 200 && a >= 0 && a <= 48),
              e.on("click", () => {
                ((X = !X),
                  V.alp(X ? 1 : 0),
                  X
                    ? Q.forEach(({ count: e, x: a, y: t, curve: n }) => {
                        new y(n, e, () => new o(E).centerReg().sca(f))
                          .addTo(R)
                          .pos(a, t);
                      })
                    : Z(),
                  (G = !0),
                  save());
              }));
          })(),
          x.forEach((e) =>
            (function (e, a, t, small) {
              const info = DECO[e];
              const iconScale = small ? 0.5 : 0.85;
              if (!isUnlocked(e)) {
                // locked: a faint shape and the day it opens
                I(e).pos(a, t).sca(f * iconScale).alp(0.18).addTo(M);
                const ready = dayReady(info.day);
                new i({ text: ready ? "あけてね" : "12/" + info.day, size: ready ? 18 : 20, color: ready ? "#FFF68A" : "#E4F2CF", align: "center" })
                  .addTo(M)
                  .pos(a, t - 10);
                return;
              }
              const n = I(e).pos(a, t).sca(f * iconScale).addTo(M);
              ((n.interactive = !0),
                (n.cursor = "pointer"),
                n.drag(),
                n.on("pointerdown", () => {
                  te(info.en + "  ·  " + info.jp);
                  Y ||
                    ((Y = !0),
                    D++,
                    4 === D && oe(),
                    (n._copy = I(e).pos(a, t).alp(0.5).addTo(S)),
                    n.addTo(S),
                    (n._dragBounds = $(n)));
                }),
                n.on("dragend", () => {
                  if (!n._copy) return void (Y = !1);
                  const e = n._copy;
                  n._copy = null;
                  const o = n.x,
                    d = n.y;
                  (n.pos(a, t).sca(f * iconScale).addTo(M),
                    (e._name = info.name),
                    e.pos(o, d),
                    W(e)
                      ? (oe(), (e._name = null), N(e))
                      : J(e)
                        ? (oe(), (e._name = null), K(e))
                        : (e.alp(1), placed(e), (G = !0)),
                    (Y = !1),
                    save());
                }));
            })(e.name, e.x, e.y, e.small),
          ),
          new d({
            text: "ほぞん する",
            width: 196,
            height: 48,
            background: "#FCE400",
            color: "#000",
            onClick: ae,
          })
            .addTo(M)
            .pos(1251, 915),
          new d({
            text: "ぜんぶ けす",
            width: 196,
            height: 48,
            background: "#FCE400",
            color: "#000",
            onClick: ee,
          })
            .addTo(M)
            .pos(1453, 915),
          ne(),
          (function () {
            ((_ = new m({
              maxParticles: 120,
              emitRate: 75,
              particleLife: 0.8,
              speed: 80,
              speedVariance: 25,
              angle: -90,
              angleVariance: 15,
              sizeMin: 60,
              sizeMax: 80,
              emitBounds: { x: 247, y: 846, width: 66, height: 1 },
              forces: [{ type: "point", x: 310, y: 720, strength: 150 }],
              decayStart: 0.5,
              decayTime: 0.3,
              wiggles: [
                {
                  target: "forces[0]",
                  prop: "x",
                  center: 278,
                  min: 30,
                  max: 50,
                  time: 1,
                  timeMax: 2,
                },
              ],
              texture: {
                svg: '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128"><defs><radialGradient id="a" cx="50%" cy="50%" r="50%" fx="50%" fy="80%"><stop offset="0" stop-color="#fff" stop-opacity=".6"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><circle cx="64" cy="64" r="32" fill="url(#a)" transform="matrix(.8 0 0 1.2 12.8 -12.8)"/></svg>',
                colors: ["#F0FF04", "#F5BB35", "#ff8230", "#f5bb35"],
              },
            })),
              _.addTo(B),
              _.start(),
              new o("log-front.webp")
                .addTo(B)
                .centerReg()
                .sca(0.74)
                .pos(280, 857));
            const e = new n().addTo(B).pos(250, 750),
              a = new h("B-46,172;117,172;135,16;-63,12|53,-29").pos(245, 702);
            ((e.mask = a),
              (k = new m({
                maxParticles: 66,
                emitRate: 8,
                particleLife: 3,
                speed: 40,
                speedVariance: 8,
                angle: -90,
                angleVariance: 20,
                sizeMin: 50,
                sizeMax: 70,
                random: { alpha: { min: 0.5, max: 0.7 } },
                emitBounds: { x: 5, y: 20, width: 50, height: 1 },
                forces: [{ type: "directional", angle: -90, strength: 12 }],
                decayStart: 1,
                decayTime: 1.5,
                texture: {
                  svg: '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128"><filter id="a" width="200%" height="200%" x="-50%" y="-50%"><feGaussianBlur stdDeviation="12"/></filter><g fill="#fff" fill-opacity=".2" filter="url(#a)"><circle cx="64" cy="50" r="25"/><circle cx="45" cy="75" r="20"/><circle cx="85" cy="70" r="22"/><circle cx="70" cy="85" r="18"/></g></svg>',
                  colors: ["#AAA", "#BBB", "#CCC"],
                },
              })),
              k.addTo(e),
              k.start());
          })(),
          new o("sky.webp").addTo(F).pos(922, 193),
          (A = new m({
            maxParticles: 200,
            emitRate: 20,
            particleLife: 1 / 0,
            speed: 35,
            speedVariance: 10,
            angle: 90,
            angleVariance: 10,
            sizeMin: 2,
            sizeMax: 3,
            sizeAffectsSpeed: !0,
            sizeAffectsAlpha: !0,
            random: { color: ["#FFF", "#F0F0F0"] },
            emitBounds: { x: 822, y: 195, width: 369, height: 10 },
            forces: [
              { type: "directional", angle: 90, strength: 10 },
              { type: "directional", angle: 0, strength: 0 },
            ],
            drag: 0.5,
            wave: { amplitude: 4, period: 5, periodVariance: 2 },
            recycleBounds: { x: 822, y: 195, width: 369, height: 340 },
            preFill: !0,
            wiggles: [
              {
                target: "forces[1]",
                prop: "strength",
                center: 0,
                min: 3,
                max: 5,
                time: 2,
                timeMax: 4,
              },
            ],
          })),
          A.addTo(F),
          A.start(),
          (z = new n().addTo(C)),
          de.forEach(([e, a]) => {
            a.forEach(([a, t]) => {
              (function (e, a) {
                const t = re.map(([e, t]) => [e, `${a}${t})`]);
                return new c(31, w(0, 0, 0, 0, 0, 31, t));
              })(0, e)
                .pos(a, t)
                .addTo(z);
            });
          }),
          restore(),
          new l(z)
            .to({ alpha: 0 }, 0.2)
            .to({ alpha: 1 }, 0.2)
            .wait(1)
            .yoyo()
            .loop()
            .start());
      }),
      (j.onResume = H),
      (j.onClose = function () {
        (snapshot(),
          parent !== window && parent.postMessage({ type: "xtree-close" }, "*"),
          P.stop(),
          S.removeAllChildren(),
          (D = 0),
          Z(),
          L?.destroy(),
          (L = null),
          ne(),
          (G = !1));
      }),
      j.load());
    const Q = [
      { count: 16, x: 743, y: 334, curve: new h("S10,3_60,63;191,28|120,71") },
      {
        count: 23,
        x: 649,
        y: 310,
        curve: new h("S36,186_115,239;300,150|203,223"),
      },
      {
        count: 37,
        x: 639,
        y: 618,
        curve: new h("S0,0_113,113;430,57|257,132"),
      },
      {
        count: 48,
        x: 523,
        y: 822,
        curve: new h("S-14,8_189,103;569,-21|383,93"),
      },
    ];
    function Z() {
      (R.removeAllChildren(), (X = !1), V?.alp(0));
    }
    function ee() {
      (S.removeAllChildren(), (D = 0), Z(), (G = !1), save());
    }
    // ---- saving the student's tree (added for the Christmas board) ----
    function placed(e) {
      ((e.interactive = !0),
        (e.cursor = "pointer"),
        e.drag($(e)),
        e.on("dragend", () => {
          W(e)
            ? (oe(), e.undrag(), (e._name = null), N(e), (G = !0))
            : J(e) && (oe(), e.undrag(), (e._name = null), K(e), (G = !0));
          save();
        }));
    }
    let saveTimer = null;
    function save() {
      if (!SAVE_KEY) return;
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        const items = S.children
          .filter((c) => c._name)
          .map((c) => ({ n: c._name, x: Math.round(c.x), y: Math.round(c.y) }));
        try {
          localStorage.setItem(SAVE_KEY, JSON.stringify({ items, lights: X }));
        } catch (err) {}
        snapshot();
      }, 300);
    }
    function restore() {
      if (!SAVE_KEY) return;
      let data = null;
      try { data = JSON.parse(localStorage.getItem(SAVE_KEY) || "null"); } catch (err) {}
      if (!data) return;
      (data.items || []).forEach(({ n, x: px, y: py }) => {
        if (!DECO[n]) return;
        const e = I(n).pos(px, py).addTo(S);
        e._name = n;
        placed(e);
      });
      if (data.lights) {
        X = !0;
        V.alp(1);
        Q.forEach(({ count: e, x: a, y: t, curve: n }) => {
          new y(n, e, () => new o(E).centerReg().sca(f)).addTo(R).pos(a, t);
        });
      }
      if ((data.items || []).length) oe();
    }
    // small picture of the tree for the card on the board
    function snapshot() {
      if (!SAVE_KEY || !T) return;
      try {
        const r = T._scale, w = 300, h = Math.round((300 * 1080) / 1240);
        const c = document.createElement("canvas");
        c.width = w; c.height = h;
        const toast = O; toast && toast.vis(!1);
        v.vis(!1); T.render();
        c.getContext("2d").drawImage(T.canvas, 0, 0, 1240 * r, 1080 * r, 0, 0, w, h);
        v.vis(!0); toast && toast.vis(!0); T.dirty();
        localStorage.setItem(SAVE_KEY + "-pic", c.toDataURL("image/jpeg", 0.75));
        localStorage.setItem(SAVE_KEY + "-count", String(S.children.filter((ch) => ch._name).length));
      } catch (err) {}
    }
    function ae() {
      if (U) return;
      if (!G) return void te("かわった ところが ないよ");
      U = !0;
      const e = z.alpha;
      (z.alp(1),
        v.vis(!1),
        T.render(),
        (function (e, a, t = 0, n = 0, o = e.stageWidth, d = e.stageHeight) {
          const r = e._scale,
            c = document.createElement("canvas");
          ((c.width = o * r),
            (c.height = d * r),
            c
              .getContext("2d")
              .drawImage(
                e.canvas,
                t * r,
                n * r,
                o * r,
                d * r,
                0,
                0,
                o * r,
                d * r,
              ),
            c.toBlob((e) => {
              const t = URL.createObjectURL(e),
                n = document.createElement("a");
              ((n.href = t),
                (n.download = a),
                n.click(),
                URL.revokeObjectURL(t));
            }, "image/png"));
        })(T, "christmas-tree.png"),
        z.alp(e),
        v.vis(!0),
        T.dirty(),
        (G = !1),
        te("ダウンロードに ほぞんしたよ"),
        setTimeout(() => {
          U = !1;
        }, 1500));
    }
    function te(e) {
      (O && (O.destroy(), (O = null)), (O = new n().addTo(T).alp(0)));
      const a = new i({ text: e, size: 24 }),
        t = a.width + 36;
      (O.pos(1236 - t, 915),
        new r(t, 48, "#FFC", "#000", 1, 6).addTo(O),
        a.addTo(O).pos(18, 15),
        new l(O)
          .to({ alpha: 1 }, 0.2)
          .wait(3)
          .to({ alpha: 0 }, 0.3)
          .call(() => {
            (O?.destroy(), (O = null));
          })
          .start());
    }
    function ne() {
      null === L &&
        ((L = new n().addTo(v).pos(168, 918)),
        new r(270, 116, "#BFF3BF", null, 0, 8).addTo(L).pos(13, 1),
        new r(24, 24, "#BFF3BF").centerReg().rot(45).pos(14, 59).addTo(L),
        new i({
          text: "いらない かざりは\nゴミばこへ\nドラッグしてね",
          size: 28,
          color: "#495B12",
          align: "center",
          lineHeight: 1.25,
        })
          .addTo(L)
          .pos(148, 12));
    }
    function oe() {
      L &&
        new l(L)
          .to({ scaleX: 0.01, scaleY: 0.01, alpha: 0.1 }, 0.2)
          .call(() => {
            (L?.destroy(), (L = null));
          })
          .start();
    }
    const de = [
        [
          "rgba(255,38,251,",
          [
            [46, 31],
            [365, 88],
            [604, 30],
            [923, 88],
            [1163, 31],
            [1482, 88],
          ],
        ],
        [
          "rgba(71,255,0,",
          [
            [233, 97],
            [792, 96],
            [1349, 95],
          ],
        ],
        [
          "rgba(255,255,255,",
          [
            [110, 73],
            [668, 73],
            [1226, 73],
          ],
        ],
        [
          "rgba(245,30,0,",
          [
            [417, 54],
            [975, 54],
            [1534, 54],
          ],
        ],
        [
          "rgba(35,251,255,",
          [
            [304, 83],
            [861, 83],
            [1420, 83],
          ],
        ],
        [
          "rgba(233,255,0,",
          [
            [167, 73],
            [491, 45],
            [725, 73],
            [1049, 46],
            [1283, 73],
            [1606, 43],
          ],
        ],
      ],
      re = [
        [0, 1],
        [0.2, 0.95],
        [0.4, 0.45],
        [0.9, 0.1],
        [1, 0.01],
      ];
  }
  window.__initDecorateTree = e;
})();
