import { awardSticker } from '../../utils/stickers';
import TextWithTranslation, { stripMarkup } from '../TextWithTranslation';
import React, { useState, useEffect, useRef } from 'react';
import { Search, RefreshCw } from 'lucide-react';
import XmasScene, { XmasPanel, XMAS_COLORS } from './XmasScene';

const WordsearchCard = ({ item, isEditing }) => {
  const { title, words = [], grid = [], size = 10 } = item.content;
  const [isOpen, setIsOpen] = useState(false);
  const [foundWords, setFoundWords] = useState([]);
  const [selectedCells, setSelectedCells] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const [startCell, setStartCell] = useState(null);
  const [hoverCell, setHoverCell] = useState(null);
  const [foundCells, setFoundCells] = useState({}); // "r-c" → colour index

  // Reset game when opening
  useEffect(() => {
    if (isOpen) {
      setFoundWords([]);
      setSelectedCells([]);
      setFoundCells({});
    }
  }, [isOpen]);

  const handleMouseDown = (row, col) => {
    setIsDragging(true);
    setStartCell({ row, col });
    setHoverCell({ row, col });
    setSelectedCells([{ row, col }]);
  };

  const handleMouseEnter = (row, col) => {
    if (isDragging && startCell) {
      setHoverCell({ row, col });
      // Calculate line between start and current
      const cells = getCellsInLine(startCell, { row, col });
      setSelectedCells(cells);
    }
  };

  const handleMouseUp = () => {
    if (isDragging) {
      setIsDragging(false);
      checkSelection();
    }
  };

  // Touch Support
  const handleTouchStart = (e, row, col) => {
    // Prevent default to stop scrolling while playing
    // e.preventDefault(); // Note: might block scrolling if not careful, but needed for game
    handleMouseDown(row, col);
  };

  const handleTouchMove = (e) => {
    e.preventDefault(); // Prevent scrolling
    if (!isDragging) return;

    const touch = e.touches[0];
    const element = document.elementFromPoint(touch.clientX, touch.clientY);
    
    if (element) {
      const row = element.getAttribute('data-row');
      const col = element.getAttribute('data-col');
      
      if (row !== null && col !== null) {
        handleMouseEnter(parseInt(row), parseInt(col));
      }
    }
  };

  const handleTouchEnd = () => {
    handleMouseUp();
  };

  const getCellsInLine = (start, end) => {
    const cells = [];
    const dx = end.col - start.col;
    const dy = end.row - start.row;
    const steps = Math.max(Math.abs(dx), Math.abs(dy));
    
    if (steps === 0) return [{ row: start.row, col: start.col }];

    // Only allow horizontal, vertical, or diagonal lines
    if (dx !== 0 && dy !== 0 && Math.abs(dx) !== Math.abs(dy)) {
        return [{ row: start.row, col: start.col }]; // Invalid line, just return start
    }

    const xInc = dx / steps;
    const yInc = dy / steps;

    for (let i = 0; i <= steps; i++) {
      cells.push({
        row: Math.round(start.row + i * yInc),
        col: Math.round(start.col + i * xInc)
      });
    }
    return cells;
  };

  const checkSelection = () => {
    const selectedWord = selectedCells.map(cell => grid[cell.row][cell.col]).join('');
    const reversedWord = selectedWord.split('').reverse().join('');
    
    const found = words.find(word => 
      (word === selectedWord || word === reversedWord) && !foundWords.includes(word)
    );

    if (found) {
      const colour = foundWords.length % XMAS_COLORS.length;
      setFoundCells((fc) => {
        const next = { ...fc };
        selectedCells.forEach((cell) => { next[`${cell.row}-${cell.col}`] = colour; });
        return next;
      });
      setFoundWords([...foundWords, found]);
      if (foundWords.length + 1 === words.length) awardSticker(item);
    }
    setSelectedCells([]);
    setStartCell(null);
    setHoverCell(null);
  };

  const isCellSelected = (row, col) => {
    return selectedCells.some(cell => cell.row === row && cell.col === col);
  };

  const isCellFound = (row, col) => {
    // This is tricky without storing found cell coordinates. 
    // For simplicity in this version, we won't highlight found letters on the grid permanently,
    // just cross off the word list. 
    // To do it properly, we'd need to store the coordinates of found words.
    return false; 
  };

  // Preview Card
  if (!isOpen) {
    return (
      <div
        className="rounded-2xl shadow-lg overflow-hidden flex flex-col cursor-pointer hover:shadow-xl transition-shadow border-[5px]"
        style={{ width: item.width || '260px', height: item.height || '300px', borderColor: '#d72e3b', background: '#53B5FC' }}
        onClick={() => !isEditing && setIsOpen(true)}
      >
        <div className="relative px-3 pt-2 pb-1 text-center">
          <h3 className="xmas-title text-2xl leading-tight" style={{ WebkitTextStroke: '5px #fff' }}>{stripMarkup(title || 'ことばさがし')}</h3>
        </div>
        <div className="relative flex-1 flex flex-col items-center justify-center overflow-hidden">
          <img src="games/xmas-art/bg.svg" alt="" className="absolute bottom-0 left-0 w-full pointer-events-none" style={{ height: '70%', objectFit: 'cover', objectPosition: 'top' }} />
          <img src="games/xmas-art/snowman.svg" alt="" className="absolute right-1 bottom-1 h-20 pointer-events-none" />
          <div className="relative grid gap-0 bg-[#fffef7] border-4 rounded-lg overflow-hidden xmas-letters" style={{ gridTemplateColumns: 'repeat(5, 1fr)', borderColor: '#d72e3b' }}>
            {'christmastarbellsnowelves'.split('').map((ch, i) => (
              <div key={i} className="w-7 h-7 flex items-center justify-center text-base border border-[#ded5bb]" style={{ color: '#47352b' }}>{ch}</div>
            ))}
          </div>
          <p className="relative mt-3 bg-white/90 rounded-full px-3 py-0.5 text-sm font-bold" style={{ color: '#263f51' }}>{words.length}この ことばを さがそう</p>
          <p className="relative text-xs text-white font-bold mt-1 drop-shadow">クリックして はじめよう！</p>
        </div>
      </div>
    );
  }

  // Full Screen Modal
  const rows = grid.length || 1;
  const cols = grid[0]?.length || 1;
  const cellSize = `min(48px, calc((100vh - 150px) / ${rows}), calc((100vw - 420px) / ${cols}))`;
  const done = words.length > 0 && foundWords.length === words.length;

  return (
    <XmasScene title={title || 'Christmas Wordsearch'} onClose={() => setIsOpen(false)}>
      {/* word list */}
      <XmasPanel className="w-56 max-h-full overflow-y-auto px-4 py-3 text-center self-center">
        <div className="xmas-title text-2xl" style={{ WebkitTextStroke: 0 }}>ことばさがし</div>
        <div className="text-xs font-bold mb-2" style={{ color: '#263f51' }}>
          さいしょの 文字から さいごの 文字まで ドラッグしよう
        </div>
        <div className="xmas-letters text-xl leading-snug" style={{ color: '#263f51' }}>
          {words.map((word, idx) => {
            const i = foundWords.indexOf(word);
            return (
              <div key={idx} className={i >= 0 ? 'line-through decoration-[3px]' : ''} style={i >= 0 ? { color: XMAS_COLORS[i % XMAS_COLORS.length][1] } : undefined}>
                {item.content.hints?.[word] && <span className="mr-1 not-italic">{item.content.hints[word]}</span>}
                {word.toLowerCase()}
              </div>
            );
          })}
        </div>
        <div className="mt-2 text-sm font-bold" style={{ color: '#0e6b47' }}>{foundWords.length} / {words.length}</div>
      </XmasPanel>

      {done ? (
        <XmasPanel className="px-10 py-8 text-center self-center">
          <img src="games/xmas-art/santa.svg" alt="" className="h-36 mx-auto mb-2" />
          <h2 className="xmas-title text-4xl" style={{ color: '#0e6b47' }}>クリア！ Great job!</h2>
          <p className="text-gray-600 mb-5 mt-1">{words.length}この ことばを ぜんぶ みつけたね！</p>
          <button
            onClick={() => { setFoundWords([]); setSelectedCells([]); setFoundCells({}); }}
            className="px-6 py-3 text-white rounded-xl font-bold border-4 flex items-center gap-2 mx-auto"
            style={{ background: '#3D9A55', borderColor: '#2B7939' }}
          >
            <RefreshCw size={18} /> もういちど
          </button>
        </XmasPanel>
      ) : grid && grid.length > 0 ? (
        <div
          className="self-center rounded-[18px] border-[7px] bg-[#fffdf0] p-[6px] shadow-lg touch-none"
          style={{ borderColor: '#d72e3b' }}
          onMouseLeave={handleMouseUp}
          onMouseUp={handleMouseUp}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          <div className="grid xmas-letters" style={{ gridTemplateColumns: `repeat(${cols}, ${cellSize})` }}>
            {grid.map((row, rIndex) =>
              row.map((letter, cIndex) => {
                const sel = isCellSelected(rIndex, cIndex);
                const f = foundCells[`${rIndex}-${cIndex}`];
                const colour = sel ? XMAS_COLORS[foundWords.length % XMAS_COLORS.length] : f !== undefined ? XMAS_COLORS[f] : null;
                return (
                  <div
                    key={`${rIndex}-${cIndex}`}
                    data-row={rIndex}
                    data-col={cIndex}
                    className="flex items-center justify-center cursor-pointer border border-[#ded5bb] transition-colors"
                    style={{
                      height: cellSize,
                      fontSize: `calc(${cellSize} * 0.62)`,
                      color: colour ? '#fff' : '#47352b',
                      background: colour ? colour[0] : '#fffef7',
                      textShadow: colour ? `0 1px 0 ${colour[1]}` : 'none',
                    }}
                    onMouseDown={() => handleMouseDown(rIndex, cIndex)}
                    onMouseEnter={() => handleMouseEnter(rIndex, cIndex)}
                    onTouchStart={(e) => handleTouchStart(e, rIndex, cIndex)}
                  >
                    {String(letter).toLowerCase()}
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : (
        <XmasPanel className="p-8 text-center self-center">
          <p>Grid not generated.</p>
          <p className="text-sm">Edit this card to generate the puzzle.</p>
        </XmasPanel>
      )}
    </XmasScene>
  );
};

export default WordsearchCard;
