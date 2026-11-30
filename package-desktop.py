from pathlib import Path
import json
import zipfile
from PIL import Image

root = Path(__file__).resolve().parent
package = json.loads((root / "package.json").read_text(encoding="utf-8"))
version = package["version"]
product = package["build"]["productName"]
unpacked = root / "release" / "win-unpacked"
exe = unpacked / f"{product}.exe"
required = [exe, unpacked / "resources" / "app" / "electron-main.js", unpacked / "resources" / "app" / "assets" / "icon.png"]
for path in required:
    assert path.is_file() and path.stat().st_size > 0, f"missing build file: {path}"
assert not (unpacked / "NotebookGame.exe").exists(), "temporary executable was not renamed"
assert not (unpacked / "electron.exe").exists(), "default Electron executable still exists"
app_package = json.loads((unpacked / "resources" / "app" / "package.json").read_text(encoding="utf-8"))
assert app_package["version"] == version
with Image.open(root / "assets" / "icon.ico") as icon:
    assert (256, 256) in icon.info.get("sizes", set()), "ICO is missing 256x256"

archive = root / "release" / f"NotebookGame-Desktop-{version}.zip"
with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as zipped:
    for path in sorted(unpacked.rglob("*")):
        if path.is_file():
            zipped.write(path, path.relative_to(unpacked.parent))
with zipfile.ZipFile(archive) as zipped:
    assert zipped.testzip() is None, "ZIP CRC validation failed"
    assert f"win-unpacked/{product}.exe" in zipped.namelist()
print(f"WINDOWS_PACKAGE_OK version={version}")
print(f"exe={exe} bytes={exe.stat().st_size}")
print(f"zip={archive} bytes={archive.stat().st_size}")
