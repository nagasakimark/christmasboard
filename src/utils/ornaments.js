// Advent calendar doors: each day unlocks one decoration for the Christmas tree game
// (public/games/christmastree). Keep this list in step with DECOS in that game's app.js.

const IMG = 'games/christmastree/assets/';

export const DEFAULT_DOORS = [
  ['dec-baub-red1', 'red ball', 'あかい ボール'],
  ['dec-bell', 'bell', 'ベル'],
  ['dec-candy', 'candy cane', 'キャンディケイン'],
  ['dec-baub-blue', 'blue ball', 'あおい ボール'],
  ['dec-ginger', 'gingerbread man', 'ジンジャーブレッドマン'],
  ['dec-star', 'gold star', 'きんいろの ほし'],
  ['dec-baub-gold1', 'orange ball', 'オレンジの ボール'],
  ['dec-holly', 'holly', 'ヒイラギ'],
  ['dec-teddy', 'teddy bear', 'くまの ぬいぐるみ'],
  ['dec-baub-green1', 'green ball', 'みどりの ボール'],
  ['dec-snowflake', 'snowflake', 'ゆきの けっしょう'],
  ['dec-bow', 'ribbon', 'リボン'],
  ['dec-rudolph', 'reindeer', 'トナカイ'],
  ['dec-baub-red2', 'red ornament', 'あかい かざり'],
  ['dec-snowman', 'snowman', 'ゆきだるま'],
  ['dec-sack', "Santa's bag", 'サンタの ふくろ'],
  ['dec-baub-gold2', 'orange ornament', 'オレンジの かざり'],
  ['dec-santa', 'Santa', 'サンタさん'],
  ['dec-baub-green2', 'green ornament', 'みどりの かざり'],
  ['dec-stocking', 'stocking', 'くつした'],
  ['dec-star2', 'orange star', 'オレンジの ほし'],
  ['dec-baub-green3', 'striped ball', 'しましまの ボール'],
  ['top-angel', 'angel', 'てんし'],
  ['top-star', 'star', 'ほし'],
].map(([name, en, jp], i) => ({ day: i + 1, pic: `${IMG}${name}.webp`, en, jp }));

export const adventKey = (adventId) => `deb-advent-${adventId}`;

export const openedDoors = (adventId) => {
  try { return JSON.parse(localStorage.getItem(adventKey(adventId)) || '[]'); } catch { return []; }
};
