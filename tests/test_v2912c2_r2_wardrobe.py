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
        assert pack.config["calibration_release"]=="2.9.16-ALPHA2g"
        assert pack.config["insets"]=={"framed":8,"unframed":4}
        assert pack.config["frame_scale"]==1.06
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


def test_c4_frame_trail_and_coat_pixel_order(monkeypatch,tmp_path):
    # Distinct opaque synthetic colours make occlusion deterministic.
    data=fixture_archive()
    monkeypatch.setattr(wardrobe,"PACK_SHA256",sha256(data).hexdigest())
    pack=wardrobe.unpack_pack(data)
    try:
        for directory,key,color in (("frames","ice_frame",(255,0,0,255)),
                                    ("trails","snow_trail",(0,255,0,255))):
            target=tmp_path/"cosmetics"/directory
            target.mkdir(parents=True)
            Image.new("RGBA",(100,100),color).save(target/(key+".png"))
        coat=pack.root/"cosmetics/gear/charcoal_trench_worn.png"
        Image.new("RGBA",(100,100),(0,0,255,255)).save(coat)
        # Replace a single layout for precise overlap and clip checks.
        pack.layouts["framed"]["recruit"]["charcoal_trench"]=[50,75,100,50,.5,.5,0,5]
        outfit={"portrait":"recruit","frame":"ice_frame","coat":"charcoal_trench","trail":"snow_trail"}
        im=wardrobe.render_portrait(pack,tmp_path,outfit,size=100,framed=True)
        assert im.getpixel((2,80))==(255,0,0,255)  # preserved outer frame
        assert im.getpixel((50,80))==(0,0,255,255)  # visible coat above trim
        assert im.getpixel((80,80))==(0,255,0,255)  # trail in front
        assert im.getpixel((50,98))==(255,0,0,255)  # preserved bottom rim
    finally:
        pack.directory.cleanup()


def test_c4_all_real_frames_and_trails(monkeypatch,tmp_path):
    from pathlib import Path
    data=fixture_archive()
    monkeypatch.setattr(wardrobe,"PACK_SHA256",sha256(data).hexdigest())
    pack=wardrobe.unpack_pack(data)
    art=Path(wardrobe.__file__).parent/"art"/"v290"
    try:
        for profile in pack.fit:
            for frame in ("ice_frame","gold_frame","holly_frame"):
                for trail in ("snow_trail","candy_trail"):
                    outfit={"portrait":profile,"frame":frame,"trail":trail,
                            "coat":"charcoal_trench","hat":"midnight_fedora",
                            "eyewear":"round_spectacles","neckwear":"scarf",
                            "footwear":"boots","gloves":"driving_gloves"}
                    im=wardrobe.render_portrait(pack,art,outfit,size=160,framed=True)
                    without=wardrobe.render_portrait(pack,art,{**outfit,"trail":None},size=160,framed=True)
                    assert im.size==(160,160) and im.tobytes()!=without.tobytes()
    finally:
        pack.directory.cleanup()


def test_alpha2_visible_padding_and_hat_fit():
    from snowfall.graphics.wardrobe_calibration import visible_bounds, fit_visible_hat
    im = Image.new("RGBA", (100,100), (0,0,0,0))
    im.paste((255,255,255,255), (25,25,75,75))
    bounds = visible_bounds(im)
    assert bounds == (.25,.25,.75,.75)
    # Transparent top padding must not force unnecessary shrinkage.
    assert fit_visible_hat(50,20,60,60,.5,.5,0,bounds) == (60,60)
    w,h = fit_visible_hat(50,20,60,60,.5,.5,0,(0,0,1,1))
    assert w == h == 36
    # Side edge should be protected while preserving the contact anchor.
    w,h = fit_visible_hat(10,50,60,60,.5,.5,0,(0,0,1,1))
    assert abs(w-16)<.0001 and abs(h-16)<.0001


def test_alpha2_contact_sheet_uses_all_profiles(monkeypatch,tmp_path):
    from snowfall.graphics.wardrobe_contact_sheet import contact_sheet
    data = fixture_archive()
    monkeypatch.setattr(wardrobe,"PACK_SHA256",sha256(data).hexdigest())
    pack = wardrobe.unpack_pack(data)
    try:
        with Image.open(BytesIO(contact_sheet(pack,tmp_path,"midnight_fedora","ice_frame"))) as image:
            assert image.size == (640,1552)
        with pytest.raises(ValueError):
            contact_sheet(pack,tmp_path,"../unknown","ice_frame")
    finally:
        pack.directory.cleanup()


def test_alpha2b_coat_opening_is_front_only():
    from snowfall.graphics.coat_overlays import COLLAR_CUTOUTS, front_only_coat
    from snowfall.graphics.wardrobe_calibration import COATS
    assert set(COLLAR_CUTOUTS) == set(COATS)
    assert len(COLLAR_CUTOUTS) == 7
    original = Image.new("RGBA", (240,320), (30,50,70,255))
    original.putpixel((2,2), (30,50,70,0))
    for key in COLLAR_CUTOUTS:
        front = front_only_coat(original, key)
        x = round(COATS[key][0]*240)
        assert front.size == original.size
        assert front.getpixel((x,0))[3] == 0
        assert front.getpixel((x,32))[3] == 0
        assert front.getpixel((24,32)) == original.getpixel((24,32))
        assert front.getpixel((216,32)) == original.getpixel((216,32))
        assert front.getpixel((x,224)) == original.getpixel((x,224))
        assert front.getpixel((2,2))[3] == 0
        assert front.convert("RGB").tobytes() == original.convert("RGB").tobytes()
        assert all(a <= b for a,b in zip(front.getchannel("A").getdata(),
                                         original.getchannel("A").getdata()))
        assert original.getpixel((x,0))[3] == 255


def test_alpha2b_only_worn_coats_change_in_verified_pack(monkeypatch):
    from snowfall.graphics.coat_overlays import COLLAR_CUTOUTS
    data = fixture_archive()
    monkeypatch.setattr(wardrobe,"PACK_SHA256",sha256(data).hexdigest())
    pack = wardrobe.unpack_pack(data)
    try:
        with ZipFile(BytesIO(data)) as archive:
            for key in COLLAR_CUTOUTS:
                product = "cosmetics/gear/"+key+".png"
                worn = "cosmetics/gear/"+key+"_worn.png"
                assert (pack.root/product).read_bytes() == archive.read(product)
                with Image.open(pack.root/worn) as front:
                    assert front.size == (16,16)
                    assert min(front.getchannel("A").getdata()) < 255
                    assert max(front.getchannel("A").getdata()) == 255
            for slot,keys in pack.slots.items():
                if slot == "coat":
                    continue
                for key in keys:
                    for suffix in ("","_worn"):
                        name = "cosmetics/gear/"+key+suffix+".png"
                        assert (pack.root/name).read_bytes() == archive.read(name)
    finally:
        pack.directory.cleanup()


def test_alpha2c_six_scarves_only_and_both_frame_modes(monkeypatch):
    from snowfall.graphics import wardrobe_calibration as calibration
    data = fixture_archive()
    monkeypatch.setattr(wardrobe,"PACK_SHA256",sha256(data).hexdigest())
    pack = wardrobe.unpack_pack(data)
    try:
        corrected = calibration.build_layouts(pack)
        keys = calibration.EXPANDED_SCARVES
        assert len(keys) == 6
        assert keys == set(pack.slots["neckwear"]) - {"scarf","silk_cravat"}
        assert len(calibration.SCARF_PROFILE_FIT) == 10
        monkeypatch.setattr(calibration,"EXPANDED_SCARVES",frozenset())
        original = calibration.build_layouts(pack)
        for mode, profiles in corrected.items():
            assert len(profiles) == 16
            scale = 1-2*calibration.INSETS[mode]/100
            for style, items in profiles.items():
                dx,dy,multiplier,da = calibration.SCARF_PROFILE_FIT.get(
                    style, calibration.SCARF_PROVISIONAL_FIT)
                for item, placement in items.items():
                    before = original[mode][style][item]
                    if item not in keys:
                        assert placement == before
                        continue
                    assert placement[0] == pytest.approx(before[0]+dx*scale,abs=.0002)
                    assert placement[1] == pytest.approx(before[1]+dy*scale,abs=.0002)
                    assert placement[2] == pytest.approx(before[2]*multiplier,abs=.0002)
                    assert placement[3] == pytest.approx(before[3]*multiplier,abs=.0002)
                    assert placement[4:6] == before[4:6]
                    assert placement[6] == pytest.approx(before[6]+da,abs=.0002)
                    assert placement[7] == before[7] == 7
    finally:
        pack.directory.cleanup()


def test_alpha2d_hat_geometry_and_non_hat_preservation(monkeypatch):
    from snowfall.graphics import wardrobe_calibration as calibration
    from math import cos, sin, radians
    data = fixture_archive()
    monkeypatch.setattr(wardrobe,"PACK_SHA256",sha256(data).hexdigest())
    pack = wardrobe.unpack_pack(data)
    try:
        corrected = calibration.build_layouts(pack)
        assert set(calibration.HAT_ITEM_FIT) == set(pack.slots["hat"])
        assert len(calibration.HAT_ITEM_FIT) == 8
        assert len(calibration.HAT_PROFILE_FIT) == 12
        item_fits = calibration.HAT_ITEM_FIT
        pose_fits = calibration.HAT_PROFILE_FIT
        provisional = calibration.HAT_PROVISIONAL_FIT
        monkeypatch.setattr(calibration,"HAT_ITEM_FIT",{})
        monkeypatch.setattr(calibration,"HAT_PROFILE_FIT",{})
        monkeypatch.setattr(calibration,"HAT_PROVISIONAL_FIT",(0,0,1,0))
        original = calibration.build_layouts(pack)
        for mode, profiles in corrected.items():
            scale = 1-2*calibration.INSETS[mode]/100
            for style, items in profiles.items():
                pdx,pdy,_,pa = pose_fits.get(style,provisional)
                for key, placement in items.items():
                    before = original[mode][style][key]
                    if key not in item_fits:
                        assert placement == before
                        continue
                    idx,idy,_,ia = item_fits[key]
                    x,y,w,h,ax,ay,angle,z = placement
                    assert x == pytest.approx(before[0]+(idx+pdx)*scale,abs=.0002)
                    assert y == pytest.approx(before[1]+(idy+pdy)*scale,abs=.0002)
                    assert angle == pytest.approx(before[6]+ia+pa,abs=.0002)
                    assert placement[4:6] == before[4:6]
                    assert w > 0 and h > 0 and z == 6
                    # Fully opaque synthetic fixture: every corner must
                    # remain inside the protected top and horizontal margins.
                    theta = radians(angle)
                    for u in (0,1):
                        for v in (0,1):
                            px = x+(u-ax)*w*cos(theta)-(v-ay)*h*sin(theta)
                            py = y+(u-ax)*w*sin(theta)+(v-ay)*h*cos(theta)
                            assert 1.99 <= px <= 98.01
                            assert py >= 1.99
    finally:
        pack.directory.cleanup()


def test_alpha2d_outline_avoids_empty_corner_shrinkage():
    from snowfall.graphics.wardrobe_calibration import (
        visible_bounds, visible_outline, fit_visible_hat)
    from PIL import ImageDraw
    image = Image.new("RGBA",(100,100))
    ImageDraw.Draw(image).polygon(
        [(50,0),(99,50),(50,99),(0,50)],fill=(255,255,255,255))
    bounds = visible_bounds(image)
    old_w,_ = fit_visible_hat(50,30,60,60,.5,.5,45,bounds)
    new_w,new_h = fit_visible_hat(50,30,60,60,.5,.5,45,bounds,
                                   visible_outline(image))
    assert new_w > old_w
    assert new_w == new_h


def test_alpha2e_lapel_only_lowered_in_both_modes(monkeypatch):
    from snowfall.graphics import wardrobe_calibration as calibration
    data = fixture_archive()
    monkeypatch.setattr(wardrobe,"PACK_SHA256",sha256(data).hexdigest())
    pack = wardrobe.unpack_pack(data)
    try:
        corrected = calibration.build_layouts(pack)
        keys = calibration.LAPEL_ITEMS
        assert len(keys) == 7
        assert keys == set(pack.slots["accessory"]) - {
            "silver_tie_clip", "brass_pocket_watch"}
        assert len(calibration.LAPEL_PROFILE_FIT) == 12
        monkeypatch.setattr(calibration,"LAPEL_ITEMS",frozenset())
        original = calibration.build_layouts(pack)
        checked = 0
        for mode, profiles in corrected.items():
            assert len(profiles) == 16
            scale = 1-2*calibration.INSETS[mode]/100
            for style, items in profiles.items():
                dx,dy = calibration.LAPEL_PROFILE_FIT.get(
                    style, calibration.LAPEL_PROVISIONAL_FIT)
                for item, placement in items.items():
                    before = original[mode][style][item]
                    if item not in keys:
                        assert placement == before
                        continue
                    assert placement[0] == pytest.approx(before[0]+dx*scale,abs=.0002)
                    assert placement[1] == pytest.approx(before[1]+dy*scale,abs=.0002)
                    assert placement[1] > before[1]
                    assert placement[2:] == before[2:]
                    assert placement[7] == 8
                    assert 0 < placement[0] < 100 and 0 < placement[1] < 100
                    checked += 1
        assert checked == 224
    finally:
        pack.directory.cleanup()


def test_alpha2f_studio_export_validation_and_shared_layout(monkeypatch):
    from snowfall.graphics.wardrobe_studio import (
        BASE, validate_export, apply_overrides, adjusted_placement)
    data = fixture_archive()
    monkeypatch.setattr(wardrobe,"PACK_SHA256",sha256(data).hexdigest())
    pack = wardrobe.unpack_pack(data)
    try:
        original = pack.base_layouts
        assert len(pack.studio_overrides) == 120
        pair = "recruit:midnight_fedora"
        exported = {"schema":1,"base":BASE,"pairs":{pair:[2,-3,1.1,-6]}}
        pairs = validate_export(exported,pack)
        corrected = apply_overrides(original,pairs,{"framed":8,"unframed":4})
        for mode,inset in (("framed",8),("unframed",4)):
            before = original[mode]["recruit"]["midnight_fedora"]
            after = corrected[mode]["recruit"]["midnight_fedora"]
            assert after == adjusted_placement(before,[2,-3,1.1,-6],inset)
            assert after[0] > before[0] and after[1] < before[1]
            assert after[2] == pytest.approx(before[2]*1.1,abs=.0001)
            assert after[6] == pytest.approx(before[6]-6,abs=.0001)
            assert corrected[mode]["recruit_f"] == original[mode]["recruit_f"]
            assert corrected[mode]["recruit"]["scarf"] == original[mode]["recruit"]["scarf"]
        assert original == pack.base_layouts
        for invalid in ({"schema":1,"base":"wrong","pairs":{}},
                        {"schema":1,"base":BASE,"pairs":{"unknown:scarf":[0,0,1,0]}},
                        {"schema":1,"base":BASE,"pairs":{pair:[0,0,float("nan"),0]}},
                        {"schema":1,"base":BASE,"pairs":{pair:[20,0,1,0]}},
                        {"schema":1,"base":BASE,"pairs":{"recruit:charcoal_trench":[0,0,1,5]}}):
            with pytest.raises(ValueError):
                validate_export(invalid,pack)
    finally:
        pack.directory.cleanup()


def test_alpha2g_approved_scarf_transfers_match_geometry(monkeypatch):
    from snowfall.graphics import wardrobe_calibration as calibration
    from snowfall.graphics.wardrobe_studio import adjusted_placement, validate_export, BASE
    data = fixture_archive()
    monkeypatch.setattr(wardrobe,"PACK_SHA256",sha256(data).hexdigest())
    pack = wardrobe.unpack_pack(data)
    try:
        approved = pack.studio_overrides
        assert len(approved) == 120
        assert approved["recruit:scarf"] == [-1,3.75,1.41,5.5]
        assert approved["winter_socialite_f:scarf"] == [-5.25,-1,1.42,0]
        assert approved["frost_spectre:midnight_fedora"] == [-1.75,4.25,1.05,-10]
        assert sum(key.endswith(":midnight_fedora") for key in approved) == 8
        assert sum(key.endswith(":scarf") for key in approved) == 16
        for mode, inset in calibration.INSETS.items():
            for profile, items in pack.layouts[mode].items():
                reference = items["scarf"]
                for key in calibration.EXPANDED_SCARVES:
                    target = items[key]
                    # Same contact point, width and tilt; each PNG keeps its
                    # native aspect ratio and original source anchor.
                    for index in (0,1,2,6):
                        assert target[index] == pytest.approx(reference[index],abs=.005)
                    before = pack.base_layouts[mode][profile][key]
                    assert target[4:6] == before[4:6]
                    assert target[3]/target[2] == pytest.approx(before[3]/before[2],abs=.0001)
                    assert target[7] == 7
                for key in items:
                    pair = profile+":"+key
                    before = pack.base_layouts[mode][profile][key]
                    if pair not in approved:
                        assert items[key] == before
                    elif key in ("scarf","midnight_fedora"):
                        assert items[key] == adjusted_placement(before,approved[pair],inset)
        assert validate_export({"schema":1,"base":BASE,"pairs":{
            "recruit:cranberry_scarf":[0,0,1.6,0]}},pack)
        with pytest.raises(ValueError):
            validate_export({"schema":1,"base":BASE,"pairs":{
                "recruit:midnight_fedora":[0,0,1.6,0]}},pack)
    finally:
        pack.directory.cleanup()
