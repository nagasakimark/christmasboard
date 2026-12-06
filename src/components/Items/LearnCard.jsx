import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, LayoutGrid } from 'lucide-react';
import XmasScene, { XmasPanel } from './XmasScene';
import TextWithTranslation, { stripMarkup } from '../TextWithTranslation';
import { awardSticker } from '../../utils/stickers';

/*
  "クリスマス はかせ": short topics about Christmas in simple Japanese (data in
  public/data/learn/christmas.json, made by scripts/learn-christmas.py). Each topic has a photo,
  a few short paragraphs and one question. A right answer earns the topic's star; stars raise
  the student's rank (みならい エルフ → … → でんせつの クリスマス マスター). Saved in this browser.
*/
const DATA_URL = 'data/learn/christmas.json';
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

const Photo = ({ topic, className = '', big = false }) => {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [topic.img]);
  if (failed || !topic.img) {
    return (
      <div className={`flex items-center justify-center bg-gradient-to-br from-red-100 via-amber-50 to-green-100 ${className}`}>
        <span style={{ fontSize: big ? 96 : 34 }}>{topic.emoji}</span>
      </div>
    );
  }
  return <img src={topic.img} alt="" className={`object-cover ${className}`} onError={() => setFailed(true)} draggable={false} />;
};

const Star = ({ on, size = 22 }) => (
  <span style={{ fontSize: size, filter: on ? 'none' : 'grayscale(1) opacity(.35)' }}>⭐</span>
);

const LearnCard = ({ item, isEditing }) => {
  const data = useLearnData(item.content?.src);
  const key = `deb-learn-${item.id}`;
  const [done, setDone] = useState(() => {
    try { return JSON.parse(localStorage.getItem(key)) || []; } catch { return []; }
  });
  const [open, setOpen] = useState(false);
  const [idx, setIdx] = useState(null); // topic being read, or null for the grid
  const [picked, setPicked] = useState([]); // wrong choices tried on this topic
  const [rankUp, setRankUp] = useState(null);

  const topics = data?.topics || [];
  const ranks = data?.ranks || [{ at: 0, name: 'みならい エルフ', icon: '🧝' }];
  const count = done.filter((id) => topics.some((t) => t.id === id)).length;
  const rank = rankFor(ranks, count);
  const next = nextRank(ranks, count);

  const save = (list) => {
    setDone(list);
    try { localStorage.setItem(key, JSON.stringify(list)); } catch { /* ignore */ }
  };

  const topic = idx !== null ? topics[idx] : null;
  const choices = useMemo(
    () => (topic ? shuffle(topic.choices, topic.id.length * 31 + idx * 7 + 3) : []),
    [topic, idx]
  );
  const solved = topic && done.includes(topic.id);

  const goTo = (i) => { setIdx(i); setPicked([]); };

  const answer = (orig) => {
    if (!topic || solved) return;
    if (orig !== 0) { setPicked((p) => [...p, orig]); return; }
    const list = [...done, topic.id];
    save(list);
    const n = list.filter((id) => topics.some((t) => t.id === id)).length;
    const r = rankFor(ranks, n);
    if (r.name !== rank.name) setRankUp(r);
    if (n >= 5) awardSticker(item);
  };

  const onKeyDown = (e) => {
    if (idx === null) return;
    if (e.key === 'ArrowRight' && idx < topics.length - 1) goTo(idx + 1);
    if (e.key === 'ArrowLeft' && idx > 0) goTo(idx - 1);
  };

  // ---------------------------------------------------------------- board card
  const preview = (
    <div
      className="rounded-2xl shadow-xl overflow-hidden bg-white"
      style={{ width: item.width || 280, border: '6px solid #d72e3b' }}
    >
      <div className="grid grid-cols-3 gap-[2px] bg-[#d72e3b]">
        {topics.slice(0, 6).map((t) => (
          <Photo key={t.id} topic={t} className="w-full h-16" />
        ))}
        {!topics.length && <div className="col-span-3 h-32 bg-red-50" />}
      </div>
      <div className="px-3 pt-2 pb-3 text-center">
        <h3 className="xmas-title leading-tight whitespace-nowrap" style={{ WebkitTextStroke: '5px #fff', fontSize: 26 }}>
          {item.content?.title ? stripMarkup(item.content.title) : 'クリスマス はかせ'}
        </h3>
        <p className="text-xs text-gray-600 mt-1 leading-snug">
          <TextWithTranslation text={item.content?.text || 'クリスマスの ひみつを 読《よ》んで、クイズに こたえよう！'} />
        </p>
        <div className="mt-2 flex items-center justify-center gap-2 text-sm font-bold text-[#8f2330]">
          <span style={{ fontSize: 22 }}>{rank.icon}</span>
          <span>{rank.name}</span>
        </div>
        <div className="mt-1 h-2.5 rounded-full bg-gray-100 overflow-hidden">
          <div className="h-full bg-amber-400 transition-all" style={{ width: `${topics.length ? (count / topics.length) * 100 : 0}%` }} />
        </div>
        <div className="text-[11px] text-gray-500 mt-0.5">⭐ {count} / {topics.length || '…'}</div>
        <button
          onClick={() => { if (!isEditing) { setOpen(true); setIdx(null); } }}
          className="mt-2 px-6 py-1.5 rounded-full bg-[#d72e3b] text-white font-bold shadow hover:scale-105 transition-transform"
        >
          まなぼう！
        </button>
      </div>
    </div>
  );

  if (!open) return preview;

  // ---------------------------------------------------------------- full screen
  return (
    <>
      {preview}
      <XmasScene title={data?.title || 'クリスマス はかせ'} onClose={() => { setOpen(false); setRankUp(null); }} onKeyDown={onKeyDown}>
        {topic ? (
          // ---------- one topic
          <div className="relative flex items-stretch gap-3 w-full max-w-[1100px] h-full">
            <button
              onClick={() => idx > 0 && goTo(idx - 1)}
              disabled={idx === 0}
              className="self-center w-11 h-11 shrink-0 rounded-full bg-white shadow-md flex items-center justify-center disabled:opacity-30"
              title="まえ"
            >
              <ChevronLeft size={28} strokeWidth={3} />
            </button>
            <XmasPanel className="flex-1 flex overflow-hidden min-h-0">
              <div className="w-[38%] shrink-0 flex flex-col bg-[#fff8ec]">
                <Photo topic={topic} big className="w-full flex-1 min-h-0" />
                <div className="px-3 py-2 text-center">
                  <div className="text-xs text-gray-500">{topic.en}</div>
                  <div className="text-xs text-gray-400">{idx + 1} / {topics.length}</div>
                </div>
              </div>
              <div className="flex-1 flex flex-col min-w-0">
                <div className="flex-1 overflow-y-auto px-5 pt-3 pb-2">
                  <h2 className="text-2xl font-bold text-[#8f2330] mb-2 flex items-center gap-2" style={{ lineHeight: 1.6 }}>
                    <span>{topic.emoji}</span>
                    <TextWithTranslation text={topic.title} />
                    {solved && <span className="ml-auto text-base">⭐</span>}
                  </h2>
                  {topic.text.map((p, i) => (
                    <p key={i} className="text-[17px] text-gray-800 mb-2" style={{ lineHeight: 1.95 }}>
                      <TextWithTranslation text={p} />
                    </p>
                  ))}
                </div>
                <div className="border-t-4 border-dashed border-red-200 bg-[#fff8ec] px-5 py-3">
                  <div className="font-bold text-[#8f2330] mb-2" style={{ lineHeight: 1.8 }}>
                    ❓ <TextWithTranslation text={topic.q} />
                  </div>
                  <div className="flex gap-2 flex-wrap">
                    {choices.map(([c, orig]) => {
                      const wrong = picked.includes(orig);
                      const right = solved && orig === 0;
                      return (
                        <button
                          key={orig}
                          onClick={() => answer(orig)}
                          disabled={wrong || solved}
                          className={`px-4 py-1.5 rounded-xl border-2 font-bold transition-transform ${
                            right ? 'bg-green-500 border-green-600 text-white scale-105'
                              : wrong ? 'bg-gray-100 border-gray-200 text-gray-400 line-through animate-[shake_.3s]'
                                : 'bg-white border-[#d72e3b] text-[#8f2330] hover:scale-105'
                          }`}
                          style={{ lineHeight: 1.9 }}
                        >
                          <TextWithTranslation text={c} />
                        </button>
                      );
                    })}
                    {solved ? (
                      <span className="self-center ml-auto font-bold text-green-700">⭐ せいかい！</span>
                    ) : picked.length ? (
                      <span className="self-center ml-auto text-sm text-gray-600">もう いちど よんで みよう！</span>
                    ) : null}
                  </div>
                </div>
              </div>
            </XmasPanel>
            <div className="self-center flex flex-col gap-2 shrink-0">
              <button
                onClick={() => idx < topics.length - 1 && goTo(idx + 1)}
                disabled={idx === topics.length - 1}
                className="w-11 h-11 rounded-full bg-white shadow-md flex items-center justify-center disabled:opacity-30"
                title="つぎ"
              >
                <ChevronRight size={28} strokeWidth={3} />
              </button>
              <button onClick={() => setIdx(null)} className="w-11 h-11 rounded-full bg-white shadow-md flex items-center justify-center" title="いちらん">
                <LayoutGrid size={22} strokeWidth={2.5} />
              </button>
            </div>
          </div>
        ) : (
          // ---------- all topics
          <XmasPanel className="w-full max-w-[1100px] h-full flex flex-col overflow-hidden">
            <div className="flex items-center gap-3 px-4 py-2 border-b-4 border-dashed border-red-200 bg-[#fff8ec]">
              <span style={{ fontSize: 34 }}>{rank.icon}</span>
              <div>
                <div className="text-xs text-gray-500">いまの ランク</div>
                <div className="text-xl font-bold text-[#8f2330] leading-tight">{rank.name}</div>
              </div>
              <div className="flex-1 mx-3">
                <div className="h-3 rounded-full bg-gray-200 overflow-hidden">
                  <div className="h-full bg-amber-400 transition-all" style={{ width: `${topics.length ? (count / topics.length) * 100 : 0}%` }} />
                </div>
                <div className="text-xs text-gray-600 mt-0.5">
                  ⭐ {count} / {topics.length}
                  {next ? `　あと ${next.at - count}こで 「${next.name}」！` : '　ぜんぶ クリア！ すごい！'}
                </div>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-3 grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gridAutoRows: 'max-content', alignContent: 'start' }}>
              {topics.map((t, i) => {
                const ok = done.includes(t.id);
                return (
                  <button
                    key={t.id}
                    onClick={() => goTo(i)}
                    className={`relative rounded-xl overflow-hidden bg-white shadow text-left hover:scale-[1.04] transition-transform border-4 ${ok ? 'border-amber-400' : 'border-white'}`}
                  >
                    <Photo topic={t} className="w-full h-20" />
                    <div className="px-2 py-1 text-[13px] font-bold text-gray-800 leading-snug min-h-[2.6em]" style={{ lineHeight: 1.7 }}>
                      {t.emoji} <TextWithTranslation text={t.title} />
                    </div>
                    <span className="absolute top-1 right-1"><Star on={ok} size={20} /></span>
                  </button>
                );
              })}
            </div>
          </XmasPanel>
        )}
        {rankUp && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/40" onClick={() => setRankUp(null)}>
            <div className="bg-white rounded-3xl border-8 border-amber-400 shadow-2xl px-10 py-6 text-center animate-[deb-pop_.4s_ease-out]">
              <div className="text-lg font-bold text-amber-600">ランクアップ！</div>
              <div style={{ fontSize: 80, lineHeight: 1.1 }}>{rankUp.icon}</div>
              <div className="text-3xl font-bold text-[#8f2330] mt-1">{rankUp.name}</div>
              <div className="text-sm text-gray-500">{rankUp.en}</div>
              <div className="mt-2 text-gray-700">に なったよ！</div>
              <button className="mt-3 px-6 py-1.5 rounded-full bg-[#d72e3b] text-white font-bold">やったー！</button>
            </div>
          </div>
        )}
      </XmasScene>
    </>
  );
};

export default LearnCard;
