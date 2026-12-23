"""Bakes assets/world.pak and assets/fonts/*.ttf from the generators in this folder.

    tools\\.venv\\Scripts\\python tools\\bake\\bake.py        (needs: pip install playwright fonttools brotli, plus Chrome or Edge)

Afterwards run `TampaRally.exe --bake-ao` once to ray-trace ambient occlusion for the new geometry.
"""
import base64, io, json, pathlib, re, sys
from fontTools.ttLib import TTFont
from playwright.sync_api import sync_playwright

here = pathlib.Path(__file__).resolve().parent; out = here.parent.parent / "assets"; (out / "fonts").mkdir(parents=True, exist_ok=True)

css = (here / "vendor" / "fonts.css").read_text(encoding="utf8")
for face in re.findall(r"@font-face\s*{(.*?)}", css, re.S):
    g = lambda k: re.search(k + r"\s*:\s*([^;]+)", face)[1].strip().strip("'\"")
    f = TTFont(io.BytesIO(base64.b64decode(re.search(r"base64,([A-Za-z0-9+/=]+)", face)[1]))); f.flavor = None
    name = f"{g('font-family').replace(' ', '')}-{g('font-weight')}.ttf"; f.save(out / "fonts" / name); print("font", name, "variable" if "fvar" in f else "")

with sync_playwright() as p:
    b = None
    for ch in ("chrome", "msedge"):
        try: b = p.chromium.launch(channel=ch, headless=True); break
        except Exception as e: print(ch, "unavailable:", str(e).splitlines()[0])
    if not b: sys.exit("Chrome or Edge is required to bake")
    pg = b.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.goto((here / "bake.html").as_uri())
    try: info = pg.evaluate("bakeWorld()")
    except Exception as e: sys.exit(f"bake failed: {e}\n{errs}")
    print(json.dumps(info))
    n = info["bytes"]; step = 24 << 20
    with open(out / "world.pak", "wb") as f:
        for o in range(0, n, step): f.write(base64.b64decode(pg.evaluate(f"pakChunk({o},{step})")))
    b.close()
if errs: print("page errors:", errs)
print("wrote", out / "world.pak", (out / "world.pak").stat().st_size >> 20, "MB")
