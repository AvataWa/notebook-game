from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

root = Path(__file__).resolve().parent
source = root / 'steam-store' / 'screenshots'
target = root / 'steam-store' / 'screenshots-contact-sheet.jpg'
labels = [
    '01  NOTEBOOK COMBAT',
    '02  FOUR-COLOR FINISHER',
    '03  TEN-HIT INK SURGE',
    '04  PAPER COMPANIONS',
    '05  DRAGON BOSS FIGHT',
    '06  ACTIVE + SUPPORT BUILD',
]
files = sorted(source.glob('*.jpg'))
if len(files) != 6:
    raise SystemExit(f'Expected 6 screenshots, found {len(files)}')

thumb_w, thumb_h = 600, 338
label_h, margin, gap = 48, 20, 20
sheet = Image.new('RGB', (margin * 2 + thumb_w * 3 + gap * 2,
                          margin * 2 + (thumb_h + label_h) * 2 + gap), '#20202a')
draw = ImageDraw.Draw(sheet)
font = ImageFont.load_default(size=19)
for index, (file, label) in enumerate(zip(files, labels)):
    image = Image.open(file).convert('RGB')
    if image.width * 9 != image.height * 16:
        raise SystemExit(f'Not 16:9: {file.name}')
    image = image.resize((thumb_w, thumb_h), Image.Resampling.LANCZOS)
    col, row = index % 3, index // 3
    x = margin + col * (thumb_w + gap)
    y = margin + row * (thumb_h + label_h + gap)
    sheet.paste(image, (x, y))
    draw.text((x + 10, y + thumb_h + 13), label, fill='#f4f0e7', font=font)
sheet.save(target, quality=91, optimize=True, progressive=True)
print(target)
print(f'{sheet.width}x{sheet.height} · {target.stat().st_size / 1024 / 1024:.2f} MB')
