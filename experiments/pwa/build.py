"""Create an isolated static demo artifact from the tested persistence experiment.

No deployment; requires npm-installed, pinned Dexie. Copies only runtime assets
and upstream license notices, not test dependencies, repository data or secrets.
"""
from pathlib import Path
import hashlib
import json
import shutil
import struct
import zlib

here = Path(__file__).resolve().parent
source = here.parent / "persistence"
vendor = source / "node_modules" / "dexie"
dist = here / "dist"

def png(size):
    # Original geometric sound-wave icon, RGBA, safe opaque background.
    bg, fg = (48, 38, 63, 255), (220, 193, 247, 255)
    bars = [(0.23, 0.16), (0.365, 0.34), (0.5, 0.54), (0.635, 0.34), (0.77, 0.16)]
    rows = bytearray()
    for y in range(size):
        rows.append(0)
        for x in range(size):
            fx, fy = (x + 0.5) / size, (y + 0.5) / size
            on = any(abs(fx-cx) <= 0.027 and abs(fy-0.5) <= h/2 for cx,h in bars)
            rows.extend(fg if on else bg)
    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag+data)&0xffffffff)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB",size,size,8,6,0,0,0)) + chunk(b"IDAT",zlib.compress(rows,9)) + chunk(b"IEND",b"")

def write(name, text):
    (dist / name).write_text(text, encoding="utf-8")

if json.loads((vendor / "package.json").read_text(encoding="utf-8"))["version"] != "4.4.7":
    raise RuntimeError("Unexpected Dexie version")
# Fail closed if license or notice is absent from the installed package.
for required in ("dist/dexie.mjs", "LICENSE", "NOTICE"):
    if not (vendor / required).is_file():
        raise RuntimeError("Missing Dexie distribution asset: " + required)
if dist.exists():
    shutil.rmtree(dist)
dist.mkdir()
(dist / "vendor").mkdir()
for name in ("integrated.mjs", "ledger.mjs", "playback.mjs", "normalize.mjs", "delivery.mjs", "replay.mjs", "commands.mjs", "recognition.mjs", "feedback.mjs", "cohost-faq.mjs", "cohost-announcements.mjs", "cohost-speech-plan.mjs", "cohost-journal.mjs", "cohost-answer.mjs", "cohost-idle.mjs", "pronunciation.mjs"):
    shutil.copyfile(source / name, dist / name)
shutil.copyfile(vendor / "dist/dexie.mjs", dist / "vendor/dexie.mjs")
for name in ("LICENSE", "NOTICE"):
    shutil.copyfile(vendor / name, dist / ("DEXIE-" + name + ".txt"))
html = (source / "integrated.html").read_text(encoding="utf-8")
old = "./node_modules/dexie/dist/dexie.mjs"
if html.count(old) != 1:
    raise RuntimeError("Unexpected demo import map")
html = html.replace(old, "./vendor/dexie.mjs").replace("../cohost/index.html", "./cohost/index.html")
(dist / "cohost").mkdir()
cohost = here.parent / "cohost"
write("cohost/index.html", (cohost / "index.html").read_text(encoding="utf-8").replace("../persistence/integrated.html", "../index.html"))
write("cohost/cohost-setup.mjs", (cohost / "cohost-setup.mjs").read_text(encoding="utf-8").replace("../persistence/", "../"))
html = html.replace("</head>", """<link rel="manifest" href="./manifest.webmanifest">
<link rel="apple-touch-icon" href="./icon-180.png">
<meta name="theme-color" content="#30263f">
</head>""")
html = html.replace("</main>", """<section class="panel" data-view="help" aria-labelledby="install-heading"><p class="eyebrow">Installation</p>
<h2 id="install-heading">Install Nooir Live</h2>
<p>On iPhone or iPad, open Safari, use Share and Add to Home Screen. On Android, look for Install app or Add to Home Screen in your browser menu. On supported desktop browsers, use the browser install option. Installation support varies by browser.</p>
<p id="network" role="status">Checking network…</p>
<p id="offline" role="status">Checking offline support…</p>
<p>Offline mode is for the simulator only, with locally available voices. No LIVE connection. If a new app version is available, close the demo after pausing playback and reopen it; updates do not force a reload.</p>
<p><a href="./DEXIE-LICENSE.txt">Dexie license</a> · <a href="./DEXIE-NOTICE.txt">Dexie notice</a></p>
</section>
<script type="module" src="./pwa.mjs"></script></main>""")
write("index.html", html)
shutil.copyfile(here / "pwa.mjs", dist / "pwa.mjs")
for size in (180,192,512):
    (dist / f"icon-{size}.png").write_bytes(png(size))
manifest = {
    "id":"./", "name":"Nooir Live — demo", "short_name":"Nooir Live",
    "start_url":"./index.html", "scope":"./", "display":"standalone",
    "background_color":"#30263f", "theme_color":"#30263f",
    "icons":[{"src":f"./icon-{s}.png","sizes":f"{s}x{s}","type":"image/png","purpose":"any"} for s in (192,512)]
}
write("manifest.webmanifest", json.dumps(manifest,indent=2)+"\n")
assets = sorted("./"+p.relative_to(dist).as_posix() for p in dist.rglob("*") if p.is_file())
template = (here / "sw.template.js").read_text(encoding="utf-8")
digest = hashlib.sha256(template.encode())
for asset in assets:
    digest.update(asset.encode()+b"\0"+(dist / asset[2:]).read_bytes())
write("sw.js",template.replace("__SHELL_VERSION__",digest.hexdigest()).replace("__SHELL_ASSETS__",json.dumps(assets)))
print("Built",len(assets),"precache assets plus service worker in",dist)
