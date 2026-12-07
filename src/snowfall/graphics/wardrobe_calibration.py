"""v2.9.12c4 measured anchors for the checksum-pinned cinematic wardrobe."""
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


def build_layouts(pack):
    """Absolute well coordinates for both modes, with actual image proportions."""
    ratios = {}
    for keys in pack.slots.values():
        for key in keys:
            with Image.open(pack.root / 'cosmetics/gear' / (key + '_worn.png')) as im:
                ratios[key] = im.height / im.width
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
                    elif key in COATS:
                        ax,ay,mul = COATS[key]
                        x,y,w = nx,ny+5,sw*mul
                        # Keep the collar opening below the chin, aligned to the shirt collar.
                    elif key in SCARVES:
                        ax,ay,mul = SCARVES[key]
                        x,y,w,a = nx,ny+1,nw*mul*smul,face_angle*.18
                    elif slot == 'accessory':
                        x,y,w = px,py,JEWELS[key]
                        if key == 'silver_tie_clip':
                            x,y,a = tx,ty,-10
                        elif key == 'brass_pocket_watch':
                            y = min(91,py+6)
                    else:
                        # Bust-only art: show gloves and shoes as foreground
                        # objects on opposite lower corners, not on body parts.
                        x,y = (15,95) if slot=='footwear' else (85,95)
                        ax,ay = .5,1
                        w = min(23 if mode=='framed' else 21,22/ratio)
                        entries[key] = [x,y,round(w,4),round(w*ratio,4),ax,ay,0,LAYERS[slot]]
                        continue
                    x,y,w = inset+x*scale,inset+y*scale,w*scale
                    h=w*ratio
                    # Keep tall hats inside the well, preserving the forehead contact.
                    if slot=='hat':
                        theta=radians(a)
                        min_y=min((u-ax)*w*sin(theta)+(v-ay)*h*cos(theta) for u in (0,1) for v in (0,1))
                        if y+min_y<2 and min_y<0:
                            shrink=min(1,(y-2)/(-min_y))
                            w*=shrink
                            h*=shrink
                    entries[key] = [round(n,4) for n in (x,y,w,h,ax,ay,a)]+[LAYERS[slot]]
            profiles[style]=entries
        result[mode]=profiles
    return result
