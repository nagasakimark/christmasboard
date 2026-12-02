import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';

/*
  Text helpers for the board.

  [日本語|English]   → the Japanese is shown; tap/click (or hover) it to see the English
  word[訳]           → (older style) the word is shown; tap it to see the translation
  漢字《かんじ》      → furigana above the kanji

  Furigana also works inside [ ... | ... ].
*/

const TOKEN = /\[([^[\]|]+)\|([^[\]]+)\]|([^\s[\]]+)\[([^\]|]*)\]|([一-鿿々〆ヶ]+)《([^》]+)》/g;
const RUBY = /([一-鿿々〆ヶ]+)《([^》]+)》/g;

// Render furigana in a plain string
export const withRuby = (text, keyBase = 'r') => {
  if (!text || typeof text !== 'string' || !text.includes('《')) return text;
  const out = [];
  let last = 0;
  let m;
  RUBY.lastIndex = 0;
  while ((m = RUBY.exec(text)) !== null) {
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push(
      <ruby key={`${keyBase}${m.index}`}>
        {m[1]}
        <rt style={{ fontSize: '0.5em' }}>{m[2]}</rt>
      </ruby>
    );
    last = RUBY.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
};

// Plain text without any markup (for titles, alt text, etc.)
export const stripMarkup = (text) =>
  (text || '')
    .replace(/\[([^[\]|]+)\|([^[\]]+)\]/g, '$1')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/《[^》]*》/g, '');

const TextWithTranslation = ({ text }) => {
  if (!text) return null;
  if (typeof text !== 'string') return text;

  const parts = [];
  let lastIndex = 0;
  let match;
  TOKEN.lastIndex = 0;

  while ((match = TOKEN.exec(text)) !== null) {
    if (match.index > lastIndex) parts.push(text.substring(lastIndex, match.index));

    if (match[1] !== undefined) {
      // [日本語|English]
      parts.push(<InteractiveWord key={match.index} word={withRuby(match[1], `w${match.index}`)} translation={match[2]} variant="jp" />);
    } else if (match[3] !== undefined) {
      // word[訳]
      parts.push(<InteractiveWord key={match.index} word={match[3]} translation={match[4]} />);
    } else {
      // 漢字《かんじ》
      parts.push(
        <ruby key={match.index}>
          {match[5]}
          <rt style={{ fontSize: '0.5em' }}>{match[6]}</rt>
        </ruby>
      );
    }
    lastIndex = TOKEN.lastIndex;
  }

  if (lastIndex < text.length) parts.push(text.substring(lastIndex));

  return <>{parts}</>;
};

// Only one bubble open at a time
let closeOpenBubble = null;

const InteractiveWord = ({ word, translation, variant }) => {
  const [showTooltip, setShowTooltip] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0 });
  const triggerRef = useRef(null);

  const updatePosition = () => {
    if (triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      setCoords({ top: rect.top, left: rect.left + rect.width / 2 });
    }
  };

  const open = (pin) => {
    if (closeOpenBubble && closeOpenBubble.owner !== triggerRef) closeOpenBubble.close();
    updatePosition();
    setShowTooltip(true);
    if (pin) setPinned(true);
    closeOpenBubble = { owner: triggerRef, close: () => { setShowTooltip(false); setPinned(false); } };
  };

  useEffect(() => {
    if (!showTooltip) return undefined;
    window.addEventListener('scroll', updatePosition, true);
    window.addEventListener('resize', updatePosition);
    const outside = (e) => {
      if (triggerRef.current && !triggerRef.current.contains(e.target)) {
        setShowTooltip(false);
        setPinned(false);
      }
    };
    document.addEventListener('pointerdown', outside);
    return () => {
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('resize', updatePosition);
      document.removeEventListener('pointerdown', outside);
    };
  }, [showTooltip]);

  const style =
    variant === 'jp'
      ? 'border-b-2 border-dotted border-sky-500 hover:bg-sky-100 rounded-sm transition-colors'
      : 'border-b-2 border-dashed border-blue-600 text-blue-900 bg-blue-50/50 hover:bg-blue-100 transition-colors rounded px-1 font-semibold';

  return (
    <>
      <span
        ref={triggerRef}
        className="relative inline cursor-pointer"
        onMouseEnter={() => open(false)}
        onMouseLeave={() => { if (!pinned) setShowTooltip(false); }}
        onClick={(e) => {
          e.stopPropagation();
          if (showTooltip && pinned) { setShowTooltip(false); setPinned(false); } else open(true);
        }}
      >
        <span className={style}>{word}</span>
      </span>

      {showTooltip && createPortal(
        <div
          className="fixed z-[99999] pointer-events-none"
          style={{ top: coords.top - 8, left: coords.left, transform: 'translate(-50%, -100%)' }}
        >
          <div className="px-4 py-2 bg-white text-gray-900 text-base font-semibold rounded-xl shadow-xl border-2 border-sky-200 relative text-center" style={{ fontFamily: '"Open Sans", sans-serif', width: 'max-content', maxWidth: 340, whiteSpace: 'normal' }}>
            {translation}
            <div className="absolute top-full left-1/2 transform -translate-x-1/2 -mt-[1px] border-4 border-transparent border-t-white"></div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
};

export default TextWithTranslation;
