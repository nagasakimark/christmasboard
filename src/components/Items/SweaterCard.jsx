import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import TextWithTranslation from '../TextWithTranslation';
import { awardSticker } from '../../utils/stickers';

export const DEFAULT_SWEATER_TEXT = `[アグリー・クリスマス・セーター|ugly Christmas sweater]は、「[ダサい|ugly] クリスマスの セーター」という いみです。

[イギリス|the UK]や [アメリカ|the USA]、[カナダ|Canada]では、クリスマスの ころに わざと [ハデ|flashy]で おもしろい セーターを きるのが 大人気《だいにんき》！ トナカイや ゆきだるま、サンタさんの セーターや、ライトが ピカピカ 光る セーターも あります。

イギリスでは セーターを [ジャンパー|jumper]と よびます。12月には「[クリスマス・ジャンパー・デー|Christmas Jumper Day]」があって、学校《がっこう》や 会社《かいしゃ》で みんなが セーターを きて、こまっている 子どもたちの ために [ぼきん|donations]を あつめます。

アメリカでは「[いちばん ダサい セーター コンテスト|ugly sweater contest]」も あるよ！`;

/*
  Ugly Christmas sweater: some culture in Japanese, then a challenge to design one in the
  Christmas Jumper Designer game (public/games/sweater). The student's last design is shown on the card.
*/
const SweaterCard = ({ item, isEditing }) => {
  const { content = {} } = item;
  const [open, setOpen] = useState(false);
  const [, refresh] = useState(0);
  const key = `deb-sweater-${item.id}`;
  let pic = null;
  try { pic = localStorage.getItem(key); } catch { /* ignore */ }

  const close = () => {
    setOpen(false);
    try { if (localStorage.getItem(key)) awardSticker(item); } catch { /* ignore */ }
    refresh((n) => n + 1);
  };

  useEffect(() => {
    if (!open) return undefined;
    const onMsg = (e) => { if (e.data?.type === 'sweater-close') close(); };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <div
        className="rounded-2xl shadow-xl overflow-hidden flex"
        style={{ width: item.width || 620, background: '#f4efe2', border: '6px solid #c0392b' }}
      >
        <div className="flex-1 p-4 text-[13px] leading-relaxed text-gray-800" style={{ whiteSpace: 'pre-line' }}>
          <h3 className="font-handwriting text-2xl text-red-700 leading-none mb-2 whitespace-nowrap">
            <TextWithTranslation text={content.title || '[アグリー・クリスマス・セーター|Ugly Christmas Sweaters]'} />
          </h3>
          <TextWithTranslation text={content.text || DEFAULT_SWEATER_TEXT} />
        </div>
        <div className="w-52 shrink-0 bg-white/70 p-3 flex flex-col items-center justify-center text-center border-l-4 border-dashed border-red-300">
          <div className="text-xs font-bold text-red-700 mb-1">🎨 チャレンジ！</div>
          <div className="text-xs text-gray-700 mb-2">
            じぶんだけの アグリー・セーターを デザインしよう！ できたら「ほぞん する」で ほぞんして、先生に 見せてね。
          </div>
          <div className="w-36 h-36 rounded-xl overflow-hidden bg-[#dfe6cf] flex items-center justify-center mb-2 shadow-inner">
            {pic ? (
              <img src={pic} alt="" className="w-full h-full object-cover" />
            ) : (
              <span className="text-6xl">🧶</span>
            )}
          </div>
          <div className="font-handwriting text-lg text-gray-800 leading-tight mb-2">Design your ugly sweater!</div>
          <button
            onClick={(e) => { e.stopPropagation(); setOpen(true); }}
            className="bg-red-600 hover:bg-red-700 text-white font-handwriting text-xl px-5 py-1.5 rounded-full shadow"
          >
            デザインする！
          </button>
        </div>
      </div>

      {open && createPortal(
        <div className="fixed inset-0 z-[70] bg-black">
          <iframe
            title="アグリー・セーターを デザインしよう"
            src={`games/sweater/index.html?save=${encodeURIComponent(isEditing ? '' : key)}`}
            className="w-full h-full border-0"
            allow="autoplay; fullscreen"
          />
          <button onClick={close} className="absolute top-2 left-2 bg-white/90 hover:bg-white rounded-full p-1.5 shadow" title="とじる">
            <X size={20} />
          </button>
        </div>,
        document.body
      )}
    </>
  );
};

export default SweaterCard;
