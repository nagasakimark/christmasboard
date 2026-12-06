# Fonts for the teacher's letter at the end of the Christmas book: Klee One (Japanese, SIL OFL) and
# Caveat (English, SIL OFL). Klee One comes in pieces by character range; only the pieces the letter's
# characters need are kept. Run again after changing the letter:
#   npm pack @fontsource/klee-one @fontsource/caveat  (in a temp folder, then untar each)
#   python3 scripts/letter-fonts.py <klee-one package dir> <caveat package dir>
import json, os, re, shutil, sys

root = os.path.join(os.path.dirname(__file__), '..')
klee, caveat = sys.argv[1], sys.argv[2]
data = json.load(open(os.path.join(root, 'public/data/learn/christmas.json')))
e = data['ending']
chars = set(''.join(e['text'] + [e['sign'], 'メリー・クリスマス！']))
chars = {ord(c) for c in chars}

def ranges(spec):
    for part in spec.split(','):
        a, _, b = part.strip()[2:].partition('-')
        yield int(a, 16), int(b or a, 16)

out_dir = os.path.join(root, 'public/fonts/klee-one')
shutil.rmtree(out_dir, ignore_errors=True)
os.makedirs(out_dir)
css = ['/* The teacher\'s letter in the Christmas book (made by scripts/letter-fonts.py) */']
for block in re.findall(r'@font-face \{.*?\}', open(os.path.join(klee, '600.css')).read(), re.S):
    m = re.search(r'unicode-range: ([^;]+);', block)
    if not any(a <= c <= b for c in chars for a, b in ranges(m.group(1))):
        continue
    f = re.search(r'url\(\./files/([^)]+\.woff2)\)', block).group(1)
    shutil.copy(os.path.join(klee, 'files', f), out_dir)
    css.append("@font-face { font-family: 'Klee One'; font-weight: 600; font-display: swap; "
               f"src: url('/fonts/klee-one/{f}') format('woff2'); unicode-range: {m.group(1)}; }}")
shutil.copy(os.path.join(caveat, 'files', 'caveat-latin-600-normal.woff2'), os.path.join(root, 'public/fonts/caveat-600.woff2'))
css.append("@font-face { font-family: 'Caveat'; font-weight: 600; font-display: swap; src: url('/fonts/caveat-600.woff2') format('woff2'); }")
open(os.path.join(root, 'src/letter-fonts.css'), 'w').write('\n'.join(css) + '\n')
print(len(css) - 2, 'Klee One pieces', sum(os.path.getsize(os.path.join(out_dir, f)) for f in os.listdir(out_dir)) // 1024, 'KB')
