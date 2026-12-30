"""Populate a local demo shelf with original, generated fixtures."""
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

from PIL import Image, ImageDraw, ImageFont

WEB = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(WEB / 'mcp'))
from library_manager import Library, save

WORKS = (
    ('signal', 'The Last Signal', 'A light at an empty platform', '#183739', '#efaa67'),
    ('tide', 'After the Tide', 'Field notes from the edge of the sea', '#274358', '#edc78b'),
    ('orbit', 'Small Orbits', 'Three quiet nights above the city', '#43334d', '#f2c588'),
)


def artwork(path, base, accent, heading, scene, page=False):
    width, height = (800, 1000) if page else (800, 1200)
    image = Image.new('RGB', (width, height), base)
    draw = ImageDraw.Draw(image)
    def font(size):
        return ImageFont.load_default(size=size)

    sky_top = 495 if not page else 225
    for i in range(240):
        t = i / 240
        silver = (int(38+45*t), int(64+61*t), int(68+57*t))
        draw.line((64, sky_top-105+i, width-64, sky_top-105+i), fill=silver)
    moon_x = 490 - 83*(scene % 3)
    moon_y = sky_top - 8
    draw.ellipse((moon_x-81, moon_y-81, moon_x+81, moon_y+81), fill=accent)
    for i, color in enumerate(('#3b6469', '#2b5055', '#1d353b', '#11282d')):
        y = sky_top + 95 + 54*i
        draw.polygon([(64,y+40),(185,y-41),(314,y+25),(445,y-29),(579,y+61),(736,y-10),(736,y+270),(64,y+270)],fill=color)
    for i in range(9):
        x=85+i*74
        draw.line((400+(x-400)*.23, sky_top+237, x, sky_top+356),fill='#668184',width=2)
    if scene % 3 != 2:
        x = 242 + (scene % 3)*170
        y = sky_top+251
        draw.rounded_rectangle((x-20,y-69,x+20,y+10),radius=12,fill='#0d2024')
        draw.ellipse((x-15,y-99,x+15,y-69),fill='#0d2024')
        draw.rectangle((x+14,y-34,x+25,y-17),fill=accent)
    draw.rectangle((38,38,width-38,height-38),outline='#e0ceaa',width=2)
    if page:
        draw.text((width/2, height-104), heading, fill='#faeac8',font=font(25),anchor='mm')
    else:
        draw.text((width/2,132),'PANELHOUSE PRESENTS',fill=accent,font=font(21),anchor='mm')
        draw.text((width/2,235),heading,fill='#fff0d6',font=font(76),anchor='mm')
        draw.line((312,298,488,298),fill=accent,width=2)
        draw.text((width/2,height-117),'DEMO EDITION',fill='#f0d7b3',font=font(24),anchor='mm')
    image.save(path)


def demo():
    lib = Library(WEB)
    with TemporaryDirectory() as temporary:
        source = Path(temporary)
        for i, (work, title, tagline, base, accent) in enumerate(WORKS):
            if (lib.root / work).exists():
                continue
            lib.create(work, title, '', tagline, 0, i)
            cover = source / 'cover.png'
            artwork(cover, base, accent, title, i)
            lib.cover(work, str(cover), None)
            folder, meta = lib.work(work)
            save(folder / 'shelf.json', dict(meta, finishedCover=True))
            if work == 'tide':
                paragraph = [
                    'The tide left a clean line across every step of the harbor.',
                    'Mara put her notebook on the sea wall and listened to the ropes tapping against the mast.',
                    'A blue window opened across the water. Someone set a cup on the sill.',
                    'She wrote down the time, closed the notebook and took the long way home.',
                ]
                save(folder / 'novel.json', {'chapters': [
                    {'code': '001', 'title': 'At low tide', 'paragraphs': paragraph},
                    {'code': '002', 'title': 'The blue window', 'paragraphs': paragraph[::-1]},
                ]})
                save(folder / 'shelf.json', dict(meta, finishedCover=True, kind='小说',
                     novel={'text':'novel.json','chapterCount':2}))
                continue
            paths = []
            captions = ['The platform was empty.', 'A lantern crossed the tracks.',
                        'The last light stayed on.', 'By morning the signal was green.']
            for j, caption in enumerate(captions):
                path = source / f'{j}.png'
                artwork(path, base, accent, caption, j+i, page=True)
                paths.append(str(path))
            lib.stage(work, '001', 'A light in the distance', paths, tagline)
            draft = lib.inspect(work, '001')
            lib.review(work, '001', draft['revision'], 'Demo sequence checked in generated order.')
            lib.publish(work, '001', draft['revision'])
    print('Demo ready in web/library.')


if __name__ == '__main__':
    demo()
