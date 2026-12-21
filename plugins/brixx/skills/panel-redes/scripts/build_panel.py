#!/usr/bin/env python3
"""Genera el panel de redes (HTML autocontenido) de una marca.
Uso: python3 -I build_panel.py config.json salida.html
Las rutas de imagen del config son relativas a la carpeta del config.
Un post puede ser carrusel (`slides`: lista de imágenes; `img` es la tapa) o reel (`video`: mp4; `img` es la tapa).
Las imágenes van dentro del HTML; los videos se copian al lado de la salida (carpeta `<salida>-videos/`)."""
import sys, json, base64, io, os, shutil
from pathlib import Path
from PIL import Image

HERE = Path(__file__).resolve().parent.parent

def b64img(path, w, q=80):
    im = Image.open(path)
    if im.mode in ("RGBA", "LA", "P") and str(path).lower().endswith(".png") and w == 0:
        return "data:image/png;base64," + base64.b64encode(Path(path).read_bytes()).decode()
    im = im.convert("RGB")
    if w and im.width > w:
        im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    b = io.BytesIO(); im.save(b, "JPEG", quality=q)
    return "data:image/jpeg;base64," + base64.b64encode(b.getvalue()).decode()

def main(cfg_path, out):
    cp = Path(cfg_path).resolve(); base = cp.parent
    c = json.load(open(cp, encoding="utf-8"))
    posts = []
    n_total = len(c["posts"])
    for p in c["posts"]:
        q = dict(p)
        q["img"] = b64img(base / p["img"], 720)
        if p.get("slides"):
            q["slides"] = [b64img(base / x, 720) for x in p["slides"]]
        if p.get("video"):
            vdir = Path(out).with_name(Path(out).stem + "-videos")
            vdir.mkdir(exist_ok=True)
            shutil.copy(base / p["video"], vdir / Path(p["video"]).name)
            q["video"] = f"{vdir.name}/{Path(p['video']).name}"
        q["seq"] = n_total + 1 - p["n"]        # n=1 es el más nuevo
        q.setdefault("date", c.get("default_date"))
        posts.append(q)
    snap = c.get("snapshot", {})
    cfgjs = {
        "EST": c["est"], "HK": c["hooks"],
        "SNAP": {"at": snap.get("at", ""), "d": snap.get("likes_comments", {})},
        "nonService": c.get("nonService", []),
        "COMP": c.get("competencia"),
    }
    col = c["colors"]
    t = (HERE / "assets" / "panel_template.html").read_text(encoding="utf-8")
    font = "data:font/woff2;base64," + base64.b64encode((HERE / "assets" / "dm-sans.woff2").read_bytes()).decode()
    logo = b64img(base / c["logo"], 0)
    photo = b64img(base / c["hero_photo"], 720)
    rep = {"__DATA__": json.dumps(posts, ensure_ascii=False), "__CFG__": json.dumps(cfgjs, ensure_ascii=False),
           "__LOGO__": logo, "__PHOTO__": photo, "__FONT__": font,
           "__BRAND__": c["brand"], "__HANDLE__": c["handle"], "__TAGLINE__": c["tagline"], "__KEY__": c["key"],
           "__GOLD__": col["gold"], "__GOLD2__": col["gold2"], "__GOLDD__": col["goldd"],
           "__DARK__": col["dark"], "__INK__": col["ink"], "__CREAM__": col["cream"]}
    for k, v in rep.items():
        t = t.replace(k, v)
    left = [k for k in rep if k in t]
    assert not left, f"placeholders sin reemplazar: {left}"
    Path(out).write_text(t, encoding="utf-8")
    print(f"OK {out} ({len(t)//1000} KB, {n_total} posts)")

if __name__ == "__main__":
    if len(sys.argv) != 3: sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
