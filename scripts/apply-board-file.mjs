// Put a board file from the editor ("Download board file") onto the website.
//   node scripts/apply-board-file.mjs christmasboard-2026-12-03-0815.json
// Writes public/data/months/<month>.json, turns embedded pictures into files in
// public/assets/uploads/<month>/ (same names the editor's own publish uses), writes picked
// audio/video to their paths and updates public/data/tags.json. Then commit and push to main.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const EXT = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp', 'image/svg+xml': 'svg',
  'audio/webm': 'webm', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/ogg': 'ogg', 'audio/wav': 'wav', 'audio/x-wav': 'wav',
  'video/mp4': 'mp4', 'video/webm': 'webm',
};
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const pub = (p) => path.join(root, 'public', p);
const write = (p, data) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, data); };
const safe = (p) => {
  const n = path.posix.normalize(p);
  if (n.startsWith('..') || path.isAbsolute(n) || !n.startsWith('assets/')) throw new Error(`Refusing odd file path: ${p}`);
  return n;
};

const file = process.argv[2];
if (!file) { console.error('usage: node scripts/apply-board-file.mjs <board file>'); process.exit(1); }
const data = JSON.parse(fs.readFileSync(file, 'utf8'));

let month, board, tags = null, files = {};
if (data.kind === 'christmasboard') ({ month, board, tags, files = {} } = data);
else if (Array.isArray(data.items)) { month = process.argv[3]; board = data; }
if (!month || !/^\d{4}-\d{2}$/.test(month) || !board) throw new Error('Not a board file (old month backups need the month: … <file> 2026-12)');

let pictures = 0;
const walk = (v) => {
  if (typeof v === 'string') {
    const m = v.match(/^data:([\w/+.-]+);base64,(.*)$/s);
    if (!m) return v;
    const name = `${crypto.createHash('sha256').update(m[2]).digest('hex').slice(0, 12)}.${EXT[m[1]] || 'bin'}`;
    const asset = `assets/uploads/${month}/${name}`;
    if (!fs.existsSync(pub(asset))) { write(pub(asset), Buffer.from(m[2], 'base64')); pictures++; }
    return asset;
  }
  if (Array.isArray(v)) return v.map(walk);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
  return v;
};
const clean = walk(board);
const out = {
  items: (clean.items || []).map((i) => ({ ...i, month })),
  decorations: clean.decorations || [],
  customHtml: clean.customHtml || '',
  customCss: clean.customCss || '',
};
for (const k of Object.keys(clean)) if (!(k in out) && clean[k] !== undefined && k !== 'month') out[k] = clean[k];
write(pub(`data/months/${month}.json`), JSON.stringify(out, null, 2) + '\n');

for (const [p, url] of Object.entries(files)) {
  const m = String(url).match(/^data:[^;]*;base64,(.*)$/s);
  if (m) write(pub(safe(p)), Buffer.from(m[1], 'base64'));
}
if (Array.isArray(tags) && tags.length) write(pub('data/tags.json'), JSON.stringify(tags, null, 2) + '\n');

console.log(`${month}: ${out.items.length} items, ${out.decorations.length} decorations, ${pictures} new pictures, ${Object.keys(files).length} audio/video files`);
