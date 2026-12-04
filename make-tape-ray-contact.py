from pathlib import Path
from PIL import Image, ImageDraw

root = Path(__file__).parent / 'preview-assets' / 'tape-ray'
files = sorted(root.glob('*.png'))
thumb_w, thumb_h, label_h, cols = 384, 216, 24, 4
rows = (len(files) + cols - 1) // cols
sheet = Image.new('RGB', (thumb_w * cols, (thumb_h + label_h) * rows), '#eee9dc')
draw = ImageDraw.Draw(sheet)
for i, file in enumerate(files):
    image = Image.open(file).convert('RGB')
    image.thumbnail((thumb_w, thumb_h))
    x, y = (i % cols) * thumb_w, (i // cols) * (thumb_h + label_h)
    sheet.paste(image, (x + (thumb_w - image.width) // 2, y))
    draw.text((x + 6, y + thumb_h + 4), file.stem, fill='#252b38')
out = root / 'contact-sheet.jpg'
sheet.save(out, quality=88, optimize=True)
print(out)
print(out.stat().st_size)
