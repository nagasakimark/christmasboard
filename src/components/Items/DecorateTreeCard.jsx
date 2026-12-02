import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Lightbulb, Trash2, Lock } from 'lucide-react';
import confetti from 'canvas-confetti';
import { awardSticker } from '../../utils/stickers';
import { STARTER_ORNAMENTS, DEFAULT_DOORS, openedDoors } from '../../utils/ornaments';
import { BOARD_MONTH } from '../../utils/board';

const [BOARD_Y, BOARD_M] = BOARD_MONTH.split('-').map(Number);

/*
  My Christmas Tree
  - Students decorate their own tree in a cozy living room.
  - Red/yellow/blue/green baubles are always there; every advent door they open adds a new ornament.
  - The tree is saved on the Chromebook, so it grows all through December.
*/

const W = 1000;
const H = 600;
const TREE_X = 500;

// Tree tiers (top → bottom): [topY, bottomY, halfWidthAtBottom]
const TIERS = [
  [70, 205, 105],
  [140, 300, 150],
  [225, 400, 195],
  [315, 495, 240],
];
const TOP = { x: TREE_X, y: 62 }; // where the star goes

const inTier = (x, y, [t, b, hw]) => {
  if (y < t || y > b) return false;
  const half = ((y - t) / (b - t)) * hw;
  return Math.abs(x - TREE_X) <= half;
};
const onTree = (x, y) => TIERS.some((tier) => inTier(x, y, tier)) || Math.hypot(x - TOP.x, y - TOP.y) < 30;

// ---------- drawing pieces ----------
const tierPath = ([t, b, hw]) => {
  // a soft, scalloped bottom edge
  const n = Math.round(hw / 30);
  let d = `M${TREE_X},${t} L${TREE_X + hw},${b}`;
  for (let i = 0; i < n; i += 1) {
    const x0 = TREE_X + hw - (i * 2 * hw) / n;
    const x1 = TREE_X + hw - ((i + 1) * 2 * hw) / n;
    d += ` Q${(x0 + x1) / 2},${b + 16} ${x1},${b}`;
  }
  return `${d} Z`;
};

const Bauble = ({ color, r = 13 }) => (
  <g>
    <rect x={-4} y={-r - 6} width={8} height={6} rx={1.5} fill="#d9b43a" />
    <circle r={r} fill={color} stroke="rgba(0,0,0,0.25)" strokeWidth={1.5} />
    <ellipse cx={-r * 0.35} cy={-r * 0.35} rx={r * 0.28} ry={r * 0.4} fill="#fff" opacity="0.55" transform={`rotate(35 ${-r * 0.35} ${-r * 0.35})`} />
  </g>
);

const Ornament = ({ orn, size = 34 }) =>
  orn.ball ? (
    <Bauble color={orn.ball} r={size * 0.38} />
  ) : (
    <text textAnchor="middle" dominantBaseline="central" fontSize={orn.en === 'star' ? size * 1.5 : size} style={{ userSelect: 'none' }}>
      {orn.pic}
    </text>
  );

const TREE_LIGHTS = (() => {
  const out = [];
  const colors = ['#ff3b3b', '#ffd23b', '#2ee06b', '#3bb3ff', '#ff6bd6'];
  TIERS.forEach(([t, b, hw], ti) => {
    const y = t + (b - t) * 0.72;
    const half = ((y - t) / (b - t)) * hw;
    const count = 5 + ti * 2;
    for (let i = 0; i < count; i += 1) {
      const f = (i + 0.5) / count;
      const x = TREE_X - half + f * half * 2;
      const sag = Math.sin(f * Math.PI) * 18;
      out.push({ x, y: y + sag, c: colors[(i + ti) % colors.length], d: ((i * 0.53 + ti * 0.31) % 2.4).toFixed(2) });
    }
  });
  return out;
})();

export const ChristmasTree = ({ placed = [], lights = true }) => (
  <g>
    {/* pot & trunk */}
    <rect x={TREE_X - 22} y={480} width={44} height={40} fill="#6b3f1d" />
    <path d={`M${TREE_X - 60},510 L${TREE_X + 60},510 L${TREE_X + 48},565 L${TREE_X - 48},565 Z`} fill="#b8322c" stroke="#7a1d18" strokeWidth="3" />
    <rect x={TREE_X - 64} y={504} width={128} height={14} rx={4} fill="#d4443c" stroke="#7a1d18" strokeWidth="3" />
    {/* tiers, bottom first so upper tiers overlap */}
    {[...TIERS].reverse().map((tier, i) => (
      <g key={i}>
        <path d={tierPath(tier)} fill={['#1d7a3e', '#21884a', '#259451', '#2aa05a'][i]} stroke="#11522a" strokeWidth="3" strokeLinejoin="round" />
        {/* shading on the right side */}
        <path d={`M${TREE_X},${tier[0]} L${TREE_X + tier[2]},${tier[1]} L${TREE_X + tier[2] * 0.35},${tier[1]} Z`} fill="#000" opacity="0.08" />
      </g>
    ))}
    {/* lights */}
    {lights &&
      TREE_LIGHTS.map((l, i) => (
        <g key={i}>
          <circle cx={l.x} cy={l.y} r={11} fill={l.c} opacity="0.45" className="deb-bulb-glow" style={{ animationDelay: `${l.d}s` }} />
          <circle cx={l.x} cy={l.y} r={4.5} fill={l.c} className="deb-bulb" style={{ animationDelay: `${l.d}s` }} />
        </g>
      ))}
    {/* ornaments */}
    {placed.map((p) => (
      <g key={p.id} transform={`translate(${p.x},${p.y})`} data-placed={p.id} style={{ cursor: 'grab' }}>
        <Ornament orn={p} />
      </g>
    ))}
  </g>
);

const Room = () => (
  <g>
    {/* wallpaper */}
    <rect x={-300} width={W + 600} height={H} fill="#7c2d2d" />
    {Array.from({ length: 41 }, (_, i) => (
      <rect key={i} x={-300 + i * 40} y={0} width={18} height={H} fill="#8c3636" />
    ))}
    {/* little garland along the top of the wall */}
    <path d="M-250,20 Q-125,60 0,20 Q125,60 250,20 Q375,60 500,20 Q625,60 750,20 Q875,60 1000,20 Q1125,60 1250,20" stroke="#1f7a3a" strokeWidth="10" fill="none" />
    {[60, 190, 310, 440, 560, 690, 810, 940].map((x, i) => (
      <circle key={x} cx={x} cy={38} r={6} fill={['#ffd23b', '#ff3b3b', '#3bb3ff'][i % 3]} />
    ))}

    {/* window with night sky and falling snow */}
    <g transform="translate(700,70)">
      <rect x={-12} y={-12} width={224} height={244} rx={6} fill="#5a3418" />
      <clipPath id="deb-win"><rect width={200} height={220} /></clipPath>
      <g clipPath="url(#deb-win)">
        <rect width={200} height={220} fill="url(#deb-sky)" />
        <circle cx={150} cy={45} r={20} fill="#fdf6c8" />
        <circle cx={160} cy={40} r={18} fill="#13244a" opacity="0.9" />
        {Array.from({ length: 22 }, (_, i) => (
          <circle
            key={i}
            cx={(i * 37) % 200}
            cy={-10}
            r={1.5 + (i % 3)}
            fill="#fff"
            style={{ animation: `deb-win-snow ${5 + (i % 5)}s linear ${-(i * 0.7)}s infinite` }}
          />
        ))}
        <path d="M0,190 Q60,170 110,188 Q160,205 200,182 L200,220 L0,220 Z" fill="#eef5fb" />
      </g>
      <rect x={96} y={0} width={8} height={220} fill="#5a3418" />
      <rect x={0} y={106} width={200} height={8} fill="#5a3418" />
      <rect x={-20} y={226} width={240} height={14} rx={4} fill="#6b3f1d" />
      {/* curtains */}
      <path d="M-40,-30 C-10,60 -30,160 -5,250 L-60,250 L-60,-30 Z" fill="#2c6e49" />
      <path d="M240,-30 C210,60 230,160 205,250 L260,250 L260,-30 Z" fill="#2c6e49" />
      <rect x={-70} y={-38} width={340} height={12} rx={6} fill="#c9a227" />
    </g>

    {/* fireplace */}
    <g transform="translate(40,250)">
      <rect x={0} y={0} width={230} height={250} fill="#a94a35" />
      {Array.from({ length: 8 }, (_, r) =>
        Array.from({ length: 5 }, (_, c) => (
          <rect key={`${r}-${c}`} x={(c * 48) + (r % 2 ? 0 : -24)} y={r * 31} width={44} height={27} fill="#b85a43" rx={2} />
        ))
      )}
      <rect x={-18} y={-18} width={266} height={24} rx={4} fill="#5a3418" />
      <path d="M45,250 L45,120 Q115,60 185,120 L185,250 Z" fill="#2a1410" />
      {/* fire */}
      <g transform="translate(115,235)">
        <ellipse rx={60} ry={10} fill="#ff7a1a" opacity="0.35" />
        <path className="deb-flame" d="M-40,0 C-50,-40 -15,-50 -20,-90 C10,-60 5,-40 20,-60 C30,-30 50,-30 40,0 Z" fill="#ff7a1a" />
        <path className="deb-flame deb-flame2" d="M-25,0 C-30,-30 -5,-40 -5,-65 C15,-45 10,-30 22,-42 C28,-20 35,-15 25,0 Z" fill="#ffd23b" />
        <rect x={-50} y={-8} width={100} height={14} rx={7} fill="#6b3f1d" transform="rotate(-6)" />
        <rect x={-46} y={-6} width={96} height={14} rx={7} fill="#7a4a24" transform="rotate(8)" />
      </g>
      {/* stockings */}
      {[30, 100, 170].map((x, i) => (
        <g key={x} transform={`translate(${x},6) rotate(${[-6, 3, -2][i]})`}>
          <path d="M0,0 L0,45 C0,58 -18,60 -18,72 C-18,86 6,88 18,76 L32,60 C36,54 36,48 36,40 L36,0 Z" fill={['#d4202a', '#2a9147', '#3b8de0'][i]} />
          <rect x={-4} y={-2} width={44} height={14} rx={6} fill="#fff" />
        </g>
      ))}
      {/* candles on the mantel */}
      {[20, 210].map((x) => (
        <g key={x}>
          <rect x={x - 7} y={-58} width={14} height={40} fill="#fff7e0" />
          <path className="deb-flame" d={`M${x},-74 C${x + 7},-64 ${x + 5},-58 ${x},-58 C${x - 5},-58 ${x - 7},-64 ${x},-74 Z`} fill="#ffb02e" />
        </g>
      ))}
    </g>

    {/* floor and rug */}
    <rect x={-300} y={500} width={W + 600} height={100} fill="#a8703f" />
    {Array.from({ length: 12 }, (_, i) => (
      <line key={i} x1={-300} y1={508 + i * 9} x2={W + 300} y2={508 + i * 9} stroke="#8f5c31" strokeWidth="1.5" />
    ))}
    <ellipse cx={TREE_X} cy={565} rx={330} ry={30} fill="#c0392b" />
    <ellipse cx={TREE_X} cy={565} rx={300} ry={22} fill="none" stroke="#f2c230" strokeWidth="4" strokeDasharray="10 8" />

    {/* presents under the tree */}
    <g transform="translate(330,520)">
      <rect width={60} height={46} fill="#3b8de0" /><rect x={25} width={10} height={46} fill="#fff" /><rect y={-6} width={60} height={10} fill="#2f75bd" />
    </g>
    <g transform="translate(600,505)">
      <rect width={70} height={62} fill="#2aa550" /><rect x={30} width={10} height={62} fill="#ffd23b" /><rect y={-6} width={70} height={12} fill="#228a43" />
    </g>
    <g transform="translate(400,535)">
      <rect width={50} height={34} fill="#f2c230" /><rect x={20} width={9} height={34} fill="#e02b35" />
    </g>

    {/* armchair on the right */}
    <g transform="translate(830,370)">
      <rect x={0} y={40} width={150} height={90} rx={20} fill="#2c4e8a" />
      <rect x={10} y={0} width={130} height={90} rx={24} fill="#355ea3" />
      <rect x={-12} y={60} width={34} height={80} rx={14} fill="#2c4e8a" />
      <rect x={128} y={60} width={34} height={80} rx={14} fill="#2c4e8a" />
      <rect x={10} y={130} width={12} height={12} fill="#5a3418" /><rect x={130} y={130} width={12} height={12} fill="#5a3418" />
    </g>
  </g>
);

// ---------- the full-screen game ----------
const TreeGame = ({ item, available, locked, saved, onSave, onClose }) => {
  const [placed, setPlaced] = useState(saved.placed || []);
  const [lights, setLights] = useState(saved.lights !== false);
  const [drag, setDrag] = useState(null); // { orn, x, y, fromId? }
  const [bubble, setBubble] = useState(null);
  const svgRef = useRef(null);

  useEffect(() => { onSave({ placed, lights }); }, [placed, lights]); // eslint-disable-line react-hooks/exhaustive-deps

  const toSvg = (clientX, clientY) => {
    const svg = svgRef.current;
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    return { x: p.x, y: p.y };
  };

  const say = (orn) => {
    setBubble({ orn, key: Date.now() });
    clearTimeout(say.t);
    say.t = setTimeout(() => setBubble(null), 1800);
  };

  const startDrag = (orn, e, fromId = null) => {
    e.preventDefault();
    e.stopPropagation();
    setDrag({ orn, x: e.clientX, y: e.clientY, fromId, sx: e.clientX, sy: e.clientY });
    if (fromId) setPlaced((p) => p.filter((o) => o.id !== fromId));
  };

  useEffect(() => {
    if (!drag) return undefined;
    const move = (e) => setDrag((d) => (d ? { ...d, x: e.clientX, y: e.clientY } : d));
    const up = (e) => {
      const d = drag;
      setDrag(null);
      const moved = Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 6;
      if (!moved && !d.fromId) { say(d.orn); return; } // a tap shows the English word
      let { x, y } = toSvg(e.clientX, e.clientY);
      if (!onTree(x, y)) {
        if (d.fromId) say({ ...d.orn, removed: true }); // dragged off the tree = taken off
        return;
      }
      // the star snaps to the top of the tree
      if (d.orn.en === 'star' && Math.hypot(x - TOP.x, y - TOP.y) < 90) { x = TOP.x; y = TOP.y; }
      const next = [...placed.filter((o) => o.id !== d.fromId), { ...d.orn, id: d.fromId || `o${Date.now()}`, x, y }];
      setPlaced(next);
      if (!d.fromId) say(d.orn);
      if (next.length === 8) {
        awardSticker(item);
        confetti({ particleCount: 120, spread: 90, origin: { y: 0.4 } });
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
  }, [drag, placed]); // eslint-disable-line react-hooks/exhaustive-deps

  const onSvgPointerDown = (e) => {
    const g = e.target.closest('[data-placed]');
    if (!g) return;
    const id = g.getAttribute('data-placed');
    const orn = placed.find((o) => o.id === id);
    if (orn) startDrag(orn, e, id);
  };

  const clearAll = () => {
    if (window.confirm('かざりを ぜんぶ はずしますか？')) setPlaced([]);
  };

  return createPortal(
    <div className="fixed inset-0 z-[70] flex bg-[#3a1a14] select-none" style={{ touchAction: 'none' }}>
      {/* scene */}
      <div className="relative flex-1 min-w-0">
        <svg
          ref={svgRef}
          viewBox={`-40 0 ${W + 80} ${H}`}
          preserveAspectRatio="xMidYMid slice"
          className="w-full h-full block"
          onPointerDown={onSvgPointerDown}
        >
          <defs>
            <linearGradient id="deb-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0b1a3a" />
              <stop offset="100%" stopColor="#2b4f86" />
            </linearGradient>
          </defs>
          <Room />
          <ChristmasTree placed={placed} lights={lights} />
          {/* a faint star outline shows where the star goes */}
          {!placed.some((p) => p.en === 'star') && (
            <text x={TOP.x} y={TOP.y} textAnchor="middle" dominantBaseline="central" fontSize={46} opacity="0.25">☆</text>
          )}
        </svg>

        {/* top bar */}
        <div className="absolute top-2 left-3 right-3 flex items-center gap-2">
          <div className="bg-white/90 rounded-full px-4 py-1.5 font-handwriting text-xl text-green-800 shadow">
            🎄 わたしのツリー <span className="text-gray-500 text-base">My Christmas Tree</span>
          </div>
          <div className="ml-auto flex gap-2">
            <button onClick={() => setLights((l) => !l)} className={`rounded-full px-3 py-1.5 shadow flex items-center gap-1 text-sm font-bold ${lights ? 'bg-yellow-300 text-gray-900' : 'bg-white/90 text-gray-700'}`}>
              <Lightbulb size={16} /> ライト {lights ? 'ON' : 'OFF'}
            </button>
            <button onClick={clearAll} className="rounded-full px-3 py-1.5 shadow flex items-center gap-1 text-sm bg-white/90 text-gray-700" title="ぜんぶ はずす">
              <Trash2 size={16} />
            </button>
            <button onClick={onClose} className="rounded-full p-2 shadow bg-white/90" title="とじる">
              <X size={20} />
            </button>
          </div>
        </div>

        {/* English word bubble */}
        {bubble && (
          <div key={bubble.key} className="absolute left-1/2 bottom-6 -translate-x-1/2 bg-white rounded-2xl shadow-2xl px-6 py-2 text-center pointer-events-none">
            <div className="font-handwriting text-4xl text-gray-900">{bubble.orn.en}</div>
            <div className="text-sm text-gray-500">{bubble.orn.removed ? 'はずしました' : bubble.orn.jp}</div>
          </div>
        )}
      </div>

      {/* ornament box */}
      <div className="w-64 shrink-0 bg-amber-50 border-l-4 border-amber-800 flex flex-col">
        <div className="px-3 pt-3 pb-2 border-b border-amber-200">
          <div className="font-bold text-amber-900">かざりばこ</div>
          <div className="text-[11px] text-amber-800 leading-snug">
            ツリーに ドラッグしよう！ タップすると えいごが 出るよ。
            アドベントカレンダーを あけると、かざりが ふえるよ！
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-2 grid grid-cols-3 gap-2 content-start">
          {available.map((o) => (
            <button
              key={o.id}
              onPointerDown={(e) => startDrag(o, e)}
              className="aspect-square bg-white rounded-xl shadow-sm hover:scale-105 transition-transform flex flex-col items-center justify-center cursor-grab"
              style={{ touchAction: 'none' }}
            >
              <svg width="40" height="40" viewBox="-20 -20 40 40" className="pointer-events-none overflow-visible">
                <Ornament orn={o} size={30} />
              </svg>
              <span className="text-[10px] font-bold text-gray-700 leading-tight">{o.en}</span>
            </button>
          ))}
          {locked.map((d) => {
            // Doors for today or earlier can be opened now; later ones are still locked
            const ready = new Date() >= new Date(BOARD_Y, BOARD_M - 1, d.day);
            return (
              <div
                key={`l${d.day}`}
                className={`aspect-square rounded-xl border-2 border-dashed flex flex-col items-center justify-center text-center ${ready ? 'bg-green-50 border-green-400 text-green-700' : 'bg-amber-100 border-amber-300 text-amber-700'}`}
              >
                {ready ? <span className="text-lg">🚪</span> : <Lock size={16} />}
                <span className="text-[10px] mt-0.5 leading-tight">{ready ? `12/${d.day} あけよう！` : `12/${d.day}`}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* the ornament being dragged */}
      {drag && (
        <svg className="fixed pointer-events-none z-[80] overflow-visible" style={{ left: drag.x, top: drag.y }} width="1" height="1">
          <g transform="scale(1.3)"><Ornament orn={drag.orn} size={34} /></g>
        </svg>
      )}
    </div>,
    document.body
  );
};

// ---------- the card on the board ----------
const DecorateTreeCard = ({ item, isEditing, boardItems = [] }) => {
  const { content = {} } = item;
  const storeKey = `deb-mytree-${item.id}`;
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(() => {
    try { return JSON.parse(localStorage.getItem(storeKey) || '{}'); } catch { return {}; }
  });
  const [, refresh] = useState(0);

  // Ornaments come from the advent calendar on the same board
  const advent = boardItems.find((i) => i.type === 'advent');
  const doors = advent?.content?.doors?.length ? advent.content.doors : DEFAULT_DOORS;
  const opened = advent ? openedDoors(advent.id) : [];

  const { available, locked } = useMemo(() => {
    const unlocked = doors.filter((d) => isEditing || opened.includes(d.day));
    return {
      available: [...STARTER_ORNAMENTS, ...unlocked.map((d) => ({ id: `day${d.day}`, pic: d.pic, en: d.en, jp: d.jp }))],
      locked: doors.filter((d) => !(isEditing || opened.includes(d.day))),
    };
  }, [doors, opened.join(','), isEditing]); // eslint-disable-line react-hooks/exhaustive-deps

  // Refresh when a door is opened elsewhere on the board
  useEffect(() => {
    const on = () => refresh((n) => n + 1);
    window.addEventListener('advent-opened', on);
    return () => window.removeEventListener('advent-opened', on);
  }, []);

  const save = (data) => {
    setSaved(data);
    if (isEditing) return;
    try { localStorage.setItem(storeKey, JSON.stringify(data)); } catch { /* ignore */ }
  };

  const newCount = available.length - STARTER_ORNAMENTS.length;

  return (
    <>
      <div className="rounded-2xl shadow-xl overflow-hidden bg-white text-center" style={{ width: item.width || 260 }}>
        {/* a little picture of the student's own tree */}
        <svg viewBox="250 30 500 560" className="w-full h-44 block" style={{ background: 'linear-gradient(#7c2d2d, #8c3636)' }}>
          <rect x={250} y={500} width={500} height={100} fill="#a8703f" />
          <ChristmasTree placed={saved.placed || []} lights={saved.lights !== false} />
        </svg>
        <div className="p-3">
          <h3 className="font-handwriting text-2xl text-green-800 leading-none">{content.title || 'わたしのツリー'}</h3>
          <p className="text-[11px] text-gray-500 mt-1">
            My Christmas Tree · かざり {newCount}/{doors.length}
          </p>
          <button
            onClick={(e) => { e.stopPropagation(); setOpen(true); }}
            className="mt-2 bg-green-600 hover:bg-green-700 text-white font-handwriting text-xl px-5 py-1.5 rounded-full shadow"
          >
            かざろう！
          </button>
        </div>
      </div>
      {open && (
        <TreeGame
          item={item}
          available={available}
          locked={locked}
          saved={saved}
          onSave={save}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
};

export default DecorateTreeCard;
