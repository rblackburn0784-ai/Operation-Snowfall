"""Front-only worn coat overlays.

Remove the rear collar/inner throat panel from the checksum-verified worn
artwork while retaining the shoulders, front lapels and garment silhouette.
All coordinates are source-image fractions, not portrait or viewport pixels.
The source canvas and anchor remain unchanged, so framed/unframed geometry
and the Discord compositor use the same corrected artwork.

These initial aperture profiles are estimated from the ALPHA2 fitting
screenshots and existing coat contact anchors. Visual acceptance of each
actual source image is still required; never describe them as traced masks.
"""
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps

from snowfall.graphics.wardrobe_calibration import COATS

# Left and right mouth half-widths, depth, and narrow lower opening.
# The opening is intentionally top-connected, rather than a hole below an
# intact rear collar. It tapers into the upper chest, retaining front lapels.
COLLAR_CUTOUTS = {
    "fur_collar_coat":     (.180, .155, .245, .035),
    "charcoal_trench":    (.155, .140, .215, .030),
    "crimson_peacoat":    (.155, .145, .220, .030),
    "evergreen_overcoat": (.160, .145, .230, .030),
    "ivory_fur_coat":     (.180, .165, .260, .035),
    "navy_greatcoat":     (.160, .145, .225, .030),
    "gilded_don_coat":    (.185, .155, .255, .035),
}


def front_only_coat(image, key):
    """Return a same-size RGBA overlay; change only the alpha channel."""
    half_left, half_right, depth, tip = COLLAR_CUTOUTS[key]
    centre, anchor_y, _ = COATS[key]
    rgba = image.convert("RGBA")
    width, height = rgba.size
    # The top opening spans the neck contact point and rear collar; its
    # sides narrow towards the upper chest so the outer lapels remain.
    polygon = (
        (centre-half_left, -0.06),
        (centre+half_right, -0.06),
        (centre+half_right, anchor_y),
        (centre+half_right*.72, depth*.72),
        (centre+tip, depth),
        (centre-tip, depth),
        (centre-half_left*.72, depth*.72),
        (centre-half_left, anchor_y),
    )
    cut = Image.new("L", rgba.size, 0)
    ImageDraw.Draw(cut).polygon(
        [(round(x*width), round(y*height)) for x,y in polygon], fill=255)
    # A narrow feather prevents hard pixel steps against the original neck.
    # No colour replacement, scaling, rectangular crop or new opaque pixels.
    cut = cut.filter(ImageFilter.GaussianBlur(max(.5, min(width,height)*.005)))
    rgba.putalpha(ImageChops.multiply(rgba.getchannel("A"), ImageOps.invert(cut)))
    return rgba


def prepare_front_coats(root, coat_keys):
    """Derive all seven worn assets in the private extracted pack only."""
    if set(coat_keys) != set(COLLAR_CUTOUTS):
        raise ValueError("Unexpected coat catalogue")
    for key in coat_keys:
        path = root / "cosmetics" / "gear" / (key+"_worn.png")
        with Image.open(path) as original:
            front = front_only_coat(original, key)
        front.save(path, format="PNG")
