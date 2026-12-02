import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { awardSticker } from '../../utils/stickers';
import { DEFAULT_DOORS, openedDoors } from '../../utils/ornaments';
import { BOARD_MONTH } from '../../utils/board';

/*
  "わたしのツリー" – opens the Christmas tree game (public/games/christmastree) full screen.
  Decorations unlock one a day from the advent calendar on the same board.
  The game saves the student's tree on their Chromebook and leaves a little picture for this card.
*/
const DecorateTreeCard = ({ item, isEditing, boardItems = [] }) => {
  const { content = {} } = item;
  const [open, setOpen] = useState(false);
  const [, refresh] = useState(0);

  const advent = boardItems.find((i) => i.type === 'advent');
  const doors = advent?.content?.doors?.length ? advent.content.doors : DEFAULT_DOORS;
  const unlocked = advent ? openedDoors(advent.id).length : 0;
  const key = `deb-xtree-${item.id}`;
  let pic = null;
  try { pic = localStorage.getItem(`${key}-pic`); } catch { /* ignore */ }

  const close = () => {
    setOpen(false);
    let count = 0;
    try { count = parseInt(localStorage.getItem(`${key}-count`) || '0', 10); } catch { /* ignore */ }
    if (count >= 5) awardSticker(item);
    refresh((n) => n + 1);
  };

  useEffect(() => {
    if (!open) return undefined;
    const onMsg = (e) => { if (e.data?.type === 'xtree-close') close(); };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // A door opened on the board → update the "decorations" count
  useEffect(() => {
    const on = () => refresh((n) => n + 1);
    window.addEventListener('advent-opened', on);
    return () => window.removeEventListener('advent-opened', on);
  }, []);

  const params = new URLSearchParams({ tree: item.id, month: BOARD_MONTH });
  if (advent) params.set('advent', advent.id);
  if (isEditing) params.set('all', '1');

  return (
    <>
      <div className="rounded-2xl shadow-xl overflow-hidden bg-white text-center" style={{ width: item.width || 260 }}>
        <div className="relative w-full h-44 overflow-hidden bg-[#7a3b22]">
          <img
            src={pic || 'games/christmastree/assets/bg.webp'}
            alt=""
            className="w-full h-full object-cover"
            style={pic ? undefined : { objectPosition: '45% 60%' }}
          />
        </div>
        <div className="p-3">
          <h3 className="font-handwriting text-2xl text-green-800 leading-none">{content.title || 'わたしのツリー'}</h3>
          <p className="text-[11px] text-gray-500 mt-1">
            My Christmas Tree · かざり {isEditing ? doors.length : unlocked}/{doors.length}
          </p>
          <button
            onClick={(e) => { e.stopPropagation(); setOpen(true); }}
            className="mt-2 bg-green-600 hover:bg-green-700 text-white font-handwriting text-xl px-5 py-1.5 rounded-full shadow"
          >
            かざろう！
          </button>
        </div>
      </div>

      {open && createPortal(
        <div className="fixed inset-0 z-[70] bg-black">
          <iframe
            title="クリスマスツリーを かざろう"
            src={`games/christmastree/index.html?${params}`}
            className="w-full h-full border-0"
            allow="autoplay; fullscreen"
          />
          <button
            onClick={close}
            className="absolute top-2 left-2 bg-white/90 hover:bg-white rounded-full p-1.5 shadow"
            title="とじる"
          >
            <X size={20} />
          </button>
        </div>,
        document.body
      )}
    </>
  );
};

export default DecorateTreeCard;
