import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, X, BookOpen } from 'lucide-react';
import TextWithTranslation from '../TextWithTranslation';
import { SnowCanvas } from '../SeasonEffects';
import { awardSticker } from '../../utils/stickers';
import '../../letter-fonts.css';

/*
  "The Story of Christmas" - a picture book about Christmas around the world.
  Data: public/data/learn/christmas.json (scripts/learn-christmas.py); pictures: public/learn/christmas/
  (scripts/storybook-photos.py gives them their ragged storybook edges).

  On the board: the book's cover. Opened: the cover swings open, then each topic is a two-page spread
  (picture on the left, text and a question on the right) and pages turn with a real 3D fold.
  A right answer earns the topic's star; stars raise the student's rank. Saved in this browser.

  Spreads: 0 = title page + contents (1), 1 = contents (2) + how to read, 2.. = one per topic.
*/
const DATA_URL = 'data/learn/christmas.json';
const COVER = 'learn/christmas/cover.webp';
const COVER_FRONT = 'learn/christmas/cover-front.webp'; // the cover without its spine, for the book's front board
const WORLD = 'learn/christmas/world.webp'; // the double-page picture inside the cover
const FLIP_MS = 750;
const INK = '#4a2c1a';
const RED = '#8f2330';

let cache = null;
const useLearnData = (src) => {
  const [data, setData] = useState(cache);
  useEffect(() => {
    if (cache) return;
    fetch(src || DATA_URL).then((r) => r.json()).then((d) => { cache = d; setData(d); }).catch(() => {});
  }, [src]);
  return data;
};

const rankFor = (ranks, n) => [...ranks].reverse().find((r) => n >= r.at) || ranks[0];
const nextRank = (ranks, n) => ranks.find((r) => r.at > n);

const shuffle = (arr, seed) => {
  const a = arr.map((v, i) => [v, i]);
  let s = seed;
  for (let i = a.length - 1; i > 0; i--) {
    s = (s * 9301 + 49297) % 233280;
    const j = Math.floor((s / 233280) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

const useViewport = () => {
  const [vp, setVp] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => {
    const on = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return vp;
};

// ------------------------------------------------------------------ page pieces
const Paper = ({ side, children, num }) => (
  <div
    className="absolute inset-0 overflow-hidden"
    style={{
      background: '#fbf4e3',
      backgroundImage: side === 'left'
        ? 'linear-gradient(to left, rgba(120,80,30,.22), rgba(120,80,30,0) 7%), radial-gradient(circle at 30% 20%, rgba(255,255,255,.6), rgba(0,0,0,0) 60%)'
        : 'linear-gradient(to right, rgba(120,80,30,.22), rgba(120,80,30,0) 7%), radial-gradient(circle at 70% 20%, rgba(255,255,255,.6), rgba(0,0,0,0) 60%)',
      borderRadius: side === 'left' ? '6px 0 0 6px' : '0 6px 6px 0',
      color: INK,
    }}
  >
    <div className="absolute pointer-events-none" style={{ inset: 10, border: '1.5px solid rgba(143,35,48,.25)', borderRadius: 3 }} />
    {children}
    {num != null && (
      <div className="absolute bottom-1.5 text-[11px] opacity-50" style={{ [side === 'left' ? 'left' : 'right']: 22 }}>{num}</div>
    )}
  </div>
);

const Illustration = ({ topic }) => {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [topic.img]);
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center px-7 pt-6 pb-9">
      {failed ? (
        <div style={{ fontSize: 120 }}>{topic.emoji}</div>
      ) : (
        <img src={topic.img} alt="" draggable={false} onError={() => setFailed(true)} className="max-w-full min-h-0 object-contain" style={{ maxHeight: '86%' }} />
      )}
      <div className="mt-2 italic text-[15px]" style={{ fontFamily: 'Georgia, "Times New Roman", serif', color: RED }}>
        {topic.en}
      </div>
    </div>
  );
};

const LearnCard = ({ item, isEditing }) => {
  const data = useLearnData(item.content?.src);
  const key = `deb-learn-${item.id}`;
  const [done, setDone] = useState(() => {
    try { return JSON.parse(localStorage.getItem(key)) || []; } catch { return []; }
  });
  const [open, setOpen] = useState(false);
  // "NEW!" sticker and a bounce until this student has opened the book once
  const seenKey = `deb-learn-seen-${item.id}`;
  const [isNew, setIsNew] = useState(() => { try { return !localStorage.getItem(seenKey); } catch { return false; } });
  const [stage, setStage] = useState('closed'); // closed → opening → world → zoom → open
  const stageTimers = useRef([]);
  const [spread, setSpread] = useState(0);
  const [flip, setFlip] = useState(null); // { to, dir }
  const [picked, setPicked] = useState({}); // topic id → wrong choices tried
  const [rankUp, setRankUp] = useState(null);
  // English text, for the teacher (remembered in this browser)
  const [lang, setLang] = useState(() => { try { return localStorage.getItem('deb-learn-lang') || 'ja'; } catch { return 'ja'; } });
  const toggleLang = () => {
    const l = lang === 'en' ? 'ja' : 'en';
    setLang(l);
    try { localStorage.setItem('deb-learn-lang', l); } catch { /* ignore */ }
  };
  const en = lang === 'en';
  const vp = useViewport();
  const flipTimer = useRef(null);

  const topics = data?.topics || [];
  const ranks = data?.ranks || [{ at: 0, name: 'みならい エルフ', icon: '🧝' }];
  const count = done.filter((id) => topics.some((t) => t.id === id)).length;
  const rank = rankFor(ranks, count);
  const next = nextRank(ranks, count);
  const ending = data?.ending;
  const endSpread = topics.length + 2; // the teacher's message
  const lastSpread = ending ? endSpread : topics.length + 1;

  // book size: two pages side by side, as big as the screen allows
  const pageH = Math.min(vp.h - 70, 640);
  const pageW = Math.min((vp.w - 150) / 2, pageH * 1.08);
  const coverH = pageH + 12;
  const coverW = coverH * (700 / 1044);

  const save = (list) => {
    setDone(list);
    try { localStorage.setItem(key, JSON.stringify(list)); } catch { /* ignore */ }
  };

  const answer = (topic, orig) => {
    if (done.includes(topic.id)) return;
    if (orig !== 0) { setPicked((p) => ({ ...p, [topic.id]: [...(p[topic.id] || []), orig] })); return; }
    const list = [...done, topic.id];
    save(list);
    const n = list.filter((id) => topics.some((t) => t.id === id)).length;
    const r = rankFor(ranks, n);
    if (r.name !== rank.name) setTimeout(() => setRankUp(r), 600);
    if (n >= 5) awardSticker(item);
  };

  const turnTo = (to) => {
    if (flip || stage !== 'open' || to === spread || to < 0 || to > lastSpread) return;
    setFlip({ to, dir: to > spread ? 1 : -1 });
    clearTimeout(flipTimer.current);
    flipTimer.current = setTimeout(() => { setSpread(to); setFlip(null); }, FLIP_MS);
  };
  useEffect(() => () => clearTimeout(flipTimer.current), []);

  const openBook = () => {
    if (isNew) { setIsNew(false); try { localStorage.setItem(seenKey, '1'); } catch { /* ignore */ } }
    setOpen(true);
    setStage('closed');
    setRankUp(null);
  };
  // the cover swings open onto a big picture of a Christmas town; we zoom into it, everything goes
  // white, and the book itself appears
  const later = (fn, ms) => stageTimers.current.push(setTimeout(fn, ms));
  const clearStageTimers = () => { stageTimers.current.forEach(clearTimeout); stageTimers.current = []; };
  const zoomIn = () => {
    clearStageTimers();
    setStage('zoom');
    later(() => setStage('open'), 1500);
  };
  const startReading = () => {
    if (stage !== 'closed') return;
    setStage('opening');
    later(() => setStage('world'), 1200);
    later(zoomIn, 1200 + 2200);
  };
  const close = () => { clearStageTimers(); setOpen(false); setStage('closed'); setFlip(null); };
  useEffect(() => clearStageTimers, []);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') close();
      else if (stage === 'closed' && (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight')) startReading();
      else if (stage === 'world' && (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight')) zoomIn();
      else if (e.key === 'ArrowRight') turnTo(spread + 1);
      else if (e.key === 'ArrowLeft') turnTo(spread - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // ------------------------------------------------------------------ page contents
  const half = Math.ceil(topics.length / 2);
  const contentsList = (from, to) => (
    <div className="flex flex-col gap-0.5">
      {topics.slice(from, to).map((t, k) => {
        const i = from + k;
        const ok = done.includes(t.id);
        return (
          <button
            key={t.id}
            onClick={() => turnTo(i + 2)}
            className="flex items-baseline gap-1.5 text-left rounded px-1 hover:bg-amber-100/70"
            style={{ lineHeight: 1.75, fontSize: Math.max(12.5, Math.min(15, pageH / 40)) }}
          >
            <span className="w-5 text-right text-[11px] opacity-50 shrink-0">{i + 1}</span>
            <span className="shrink-0">{t.emoji}</span>
            <span className="flex-1 truncate">{en ? t.en : <TextWithTranslation text={t.title} />}</span>
            <span className="shrink-0" style={{ filter: ok ? 'none' : 'grayscale(1) opacity(.3)', fontSize: 13 }}>⭐</span>
          </button>
        );
      })}
    </div>
  );

  const progressBar = (
    <div className="w-full">
      <div className="h-3 rounded-full overflow-hidden" style={{ background: 'rgba(143,35,48,.12)' }}>
        <div className="h-full transition-all" style={{ width: `${topics.length ? (count / topics.length) * 100 : 0}%`, background: '#e0a526' }} />
      </div>
      <div className="text-[13px] mt-1 text-center">⭐ {count} / {topics.length}</div>
    </div>
  );

  const left = (s) => {
    if (s === 0) {
      return (
        <Paper side="left">
          <div className="absolute inset-0 flex flex-col items-center justify-center px-10 text-center gap-2">
            <div className="text-[13px] tracking-widest opacity-60">クリスマスの ものがたり</div>
            <div className="text-4xl" style={{ fontFamily: 'Georgia, "Times New Roman", serif', color: RED, fontWeight: 700 }}>The Story of Christmas</div>
            <div className="my-2 opacity-60">❦</div>
            <div className="text-[13px] opacity-70">いまの ランク</div>
            <div style={{ fontSize: 64, lineHeight: 1.1 }}>{rank.icon}</div>
            <div className="text-2xl font-bold" style={{ color: RED }}>{rank.name}</div>
            <div className="w-3/4 mt-1">{progressBar}</div>
            <div className="text-[13px] mt-1">
              {next ? <>あと <b>{next.at - count}</b>こ で 「{next.name}」！</> : 'ぜんぶ クリア！ すごい！'}
            </div>
          </div>
        </Paper>
      );
    }
    if (s === 1) {
      return (
        <Paper side="left" num={2}>
          <div className="absolute inset-0 px-8 py-6 overflow-hidden">{contentsList(half, topics.length)}</div>
        </Paper>
      );
    }
    if (ending && s === endSpread) {
      return (
        <Paper side="left">
          <div className="absolute inset-0 flex flex-col items-center justify-center px-10 text-center gap-1.5">
            <div style={{ fontSize: 46 }}>🎄</div>
            <div className="text-5xl" style={{ fontFamily: 'Georgia, "Times New Roman", serif', color: RED, fontWeight: 700 }}>Merry Christmas!</div>
            <div className="text-lg tracking-widest opacity-70">メリー・クリスマス</div>
            <div className="my-2 opacity-60">❦</div>
            <div className="text-[13px] opacity-70">あなたの ランク</div>
            <div style={{ fontSize: 52, lineHeight: 1.1 }}>{rank.icon}</div>
            <div className="text-xl font-bold" style={{ color: RED }}>{rank.name}</div>
            <div className="text-[13px]">⭐ {count} / {topics.length}</div>
          </div>
        </Paper>
      );
    }
    const t = topics[s - 2];
    return t ? <Paper side="left" num={(s - 1) * 2 + 1}><Illustration topic={t} /></Paper> : <Paper side="left" />;
  };

  const right = (s) => {
    if (s === 0) {
      return (
        <Paper side="right" num={1}>
          <div className="absolute inset-0 px-8 py-5 overflow-hidden">
            <div className="text-xl font-bold mb-1 text-center" style={{ color: RED }}>もくじ</div>
            {contentsList(0, half)}
          </div>
        </Paper>
      );
    }
    if (s === 1) {
      return (
        <Paper side="right" num={3}>
          <div className="absolute inset-0 px-9 py-6 flex flex-col gap-3 overflow-hidden" style={{ lineHeight: 1.8 }}>
            <div className="text-xl font-bold text-center" style={{ color: RED }}>この 本の よみかた</div>
            <div className="text-[15px]">
              📖 ページを めくって、クリスマスの おはなしを よもう。<br />
              🔤 <span className="underline decoration-dotted decoration-sky-500">せんの ある ことば</span>を タッチすると、えいごが 出るよ。<br />
              ❓ さいごの クイズに こたえると ⭐が もらえるよ。<br />
              ⭐を あつめて、ランクを 上げよう！
            </div>
            <div className="grid gap-1 mt-1">
              {ranks.map((r) => (
                <div key={r.name} className={`flex items-center gap-2 rounded-lg px-2 ${r.name === rank.name ? 'bg-amber-100' : ''}`}>
                  <span style={{ fontSize: 22 }}>{r.icon}</span>
                  <span className="font-bold flex-1">{r.name}</span>
                  <span className="text-[12px] opacity-60">⭐ {r.at}</span>
                </div>
              ))}
            </div>
          </div>
        </Paper>
      );
    }
    if (ending && s === endSpread) {
      const fs2 = Math.max(13, Math.min(15.5, pageH / 36)) * 1.32;
      const paras = en ? ending.text_en : ending.text;
      // a handwritten letter
      const hand = { fontFamily: "'Caveat', cursive", fontWeight: 600 };
      if (!en) {
        // the Japanese letter is a picture, written in the Umeboshi Zatsumemo handwriting font
        // (scripts/letter-image.py; the font's licence doesn't allow putting the font file online)
        return (
          <Paper side="right">
            <div className="absolute inset-0 flex items-center justify-center px-8 py-5">
              <img
                src="learn/christmas/letter-ja.webp"
                alt={ending.text.join(' ').replace(/《[^》]*》/g, '')}
                draggable={false}
                className="max-w-full max-h-full object-contain"
              />
            </div>
          </Paper>
        );
      }
      return (
        <Paper side="right">
          <div className="absolute inset-0 overflow-y-auto px-9 py-6" style={hand}>
            {paras.map((p, i) => (
              <p key={i} className="mb-2" style={{ fontSize: fs2, lineHeight: en ? 1.45 : 1.95, color: i === 0 ? RED : '#2f2a5a' }}>
                <TextWithTranslation text={p} />
              </p>
            ))}
            <p className="text-right mt-1" style={{ color: RED, fontSize: fs2 * 1.15 }}>
              {en ? 'Merry Christmas!' : 'メリー・クリスマス！'}
            </p>
            <p className="text-right" style={{ fontSize: fs2 }}>{en ? ending.sign_en : ending.sign}</p>
          </div>
        </Paper>
      );
    }
    const t = topics[s - 2];
    if (!t) return <Paper side="right" />;
    const solved = done.includes(t.id);
    const tried = picked[t.id] || [];
    const choices = shuffle(en && t.choices_en ? t.choices_en : t.choices, t.id.length * 31 + s * 7 + 3);
    const paras = en && t.text_en ? t.text_en : t.text;
    const fs = Math.max(13.5, Math.min(16.5, pageH / 34));
    return (
      <Paper side="right" num={(s - 1) * 2 + 2}>
        <div className="absolute inset-0 flex flex-col px-8 pt-4 pb-6">
          <div className="flex-1 min-h-0 overflow-y-auto pr-1">
            <h2 className="font-bold mb-1 flex items-center gap-2" style={{ color: RED, fontSize: fs * 1.35, lineHeight: 1.7 }}>
              <span>{t.emoji}</span>{en ? t.en : <TextWithTranslation text={t.title} />}
              {solved && <span className="ml-auto text-base">⭐</span>}
            </h2>
            {paras.map((p, i) => (
              <p key={i} className="mb-1.5" style={{ fontSize: fs, lineHeight: 1.9 }}>
                <TextWithTranslation text={p} />
              </p>
            ))}
          </div>
          <div className="mt-1 pt-2" style={{ borderTop: '2px dashed rgba(143,35,48,.3)' }}>
            <div className="font-bold mb-1.5" style={{ color: RED, fontSize: fs, lineHeight: 1.8 }}>
              ❓ <TextWithTranslation text={en && t.q_en ? t.q_en : t.q} />
            </div>
            <div className="flex gap-2 flex-wrap items-center">
              {choices.map(([c, orig]) => {
                const wrong = tried.includes(orig);
                const right = solved && orig === 0;
                return (
                  <button
                    key={orig}
                    onClick={() => answer(t, orig)}
                    disabled={wrong || solved}
                    className={`px-3 py-0.5 rounded-lg border-2 font-bold transition-transform ${
                      right ? 'bg-green-600 border-green-700 text-white scale-105'
                        : wrong ? 'border-gray-300 text-gray-400 line-through'
                          : 'bg-white/80 hover:scale-105'
                    }`}
                    style={{ lineHeight: 1.85, fontSize: fs * 0.95, ...(right || wrong ? {} : { borderColor: RED, color: RED }) }}
                  >
                    <TextWithTranslation text={c} />
                  </button>
                );
              })}
              {solved ? <span className="ml-auto font-bold text-green-700">⭐ せいかい！</span>
                : tried.length ? <span className="ml-auto text-[13px] opacity-70">もう いちど よんで みよう！</span> : null}
            </div>
          </div>
        </div>
      </Paper>
    );
  };

  // ------------------------------------------------------------------ board card: the cover
  const preview = (
    <div className="flex flex-col items-center" style={{ width: item.width || 230 }}>
      <button
        onClick={() => !isEditing && openBook()}
        className="relative block hover:-translate-y-1 transition-transform"
        style={{
          filter: 'drop-shadow(0 10px 14px rgba(0,0,0,.45))',
          animation: isNew && !isEditing ? 'deb-new-bounce 2.4s ease-in-out infinite' : 'none',
          transformOrigin: '50% 100%',
        }}
        title="ひらく"
      >
        <img src={COVER} alt="The Story of Christmas" draggable={false} style={{ width: (item.width || 230) - 20 }} />
        {isNew && (
          <span
            className="absolute -top-4 -right-6 flex flex-col items-center justify-center rounded-full font-black text-white leading-none"
            style={{
              width: 78, height: 78,
              background: 'radial-gradient(circle at 35% 30%, #ffe066, #f59f00 70%)',
              boxShadow: '0 3px 8px rgba(0,0,0,.35), inset 0 0 0 3px #fff',
              transform: 'rotate(14deg)',
              animation: 'deb-new-badge 1.2s ease-in-out infinite',
              textShadow: '0 1px 0 #b3541e, 0 0 4px #b3541e',
            }}
          >
            <span style={{ fontSize: 14 }}>NEW!</span>
            <span className="whitespace-nowrap" style={{ fontSize: 12.5, marginTop: 3, letterSpacing: '-.5px' }}>あたらしい</span>
          </span>
        )}
      </button>
      <div className="mt-2 rounded-xl bg-white/95 shadow-md px-3 py-1 text-center whitespace-nowrap" style={{ color: RED }}>
        <div className="text-[13px] font-bold flex items-center justify-center gap-1">
          <span style={{ fontSize: 16 }}>{rank.icon}</span>{rank.name}
        </div>
        <div className="text-[11px] text-gray-500 leading-tight">⭐ {count} / {topics.length || '…'}</div>
      </div>
    </div>
  );

  if (!open) return preview;

  // ------------------------------------------------------------------ full screen book
  const bookW = pageW * 2;
  const boardBg = 'linear-gradient(90deg,#7d1414,#a51d1d 48%,#6b1010 50%,#a51d1d 52%,#7d1414)';
  // the double-page picture inside the cover (paper, picture, caption, spine shadow), bookW wide
  const worldSpread = (caption = true) => (
    <div className="absolute top-0 left-0" style={{ width: bookW, height: pageH }}>
      <div className="absolute inset-0 rounded-md" style={{ background: '#fbf4e3' }} />
      <div className="absolute inset-0 flex flex-col items-center justify-center px-6 pt-3 pb-2">
        <img src={WORLD} alt="" draggable={false} className="min-h-0 max-w-full object-contain" style={{ maxHeight: '88%' }} />
        <div className="mt-1 font-bold" style={{ color: RED, fontSize: Math.max(16, pageH / 26), opacity: caption ? 1 : 0, transition: 'opacity .4s' }}>
          ✨ クリスマスの せかいへ ようこそ！ ✨
        </div>
      </div>
      <div className="absolute top-0 bottom-0 pointer-events-none" style={{ left: pageW - 18, width: 36, background: 'linear-gradient(90deg, rgba(0,0,0,0), rgba(60,30,10,.22) 50%, rgba(0,0,0,0))' }} />
    </div>
  );
  const worldHalf = (side) => (
    <div className="absolute inset-0 overflow-hidden" style={{ borderRadius: side === 'left' ? '6px 0 0 6px' : '0 6px 6px 0' }}>
      <div className="absolute top-0" style={{ left: side === 'left' ? 0 : -pageW, width: bookW, height: pageH }}>{worldSpread()}</div>
    </div>
  );
  const OPEN_MS = 1200;
  const coverMoving = stage === 'opening';
  const leafFront = flip ? (flip.dir > 0 ? right(spread) : right(flip.to)) : null;
  const leafBack = flip ? (flip.dir > 0 ? left(flip.to) : left(spread)) : null;
  const under = flip
    ? (flip.dir > 0 ? { l: left(spread), r: right(flip.to) } : { l: left(flip.to), r: right(spread) })
    : { l: left(spread), r: right(spread) };

  return (
    <>
      {preview}
      {createPortal(
        <div
          className="fixed inset-0 z-[9999] overflow-hidden select-none"
          style={{ background: 'radial-gradient(ellipse at 50% 40%, #5a2a1e 0%, #2b120c 70%, #1a0906 100%)' }}
        >
          <SnowCanvas amount="light" className="absolute inset-0 pointer-events-none opacity-60" />

          {/* top bar */}
          <div className="absolute top-2 left-3 right-3 flex items-center gap-2 z-20">
            <div className="flex items-center gap-2 rounded-full bg-white/90 px-3 py-1 shadow" style={{ color: RED }}>
              <span style={{ fontSize: 20 }}>{rank.icon}</span>
              <b className="text-sm">{rank.name}</b>
              <span className="text-xs text-gray-500">⭐ {count}/{topics.length}</span>
            </div>
            {stage === 'open' && spread > 1 && (
              <button onClick={() => turnTo(0)} className="flex items-center gap-1 rounded-full bg-white/90 px-3 py-1 shadow text-sm font-bold" style={{ color: RED }}>
                <BookOpen size={16} /> もくじ
              </button>
            )}
            <button
              onClick={toggleLang}
              className="ml-auto rounded-full bg-white/90 px-3 py-1 shadow text-sm font-bold"
              style={{ color: RED }}
              title={en ? '日本語に もどす' : 'Show the English text'}
            >
              {en ? '🇯🇵 日本語' : '🇬🇧 English'}
            </button>
            <button onClick={close} className="w-10 h-10 rounded-full bg-white shadow-md flex items-center justify-center hover:scale-105 transition-transform" title="とじる">
              <X size={24} strokeWidth={3} />
            </button>
          </div>

          {/* inside the cover: a double-page picture of a Christmas town, which we zoom into */}
          {(stage === 'world' || stage === 'zoom') && (
            <div
              className="absolute inset-0 flex items-center justify-center"
              style={{ paddingTop: 34 }}
              onClick={() => stage === 'world' && zoomIn()}
            >
              <div
                className="relative"
                style={{
                  width: pageW * 2, height: pageH,
                  transformOrigin: '50% 66%',
                  animation: stage === 'zoom' ? 'deb-zoom-in 1.5s cubic-bezier(.55,0,.75,.2) forwards' : 'none',
                }}
              >
                <div className="absolute rounded-lg" style={{ inset: '-10px -12px', background: boardBg, boxShadow: '0 22px 40px rgba(0,0,0,.55), inset 0 0 0 3px #d8b35a' }} />
                {worldSpread(stage !== 'zoom')}
              </div>
            </div>
          )}
          {stage === 'zoom' && <div className="absolute inset-0 z-10 bg-white pointer-events-none" style={{ animation: 'deb-white-in 1.5s ease-in forwards' }} />}

          {/* the closed book: the real book folded shut. Its front board is a page hinged on the spine;
              opening it swings the board over to the left, where its inside is the left half of the
              Christmas town picture, while the book slides to the middle */}
          {(stage === 'closed' || stage === 'opening') && (
            <div className="absolute inset-0 flex items-center justify-center" style={{ paddingTop: 34 }}>
              <div
                className="relative"
                style={{
                  width: bookW, height: pageH, perspective: 2600,
                  transform: `translateX(${stage === 'closed' ? -pageW / 2 : 0}px)`,
                  transition: `transform ${OPEN_MS}ms cubic-bezier(.45,.05,.3,1)`,
                }}
              >
                {/* back board, page block and the right half of the picture */}
                <div className="absolute" style={{ left: pageW, top: -10, bottom: -10, width: pageW + 12, background: boardBg, backgroundSize: `${bookW + 24}px 100%`, backgroundPosition: 'right', borderRadius: '0 8px 8px 0', boxShadow: '0 22px 40px rgba(0,0,0,.55), inset 0 0 0 3px #d8b35a' }} />
                <div className="absolute" style={{ left: pageW, top: -3, bottom: -3, width: pageW + 4, background: 'repeating-linear-gradient(90deg,#e9dfc6 0 1px,#f6efdd 1px 3px)', borderRadius: '0 6px 6px 0' }} />
                <div className="absolute top-0 bottom-0" style={{ left: pageW, width: pageW }}>{worldHalf('right')}</div>

                {/* the front cover */}
                <div
                  onClick={startReading}
                  className="absolute top-0 cursor-pointer"
                  style={{
                    left: pageW, width: pageW, height: pageH, zIndex: 5,
                    transformOrigin: 'left center', transformStyle: 'preserve-3d',
                    transform: `rotateY(${stage === 'closed' ? 0 : -180}deg)`,
                    transition: `transform ${OPEN_MS}ms cubic-bezier(.45,.05,.3,1)`,
                  }}
                >
                  <div className="absolute overflow-hidden" style={{ inset: '-10px -12px -10px 0', borderRadius: '0 8px 8px 0', backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden',
                    background: 'radial-gradient(ellipse at 45% 35%, #b51f17, #8d120e 75%)',
                    boxShadow: 'inset 0 0 0 7px #8d120e, inset 0 0 0 9px #d8b35a, inset 0 0 0 15px #8d120e, inset 0 0 0 16px #d8b35a, 0 22px 40px rgba(0,0,0,.55)' }}>
                    <img src={COVER_FRONT} alt="The Story of Christmas" draggable={false} className="absolute top-0 h-full left-1/2 -translate-x-1/2" />
                    {/* the hinge */}
                    <div className="absolute top-0 bottom-0 left-0" style={{ width: 22, background: 'linear-gradient(90deg, rgba(0,0,0,.45), rgba(0,0,0,0))' }} />
                    <div className="absolute inset-0 pointer-events-none" style={{ background: 'linear-gradient(90deg, rgba(0,0,0,0) 40%, rgba(0,0,0,.35))', opacity: coverMoving ? 1 : 0, transition: `opacity ${OPEN_MS / 2}ms` }} />
                  </div>
                  <div className="absolute inset-0" style={{ transform: 'rotateY(180deg)', backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}>
                    <div className="absolute" style={{ inset: '-10px 0 -10px -12px', background: boardBg, backgroundSize: `${bookW + 24}px 100%`, backgroundPosition: 'left', borderRadius: '8px 0 0 8px', boxShadow: 'inset 0 0 0 3px #d8b35a' }} />
                    {worldHalf('left')}
                  </div>
                </div>

                {stage === 'closed' && (
                  <span className="absolute -bottom-12 whitespace-nowrap rounded-full bg-white/90 px-4 py-1 text-sm font-bold shadow animate-pulse" style={{ color: RED, left: pageW * 1.5, transform: 'translateX(-50%)' }}>
                    📖 タッチして ひらこう
                  </span>
                )}
              </div>
            </div>
          )}

          {/* the open book */}
          {stage === 'open' && (
            <div className="absolute inset-0 flex items-center justify-center" style={{ paddingTop: 34 }}>
              <button
                onClick={() => turnTo(spread - 1)}
                disabled={!!flip || spread === 0}
                className="w-12 h-12 mr-4 rounded-full bg-white/90 shadow-md flex items-center justify-center disabled:opacity-20 shrink-0"
                title="まえ"
              >
                <ChevronLeft size={30} strokeWidth={3} />
              </button>

              <div className="relative" style={{ width: bookW, height: pageH, perspective: 2600 }}>
                {/* cover boards behind the pages */}
                <div className="absolute rounded-lg" style={{ inset: '-10px -12px', background: 'linear-gradient(90deg,#7d1414,#a51d1d 48%,#6b1010 50%,#a51d1d 52%,#7d1414)', boxShadow: '0 22px 40px rgba(0,0,0,.55), inset 0 0 0 3px #d8b35a' }} />
                {/* page edges */}
                <div className="absolute" style={{ inset: '-3px -4px', background: 'repeating-linear-gradient(90deg,#e9dfc6 0 1px,#f6efdd 1px 3px)', borderRadius: 6 }} />

                <div className="absolute top-0 bottom-0 left-0" style={{ width: pageW }}>{under.l}</div>
                <div className="absolute top-0 bottom-0" style={{ left: pageW, width: pageW }}>{under.r}</div>
                {/* spine shadow */}
                <div className="absolute top-0 bottom-0 pointer-events-none" style={{ left: pageW - 18, width: 36, background: 'linear-gradient(90deg, rgba(0,0,0,0), rgba(60,30,10,.28) 50%, rgba(0,0,0,0))' }} />

                {flip && (
                  <div
                    key={`${spread}-${flip.to}`}
                    className="absolute top-0 bottom-0"
                    style={{
                      left: pageW, width: pageW,
                      transformOrigin: 'left center',
                      transformStyle: 'preserve-3d',
                      animation: `${flip.dir > 0 ? 'deb-flip-fwd' : 'deb-flip-back'} ${FLIP_MS}ms cubic-bezier(.45,.05,.35,1) forwards`,
                      zIndex: 10,
                    }}
                  >
                    <div className="absolute inset-0" style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}>
                      {leafFront}
                      <div className="absolute inset-0 pointer-events-none" style={{ background: 'linear-gradient(to left, rgba(0,0,0,.25), rgba(0,0,0,0) 60%)', animation: `deb-shade ${FLIP_MS}ms forwards` }} />
                    </div>
                    <div className="absolute inset-0" style={{ transform: 'rotateY(180deg)', backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}>
                      {leafBack}
                      <div className="absolute inset-0 pointer-events-none" style={{ background: 'linear-gradient(to right, rgba(0,0,0,.25), rgba(0,0,0,0) 60%)', animation: `deb-shade ${FLIP_MS}ms forwards` }} />
                    </div>
                  </div>
                )}
              </div>

              <button
                onClick={() => turnTo(spread + 1)}
                disabled={!!flip || spread === lastSpread}
                className="w-12 h-12 ml-4 rounded-full bg-white/90 shadow-md flex items-center justify-center disabled:opacity-20 shrink-0"
                title="つぎ"
              >
                <ChevronRight size={30} strokeWidth={3} />
              </button>
            </div>
          )}

          {stage === 'open' && <div className="absolute inset-0 z-10 bg-white pointer-events-none" style={{ animation: 'deb-white-out .9s ease-out forwards' }} />}

          {rankUp && (
            <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/50" onClick={() => setRankUp(null)}>
              <div className="bg-[#fbf4e3] rounded-3xl border-8 border-amber-400 shadow-2xl px-10 py-6 text-center animate-[deb-pop_.4s_ease-out]" style={{ color: INK }}>
                <div className="text-lg font-bold text-amber-600">ランクアップ！</div>
                <div style={{ fontSize: 80, lineHeight: 1.1 }}>{rankUp.icon}</div>
                <div className="text-3xl font-bold mt-1" style={{ color: RED }}>{rankUp.name}</div>
                <div className="text-sm opacity-60">{rankUp.en}</div>
                <div className="mt-2">に なったよ！</div>
                <button className="mt-3 px-6 py-1.5 rounded-full text-white font-bold" style={{ background: RED }}>やったー！</button>
              </div>
            </div>
          )}
        </div>,
        document.body
      )}
    </>
  );
};

export default LearnCard;
