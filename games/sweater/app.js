(function () {
  // Japanese button labels (the English labels are still used inside the game)
  const JP = { Colours: "いろ", Patterns: "もよう", Motifs: "マーク", Large: "大", Medium: "中", Small: "小" };
  const SAVE_KEY = new URLSearchParams(location.search).get("save");
  let snapshot = () => {};
  let EVER = !1; // the student has changed the design at least once

  function o(o, e) {
    const {
        Bootstrap: a,
        dpr: n,
        Container: t,
        Pic: r,
        Button: s,
        Rectangle: d,
        Circle: l,
        Text: i,
        Tween: c,
        Sound: p,
        Bounds: m,
        Polygon: w,
        adjustColor: u,
        Path: g,
        AssetLoader: F,
      } = o,
      h = 1660,
      T = [
        "#83ac46",
        "#286646",
        "#D32135",
        "#BD1E30",
        "#378cb1",
        "#226b92",
        "#f4a13f",
        "#c17745",
        "#EA75DC",
        "#BC47B6",
        "#47b6b4",
        "#358d8c",
      ],
      b = T.map((o) => u(o, 0.2)),
      f = {
        "l-elf": [1, 1, 404, 675],
        "l-rudolph": [1, 678, 363, 500],
        "l-tree": [407, 1, 375, 475],
        "l-gingerbreadMan": [1, 1180, 339, 475],
        "l-penguin": [342, 1180, 327, 475],
        "l-santa": [784, 1, 319, 475],
        "l-chimney": [366, 678, 272, 475],
        "l-stocking": [640, 478, 285, 475],
        "l-snowman": [927, 478, 272, 475],
        "m-sleigh": [407, 478, 220, 187],
        "m-sack": [640, 955, 200, 192],
        "m-pudding": [1105, 1, 189, 200],
        "m-present1": [1105, 203, 184, 200],
        "m-star": [842, 955, 200, 176],
        "m-present2": [671, 1149, 182, 200],
        "m-snowman": [671, 1351, 154, 200],
        "m-snowglobe": [855, 1133, 150, 194],
        "m-polarBear": [1044, 955, 142, 200],
        "m-reindeer": [1007, 1157, 135, 200],
        "m-bauble1": [827, 1351, 130, 200],
        "m-rudolph": [959, 1359, 130, 200],
        "m-stocking1": [1091, 1359, 120, 200],
        "m-stocking2": [1144, 1157, 120, 200],
        "m-tree": [1213, 1359, 128, 197],
        "s-bells": [1105, 405, 85, 71],
        "s-stocking": [1296, 1, 49, 80],
        "sw-tree": [1291, 203, 54, 80],
        "s-girlElf": [941, 1561, 93, 80],
        "s-boyElf": [1036, 1561, 86, 80],
        "s-bauble5": [1291, 285, 48, 80],
        "s-candycane": [1296, 83, 48, 80],
        "sw-snowflake": [1272, 1040, 73, 80],
        "s-bauble1": [1273, 405, 72, 80],
        "sw-reindeer": [1201, 405, 70, 80],
        "s-star2": [1201, 487, 80, 80],
        "sw-present": [1201, 569, 77, 80],
        "s-present": [1201, 651, 75, 80],
        "sw-angel": [1278, 651, 67, 80],
        "sw-holly": [1201, 733, 80, 76],
        "sw-star": [1201, 811, 80, 76],
        "s-bauble2": [1280, 569, 63, 80],
        "sw-reindeer2": [1283, 487, 61, 80],
        "s-penguin": [1283, 733, 60, 80],
        "sw-stocking": [1283, 815, 59, 80],
        "s-santa": [1209, 1561, 69, 80],
        "sw-gingerbread": [1280, 1558, 56, 80],
        "sw-snowman": [1273, 897, 68, 80],
        "sw-bell": [1272, 1122, 66, 80],
        "sw-santa": [1266, 1204, 66, 80],
        logo: [671, 1553, 268, 91],
        title: [1, 1657, 999, 50],
        "sound-on": [1188, 955, 83, 83],
        "sound-off": [1124, 1561, 83, 83],
      };
    let _,
      C,
      y,
      k,
      B,
      v,
      x,
      E,
      R,
      P,
      L,
      A,
      M,
      X,
      S,
      D = [],
      I = [],
      Y = "Colours",
      j = "Large",
      z = null,
      U = 0,
      W = !0,
      H = { bodyColor: [], armsColor: [], trimColor: [], patterns: [] },
      N = { bodyColor: null, armsColor: null, trimColor: null, pattern: null },
      O = !1,
      q = null,
      G = !1;
    function J(o) {
      const e = f[o],
        [a, t, r, s] = e,
        d = n(),
        l = document.createElement("canvas");
      ((l.width = r * d),
        (l.height = s * d),
        (l.logicalWidth = r),
        (l.logicalHeight = s));
      const i = l.getContext("2d");
      return (i.scale(d, d), i.drawImage(X.image, a, t, r, s, 0, 0, r, s), l);
    }
    const K = new a("gameContainer", !0, "assets/");
    function Q(o, e) {
      const a = new t(),
        n = {
          body: new t().addTo(a),
          bodyPattern: new t().addTo(a),
          arms: new t().addTo(a),
          armsPattern: new t().addTo(a),
          trim: new t().addTo(a),
        },
        r = {};
      return (
        (r.body = new g(
          "B429,110;269,228|268,197;364,397_375,447;359,885|312,833_439,975;819,902|757,954_872,862;825,402|813,445;908,221_905,185;743,107_594,224",
          o,
        ).addTo(n.body)),
        (r.armLeft = new g(
          "B270,222|277,215_254,245;99,845|59,789;187,870_281,864;366,403|378,450_354,356",
          o,
        ).addTo(n.arms)),
        (r.armRight = new g(
          "B978,874|895,837;1057,839_1137,774;907,217_903,208;823,407|824,375_819,449",
          o,
        ).addTo(n.arms)),
        (r.trimNeck = new g(
          "B435,99|466,77_404,122;593,185|515,186_671,184;741,99|770,126_712,74;590,142|663,141_517,143",
          e,
        ).addTo(n.trim)),
        (r.trimLeft = new g(
          "B86,874|85,865_88,883;182,896|172,912;191,866|200,866_162,866;98,834|108,847_88,833",
          e,
        ).addTo(n.trim)),
        (r.trimRight = new g(
          "B981,898|969,889_989,904;1066,867|1058,879_1074,856;1065,821|1070,815_1046,842;961,860|992,870_953,858",
          e,
        ).addTo(n.trim)),
        (r.trimWaist = new g(
          "B360,945|353,933_406,1011;823,950|751,1012_831,943;825,893|831,897_819,889;582,940|776,943_388,937;354,878|359,875_349,881",
          e,
        ).addTo(n.trim)),
        { container: a, layers: n, parts: r }
      );
    }
    function V(o) {
      (q && (q.destroy(), (q = null)),
        (q = new t().addTo(y).pos(1176, 940).alp(0)));
      const e = new i({ text: o, size: 24, color: "#000" }),
        a = e.width + 36;
      (q.pos(1356 - a, 940),
        new d(a, 48, "#FFC", "#000", 1, 6).addTo(q),
        e.addTo(q).pos(18, 15),
        new c(q)
          .to({ alpha: 1 }, 0.2)
          .wait(3)
          .to({ alpha: 0 }, 0.3)
          .call(() => {
            q && (q.destroy(), (q = null));
          })
          .start());
    }
    function Z() {
      ((O = !0), (EVER = !0));
    }
    function $(o, e, a, n, t, r) {
      const s = e ? T[o] : b[o],
        l = new d(65, 65, s, "transparent", 3, 8).addTo(r).pos(n, t);
      return (
        (l.interactive = !0),
        (l.cursor = "pointer"),
        (l._colorIndex = o),
        l.on("click", () => oo(a, o, !0)),
        l
      );
    }
    function oo(o, e, a) {
      if ("body" === o) {
        if (N.bodyColor._colorIndex !== e) {
          N.bodyColor.stroke = "transparent";
          const o = H.bodyColor[e];
          ((o.stroke = "#FFF"),
            (N.bodyColor = o),
            (k.parts.body.fill = T[e]),
            Z());
        }
        W && (oo("arms", e, !1), oo("trim", e, !1));
      } else if ("arms" === o) {
        if (N.armsColor._colorIndex !== e) {
          N.armsColor.stroke = "transparent";
          const o = H.armsColor[e];
          ((o.stroke = "#FFF"),
            (N.armsColor = o),
            (k.parts.armLeft.fill = T[e]),
            (k.parts.armRight.fill = T[e]),
            a && ((W = !1), A.vis(!1)),
            Z());
        }
      } else if ("trim" === o && N.trimColor._colorIndex !== e) {
        N.trimColor.stroke = "transparent";
        const o = H.trimColor[e];
        ((o.stroke = "#FFF"),
          (N.trimColor = o),
          (k.parts.trimNeck.fill = b[e]),
          (k.parts.trimLeft.fill = b[e]),
          (k.parts.trimRight.fill = b[e]),
          (k.parts.trimWaist.fill = b[e]),
          a && ((W = !1), A.vis(!1)),
          Z());
      }
    }
    function eo(o, e, a) {
      const n = new t().addTo(v).pos(e, a),
        r = new d(
          195,
          170,
          "rgba(255,255,255,0.3)",
          "transparent",
          4,
          10,
        ).addTo(n);
      ((n.interactive = !0),
        (n.cursor = "pointer"),
        (n._patternIndex = o),
        (n.hitTest = (o, e) => o >= 0 && o <= 195 && e >= 0 && e <= 170),
        n.on("click", () =>
          (function (o) {
            if (N.pattern._patternIndex !== o) {
              N.pattern._bg.stroke = "transparent";
              const e = H.patterns[o];
              ((e._bg.stroke = "#FFF"), (N.pattern = e), ao(o, k), Z());
            }
          })(o),
        ));
      const s = Q("#AAA", "#999");
      return (
        s.container.sca(0.16).addTo(n).pos(5, 1),
        ao(o, s),
        (n._bg = r),
        n
      );
    }
    function ao(o, e) {
      (e.layers.bodyPattern.removeAllChildren(),
        e.layers.armsPattern.removeAllChildren(),
        M[o] && M[o](e));
    }
    function no(o, e, a, n, t, r) {
      const s = a - o,
        l = n - e,
        i = Math.sqrt(s * s + l * l),
        c = Math.atan2(l, s),
        p = new d(i, t, r);
      return (
        p.pos(o, e - t / 2),
        (p.regX = 0),
        (p.regY = 0),
        (p.rotation = c),
        p
      );
    }
    function to(o) {
      const e = new t();
      (e.addChild(no(300, 350, 900, 350, 40, "rgba(255,255,255,0.33)")),
        e.addChild(no(300, 570, 900, 570, 40, "rgba(255,255,255,0.33)")),
        e.addChild(no(300, 790, 900, 790, 40, "rgba(255,255,255,0.33)")),
        (e.mask = o.parts.body),
        e.addTo(o.layers.bodyPattern));
    }
    function ro(o) {
      const e = new t();
      ([
        [495, 729],
        [341, 211],
        [392, 180],
        [373, 205],
        [458, 209],
        [398, 242],
        [394, 325],
        [463, 278],
        [522, 218],
        [519, 273],
        [594, 220],
        [677, 200],
        [724, 165],
        [769, 145],
        [823, 179],
        [862, 203],
        [822, 245],
        [761, 212],
        [694, 242],
        [755, 250],
        [723, 210],
        [601, 262],
        [650, 258],
        [713, 282],
        [753, 323],
        [560, 232],
        [500, 300],
        [568, 315],
        [625, 305],
        [683, 338],
        [730, 363],
        [769, 405],
        [656, 383],
        [581, 384],
        [495, 368],
        [429, 365],
        [399, 408],
        [393, 470],
        [356, 277],
        [392, 537],
        [373, 565],
        [371, 637],
        [427, 662],
        [469, 672],
        [458, 607],
        [491, 520],
        [461, 472],
        [519, 413],
        [591, 444],
        [559, 549],
        [512, 629],
        [544, 682],
        [661, 687],
        [585, 605],
        [639, 560],
        [695, 483],
        [657, 422],
        [763, 428],
        [771, 503],
        [796, 554],
        [718, 549],
        [698, 636],
        [763, 632],
        [796, 681],
        [606, 647],
        [575, 465],
        [459, 419],
        [800, 345],
        [852, 305],
        [794, 279],
        [828, 369],
        [874, 248],
        [304, 222],
        [358, 343],
        [443, 148],
        [496, 181],
        [639, 496],
        [739, 703],
        [369, 703],
        [511, 565],
        [435, 538],
        [525, 478],
        [808, 459],
        [620, 381],
      ].forEach((o) => new l(5, "#FFF").pos(o[0], o[1]).addTo(e)),
        new g("B334,725;849,726|605,768;839,951;342,933", "#FFF").addTo(e),
        (e.mask = o.parts.body),
        e.addTo(o.layers.bodyPattern));
    }
    function so(o) {
      const e = new t();
      ([
        [267, 330],
        [307, 379],
        [334, 465],
        [235, 420],
        [289, 499],
        [205, 490],
        [280, 569],
        [297, 655],
        [240, 555],
        [166, 639],
        [136, 753],
        [140, 840],
        [204, 851],
        [197, 746],
        [269, 720],
        [239, 639],
        [190, 595],
        [292, 446],
        [290, 303],
        [235, 781],
        [167, 693],
        [326, 568],
        [169, 536],
        [225, 694],
        [174, 794],
        [226, 493],
        [257, 377],
        [350, 400],
        [288, 609],
        [101, 802],
        [967, 849],
        [1033, 830],
        [1048, 766],
        [987, 763],
        [922, 740],
        [995, 632],
        [1029, 710],
        [937, 657],
        [923, 591],
        [883, 566],
        [858, 469],
        [840, 407],
        [873, 322],
        [916, 382],
        [884, 391],
        [939, 503],
        [1011, 594],
        [981, 459],
        [948, 367],
        [926, 480],
        [970, 569],
        [979, 729],
        [899, 450],
        [916, 279],
        [995, 516],
        [892, 524],
        [974, 688],
        [884, 675],
        [956, 805],
      ].forEach((o) => new l(5, "#FFF").pos(o[0], o[1]).addTo(e)),
        e.addTo(o.layers.armsPattern));
    }
    function lo(o) {
      const e = new t();
      (new g(
        "B-349,-162;-294,-101;-233,-165;-171,-101;-106,-163;-48,-105;8,-143;29,222;-44,162;-107,225;-174,169;-235,227;-299,168;-361,224;-427,165;-505,218;-471,-148;-411,-105",
        "rgba(0,0,0,0.08)",
        "#FFF",
        16,
      )
        .pos(825, 558)
        .addTo(e),
        (e.mask = o.parts.body),
        e.addTo(o.layers.bodyPattern));
      const a = new t(),
        n = new t().addTo(a);
      (new g(
        "B190,381;252,347;267,409;321,380;334,434;397,404;318,718;252,741;239,680;178,712;162,659;85,695",
        "rgba(0,0,0,0.08)",
        "#FFF",
        16,
      ).addTo(n),
        (n.mask = o.parts.armLeft));
      const r = new t().addTo(a);
      (new g(
        "B794,405;856,441;871,381;925,406;931,351;991,366;1094,720;1030,684;1012,738;962,706;938,762;875,738",
        "rgba(0,0,0,0.08)",
        "#FFF",
        16,
      ).addTo(r),
        (r.mask = o.parts.armRight),
        a.addTo(o.layers.armsPattern));
    }
    function io(o) {
      const e = new t();
      (e.addChild(no(200, 300, 980, 300, 140, "rgba(255,255,255,0.33)")),
        e.addChild(no(200, 870, 980, 870, 140, "rgba(255,255,255,0.33)")),
        (e.mask = o.parts.body),
        e.addTo(o.layers.bodyPattern));
      const a = new t(),
        n = new t().addTo(a);
      (n.addChild(no(100, 715, 300, 793, 14, "#FFF")),
        [124, 159, 195, 232].forEach((o, e) =>
          new l(8, "#FFF").pos(o, 762 + 13 * e).addTo(n),
        ),
        n.addChild(no(150, 400, 370, 485, 14, "#FFF")),
        [210, 248, 287, 328].forEach((o, e) =>
          new l(8, "#FFF").pos(o, 460 + 15 * e).addTo(n),
        ),
        new g(
          "B190,381;249,352;267,409;317,379;334,434;396,406;318,718;252,741;234,690;178,712;162,659;86,695",
          "rgba(0,0,0,0.08)",
          "#FFF",
          14,
        ).addTo(n),
        (n.mask = o.parts.armLeft));
      const r = new t().addTo(a);
      (r.addChild(no(890, 793, 1100, 715, 14, "#FFF")),
        [948, 985, 1020, 1055].forEach((o, e) =>
          new l(8, "#FFF").pos(o, 802 - 13 * e).addTo(r),
        ),
        r.addChild(no(810, 485, 1030, 400, 14, "#FFF")),
        [976, 938, 899, 860].forEach((o, e) =>
          new l(8, "#FFF").pos(o, 461 + 16 * e).addTo(r),
        ),
        new g(
          "B794,405;857,433;872,384;927,406;937,358;991,374;1093,696;1030,672;1010,719;956,696;935,744;868,719",
          "rgba(0,0,0,0.08)",
          "#FFF",
          14,
        ).addTo(r),
        (r.mask = o.parts.armRight),
        a.addTo(o.layers.armsPattern));
    }
    function co(o) {
      const e = new t(),
        a = new t().addTo(e);
      (a.addChild(no(100, 715, 300, 793, 40, "rgba(0,0,0,0.12)")),
        [
          [126, 772],
          [177, 792],
          [230, 811],
        ].forEach((o) => new l(8, "#FFF").pos(o[0], o[1]).addTo(a)),
        a.addChild(no(150, 400, 370, 485, 40, "rgba(0,0,0,0.12)")),
        [
          [214, 473],
          [268, 494],
          [318, 513],
        ].forEach((o) => new l(8, "#FFF").pos(o[0], o[1]).addTo(a)),
        new g(
          "B193,386;263,359|236,352_289,365;296,409;350,395|324,385_377,406;372,474;330,715;274,735|295,744_253,726;243,701|263,709_222,692;191,704|213,712_169,696;152,668|176,678_128,657;84,702",
          "transparent",
          "#FFF",
          14,
        ).addTo(a),
        (a.mask = o.parts.armLeft));
      const n = new t().addTo(e);
      (n.addChild(no(890, 793, 1100, 715, 40, "rgba(0,0,0,0.12)")),
        [
          [958, 817],
          [1005, 801],
          [1050, 785],
        ].forEach((o) => new l(8, "#FFF").pos(o[0], o[1]).addTo(n)),
        n.addChild(no(810, 490, 1030, 405, 40, "rgba(0,0,0,0.12)")),
        [
          [978, 471],
          [920, 495],
          [866, 515],
        ].forEach((o) => new l(8, "#FFF").pos(o[0], o[1]).addTo(n)),
        new g(
          "B812,453;843,392|824,399_863,385;896,409;928,363|903,373_953,354;993,397;1093,696;1036,673|1056,664_1015,683;1009,709|1032,702_986,716;960,698|983,690_937,706;928,735|948,727_908,743;860,708",
          "transparent",
          "#FFF",
          14,
        ).addTo(n),
        (n.mask = o.parts.armRight),
        e.addTo(o.layers.armsPattern));
    }
    function po(o) {
      const e = new t();
      for (let o = 0; o < 7; o++)
        (new l(10, "#FFF").pos(377 + 71 * o, 300).addTo(e),
          new l(10, "#FFF").pos(377 + 71 * o, 850).addTo(e));
      (e.addChild(no(300, 340, 900, 340, 16, "#FFF")),
        e.addChild(no(300, 810, 900, 810, 16, "#FFF")),
        new g("B338,388;842,388;850,768;333,768", "rgba(0,0,0,0.08)").addTo(e),
        (e.mask = o.parts.body),
        e.addTo(o.layers.bodyPattern));
      const a = new t(),
        n = new t().addTo(a);
      (n.addChild(no(100, 715, 300, 793, 16, "#FFF")),
        [
          [128, 760],
          [175, 782],
          [225, 798],
        ].forEach((o) => new l(10, "#FFF").pos(o[0], o[1]).addTo(n)),
        (n.mask = o.parts.armLeft));
      const r = new t().addTo(a);
      (r.addChild(no(900, 791, 1100, 713, 16, "#FFF")),
        [
          [955, 806],
          [1005, 790],
          [1055, 768],
        ].forEach((o) => new l(10, "#FFF").pos(o[0], o[1]).addTo(r)),
        (r.mask = o.parts.armRight),
        a.addTo(o.layers.armsPattern));
    }
    function mo(o) {
      const e = (o.width * o.scaleX) / 2,
        a = (o.height * o.scaleY) / 2;
      return new m(e, a, h - 2 * e, 1080 - 2 * a);
    }
    function wo(o) {
      const e = (o.width * o.scaleX) / 2,
        a = (o.height * o.scaleY) / 2,
        n = o.x + e,
        t = o.y + a;
      return n >= 1160 || (t >= 1e3 && o.x - e < 190);
    }
    function uo(o, e, a, n, t) {
      const s = new r(o).centerReg().sca(e).pos(n, t).addTo(a);
      ((s.interactive = !0),
        (s.cursor = "pointer"),
        (s._menuScale = e),
        (s._homeX = n),
        (s._homeY = t),
        (s._name = o),
        (s._originalX = n),
        s.drag(),
        s.on("pointerdown", (d) => {
          (U++, 4 === U && bo());
          const l = new r(o).centerReg().sca(e);
          ((l._menuScale = e),
            (l._originalX = n),
            (l._name = o),
            l.pos(x.x + n, x.y + 60 + t).alp(0.5),
            l.addTo(k.layers.motifs),
            (s._copy = l));
          const i = x.x + a.x + n,
            c = x.y + a.y + t;
          (s.pos(i, c), s.addTo(k.layers.motifs));
        }),
        s.on("drag", () => {
          s._copy && (go(s), (s._dragBounds = mo(s)));
        }),
        s.on("dragend", () => {
          if (!s._copy) return;
          const o = s._copy;
          s._copy = null;
          const r = s.x,
            d = s.y,
            l = s.scaleX,
            i = s.scaleY;
          var p;
          (s.pos(n, t),
            s.sca(e),
            s.addTo(a),
            o.pos(r, d),
            o.sca(l, i),
            wo(o)
              ? (bo(),
                new c(o)
                  .to({ scaleX: 0.01, scaleY: 0.01, alpha: 0.1 }, 0.2)
                  .call(() => o.destroy())
                  .start())
              : (o.alp(1),
                (o.interactive = !0),
                (o.cursor = "pointer"),
                o.drag(mo(o)),
                (p = o).on("drag", () => {
                  (go(p), (p._dragBounds = mo(p)));
                }),
                p.on("dragend", () => {
                  wo(p) &&
                    (bo(),
                    p.undrag(),
                    new c(p)
                      .to({ scaleX: 0.01, scaleY: 0.01, alpha: 0.1 }, 0.2)
                      .call(() => p.destroy())
                      .start());
                }),
                Z()));
        }));
    }
    function go(o) {
      const e = o._originalX + x.x - o.x;
      let a;
      ((a =
        e < 0
          ? o._menuScale
          : e < 200
            ? o._menuScale + (1 - o._menuScale) * (e / 200)
            : 1),
        o.sca(a));
    }
    function Fo(o, e, a, n, r) {
      const l = new s({
          text: JP[o] || o,
          width: r ? 144 : 130,
          height: r ? 48 : 42,
          background: r ? "#d6573d" : "#FFCD00",
          color: r ? "#FFF" : "#222",
          onClick: () =>
            (function (o) {
              (o._isMenuBtn ? ((Y = o._label), ho()) : ((j = o._label), To()),
                "Motifs" === o._label &&
                  null === z &&
                  null === z &&
                  ((z = new t().addTo(y).reg(60, 61).pos(945, 1012)),
                  new d(260, 122, "#D8C0A9", null, 0, 8).addTo(z),
                  new i({
                    text: "いらない マークは\nメニューに\nもどしてね",
                    size: 28,
                    align: "center",
                    lineHeight: 1.35,
                  })
                    .pos(130, 14)
                    .addTo(z)));
            })(l),
        }),
        c = r ? y : x;
      return (
        l.addTo(c).centerReg().pos(e, a),
        (l._pane = n),
        (l._isMenuBtn = r),
        (l._label = o),
        l
      );
    }
    function ho() {
      D.forEach((o) => {
        o._label === Y
          ? ((o.borderColor = "#803425"),
            o._pane.pos(1160, 190),
            o.sca(1.03, 1.15))
          : ((o.borderColor = "#bc4d36"), o._pane.pos(1700, 190), o.sca(1));
      });
    }
    function To() {
      I.forEach((o) => {
        o._label === j
          ? ((o.borderColor = "#997b00"), o._pane.pos(0, 60), o.sca(1.05, 1.15))
          : ((o.borderColor = "#e0b400"), o._pane.pos(1700, 60), o.sca(1));
      });
    }
    function bo() {
      z &&
        -1 !== z &&
        new c(z)
          .to({ scaleX: 0.01, scaleY: 0.01, alpha: 0.1 }, 0.2)
          .call(() => {
            (z.destroy(), (z = -1));
          })
          .start();
    }
    function fo() {
      ((Y = "Colours"),
        ho(),
        (j = "Large"),
        To(),
        (W = !0),
        A && A.vis(!0),
        oo("body", 0, !0),
        N.pattern &&
          ((N.pattern._bg.stroke = "transparent"),
          (H.patterns[0]._bg.stroke = "#FFF"),
          (N.pattern = H.patterns[0])),
        ao(0, k),
        k.layers.motifs.removeAllChildren(),
        (U = 0),
        z && -1 !== z && z.destroy(),
        (z = null),
        (O = !1));
    }
    (K.preloader.add(["atlas.png", "music2"]),
      (K.onReady = async (e) => {
        (({ stage: _, bg: C, ui: y } = e), (X = new r("atlas.png")),
          (snapshot = () => {
            if (!SAVE_KEY || !EVER) return;
            try {
              const sc = _._scale, w = 260, h = 260;
              const c = document.createElement("canvas");
              c.width = w; c.height = h;
              y.vis(!1); _.render();
              c.getContext("2d").drawImage(_.canvas, 220 * sc, 80 * sc, 920 * sc, 920 * sc, 0, 0, w, h);
              y.vis(!0); _.dirty();
              localStorage.setItem(SAVE_KEY, c.toDataURL("image/jpeg", 0.8));
            } catch (err) {}
          }));
        for (const o of Object.keys(f)) F.assets.images[o] = J(o);
        ((S = (function (
          { Circle: o, Container: e, Path: a, Polygon: n, Rectangle: t },
          r,
          s,
        ) {
          const d = "#626272";
          let l,
            i = !0,
            c = !1;
          const p = new e().pos(s - 155, 46);
          (new o(36, "#fff").addTo(p),
            new t(16, 18, d).pos(-24, -9).addTo(p),
            new n(
              [
                [-22, 0],
                [-1, -14],
                [-1, 14],
              ],
              d,
            ).addTo(p));
          const m = new e().addTo(p);
          (new a("S8,-16_14.67,-5.33;8,16|14.67,5.33", null, d, 4).addTo(m),
            new a("S14,-20_22,-6.67;14,20|22,6.67", null, d, 4).addTo(m));
          const w = new e().vis(!1).addTo(p);
          (new t(36, 4, d).centerReg().pos(15, 0).rot(60).addTo(w),
            new t(36, 4, d).centerReg().pos(15, 0).rot(-60).addTo(w));
          const u = new o(40, "transparent").addTo(p);
          function g() {
            document.hidden ||
              (clearTimeout(l), i && !c && (r.play(!0), (c = !0)));
          }
          function F() {
            (clearTimeout(l), r.stop(), (c = !1));
          }
          return (
            (u.interactive = !0),
            (u.cursor = "pointer"),
            u.on("pointerdown", () => {
              ((i = !i), m.vis(i), w.vis(!i), i ? g() : F());
            }),
            {
              button: p,
              start: g,
              pause: function () {
                (clearTimeout(l),
                  (l = setTimeout(() => {
                    document.hidden && F();
                  }, 200)));
              },
              stop: F,
              get enabled() {
                return i;
              },
            }
          );
        })(o, new p("music2"), h)),
          _.on("pause", S.pause),
          _.on("resume", S.start),
          
          new d(h, 1080, "#E1E6CF").addTo(C),
          new d(1063, 61, "#A1C46B", "#83AA3F", 3, 8).addTo(C).pos(54, 7),
          new r("title").addTo(C).pos(84, 12),
          S.button.addTo(y),
          (k = Q(T[0], b[0])),
          k.container.addTo(C).pos(0, 30),
          (k.layers.motifs = new t().addTo(_)),
          (function () {
            ((B = new t().addTo(y).pos(1160, 190)),
              new i({ text: "からだ", size: 38, color: "#222", align: "center" })
                .addTo(B)
                .pos(245, 20),
              new i({ text: "うで", size: 38, color: "#222", align: "center" })
                .addTo(B)
                .pos(245, 330),
              new i({ text: "ふち", size: 38, color: "#222", align: "center" })
                .addTo(B)
                .pos(245, 555),
              new i({
                text: "うでと ふちも おなじ いろ",
                size: 30,
                color: "#393939",
                align: "center",
              })
                .addTo(B)
                .pos(272, 248),
              (function (o) {
                const e = new t().addTo(o).pos(17, 235);
                ((e.interactive = !0),
                  (e.cursor = "pointer"),
                  new d(48, 48, "#FFF").addTo(e),
                  new d(34, 34, null, "#000", 5).addTo(e).pos(7, 7),
                  (A = new t().addTo(e)),
                  new w(
                    [
                      [14, 21],
                      [11, 25],
                      [22, 35],
                      [37, 17],
                      [33, 13],
                      [22, 27],
                    ],
                    "#333",
                  ).addTo(A),
                  e.on("click", () => {
                    ((W = !W), A.vis(W));
                  }),
                  (e.hitTest = (o, e) =>
                    o >= 0 && o <= 42 && e >= 0 && e <= 42));
              })(B));
            for (let o = 0; o < T.length; o++) {
              const e = 17 + (o % 6) * 78,
                a = 70 + 78 * Math.floor(o / 6);
              (H.bodyColor.push($(o, !0, "body", e, a, B)),
                H.armsColor.push($(o, !0, "arms", e, a + 305, B)),
                H.trimColor.push($(o, !1, "trim", e, a + 530, B)));
            }
            ((N.bodyColor = H.bodyColor[0]),
              (N.armsColor = H.armsColor[0]),
              (N.trimColor = H.trimColor[0]),
              (H.bodyColor[0].stroke = "#FFF"),
              (H.armsColor[0].stroke = "#FFF"),
              (H.trimColor[0].stroke = "#FFF"));
          })(),
          (function () {
            ((M = [null, to, ro, so, lo, io, co, po]),
              (v = new t().addTo(y).pos(1700, 190)));
            for (let o = 0; o < M.length; o++) {
              const e = 34 + (o % 2) * 226,
                a = 23 + 185 * Math.floor(o / 2);
              H.patterns.push(eo(o, e, a));
            }
            ((N.pattern = H.patterns[0]), (H.patterns[0]._bg.stroke = "#FFF"));
          })(),
          (x = new t().addTo(y).pos(1700, 190)),
          (E = new t().addTo(x).pos(0, 60)),
          (R = new t().addTo(x).pos(1700, 60)),
          (P = new t().addTo(x).pos(1700, 60)),
          I.push(Fo("Large", 87, 41, E, !1)),
          I.push(Fo("Medium", 244, 41, R, !1)),
          I.push(Fo("Small", 401, 41, P, !1)),
          To(),
          uo("l-santa", 0.37, E, 87, 125),
          uo("l-chimney", 0.37, E, 244, 125),
          uo("l-elf", 0.26, E, 401, 125),
          uo("l-rudolph", 0.37, E, 87, 355),
          uo("l-snowman", 0.37, E, 244, 355),
          uo("l-penguin", 0.37, E, 401, 355),
          uo("l-tree", 0.37, E, 87, 585),
          uo("l-stocking", 0.37, E, 244, 585),
          uo("l-gingerbreadMan", 0.37, E, 401, 585),
          uo("m-sleigh", 0.6, R, 87, 80),
          uo("m-rudolph", 0.6, R, 244, 80),
          uo("m-reindeer", 0.6, R, 401, 80),
          uo("m-sack", 0.6, R, 87, 220),
          uo("m-present1", 0.6, R, 244, 220),
          uo("m-present2", 0.6, R, 401, 220),
          uo("m-tree", 0.6, R, 87, 360),
          uo("m-stocking1", 0.6, R, 244, 360),
          uo("m-stocking2", 0.6, R, 401, 360),
          uo("m-snowglobe", 0.6, R, 87, 500),
          uo("m-snowman", 0.6, R, 244, 500),
          uo("m-polarBear", 0.6, R, 401, 500),
          uo("m-star", 0.6, R, 87, 640),
          uo("m-bauble1", 0.6, R, 244, 640),
          uo("m-pudding", 0.6, R, 401, 640),
          uo("s-bauble1", 1, P, 68, 70),
          uo("s-bauble5", 1, P, 186, 70),
          uo("s-bauble2", 1, P, 304, 70),
          uo("s-star2", 1, P, 422, 70),
          uo("s-santa", 1, P, 68, 185),
          uo("s-boyElf", 1, P, 186, 185),
          uo("s-girlElf", 1, P, 304, 185),
          uo("s-penguin", 1, P, 422, 185),
          uo("s-present", 1, P, 68, 300),
          uo("s-stocking", 1, P, 186, 300),
          uo("s-candycane", 1, P, 304, 300),
          uo("s-bells", 1, P, 422, 300),
          uo("sw-snowflake", 1, P, 68, 415),
          uo("sw-snowman", 1, P, 186, 415),
          uo("sw-tree", 1, P, 304, 415),
          uo("sw-holly", 1, P, 422, 415),
          uo("sw-santa", 1, P, 68, 530),
          uo("sw-reindeer2", 1, P, 186, 530),
          uo("sw-reindeer", 1, P, 304, 530),
          uo("sw-star", 1, P, 422, 530),
          uo("sw-present", 1, P, 68, 645),
          uo("sw-stocking", 1, P, 186, 645),
          uo("sw-bell", 1, P, 304, 645),
          uo("sw-gingerbread", 1, P, 422, 645),
          new d(490, 770, "#D8C0A9", "#C6AD95", 5, 8).addTo(C).pos(1160, 190),
          D.push(Fo("Colours", 1232, 153, B, !0)),
          D.push(Fo("Patterns", 1405, 153, v, !0)),
          D.push(Fo("Motifs", 1578, 153, x, !0)),
          ho(),
          (L = new s({
            text: "ぜんぶ けす",
            width: 190,
            height: 48,
            background: "#FCE400",
            onClick: () => fo(),
          })
            .addTo(y)
            .pos(20, 1010)),
          new s({
            text: "ほぞん する",
            width: 190,
            height: 48,
            background: "#FCE400",
            onClick: () => {
              G ||
                (O
                  ? ((G = !0),
                    L.alp(0),
                    z && -1 !== z && z.alp(0),
                    y.vis(!1),
                    _.render(),
                    (function (
                      o,
                      e,
                      a = 0,
                      n = 0,
                      t = o.stageWidth,
                      r = o.stageHeight,
                    ) {
                      const s = o._scale,
                        d = document.createElement("canvas");
                      ((d.width = t * s),
                        (d.height = r * s),
                        d
                          .getContext("2d")
                          .drawImage(
                            o.canvas,
                            a * s,
                            n * s,
                            t * s,
                            r * s,
                            0,
                            0,
                            t * s,
                            r * s,
                          ),
                        d.toBlob((o) => {
                          const a = URL.createObjectURL(o),
                            n = document.createElement("a");
                          ((n.href = a),
                            (n.download = e),
                            n.click(),
                            URL.revokeObjectURL(a));
                        }, "image/png"));
                    })(_, "christmas-jumper.png", 21, 0, 1129, 1080),
                    y.vis(!0),
                    L.alp(1),
                    z && -1 !== z && z.alp(1),
                    _.dirty(),
                    (O = !1),
                    V("ダウンロードに ほぞんしたよ"),
                    setTimeout(() => {
                      G = !1;
                    }, 1500))
                  : V("かわった ところが ないよ"));
            },
          })
            .addTo(y)
            .pos(1176, 999));
      }),
      (K.onResume = () => S.start()),
      (K.onClose = () => {
        snapshot();
        parent !== window && parent.postMessage({ type: "sweater-close" }, "*");
        (S.stop(), fo());
      }),
      K.load());
  }
  window.__initChristmasJumper = o;
})();
