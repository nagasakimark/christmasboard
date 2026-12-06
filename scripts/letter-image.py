# Writes the teacher's Japanese letter (end of the Christmas book) in the Umeboshi Zatsumemo handwriting
# font and saves it as a picture: the font's licence allows using it in pictures but not putting the
# font file itself online.   python3 scripts/letter-image.py /path/to/umeboshi_zatumemo.ttf
import json, os, re, sys, html
from playwright.sync_api import sync_playwright

root = os.path.join(os.path.dirname(__file__), '..')
font = os.path.abspath(sys.argv[1])
e = json.load(open(os.path.join(root, 'public/data/learn/christmas.json')))['ending']

def ruby(t):
    t = html.escape(t)
    return re.sub(r'([一-鿿々〆ヶ]+)《([^》]+)》', r'<ruby>\1<rt>\2</rt></ruby>', t)

paras = ''.join(f'<p class="{"hi" if i == 0 else ""}">{ruby(p)}</p>' for i, p in enumerate(e['text']))
page = f"""<!doctype html><meta charset="utf-8"><style>
@font-face {{ font-family: Ume; src: url('file://{font}'); }}
html, body {{ margin: 0; background: transparent; }}
#l {{ width: 500px; font-family: Ume; color: #2f2a5a; font-size: 16.5px; line-height: 1.85; padding: 2px 4px; }}
p {{ margin: 0 0 6px; }} .hi {{ color: #8f2330; }}
rt {{ font-size: .5em; }}
.end {{ text-align: right; margin: 0; }} .mc {{ color: #8f2330; font-size: 20px; }}
</style><div id="l">{paras}<p class="end mc">メリー・クリスマス！</p><p class="end">{html.escape(e['sign'])}</p></div>"""
open('/tmp/letter.html', 'w').write(page)
out = os.path.join(root, 'public/learn/christmas/letter-ja.png')
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(device_scale_factor=2.5, viewport={'width': 520, 'height': 900})
    pg.goto('file:///tmp/letter.html'); pg.wait_for_timeout(800)
    pg.evaluate('document.fonts.ready')
    pg.locator('#l').screenshot(path=out, omit_background=True)
    b.close()
from PIL import Image
im = Image.open(out); webp = out.replace('.png', '.webp')
im.save(webp, 'WEBP', quality=90, method=6); os.remove(out)
print(webp, im.size)
