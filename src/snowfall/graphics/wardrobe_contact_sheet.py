"""Read-only contact sheets from the actual loaded cinematic wardrobe archive."""
from io import BytesIO

from PIL import Image, ImageDraw

from snowfall.graphics.cinematic_wardrobe import render_portrait


def contact_sheet(pack, art, item, frame):
    slot = next((s for s, keys in pack.slots.items() if item in keys), None)
    if slot is None or frame not in ("ice_frame", "gold_frame", "holly_frame"):
        raise ValueError("Unknown wardrobe item or frame")
    # Each pair is the same portrait, item and geometry, without/with frame.
    tile, label, columns = 160, 34, 4
    styles = list(pack.fit)
    rows = (len(styles)*2+columns-1)//columns
    canvas = Image.new("RGB", (columns*tile, rows*(tile+label)), "#152534")
    draw = ImageDraw.Draw(canvas)
    for index, style in enumerate(styles):
        for framed in (False, True):
            i = index*2+int(framed)
            x, y = (i%columns)*tile, (i//columns)*(tile+label)
            outfit = {"portrait": style, slot: item}
            if framed:
                outfit["frame"] = frame
            portrait = render_portrait(pack, art, outfit, size=tile, framed=framed)
            canvas.paste(portrait.convert("RGB"), (x,y))
            draw.text((x+4,y+tile+2), style, fill="#ffffff")
            draw.text((x+4,y+tile+16), frame if framed else "unframed", fill="#c8dce5")
    out = BytesIO()
    canvas.save(out, format="PNG")
    return out.getvalue()
