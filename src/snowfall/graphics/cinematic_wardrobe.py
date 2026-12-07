"""Read-only, checksum-pinned R2 wardrobe pack. No DB or game mutations."""
from __future__ import annotations

from dataclasses import dataclass
from functools import lru_cache
from hashlib import sha256
from io import BytesIO
import json
import logging
import os
from pathlib import Path
import tempfile
from urllib.parse import urlsplit
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
from zipfile import ZipFile

from PIL import Image, ImageOps

LOG = logging.getLogger(__name__)
ENV_KEY = "SNOWFALL_WARDROBE_PACK_URL"
PACK_SHA256 = "3e075ac7b20236462aa947201ac02f1a30f50117219ee31518dbbc75331741a7"
MAX_BYTES = 32 * 1024 * 1024
ORDER = ("coat", "footwear", "gloves", "neckwear", "eyewear", "hat", "accessory")
LEGACY = {"goggles": "eyewear", "boots": "footwear", "scarf": "neckwear"}
RESAMPLE = Image.Resampling.LANCZOS
PREFIX = "/art/cinematic-v2912c2"

@dataclass
class WardrobePack:
    directory: tempfile.TemporaryDirectory
    fit: dict
    slots: dict

    @property
    def root(self):
        return Path(self.directory.name)

    @property
    def config(self):
        return {"fit": self.fit, "keys": sorted(k for keys in self.slots.values() for k in keys),
                "prefix": PREFIX}

def unpack_pack(data: bytes) -> WardrobePack:
    # A pinned digest protects the exact approved images and calibration data.
    if len(data) > MAX_BYTES or sha256(data).hexdigest() != PACK_SHA256:
        raise ValueError("Wardrobe archive checksum mismatch")
    with ZipFile(BytesIO(data)) as z:
        entries = z.infolist()
        if len(entries) != 126 or sum(i.file_size for i in entries) > MAX_BYTES:
            raise ValueError("Unexpected wardrobe archive size or count")
        fit = json.loads(z.read("calibration.json"))
        slots = json.loads(z.read("slots.json"))
        keys = {k for v in slots.values() for k in v}
        if set(slots) != set(ORDER) or len(keys) != 50 or len(fit) != 16:
            raise ValueError("Unexpected wardrobe catalogue")
        expected = {"calibration.json", "slots.json"}
        expected |= {f"cosmetics/gear/{k}{suffix}.png" for k in keys for suffix in ("", "_worn")}
        for style in fit:
            name = style if style.endswith("_f") else style + "_m"
            expected.add(f"portraits/{name}.webp")
            if style.startswith(("frost_agent", "railway_courier", "speakeasy_boss", "winter_socialite")):
                expected.add(f"portraits/{name}.png")
            if set(fit[style]) != keys:
                raise ValueError("Incomplete portrait calibration")
        if set(z.namelist()) != expected:
            raise ValueError("Unexpected wardrobe paths")
        # Never extract an arbitrary archive or accept symlinks/executable code.
        directory = tempfile.TemporaryDirectory(prefix="snowfall-wardrobe-")
        try:
            root = Path(directory.name)
            for name in expected:
                dest = root / name
                dest.parent.mkdir(parents=True, exist_ok=True)
                dest.write_bytes(z.read(name))
        except Exception:
            directory.cleanup()
            raise
        return WardrobePack(directory, fit, slots)

@lru_cache(maxsize=4)
def load_pack(url: str = "") -> WardrobePack | None:
    if not url:
        return None
    try:
        parsed = urlsplit(url)
        if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password:
            raise ValueError("Expected an HTTPS asset URL")
        request = Request(url, headers={"User-Agent": "Operation-Snowfall/2.9.12c2 (+wardrobe asset loader)",
                                        "Accept": "application/zip, application/octet-stream, */*",
                                        "Accept-Encoding": "identity"})
        with urlopen(request, timeout=60) as response:
            if urlsplit(response.geturl()).scheme != "https":
                raise ValueError("Insecure asset redirect")
            data = response.read(MAX_BYTES + 1)
        LOG.warning("Wardrobe R2 download complete: bytes=%d sha256=%s", len(data), sha256(data).hexdigest())
        pack = unpack_pack(data)
        LOG.warning("Cinematic wardrobe loaded: 124 images, 16 portraits, 50 wearables")
        return pack
    except HTTPError as exc:
        LOG.warning("Wardrobe R2 download HTTP status=%d; bundled wardrobe retained", exc.code)
    except URLError as exc:
        LOG.warning("Wardrobe R2 connection failed: reason_type=%s; bundled wardrobe retained", type(exc.reason).__name__)
    except ValueError as exc:
        allowed = {"Wardrobe archive checksum mismatch", "Unexpected wardrobe archive size or count",
                   "Unexpected wardrobe catalogue", "Incomplete portrait calibration",
                   "Unexpected wardrobe paths", "Expected an HTTPS asset URL", "Insecure asset redirect"}
        LOG.warning("Wardrobe R2 validation failed: %s; bundled wardrobe retained",
                    str(exc) if str(exc) in allowed else type(exc).__name__)
    except Exception as exc:
        LOG.warning("Wardrobe R2 load failed: exception_type=%s; bundled wardrobe retained", type(exc).__name__)
    return None

def active_pack():
    return load_pack(os.getenv(ENV_KEY, "").strip())

def apply_portrait_names(pack):
    if pack is None:
        return
    from dataclasses import replace
    from snowfall.services.winter_fun import COSMETICS
    for key, name in (("winter_socialite", "Winter Socialite — Pearl"),
                      ("winter_socialite_f", "Winter Socialite — Evening")):
        COSMETICS[key] = replace(COSMETICS[key], name=name)

def render_portrait(pack, art, equipped, *, size=263, framed=False):
    art = Path(art)
    style = equipped.get("portrait") or "recruit"
    if style not in pack.fit:
        style = "recruit"
    filename = style if style.endswith("_f") else style + "_m"
    inset = .10 if framed else .04
    scale = 1 - 2 * inset
    pad = round(size * inset)
    canvas = Image.new("RGBA", (size, size), (8, 18, 30, 255))
    with Image.open(pack.root / "portraits" / (filename + ".webp")) as portrait:
        canvas.alpha_composite(ImageOps.fit(portrait.convert("RGBA"), (size-2*pad, size-2*pad), method=RESAMPLE), (pad,pad))
    trail = equipped.get("trail")
    if trail in ("snow_trail", "candy_trail"):
        path = art / "cosmetics/trails" / (trail + ".png")
        if path.is_file():
            with Image.open(path) as src:
                layer = ImageOps.contain(src.convert("RGBA"), (round(size*.30), round(size*.30)), RESAMPLE)
                canvas.alpha_composite(layer, (round(size*.66), round(size*.61)))
    for slot in ORDER:
        key = equipped.get(slot)
        if not key and LEGACY.get(equipped.get("gear")) == slot:
            key = equipped["gear"]
        if key not in pack.slots[slot]:
            continue
        x,y,w,ax,ay,angle = pack.fit[style][key]
        with Image.open(pack.root / "cosmetics/gear" / (key + "_worn.png")) as src:
            layer = src.convert("RGBA")
            ww = max(1, round(size*w/100*scale))
            hh = max(1, round(layer.height*ww/layer.width))
            layer = layer.resize((ww,hh), RESAMPLE)
        rot = layer.rotate(-angle, resample=Image.Resampling.BICUBIC, expand=True)
        xx = round(size*(inset+x/100*scale)-ww*ax-(rot.width-ww)/2)
        yy = round(size*(inset+y/100*scale)-hh*ay-(rot.height-hh)/2)
        canvas.alpha_composite(rot, (xx,yy))
    return canvas
