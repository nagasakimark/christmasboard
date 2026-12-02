// Ornaments for "My Christmas Tree".
// Starter baubles are always available; the rest are unlocked one a day by opening advent calendar doors.

export const STARTER_ORNAMENTS = [
  { id: 'ball-red', ball: '#e02b35', en: 'red', jp: 'あか' },
  { id: 'ball-gold', ball: '#f2c230', en: 'yellow', jp: 'きいろ' },
  { id: 'ball-blue', ball: '#3b8de0', en: 'blue', jp: 'あお' },
  { id: 'ball-green', ball: '#2aa550', en: 'green', jp: 'みどり' },
];

// Default advent doors: one ornament per day (day 24 is the star for the top of the tree)
export const DEFAULT_DOORS = [
  ['🔔', 'bell', 'ベル'],
  ['🍬', 'candy', 'あめ'],
  ['🎁', 'present', 'プレゼント'],
  ['🧦', 'sock', 'くつした'],
  ['⛄', 'snowman', 'ゆきだるま'],
  ['🍪', 'cookie', 'クッキー'],
  ['🦌', 'reindeer', 'トナカイ'],
  ['🧤', 'gloves', 'てぶくろ'],
  ['❄️', 'snowflake', 'ゆきの けっしょう'],
  ['🧸', 'teddy bear', 'くまの ぬいぐるみ'],
  ['🎀', 'ribbon', 'リボン'],
  ['🕯️', 'candle', 'ろうそく'],
  ['🍎', 'apple', 'りんご'],
  ['🎈', 'balloon', 'ふうせん'],
  ['🐧', 'penguin', 'ペンギン'],
  ['🍭', 'lollipop', 'ぺろぺろキャンディ'],
  ['🎺', 'trumpet', 'トランペット'],
  ['🥁', 'drum', 'たいこ'],
  ['🐱', 'cat', 'ねこ'],
  ['🚂', 'train', 'きしゃ'],
  ['👼', 'angel', 'てんし'],
  ['🧣', 'scarf', 'マフラー'],
  ['🎅', 'Santa', 'サンタさん'],
  ['⭐', 'star', 'ほし'],
].map(([pic, en, jp], i) => ({ day: i + 1, pic, en, jp }));

export const adventKey = (adventId) => `deb-advent-${adventId}`;

export const openedDoors = (adventId) => {
  try { return JSON.parse(localStorage.getItem(adventKey(adventId)) || '[]'); } catch { return []; }
};
