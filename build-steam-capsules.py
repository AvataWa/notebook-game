from pathlib import Path
from shutil import copy2
import yaml

ROOT = Path(__file__).resolve().parent
STORE = ROOT / 'steam-store'
SHARED = STORE / 'capsule-shared'
OUT = STORE / 'capsules'
PAPER = '#F5F1E6'
INK = '#1A2B8F'
FONT = 'ZCOOL KuaiLe'


def solid(color):
    return {'type': 'solid', 'color': color}


def rect(eid, bounds, color):
    return {'elementId': eid, 'elementType': 'shape', 'bounds': bounds,
            'shapeName': 'rect', 'fill': solid(color)}


def image(eid, bounds, src, opacity=1, rotation=0):
    item = {'elementId': eid, 'elementType': 'image', 'bounds': bounds,
            'src': src, 'fit': {'mode': 'cover'}, 'opacity': opacity}
    if rotation:
        item['rotation'] = rotation
    return item


def text(eid, value, bounds, size, rotation=0, align='left'):
    item = {'elementId': eid, 'elementType': 'text', 'bounds': bounds,
            'content': {'text': value, 'fontSize': size, 'fontFamily': FONT,
                        'color': INK, 'bold': True, 'wrap': False,
                        'align': [align, 'middle'], 'letterSpacing': 2,
                        'shadow': {'blur': 0, 'color': '#13206518', 'offset': [2, 3]}}}
    if rotation:
        item['rotation'] = rotation
    return item


def stroke(eid, bounds, color, rotation=0, width=4):
    item = {'elementId': eid, 'elementType': 'line', 'bounds': bounds,
            'viewBox': [100, 20], 'points': '0,13 28,8 66,14 100,5', 'curve': 'smooth',
            'border': {'style': 'solid', 'width': width, 'color': color}}
    if rotation:
        item['rotation'] = rotation
    return item


def gradient(eid, bounds, angle):
    return {'elementId': eid, 'elementType': 'shape', 'bounds': bounds, 'shapeName': 'rect',
            'fill': {'type': 'gradient', 'gradientType': 'linear', 'angle': angle,
                     'stops': [{'position': 0, 'color': PAPER + 'FF'},
                               {'position': 1, 'color': PAPER + '00'}]}}


def base(width, height):
    elements = [rect('paper', [0, 0, width, height], PAPER)]
    spacing = 38 if width > 800 else 34
    for i, y in enumerate(range(24, height, spacing)):
        elements.append(rect(f'rule-{i}', [0, y, width, 1], '#75A6C42E'))
    elements.append(rect('red-margin', [42, 0, 1.5, height], '#C84A4A60'))
    for i, y in enumerate(range(38, height - 20, 76)):
        elements.append({'elementId': f'hole-{i}', 'elementType': 'shape',
                         'bounds': [14, y, 18, 18], 'shapeName': 'ellipse',
                         'fill': solid('#D2CCBF'), 'border': {'width': 1.4, 'color': '#56534D70'}})
    return elements


def add_title_motif(elements, ring_bounds, strokes_origin, scale=1):
    elements.append(image('title-ring', ring_bounds, 'media/ring-frame.png', 0.12, -11))
    x, y = strokes_origin
    colors = [INK, '#D99A36', '#2E9BB6', '#5B5BD6']
    angles = [-8, 5, -4, 9]
    for i, (color, angle) in enumerate(zip(colors, angles)):
        elements.append(stroke(f'color-stroke-{i}',
                               [x + i * 46 * scale, y + (i % 2) * 7 * scale, 68 * scale, 18 * scale],
                               color, angle, 3.2 * scale))


def project(folder, filename, width, height, elements):
    directory = OUT / folder
    (directory / 'pages').mkdir(parents=True, exist_ok=True)
    (directory / 'media').mkdir(exist_ok=True)
    copy2(SHARED / 'battle-crop.jpg', directory / 'media' / 'battle-crop.jpg')
    copy2(SHARED / 'ring-frame.png', directory / 'media' / 'ring-frame.png')
    deck = {'version': 'v2', 'title': '坏了！我穿进作业本了！ · Steam 胶囊图', 'size': [width, height],
            'customFonts': [{'family': FONT,
                             'src': 'https://statics.kimi.ai/neo-design-static/p-font/ZCOOL%20KuaiLe.ttf'}],
            'theme': {'colors': {'paper': PAPER, 'ink': INK}},
            'pages': ['pages/capsule.page']}
    page = {'pageType': 'cover', 'background': solid(PAPER), 'elements': elements}
    (directory / filename).write_text(yaml.safe_dump(deck, allow_unicode=True, sort_keys=False), encoding='utf-8')
    (directory / 'pages' / 'capsule.page').write_text(yaml.safe_dump(page, allow_unicode=True, sort_keys=False), encoding='utf-8')
    print(directory / filename)


# Main Capsule 1232×706：长标题拆成两行，保留右侧真实环斩。
e = base(1232, 706)
e.append(image('battle', [470, 0, 762, 706], 'media/battle-crop.jpg'))
e.append(gradient('paper-blend', [350, 0, 285, 706], 0))
add_title_motif(e, [-28, 114, 474, 474], [74, 488], 1.05)
e.append(text('title-main', '坏了！我穿进', [66, 188, 424, 88], 64, -2))
e.append(text('title-sub', '作业本了！', [66, 278, 424, 100], 76, 1.5))
e.append(stroke('title-underline', [70, 402, 340, 26], INK, -2, 4))
project('main', 'steam-main-capsule.kanva.pptd', 1232, 706, e)

# Header Capsule 920×430：两行大标题，避免长标题被迫缩成小字。
e = base(920, 430)
e.append(image('battle', [400, 0, 520, 430], 'media/battle-crop.jpg'))
e.append(gradient('paper-blend', [302, 0, 210, 430], 0))
add_title_motif(e, [-65, -20, 420, 420], [60, 304], 0.78)
e.append(text('title-main', '坏了！我穿进', [54, 100, 490, 78], 60, -1.5))
e.append(text('title-sub', '作业本了！', [54, 174, 490, 88], 70, 1))
e.append(stroke('title-underline', [60, 270, 360, 20], INK, -1, 3.5))
project('header', 'steam-header-capsule.kanva.pptd', 920, 430, e)

# Vertical Capsule 748×896：标题居上，环斩向下扩展。
e = base(748, 896)
e.append(image('battle', [0, 298, 748, 598], 'media/battle-crop.jpg'))
e.append(gradient('paper-blend', [0, 232, 748, 230], 90))
add_title_motif(e, [350, -105, 454, 454], [62, 280], 0.9)
e.append(text('title-main', '坏了！我穿进', [56, 48, 620, 96], 76, -1.5))
e.append(text('title-sub', '作业本了！', [56, 136, 620, 108], 88, 2))
e.append(stroke('title-underline', [64, 246, 360, 24], INK, -2, 4))
project('vertical', 'steam-vertical-capsule.kanva.pptd', 748, 896, e)
