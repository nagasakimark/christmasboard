import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Play } from 'lucide-react';
import { awardSticker } from '../../utils/stickers';

// Opens the Winterbells game (public/winterbells/) full screen on top of the board.
const WinterbellsCard = ({ item }) => {
  const [open, setOpen] = useState(false);
  const openedAt = useRef(0);
  const frame = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    openedAt.current = Date.now();
    const t = setTimeout(() => frame.current?.focus(), 300);
    const esc = (e) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', esc);
    return () => { clearTimeout(t); window.removeEventListener('keydown', esc); };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const close = () => {
    // Played for at least half a minute → sticker
    if (Date.now() - openedAt.current > 30000) awardSticker(item);
    setOpen(false);
  };

  return (
    <>
      <div
        className="rounded-2xl shadow-xl overflow-hidden text-center"
        style={{ width: item.width || 250, background: 'linear-gradient(#0b1d3a, #1f4c80 70%, #6d9bc9)' }}
      >
        <div className="relative h-32">
          {[...Array(10)].map((_, i) => (
            <span key={i} className="absolute text-white/70" style={{ left: `${5 + i * 9.5}%`, top: `${(i * 37) % 80}%`, fontSize: 8 + (i % 3) * 5 }}>❄</span>
          ))}
          <span className="absolute text-3xl" style={{ left: '22%', top: '58%' }}>🔔</span>
          <span className="absolute text-2xl" style={{ left: '50%', top: '34%' }}>🔔</span>
          <span className="absolute text-xl" style={{ left: '68%', top: '10%' }}>🔔</span>
          <span className="absolute text-4xl" style={{ left: '8%', top: '74%' }}>🐇</span>
        </div>
        <div className="bg-white px-3 py-3">
          <h3 className="font-handwriting text-2xl text-blue-900 leading-none">Winterbells</h3>
          <p className="text-xs text-gray-600 mt-1">ベルにジャンプして、空の上まで のぼろう！</p>
          <button
            onClick={(e) => { e.stopPropagation(); setOpen(true); }}
            className="mt-2 inline-flex items-center gap-1 bg-blue-700 hover:bg-blue-800 text-white font-handwriting text-xl px-5 py-1.5 rounded-full shadow"
          >
            <Play size={18} /> あそぶ
          </button>
        </div>
      </div>

      {open && createPortal(
        <div className="fixed inset-0 z-[70] bg-black flex items-center justify-center">
          <iframe
            ref={frame}
            title="Winterbells"
            src="winterbells/index.html"
            className="w-full h-full border-0"
            allow="autoplay; fullscreen"
          />
          <button
            onClick={close}
            className="absolute top-3 right-3 bg-white/90 hover:bg-white rounded-full p-2 shadow-lg"
            title="とじる"
          >
            <X size={26} />
          </button>
        </div>,
        document.body
      )}
    </>
  );
};

export default WinterbellsCard;
