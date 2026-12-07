"""R2 wardrobe bundle loading must be all-or-nothing and opt-in."""
from hashlib import sha256
from io import BytesIO
import json
from zipfile import ZipFile
from PIL import Image
import pytest
from snowfall.graphics import cinematic_wardrobe as wardrobe

def fixture_archive():
    from snowfall.services.winter_fun import COSMETICS, appearance_slot
    slots = {s: [k for k in COSMETICS if appearance_slot(k)==s] for s in wardrobe.ORDER}
    profiles = ["recruit","recruit_f","noir_detective","noir_detective_f",
                "winter_enforcer","winter_enforcer_f","frost_spectre","frost_spectre_f",
                "railway_courier","railway_courier_f","speakeasy_boss","speakeasy_boss_f",
                "winter_socialite","winter_socialite_f","frost_agent","frost_agent_f"]
    keys = [k for values in slots.values() for k in values]
    fit = {p:{k:[50,50,30,.5,.5,0] for k in keys} for p in profiles}
    def image(fmt):
        out = BytesIO()
        Image.new("RGBA", (16,16), (10,20,30,255)).save(out,format=fmt)
        return out.getvalue()
    png, webp = image("PNG"), image("WEBP")
    out = BytesIO()
    with ZipFile(out,"w") as z:
        z.writestr("calibration.json",json.dumps(fit))
        z.writestr("slots.json",json.dumps(slots))
        for key in keys:
            for suffix in ("","_worn"):
                z.writestr(f"cosmetics/gear/{key}{suffix}.png",png)
        for p in profiles:
            name = p if p.endswith("_f") else p+"_m"
            z.writestr(f"portraits/{name}.webp",webp)
            if p.startswith(("railway_courier","speakeasy_boss","winter_socialite","frost_agent")):
                z.writestr(f"portraits/{name}.png",png)
    return out.getvalue()

def test_pack_checksum_and_all_paths(monkeypatch,tmp_path):
    data = fixture_archive()
    with pytest.raises(ValueError,match="checksum"):
        wardrobe.unpack_pack(data)
    monkeypatch.setattr(wardrobe,"PACK_SHA256",sha256(data).hexdigest())
    pack = wardrobe.unpack_pack(data)
    try:
        assert len(pack.fit)==16
        assert len(pack.config["keys"])==50
        assert pack.config["calibration_release"]=="2.9.12c3"
        assert set(pack.layouts)=={"framed","unframed"}
        for mode,profiles in pack.layouts.items():
            assert len(profiles)==16
            for style,items in profiles.items():
                assert len(items)==50
                for key,(x,y,w,h,ax,ay,a,z) in items.items():
                    assert 0<x<100 and 0<y<100 and w>0 and h>0
                    assert 0<=ax<=1 and 0<=ay<=1
                    if key in pack.slots["footwear"]+pack.slots["gloves"]:
                        assert z==10 and y==95 and y-h>=73
                        assert x-w/2>0 and x+w/2<100
                    elif key in pack.slots["eyewear"]+pack.slots["hat"]:
                        assert z>4
        assert pack.layouts["framed"]["recruit"]["round_spectacles"] != pack.layouts["unframed"]["recruit"]["round_spectacles"]
        assert len(list(pack.root.rglob("*.png")))==108
        assert len(list(pack.root.rglob("*.webp")))==16
        for style in pack.fit:
            for slot,keys in pack.slots.items():
                for key in keys:
                    for framed in (False,True):
                        im = wardrobe.render_portrait(pack,tmp_path,{"portrait":style,slot:key},size=64,framed=framed)
                        assert im.mode=="RGBA" and im.size==(64,64)
    finally:
        pack.directory.cleanup()

def test_no_remote_access_when_unconfigured_or_bad_url(monkeypatch):
    wardrobe.load_pack.cache_clear()
    def fail(*args,**kwargs):
        raise AssertionError("network must not be called")
    monkeypatch.setattr(wardrobe,"urlopen",fail)
    assert wardrobe.load_pack("") is None
    assert wardrobe.load_pack("http://example.invalid/a.zip") is None
    wardrobe.load_pack.cache_clear()

def test_remote_archive_fetched_once(monkeypatch):
    wardrobe.load_pack.cache_clear()
    data = fixture_archive()
    monkeypatch.setattr(wardrobe,"PACK_SHA256",sha256(data).hexdigest())
    calls = []
    class FakeResponse(BytesIO):
        def geturl(self): return "https://example.invalid/pack.zip"
    def fetch(url,timeout):
        calls.append(url.full_url)
        assert url.get_header("Accept-encoding") == "identity"
        assert timeout == 60
        return FakeResponse(data)
    monkeypatch.setattr(wardrobe,"urlopen",fetch)
    url="https://example.invalid/pack.zip"
    pack=wardrobe.load_pack(url)
    try:
        assert pack is not None
        assert wardrobe.load_pack(url) is pack
        assert calls==[url]
    finally:
        if pack:
            pack.directory.cleanup()
        wardrobe.load_pack.cache_clear()
