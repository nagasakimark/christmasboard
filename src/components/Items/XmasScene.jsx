import React from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { SnowCanvas } from '../SeasonEffects';
import { stripMarkup } from '../TextWithTranslation';

const ART = 'games/xmas-art/';

/**
 * Full-screen snowy scene used by the word search and crossword:
 * blue sky, snowy hills, Santa, reindeer, presents and a snowman, with a big title.
 */
const XmasScene = ({ title, onClose, children, onKeyDown }) =>
  createPortal(
    <div
      className="fixed inset-0 z-[9999] overflow-hidden select-none outline-none"
      style={{ background: '#53B5FC' }}
      onKeyDown={onKeyDown}
      tabIndex={0}
      ref={(el) => el && !el.contains(document.activeElement) && el.focus()}
    >
      {/* hills & trees */}
      <img src={`${ART}bg.svg`} alt="" className="absolute bottom-0 left-0 w-full pointer-events-none" style={{ height: '62%', objectFit: 'cover', objectPosition: 'top' }} />
      <SnowCanvas amount="light" className="absolute inset-0 pointer-events-none" />
      {/* characters */}
      <img src={`${ART}santa.svg`} alt="" className="absolute pointer-events-none" style={{ left: '1.5%', bottom: '2%', height: '28%' }} />
      <img src={`${ART}reindeer.svg`} alt="" className="absolute pointer-events-none" style={{ left: '12%', bottom: '2%', height: '22%' }} />
      <img src={`${ART}presents.svg`} alt="" className="absolute pointer-events-none" style={{ left: '19%', bottom: '2.5%', height: '13%' }} />
      <img src={`${ART}snowman.svg`} alt="" className="absolute pointer-events-none" style={{ right: '2%', bottom: '4%', height: '29%' }} />

      {/* title */}
      <h1 className="xmas-title absolute top-1 left-0 right-0 text-center pointer-events-none" style={{ fontSize: 'clamp(28px, 6vh, 56px)', lineHeight: 1.15 }}>
        {stripMarkup(title)}
      </h1>
      <button
        onClick={onClose}
        className="absolute top-2 right-3 z-20 w-11 h-11 rounded-full bg-white shadow-md flex items-center justify-center hover:scale-105 transition-transform"
        title="とじる"
      >
        <X size={26} strokeWidth={3} />
      </button>

      {/* puzzle */}
      <div className="absolute left-0 right-0 bottom-0 flex items-center justify-center gap-4 px-4" style={{ top: 'clamp(44px, 9vh, 78px)', paddingBottom: '2vh' }}>
        {children}
      </div>
    </div>,
    document.body
  );

// White panel with the red border used for word lists and clues
export const XmasPanel = ({ children, className = '', style }) => (
  <div className={`bg-white rounded-[18px] border-[6px] shadow-lg ${className}`} style={{ borderColor: '#d72e3b', ...style }}>
    {children}
  </div>
);

export const XMAS_COLORS = [
  ['rgba(69,164,91,.62)', '#31844c'],
  ['rgba(225,75,78,.61)', '#bd3f47'],
  ['rgba(237,174,38,.64)', '#b68216'],
  ['rgba(65,154,222,.62)', '#2c73ac'],
  ['rgba(171,76,128,.62)', '#8f365f'],
];

export default XmasScene;
