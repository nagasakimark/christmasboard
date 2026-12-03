import { awardSticker } from '../../utils/stickers';
import TextWithTranslation, { stripMarkup } from '../TextWithTranslation';
import React, { useState, useEffect } from 'react';
import { RefreshCw } from 'lucide-react';
import XmasScene, { XmasPanel } from './XmasScene';

const CrosswordCard = ({ item, isEditing }) => {
  const { title, clues = [], grid = [], width = 10, height = 10 } = item.content;
  const [isOpen, setIsOpen] = useState(false);
  const [userGrid, setUserGrid] = useState({}); // { "row-col": "A" }
  const [selectedCell, setSelectedCell] = useState(null); // { row, col }
  const [direction, setDirection] = useState('across'); // 'across' or 'down'
  const [solved, setSolved] = useState(false);
  const [wordMap, setWordMap] = useState({});
  const [solvedWords, setSolvedWords] = useState(new Set());

  // Reset game when opening
  useEffect(() => {
    if (isOpen) {
      setUserGrid({});
      setSolved(false);
      setSelectedCell(null);
    }
  }, [isOpen]);

  // Build word map
  useEffect(() => {
    const map = {};
    if (grid) {
      grid.forEach((row, r) => {
        row.forEach((cell, c) => {
          if (cell && cell.char) {
            if (cell.acrossNum) {
              const key = `across-${cell.acrossNum}`;
              if (!map[key]) map[key] = [];
              map[key].push({ r, c, char: cell.char });
            }
            if (cell.downNum) {
              const key = `down-${cell.downNum}`;
              if (!map[key]) map[key] = [];
              map[key].push({ r, c, char: cell.char });
            }
          }
        });
      });
    }
    setWordMap(map);
  }, [grid]);

  // Check solved words
  useEffect(() => {
    const solved = new Set();
    Object.entries(wordMap).forEach(([key, cells]) => {
      const isComplete = cells.every(({ r, c, char }) => {
        const userChar = userGrid[`${r}-${c}`];
        return userChar && userChar.toUpperCase() === char.toUpperCase();
      });
      if (isComplete) solved.add(key);
    });
    setSolvedWords(solved);
  }, [userGrid, wordMap]);

  // Check if solved (all words solved)
  useEffect(() => {
    if (!isOpen || !grid.length || Object.keys(wordMap).length === 0) return;

    if (solvedWords.size === Object.keys(wordMap).length) {
      setSolved(true);
      awardSticker(item);
    }
  }, [solvedWords, wordMap, isOpen, grid]);

  const handleCellClick = (row, col) => {
    const cell = grid[row]?.[col];
    if (!cell || !cell.char) return;

    const hasAcross = !!cell.acrossNum;
    const hasDown = !!cell.downNum;

    if (selectedCell?.row === row && selectedCell?.col === col) {
      if (hasAcross && hasDown) {
        setDirection(prev => prev === 'across' ? 'down' : 'across');
      }
    } else {
      setSelectedCell({ row, col });
      
      if (hasAcross && !hasDown) {
        setDirection('across');
      } else if (!hasAcross && hasDown) {
        setDirection('down');
      } else if (hasAcross && hasDown) {
        // If current direction is invalid for this cell, switch
        if (direction === 'across' && !hasAcross) setDirection('down');
        else if (direction === 'down' && !hasDown) setDirection('across');
      }
    }
  };

  const handleKeyDown = (e) => {
    if (!selectedCell) return;

    const { row, col } = selectedCell;
    
    if (e.key.length === 1 && e.key.match(/[a-z]/i)) {
      setUserGrid(prev => ({
        ...prev,
        [`${row}-${col}`]: e.key.toUpperCase()
      }));
      moveSelection(1);
    } else if (e.key === 'Backspace') {
      setUserGrid(prev => {
        const newGrid = { ...prev };
        delete newGrid[`${row}-${col}`];
        return newGrid;
      });
      moveSelection(-1);
    } else if (e.key === 'ArrowRight') {
      moveCell(0, 1);
    } else if (e.key === 'ArrowLeft') {
      moveCell(0, -1);
    } else if (e.key === 'ArrowDown') {
      moveCell(1, 0);
    } else if (e.key === 'ArrowUp') {
      moveCell(-1, 0);
    }
  };

  const moveSelection = (step) => {
    if (!selectedCell) return;
    let { row, col } = selectedCell;

    if (direction === 'across') {
      col += step;
    } else {
      row += step;
    }

    // Check bounds and if cell is valid
    if (grid[row]?.[col]?.char) {
      setSelectedCell({ row, col });
    }
  };

  const moveCell = (dRow, dCol) => {
    if (!selectedCell) return;
    const newRow = selectedCell.row + dRow;
    const newCol = selectedCell.col + dCol;
    
    if (grid[newRow]?.[newCol]?.char) {
      setSelectedCell({ row: newRow, col: newCol });
    }
  };

  // Get current clue
  const getCurrentClue = () => {
    if (!selectedCell) return null;
    const cell = grid[selectedCell.row][selectedCell.col];
    if (!cell) return null;

    // Find clue associated with this cell and direction
    // This assumes clues have a number and direction
    // Simplified: Just find the clue that starts at the number in this cell if any, 
    // or search for the word this cell belongs to.
    // For MVP, let's just show all clues and highlight relevant ones if possible.
    
    // Better approach: The grid cell should know which clue number it belongs to for across/down
    const clueNum = direction === 'across' ? cell.acrossNum : cell.downNum;
    if (clueNum) {
      return clues.find(c => c.number === clueNum && c.direction === direction);
    }
    return null;
  };

  const currentClue = getCurrentClue();

  // Only show the part of the grid that has letters in it
  let r0 = Infinity, r1 = -1, c0 = Infinity, c1 = -1;
  grid.forEach((row, r) => row.forEach((cell, c) => {
    if (cell && cell.char) { r0 = Math.min(r0, r); r1 = Math.max(r1, r); c0 = Math.min(c0, c); c1 = Math.max(c1, c); }
  }));
  if (r1 < 0) { r0 = 0; c0 = 0; r1 = grid.length - 1; c1 = (grid[0]?.length || 1) - 1; }
  const rows = r1 - r0 + 1;
  const cols = c1 - c0 + 1;
  const shown = grid.slice(r0, r1 + 1).map((row) => row.slice(c0, c1 + 1));
  // Preview Card
  if (!isOpen) {
    // the real puzzle's shape, as empty squares with their numbers
    const pc = Math.floor(Math.min(22, 210 / cols, 150 / rows));
    return (
      <div
        className="rounded-2xl shadow-lg overflow-hidden flex flex-col cursor-pointer hover:shadow-xl transition-shadow border-[5px]"
        style={{ width: item.width || '260px', height: item.height || '300px', borderColor: '#d72e3b', background: '#53B5FC' }}
        onClick={() => !isEditing && setIsOpen(true)}
      >
        <div className="px-3 pt-2 pb-1 text-center">
          <h3 className="xmas-title leading-tight whitespace-nowrap" style={{ WebkitTextStroke: '5px #fff', fontSize: 'clamp(16px, 1.25rem, 22px)' }}>{stripMarkup(title || 'クロスワード')}</h3>
        </div>
        <div className="relative flex-1 flex flex-col items-center justify-center overflow-hidden">
          <img src="games/xmas-art/bg.svg" alt="" className="absolute bottom-0 left-0 w-full pointer-events-none" style={{ height: '70%', objectFit: 'cover', objectPosition: 'top' }} />
          <img src="games/xmas-art/reindeer.svg" alt="" className="absolute left-2 bottom-1 h-20 pointer-events-none" />
          <div className="relative grid" style={{ gridTemplateColumns: `repeat(${cols}, ${pc}px)`, gridAutoRows: `${pc}px` }}>
            {shown.flat().map((cell, i) => (
              <div key={i} className={`relative ${cell && cell.char ? 'bg-[#fffef7] border border-[#d72e3b]/60' : ''}`}>
                {cell && cell.char && cell.number ? (
                  <span className="absolute left-[2px] top-0 leading-none font-bold" style={{ fontSize: Math.max(7, pc * 0.36), color: '#d72e3b' }}>{cell.number}</span>
                ) : null}
              </div>
            ))}
          </div>
          <p className="relative mt-3 bg-white/90 rounded-full px-3 py-0.5 text-sm font-bold" style={{ color: '#263f51' }}>ヒント {clues.length}こ</p>
          <p className="relative text-xs text-white font-bold mt-1 drop-shadow">クリックして はじめよう！</p>
        </div>
      </div>
    );
  }

  const cellSize = `min(46px, calc((100vh - 190px) / ${rows}), calc((100vw - 470px) / ${cols}))`;

  const ClueList = ({ dir, label }) => (
    <div className="mb-3">
      <div className="xmas-title text-xl" style={{ WebkitTextStroke: 0 }}>{label}</div>
      <div className="space-y-1">
        {clues.filter((c) => c.direction === dir).map((clue, idx) => {
          const done = solvedWords.has(`${dir}-${clue.number}`);
          return (
            <div
              key={idx}
              className={`px-2 py-1 rounded-lg text-sm cursor-pointer ${currentClue === clue ? 'bg-yellow-100 ring-2 ring-yellow-400' : 'hover:bg-gray-50'} ${done ? 'text-green-700' : ''}`}
              style={{ color: done ? undefined : '#263f51' }}
              onClick={() => setDirection(dir)}
            >
              <span className="font-bold mr-1">{clue.number}.</span>
              <TextWithTranslation text={clue.text} />
              {done && ' ✓'}
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <XmasScene title={title || 'Christmas Crossword'} onClose={() => setIsOpen(false)} onKeyDown={handleKeyDown}>
      {/* clues */}
      <XmasPanel className="w-64 max-h-full overflow-y-auto px-3 py-3 self-center">
        <ClueList dir="across" label="よこ Across →" />
        <ClueList dir="down" label="たて Down ↓" />
      </XmasPanel>

      {solved ? (
        <XmasPanel className="px-10 py-8 text-center self-center">
          <img src="games/xmas-art/santa.svg" alt="" className="h-36 mx-auto mb-2" />
          <h2 className="xmas-title text-4xl" style={{ color: '#0e6b47' }}>クリア！ Great job!</h2>
          <p className="text-gray-600 mb-5 mt-1">クロスワードを ぜんぶ とけたね！</p>
          <button
            onClick={() => { setUserGrid({}); setSolved(false); }}
            className="px-6 py-3 text-white rounded-xl font-bold border-4 flex items-center gap-2 mx-auto"
            style={{ background: '#3D9A55', borderColor: '#2B7939' }}
          >
            <RefreshCw size={18} /> もういちど
          </button>
        </XmasPanel>
      ) : (
        <div className="flex flex-col items-center gap-2 self-center max-h-full">
          {/* current clue */}
          <XmasPanel className="px-4 py-1.5 text-center min-w-[320px]" style={{ borderWidth: 4 }}>
            {currentClue ? (
              <span className="font-medium" style={{ color: '#263f51' }}>
                <span className="font-bold mr-2 text-white px-2 py-0.5 rounded text-sm" style={{ background: '#d72e3b' }}>
                  {currentClue.number} {currentClue.direction === 'across' ? 'よこ' : 'たて'}
                </span>
                <TextWithTranslation text={currentClue.text} />
              </span>
            ) : (
              <span className="text-sm" style={{ color: '#263f51' }}>マスを クリックして、えいごで 書こう！</span>
            )}
          </XmasPanel>

          {grid && grid.length > 0 ? (
            <div className="grid xmas-letters" style={{ gridTemplateColumns: `repeat(${cols}, ${cellSize})` }}>
              {shown.map((row, ri) =>
                row.map((cell, ci) => {
                  const rIndex = ri + r0;
                  const cIndex = ci + c0;
                  const isBlack = !cell || !cell.char;
                  const userChar = userGrid[`${rIndex}-${cIndex}`];
                  const acrossKey = cell?.acrossNum ? `across-${cell.acrossNum}` : null;
                  const downKey = cell?.downNum ? `down-${cell.downNum}` : null;
                  const isWordComplete = (acrossKey && solvedWords.has(acrossKey)) || (downKey && solvedWords.has(downKey));
                  const isSelected = selectedCell?.row === rIndex && selectedCell?.col === cIndex;
                  const isRelated = currentClue && (
                    (direction === 'across' && cell?.acrossNum === currentClue.number) ||
                    (direction === 'down' && cell?.downNum === currentClue.number)
                  );
                  if (isBlack) return <div key={`${rIndex}-${cIndex}`} style={{ height: cellSize }} />;
                  const bg = isSelected ? '#ffe990' : isWordComplete ? 'rgba(69,164,91,.45)' : isRelated ? '#fff3be' : '#fffef7';
                  return (
                    <div
                      key={`${rIndex}-${cIndex}`}
                      className="relative flex items-center justify-center cursor-pointer"
                      style={{
                        height: cellSize,
                        background: bg,
                        border: '2px solid #b91c0b',
                        margin: -1,
                        fontSize: `calc(${cellSize} * 0.6)`,
                        color: isWordComplete ? '#31844c' : '#47352b',
                        boxShadow: isSelected ? 'inset 0 0 0 3px #d72e3b' : 'none',
                      }}
                      onClick={() => handleCellClick(rIndex, cIndex)}
                    >
                      {cell.number && (
                        <span className="absolute top-0 left-0.5 leading-none font-sans font-bold" style={{ fontSize: `calc(${cellSize} * 0.24)`, color: '#d72e3b' }}>
                          {cell.number}
                        </span>
                      )}
                      {userChar ? userChar.toLowerCase() : ''}
                    </div>
                  );
                })
              )}
            </div>
          ) : (
            <XmasPanel className="p-8 text-center"><p>Grid not generated.</p></XmasPanel>
          )}
        </div>
      )}
    </XmasScene>
  );
};

export default CrosswordCard;
