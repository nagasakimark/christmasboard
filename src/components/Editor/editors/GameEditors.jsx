import React, { useEffect, useState } from 'react';
import { parseDoorLines, doorsToLines } from '../../Items/AdventCalendarCard';
import { DEFAULT_DOORS } from '../../../utils/ornaments';

const inputCls = 'w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm';
const labelCls = 'block text-xs font-bold text-gray-500 uppercase tracking-wide mb-1';

const useDraft = (value, deps) => {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), deps); // eslint-disable-line react-hooks/exhaustive-deps
  return [draft, setDraft];
};

const TitleField = ({ item, onUpdate, placeholder }) => {
  const [title, setTitle] = useDraft(item.content?.title || '', [item.id]);
  return (
    <div>
      <label className={labelCls}>Title</label>
      <input
        className={inputCls}
        value={title}
        placeholder={placeholder}
        onChange={(e) => setTitle(e.target.value)}
        onBlur={() => onUpdate(item.id, { content: { ...item.content, title } })}
      />
    </div>
  );
};

const WidthField = ({ item, onUpdate, def }) => (
  <div>
    <label className={labelCls}>Card width (px)</label>
    <input
      type="number"
      className={inputCls}
      defaultValue={item.width || def}
      key={item.id}
      onBlur={(e) => onUpdate(item.id, { width: parseInt(e.target.value, 10) || def })}
    />
  </div>
);

export const AdventEditor = ({ item, onUpdate }) => {
  const c = item.content || {};
  const [lines, setLines] = useDraft(doorsToLines(c.doors?.length ? c.doors : DEFAULT_DOORS), [item.id]);
  const fill24 = () => {
    const existing = parseDoorLines(lines);
    const have = new Set(existing.map((d) => d.day));
    const extra = [];
    for (let d = 1; d <= 24; d += 1) if (!have.has(d)) extra.push({ day: d, pic: '🎁', en: '', jp: '' });
    const merged = [...existing, ...extra].sort((a, b) => a.day - b.day);
    const text = doorsToLines(merged);
    setLines(text);
    onUpdate(item.id, { content: { ...c, doors: merged } });
  };
  return (
    <div className="space-y-4">
      <TitleField item={item} onUpdate={onUpdate} placeholder="Advent Calendar" />
      <div>
        <label className={labelCls}>Doors — day | picture | English | 日本語</label>
        <textarea
          className={`${inputCls} font-mono h-56 text-xs`}
          value={lines}
          placeholder={'1 | ⭐ | star | 星\n2 | 🔔 | bell | ベル\n3 | assets/images/santa.png | Santa | サンタ'}
          onChange={(e) => setLines(e.target.value)}
          onBlur={() => onUpdate(item.id, { content: { ...c, doors: parseDoorLines(lines) } })}
        />
        <p className="text-xs text-gray-500 mt-1">
          A door opens on its day in December. Each door&apos;s picture becomes an ornament for &quot;My Christmas Tree&quot;. Picture = an emoji or an image path. Doors are all unlocked here in the editor.
        </p>
        <button onClick={fill24} className="mt-2 text-xs bg-gray-100 hover:bg-gray-200 px-3 py-1.5 rounded-lg">
          Fill in missing days 1–24
        </button>
      </div>
      <WidthField item={item} onUpdate={onUpdate} def={380} />
    </div>
  );
};

export const DecorateTreeEditor = ({ item, onUpdate }) => (
  <div className="space-y-4">
    <TitleField item={item} onUpdate={onUpdate} placeholder="わたしのツリー" />
    <p className="text-xs text-gray-500">
      Opens the Christmas tree game. Each advent calendar door a student opens unlocks one decoration
      (the list is in public/games/christmastree/app.js and src/utils/ornaments.js). Their tree is saved
      on their Chromebook. In the editor every decoration is unlocked so you can try it.
    </p>
    <WidthField item={item} onUpdate={onUpdate} def={260} />
  </div>
);
