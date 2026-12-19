"""Read-only, checksum-pinned R2 wardrobe pack. No DB or game mutations."""
from __future__ import annotations

from dataclasses import dataclass
from functools import cached_property, lru_cache
from hashlib import sha256
from io import BytesIO
import json
import logging
import os
from pathlib import Path
from math import radians, cos, sin
import tempfile
from urllib.parse import urlsplit
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
from zipfile import ZipFile

from PIL import Image, ImageOps
from snowfall.graphics.coat_overlays import prepare_front_coats
from snowfall.graphics.wardrobe_studio import load_overrides, apply_overrides, BASE as STUDIO_BASE
from snowfall.graphics.wardrobe_calibration import build_layouts, INSETS, FRAME_SCALE, COAT_WINDOW, TRAIL_Z, CALIBRATION_RELEASE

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

    @cached_property
    def base_layouts(self):
        return build_layouts(self)

    @cached_property
    def studio_overrides(self):
        return load_overrides(self)

    @cached_property
    def layouts(self):
        return apply_overrides(self.base_layouts, self.studio_overrides, INSETS)

    @property
    def config(self):
        return {"fit": self.fit, "keys": sorted(k for keys in self.slots.values() for k in keys),
                "prefix": PREFIX, "layouts": self.layouts, "calibration_release": CALIBRATION_RELEASE, "insets": INSETS,
                "frame_scale": FRAME_SCALE, "coat_window": COAT_WINDOW, "trail_z": TRAIL_Z,
                "studio_base": STUDIO_BASE, "studio_overrides": self.studio_overrides,
                "studio_base_layouts": self.base_layouts if self.studio_overrides else None}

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
            # Derive worn fronts only after verification of the original ZIP.
            prepare_front_coats(root, slots["coat"])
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
                   "Unexpected wardrobe catalogue", "Unexpected coat catalogue", "Incomplete portrait calibration",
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

def _composite_measured(canvas, source, placement, *, clip=None):
    """Inverse affine mapping uses the same anchor and angle as browser CSS."""
    x,y,w,h,ax,ay,angle,_ = placement
    x,y,w,h = (v * canvas.width / 100 for v in (x,y,w,h))
    theta = radians(angle)
    c, s = cos(theta), sin(theta)
    sw, sh = source.size
    coeff = (c*sw/w, s*sw/w, ax*sw-(c*x+s*y)*sw/w,
             -s*sh/h, c*sh/h, ay*sh-(-s*x+c*y)*sh/h)
    layer = source.transform(canvas.size, Image.Transform.AFFINE, coeff,
                             Image.Resampling.BICUBIC)
    if clip:
        left,top,right,bottom = (round(v*canvas.width/100) for v in clip)
        visible = layer.crop((left,top,right,bottom))
        layer = Image.new("RGBA", canvas.size)
        layer.paste(visible, (left,top))
    canvas.alpha_composite(layer)


def render_portrait(pack, art, equipped, *, size=263, framed=False):
    art = Path(art)
    style = equipped.get("portrait") or "recruit"
    if style not in pack.fit:
        style = "recruit"
    filename = style if style.endswith("_f") else style + "_m"
    mode = "framed" if framed else "unframed"
    inset = INSETS[mode] / 100
    pad = round(size * inset)
    canvas = Image.new("RGBA", (size, size), (8, 18, 30, 255))
    with Image.open(pack.root / "portraits" / (filename + ".webp")) as portrait:
        canvas.alpha_composite(ImageOps.fit(portrait.convert("RGBA"), (size-2*pad, size-2*pad), method=RESAMPLE), (pad,pad))
    items = []
    for slot in ORDER:
        key = equipped.get(slot)
        if not key and LEGACY.get(equipped.get("gear")) == slot:
            key = equipped["gear"]
        if key in pack.slots[slot]:
            items.append((key,pack.layouts[mode][style][key]))
    def draw_item(key, placement):
        with Image.open(pack.root / "cosmetics/gear" / (key + "_worn.png")) as src:
            clip = COAT_WINDOW if framed and key in pack.slots["coat"] else None
            _composite_measured(canvas, src.convert("RGBA"), placement, clip=clip)
    frame = equipped.get("frame")
    if framed and frame in ("ice_frame", "gold_frame", "holly_frame"):
        path = art / "cosmetics/frames" / (frame + ".png")
        if path.is_file():
            with Image.open(path) as src:
                extent = round(size*FRAME_SCALE)
                layer = ImageOps.contain(src.convert("RGBA"), (extent,extent), RESAMPLE)
                canvas.alpha_composite(layer, ((size-layer.width)//2,(size-layer.height)//2))
    # All wearable body layers are above the frame. Coat is clipped to
    # the shared safe window to retain the outer decorative rim.
    for key, placement in sorted(items,key=lambda item:item[1][-1]):
        if placement[-1] < TRAIL_Z:
            draw_item(key, placement)
    trail = equipped.get("trail")
    if trail in ("snow_trail", "candy_trail"):
        path = art / "cosmetics/trails" / (trail + ".png")
        if path.is_file():
            display = any(p[-1] > TRAIL_Z for _,p in items)
            x,y,w = (54,66,27) if display else (66,61,30)
            with Image.open(path) as src:
                layer = ImageOps.contain(src.convert("RGBA"), (round(size*w/100),round(size*w/100)), RESAMPLE)
                canvas.alpha_composite(layer, (round(size*x/100),round(size*y/100)))
    for key, placement in sorted(items,key=lambda item:item[1][-1]):
        if placement[-1] > TRAIL_Z:
            draw_item(key, placement)
    return canvas
