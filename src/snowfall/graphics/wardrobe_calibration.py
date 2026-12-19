"""Measured anchors and visible-art fitting for the pinned cinematic wardrobe."""
from math import atan2, degrees, hypot, radians, sin, cos
from PIL import Image

# Square crop of the actual 530x549 R2 portraits: left/right pupil,
# head centre/brim/width, neck centre/collar/width, shoulder centre/width,
# lapel, tie centre. All coordinates are percentages.
LANDMARKS = {
    'recruit': (48.2,37.0,63.4,40.2,50,28,35,49,65,29,50,94,73,81,56,80),
    'recruit_f': (53.8,40.1,66.6,43.0,52,31,35,53,70,25,49,88,73,85,59,84),
    'noir_detective': (50.2,39.4,64.4,42.2,51,30,34,49,66,29,50,94,73,82,56,81),
    'noir_detective_f': (50.0,40.0,64.6,42.4,52,30,35,53,70,25,49,88,73,85,58,84),
    'winter_enforcer': (46.6,38.8,62.6,42.4,50,29,36,48,66,32,50,98,73,83,55,81),
    'winter_enforcer_f': (51.0,38.6,65.6,41.8,51,29,36,52,71,26,49,92,73,85,58,85),
    'frost_spectre': (49.8,39.2,64.8,41.8,51,29,36,50,68,29,50,96,73,83,56,82),
    'frost_spectre_f': (50.2,42.0,65.2,44.2,51,32,37,53,74,26,49,92,73,87,59,86),
    'railway_courier': (45.8,32.4,61.4,35.2,50,24,35,49,60,32,50,97,73,78,56,76),
    'railway_courier_f': (53.0,33.0,66.0,35.6,51,25,35,52,66,26,49,85,72,82,59,81),
    'speakeasy_boss': (46.2,32.6,62.2,34.8,51,24,35,49,59,31,50,96,73,77,57,75),
    'speakeasy_boss_f': (49.4,32.0,63.8,34.0,51,24,36,53,66,27,49,89,73,81,58,80),
    'frost_agent': (46.6,33.0,61.8,36.4,50,25,35,49,62,31,50,98,73,80,56,78),
    'frost_agent_f': (53.8,30.0,66.6,32.0,51,23,35,52,62,26,49,88,73,79,59,77),
    'winter_socialite': (51.2,34.2,66.4,37.0,51,26,36,52,73,25,49,88,72,87,58,85),
    'winter_socialite_f': (50.6,33.4,66.0,36.0,51,26,36,54,73,25,50,85,72,87,59,85),
}
# Small corrections from reviewing the actual sixteen square crops.
# dx/dy for each pupil, hat x/y/width, collar x/y, and scarf width multiplier.
# Kept separate from the base landmarks so later fitting corrections are auditable.
REFINEMENTS = {
    'recruit': (0,.2,-.4,0,1,1,1.02,1,-1,1.00),
    'recruit_f': (-.5,0,-.3,-.3,1,1,1.05,1,-1,.98),
    'noir_detective': (.2,.2,-.3,-.2,1,.5,1.02,1,-1,1.00),
    'noir_detective_f': (.2,-.2,-.4,0,1,.8,1.04,1,-1,.98),
    'winter_enforcer': (.2,0,-.4,-.2,1,1,1.04,1,-1,1.02),
    'winter_enforcer_f': (.2,.3,-.3,-.2,1,.8,1.03,1,-1,.98),
    'frost_spectre': (0,-.2,-.5,0,1,.7,1.03,1,-1,1.00),
    'frost_spectre_f': (.3,-.3,-.3,0,1,1,1.04,1,-1,.98),
    'railway_courier': (.3,0,-.4,-.2,1,.6,1.04,1,-1,1.02),
    'railway_courier_f': (-.3,-.2,-.2,0,1,.8,1.04,1,-1,.98),
    'speakeasy_boss': (.2,-.2,-.4,0,1,.6,1.03,1,-1,1.01),
    'speakeasy_boss_f': (.2,0,-.3,-.2,1,.8,1.03,1,-1,.98),
    'frost_agent': (.2,0,-.4,-.2,1,.7,1.04,1,-1,1.01),
    'frost_agent_f': (-.3,-.2,-.3,0,1,.8,1.05,1,-1,.98),
    'winter_socialite': (.1,-.2,-.4,0,1,.8,1.03,1,-2,1.00),
    'winter_socialite_f': (.2,-.2,-.4,0,1,.8,1.03,1,-2,.98),
}
CALIBRATION_RELEASE = '2.9.16-ALPHA2f'
INSETS = {'unframed':4, 'framed':8}
FRAME_SCALE = 1.06
COAT_WINDOW = (6, 5, 94, 95)
TRAIL_Z = 9
# Source-image lens centres (fractions). Fit both pupils and subtract the
# native image slope instead of applying the same rotation to every item.
LENSES = {
    'goggles': (.275,.55,.765,.55), 'round_spectacles': (.245,.49,.755,.49),
    'tortoise_spectacles': (.25,.51,.75,.51), 'silver_aviators': (.255,.51,.755,.51),
    'snow_blind_goggles': (.26,.54,.75,.55),
}
# Brim/cap contact point, head-width multiplier, forehead offset, native slope correction.
HATS = {
    'midnight_fedora': (.51,.61,1.38,0,0), 'santa_cap': (.63,.34,1.13,0,3),
    'ivory_fedora': (.53,.59,1.40,0,6), 'burgundy_cloche': (.55,.81,1.12,2,12),
    'emerald_beret': (.58,.78,1.23,1,16), 'frost_trilby': (.54,.76,1.37,0,14),
    'midnight_top_hat': (.52,.55,1.30,0,3), 'gilded_crown': (.53,.44,1.15,0,2),
}
COATS = {
    'fur_collar_coat': (.55,.09,1.08), 'charcoal_trench': (.54,.09,1.07),
    'crimson_peacoat': (.51,.09,1.06), 'evergreen_overcoat': (.54,.09,1.07),
    'ivory_fur_coat': (.51,.10,1.07), 'navy_greatcoat': (.52,.08,1.08),
    'gilded_don_coat': (.55,.09,1.05),
}
SCARVES = {
    'scarf': (.48,.16,1.17), 'cranberry_scarf': (.48,.16,1.17),
    'evergreen_scarf': (.49,.16,1.19), 'ivory_scarf': (.49,.15,1.18),
    'midnight_scarf': (.49,.15,1.17), 'plaid_scarf': (.48,.17,1.18),
    'silk_cravat': (.52,.16,.76), 'aurora_scarf': (.48,.16,1.19),
}
JEWELS = {'brass_pocket_watch':13,'holly_brooch':9,'crystal_lapel_pin':7,
          'gutter_club_badge':10,'candy_cane_pin':7,'silver_tie_clip':11,
          'ruby_brooch':9,'pearl_pin':8,'diamond_snowflake':9}
LAYERS = {'coat':5,'hat':6,'neckwear':7,'eyewear':8,'accessory':8,'gloves':10,'footwear':10}


# Audited per-portrait/item corrections in square-crop percentage units:
# (dx, dy, scale, rotation_delta). Leave unmeasured pairs at their original anchors.
PAIR_REFINEMENTS = {}

# ALPHA2e: lower decorative lapel pieces, independent of neckwear and
# tie/pocket accessories. Offsets are estimated from the three supplied
# contact sheets, in square-crop percentage coordinates. The slightly
# inward shift follows the visible lapel rather than the shoulder seam.
LAPEL_ITEMS = frozenset({
    "holly_brooch", "crystal_lapel_pin", "gutter_club_badge",
    "candy_cane_pin", "ruby_brooch", "pearl_pin", "diamond_snowflake",
})
# (horizontal shift, vertical shift); preserve artwork size and angle.
LAPEL_PROFILE_FIT = {
    "recruit":           (-1.5, 4.0),
    "recruit_f":         (-1.5, 3.5),
    "noir_detective":    (-1.5, 4.0),
    "noir_detective_f":  (-1.5, 3.5),
    "winter_enforcer":   (-1.0, 4.5),
    "winter_enforcer_f": (-1.5, 4.0),
    "frost_spectre":     (-1.5, 4.0),
    "frost_spectre_f":   (-1.5, 3.0),
    "railway_courier":   (-1.0, 4.0),
    "railway_courier_f": (-1.0, 3.5),
    "speakeasy_boss":    (-1.0, 4.0),
    "speakeasy_boss_f":  (-1.0, 3.5),
}
# Remaining portraits are not visible in the supplied sheets.
LAPEL_PROVISIONAL_FIT = (-1.0, 3.0)


# ALPHA2c: six expanded scarves only. The original worn scarf and silk
# cravat retain their existing fits. The contact sheets show ten profiles;
# offsets below are visual estimates in the square portrait crop, not
# remeasured source-image landmarks. Preserve the item-specific native
# anchors in SCARVES. Use a conservative provisional fit for the six
# profiles below the supplied screenshots.
EXPANDED_SCARVES = frozenset({
    "cranberry_scarf", "evergreen_scarf", "ivory_scarf",
    "midnight_scarf", "plaid_scarf", "aurora_scarf",
})
# (rightward correction %, downward correction %, width factor, angle delta)
SCARF_PROFILE_FIT = {
    "recruit":           (2.5, 1.0, .94, -1.0),
    "recruit_f":         (3.0, 1.0, .94, -1.0),
    "noir_detective":    (2.5, 1.0, .95, -1.0),
    "noir_detective_f":  (3.0, 1.0, .94, -1.0),
    "winter_enforcer":  (2.0, 1.5, .96, -1.5),
    "winter_enforcer_f":(3.0, 1.0, .94, -1.0),
    "frost_spectre":     (2.5, 1.0, .95, -1.0),
    "frost_spectre_f":   (3.0,  .5, .94, -1.0),
    "railway_courier":   (2.0, 1.5, .96, -1.5),
    "railway_courier_f": (2.5, 1.0, .95, -1.0),
}
SCARF_PROVISIONAL_FIT = (2.0, 1.0, .95, -1.0)

# ALPHA2d. Keep the native contact anchors in HATS. These are provisional
# crop-space corrections estimated from the four supplied hat contact sheets.
# (right %, down %, width multiplier, additional clockwise degrees).
# Distinct brim/cap shapes need different sizing, not one universal offset.
HAT_ITEM_FIT = {
    "midnight_fedora": (0.0, -.5, 1.05, 1.0),
    "ivory_fedora":    (0.5, -1.0, 1.08, 2.0),
    "frost_trilby":    (0.5, -1.0, 1.08, 2.0),
    "emerald_beret":   (0.0, -.8, 1.07, 1.0),
    "santa_cap":       (3.0, -1.5, 1.22, 4.0),
    "burgundy_cloche": (0.5, -1.5, 1.12, 1.5),
    "midnight_top_hat":(0.0, -.3, 1.04, 0.0),
    "gilded_crown":    (0.0, -.5, 1.06, 1.0),
}
# The fedora sheet includes Speakeasy Boss; other sheets end at Courier.
# The four unseen portraits use the conservative default rather than
# invented measured landmarks.
HAT_PROFILE_FIT = {
    "recruit":           (1.5, -.5, 1.00, 0.0),
    "recruit_f":         (2.0, -.5, 1.02, 0.0),
    "noir_detective":    (1.5, -.5, 1.00, 0.0),
    "noir_detective_f":  (2.0, -.5, 1.02, 0.0),
    "winter_enforcer":  (1.0, -1.0, 1.03, .5),
    "winter_enforcer_f":(1.5, -1.0, 1.02, .5),
    "frost_spectre":     (1.5, -.5, 1.01, 0.0),
    "frost_spectre_f":   (1.5, -1.0, 1.02, 0.0),
    "railway_courier":   (1.0, -1.0, 1.03, .5),
    "railway_courier_f": (2.0, -.5, 1.02, 0.0),
    "speakeasy_boss":    (1.0, -.5, 1.02, .5),
    "speakeasy_boss_f":  (1.5, -.5, 1.02, 0.0),
}
HAT_PROVISIONAL_FIT = (1.0, -.5, 1.00, 0.0)


def visible_outline(image):
    """Return visible row extrema, not empty corners of the bounding box.

    The rotated extrema of these row endpoints bound every opaque pixel.
    This retains more usable width for irregular crowns, brims and pom-poms.
    """
    alpha = image.convert("RGBA").getchannel("A").point(
        lambda p: 255 if p >= 16 else 0)
    width, height = alpha.size
    points = []
    for row in range(height):
        box = alpha.crop((0,row,width,row+1)).getbbox()
        if box is not None:
            left, _, right, _ = box
            points.extend((x/width,y/height)
                          for x in (left,right) for y in (row,row+1))
    return points or [(0.,0.), (0.,1.), (1.,0.), (1.,1.)]




def visible_bounds(image):
    """Normalised visible alpha bounds, ignoring very faint antialiasing."""
    rgba = image.convert("RGBA")
    mask = rgba.getchannel("A").point(lambda p: 255 if p >= 16 else 0)
    box = mask.getbbox()
    if box is None:
        return (0., 0., 1., 1.)
    left, top, right, bottom = box
    return left / rgba.width, top / rgba.height, right / rgba.width, bottom / rgba.height


def fit_visible_hat(x, y, w, h, ax, ay, angle, bounds, outline=None):
    """Fit actual visible hat pixels within the well without moving its brim."""
    theta = radians(angle)
    left, top, right, bottom = bounds
    points = outline or [(u,v) for u in (left,right) for v in (top,bottom)]
    cosine, sine = cos(theta), sin(theta)
    corners = [((u-ax)*w*cosine-(v-ay)*h*sine,
                (u-ax)*w*sine+(v-ay)*h*cosine) for u,v in points]
    scale = 1.
    for dx, dy in corners:
        if dx < 0:
            scale = min(scale, (x-2)/(-dx))
        if dx > 0:
            scale = min(scale, (98-x)/dx)
        if dy < 0:
            scale = min(scale, (y-2)/(-dy))
    scale = max(0.01, scale)
    return w*scale, h*scale


def build_layouts(pack):
    """Absolute well coordinates for both modes, with actual image proportions."""
    ratios = {}
    bounds = {}
    hat_outlines = {}
    for keys in pack.slots.values():
        for key in keys:
            with Image.open(pack.root / 'cosmetics/gear' / (key + '_worn.png')) as im:
                ratios[key] = im.height / im.width
                bounds[key] = visible_bounds(im)
                if key in HATS:
                    hat_outlines[key] = visible_outline(im)
    result = {}
    for mode, inset in INSETS.items():
        scale = 1 - 2 * inset / 100
        profiles = {}
        for style in pack.fit:
            lx,ly,rx,ry,hx,hy,hw,nx,ny,nw,sx,sw,px,py,tx,ty = LANDMARKS[style]
            dlx,dly,drx,dry,dhx,dhy,hmul,dnx,dny,smul = REFINEMENTS[style]
            lx,ly,rx,ry = lx+dlx,ly+dly,rx+drx,ry+dry
            hx,hy,hw = hx+dhx,hy+dhy,hw*hmul
            nx,ny = nx+dnx,ny+dny
            face_angle = degrees(atan2(ry-ly,rx-lx))
            entries = {}
            for slot, keys in pack.slots.items():
                for key in keys:
                    ratio = ratios[key]
                    a = 0
                    ax = ay = .5
                    if key in LENSES:
                        u,v,U,V = LENSES[key]
                        ax,ay = (u+U)/2,(v+V)/2
                        x,y = (lx+rx)/2,(ly+ry)/2
                        w = hypot(rx-lx,ry-ly)/hypot(U-u,(V-v)*ratio)
                        a = face_angle-degrees(atan2((V-v)*ratio,U-u))
                    elif key == 'gold_monocle':
                        x,y,ax,ay,w,a = lx,ly,.55,.28,hypot(rx-lx,ry-ly)*.80,face_angle*.35
                    elif key in HATS:
                        ax,ay,mul,dy,native = HATS[key]
                        x,y,w,a = hx,hy+dy,hw*mul,face_angle*.35+native
                        item_dx,item_dy,item_scale,item_angle = HAT_ITEM_FIT.get(
                            key, (0,0,1,0))
                        pose_dx,pose_dy,pose_scale,pose_angle = HAT_PROFILE_FIT.get(
                            style, HAT_PROVISIONAL_FIT)
                        x,y = x+item_dx+pose_dx,y+item_dy+pose_dy
                        w,a = w*item_scale*pose_scale,a+item_angle+pose_angle

                    elif key in COATS:
                        ax,ay,mul = COATS[key]
                        x,y,w = nx,ny+5,sw*mul
                        # Keep the collar opening below the chin, aligned to the shirt collar.
                    elif key in SCARVES:
                        ax,ay,mul = SCARVES[key]
                        x,y,w,a = nx,ny+1,nw*mul*smul,face_angle*.18
                        if key in EXPANDED_SCARVES:
                            shift_x,shift_y,width_factor,angle_delta = SCARF_PROFILE_FIT.get(
                                style, SCARF_PROVISIONAL_FIT)
                            x,y,w,a = x+shift_x,y+shift_y,w*width_factor,a+angle_delta
                    elif slot == 'accessory':
                        x,y,w = px,py,JEWELS[key]
                        # Place the visible jewellery, not its transparent canvas.
                        left,top,right,bottom = bounds[key]
                        ax,ay = (left+right)/2,(top+bottom)/2
                        if key == 'silver_tie_clip':
                            x,y,a = tx,ty,-10
                        elif key == 'brass_pocket_watch':
                            y = min(91,py+6)
                        elif key in LAPEL_ITEMS:
                            shift_x,shift_y = LAPEL_PROFILE_FIT.get(
                                style, LAPEL_PROVISIONAL_FIT)
                            x,y = x+shift_x,y+shift_y
                    else:
                        # Bust-only art: show gloves and shoes as foreground
                        # objects on opposite lower corners, not on body parts.
                        x,y = (15,95) if slot=='footwear' else (85,95)
                        ax,ay = .5,1
                        w = min(23 if mode=='framed' else 21,22/ratio)
                        entries[key] = [x,y,round(w,4),round(w*ratio,4),ax,ay,0,LAYERS[slot]]
                        continue
                    dx,dy,mul,da = PAIR_REFINEMENTS.get((style,key), (0,0,1,0))
                    x,y,w,a = x+dx,y+dy,w*mul,a+da
                    x,y,w = inset+x*scale,inset+y*scale,w*scale
                    h=w*ratio
                    # Transparent padding must not cause unnecessary shrinking.
                    # Constrain actual visible pixels at the top and side edges.
                    if slot=='hat':
                        w,h = fit_visible_hat(x,y,w,h,ax,ay,a,bounds[key],hat_outlines[key])
                    entries[key] = [round(n,4) for n in (x,y,w,h,ax,ay,a)]+[LAYERS[slot]]
            profiles[style]=entries
        result[mode]=profiles
    return result
