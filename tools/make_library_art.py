"""Puts every character and backdrop from the example story templates into the app's library.

Draws each one exactly as on the printed examples (tools/make_example.py and tools/example_*.py), then renders:
  library/stories/<id>.png         each character, on a see-through background (longest edge 800 px)
  library/stories/<id>.jpg         each backdrop, 1280 x 720 (the stage size)
  library/stories/<id>_s.jpg       a small backdrop picture for the library's Backdrops tab
  library/story-art.js             the list the app reads (window.STORY_ART)
Run from the repo folder:  python3 tools/make_library_art.py   (needs reportlab, Pillow and pdftocairo from poppler)
"""
import io, json, os, re, subprocess, sys, tempfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas
from PIL import Image
import make_example as mx, example_spooky, example_action, example_fantasy, example_underwater
from make_templates import W as PW, H as PH

OUT = 'library/stories'
STORIES = [('kite', mx.KITE, 'Everyday'), ('spooky', example_spooky.STORY, 'A bit spooky'), ('action', example_action.STORY, 'Action'),
           ('fantasy', example_fantasy.STORY, 'Fantasy'), ('underwater', example_underwater.STORY, 'Underwater')]
slug = lambda s: re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')
TITLES_BACK = {  # a short name for each backdrop, in page order
  'kite': ['Park', 'Tall gum tree', 'Under the gum tree', 'In the branches', 'Hill at sunset'],
  'spooky': ['Old house at night', 'Hallway', 'Attic', 'Attic corner', 'By the fire'],
  'action': ['City', 'Secret lab', 'Hills and tunnel', 'Canyon bridge', 'Train station'],
  'fantasy': ['Castle on the hill', 'Castle courtyard', "Wizard's room", 'Troll bridge', 'Crystal cave'],
  'underwater': ['Coral reef', 'Shipwreck', 'Kelp forest', "Shark's cave", 'Sunny shallows']}

def render(pdf_path, page, x, y, w, h, px_long, transparent, out_png):
    """Render part of one PDF page (a box in mm from the top left) to a PNG whose longest edge is px_long."""
    dpi = px_long / (max(w, h) / 25.4)
    k = dpi / 25.4
    args = ['pdftocairo', '-png', '-singlefile', '-r', f'{dpi:.3f}', '-f', str(page), '-l', str(page),
            '-x', str(round(x * k)), '-y', str(round(y * k)), '-W', str(round(w * k)), '-H', str(round(h * k))]
    if transparent: args.append('-transp')
    subprocess.run(args + [pdf_path, out_png[:-4]], check=True)

def main():
    os.makedirs(OUT, exist_ok=True)
    for f in os.listdir(OUT): os.remove(os.path.join(OUT, f))
    tmp = tempfile.mkdtemp()
    chars, backs = [], []
    for key, st, genre in STORIES:
        pdf = os.path.join(tmp, key + '.pdf'); c = canvas.Canvas(pdf, pagesize=(PW * mm, PH * mm)); d = mx.Draw(c); boxes = []
        for i, draw in enumerate(st.draw):           # one character per page, measured so the picture is cropped tight
            probe = mx.Draw(canvas.Canvas(io.BytesIO())); probe.bb = [1e9, 1e9, -1e9, -1e9]; draw(probe, 100, 60)
            boxes.append(probe.bb); draw(d, 100, 60); c.showPage()
        for bd in st.backdrops:                        # then one backdrop per page, in the same box as on the templates
            d.clip(10, 25, 176, 99); bd(d, 10, 25); c.restoreState(); c.showPage()
        c.save()
        for i, ((name, about, moves), bb) in enumerate(zip(st.cast, boxes)):
            cid = f'{key}-{slug(name)}'; png = os.path.join(OUT, cid + '.png'); p = 1.2
            render(pdf, i + 1, bb[0] - p, bb[1] - p, bb[2] - bb[0] + 2 * p, bb[3] - bb[1] + 2 * p, 800, True, png)
            im = Image.open(png).convert('RGBA'); im.quantize(256, method=Image.Quantize.FASTOCTREE).save(png, optimize=True)  # small files, same look
            chars.append({'id': 'story-' + cid, 'name': name, 'story': st.title, 'genre': genre, 'file': png, 'w': im.width, 'h': im.height,
                          'anim': (moves[0].lower() if moves else None)})
        for j, title in enumerate(TITLES_BACK[key]):
            bid = f'{key}-{slug(title)}'; png = os.path.join(tmp, bid + '.png')
            render(pdf, len(st.draw) + j + 1, 10, 25, 176, 99, 1280, False, png)
            im = Image.open(png).convert('RGB').resize((1280, 720), Image.LANCZOS)
            im.save(os.path.join(OUT, bid + '.jpg'), quality=84, optimize=True)
            im.resize((320, 180), Image.LANCZOS).save(os.path.join(OUT, bid + '_s.jpg'), quality=80, optimize=True)
            backs.append({'id': 'story-' + bid, 'name': title, 'story': st.title, 'genre': genre, 'file': f'{OUT}/{bid}.jpg', 'thumb': f'{OUT}/{bid}_s.jpg'})
    with open('library/story-art.js', 'w') as f:
        f.write('/* Made by tools/make_library_art.py: the characters and backdrops from the example story templates. */\n')
        f.write('window.STORY_ART=' + json.dumps({'chars': chars, 'backdrops': backs}, indent=0) + ';\n')
    total = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT))
    print(f'{len(chars)} characters, {len(backs)} backdrops, {total/1e6:.1f} MB')

if __name__ == '__main__':
    main()
