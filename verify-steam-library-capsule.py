from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / "steam-store" / "library-previews" / "capsule" / "page-1.png"
OUT = SOURCE.parent / "readability"
OUT.mkdir(parents=True, exist_ok=True)

print(f"source_bytes={SOURCE.stat().st_size}")
with Image.open(SOURCE) as opened:
    source = opened.convert("RGB")
    print(f"source_size={source.size}")
    for width, height in ((600, 900), (300, 450)):
        target = OUT / f"library-capsule-{width}x{height}.png"
        source.resize((width, height), Image.Resampling.LANCZOS).save(target)
        print(f"saved={target} bytes={target.stat().st_size}")
