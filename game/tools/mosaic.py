"""Offline gap reconstruction for the Ceti atlas. Requires NumPy, Pillow and SciPy."""
import hashlib
import numpy as np
from PIL import Image, ImageChops
from scipy import ndimage as nd

W, H = 4096, 2048
URANUS = {'Ariel', 'Umbriel', 'Oberon', 'Titania', 'Miranda'}
MODE = ('reflect', 'wrap')


def smooth(x):
    t = np.clip(x, 0, 1)
    return t*t*(3-2*t)


def spherical_field(rng, fractured):
    # Sample in Cartesian coordinates to close longitude and shrink the pole.
    lon = (np.arange(W, dtype='f')+.5)*np.float32(2*np.pi/W)
    lat = ((np.arange(H, dtype='f')+.5)*np.float32(np.pi/H))[:, None]
    x, y = np.sin(lat)*np.cos(lon), np.sin(lat)*np.sin(lon)
    z = np.broadcast_to(np.cos(lat), x.shape)
    cube = rng.standard_normal((64,64,64), dtype=np.float32)

    def noise(scale, warp=0):
        out = np.empty_like(x)
        origin = rng.random(3, dtype=np.float32)*60
        for j in range(0,H,128):
            s = slice(j,j+128)
            pos = np.stack((x[s],y[s],z[s]))*scale+origin[:,None,None]
            if isinstance(warp, np.ndarray):
                pos[0] += warp[s]
                pos[2] -= .53*warp[s]
            nd.map_coordinates(cube, pos, output=out[s], order=1, mode='grid-wrap')
        return out

    broad = noise(6)
    veins = np.abs(noise(21, broad))
    relief = noise(56, veins)
    field = .82*broad+.56*relief+.39*noise(142)+.28*noise(365)
    if fractured:
        field += .52*np.exp(-((veins-.13)*12)**2)-.82*np.exp(-(veins*12)**2)
    else:
        # Projected circular rims. Centres uniform per unit surface area.
        for _ in range(6800):
            cy = np.arccos(rng.uniform(-1,1))*H/np.pi
            cx = rng.uniform(0,W)
            r = min(66, 1.4*rng.pareto(1.52)+1.4)
            if min(cy,H-cy)<2*r:
                continue
            aspect = np.sin(cy*np.pi/H)
            a = np.arange(int(cx-r*1.6/aspect),int(cx+r*1.6/aspect)+1)
            b = np.arange(int(cy-r*1.6),int(cy+r*1.6)+1)
            d = np.hypot((a-cx)*aspect,(b-cy)[:,None])/r
            rim = np.exp(-((d-1)*6)**2)
            field[np.ix_(b,a%W)] += (rim-.61*smooth((1-d)*3))*(.24+rng.random()*1.09)
    return field


def repair(row, src, dst):
    body = row['body']
    im = src.convert('RGB') if src.mode=='RGBA' else src
    im = im.resize((W,H),Image.Resampling.LANCZOS)
    if row['shift']:
        im = ImageChops.offset(im,W//2,0)
    if body in ('Titan','Io'):
        # Original RGBA alpha encodes the lake/caldera mask. Do not premultiply.
        src.getchannel('A').save(dst.with_name(dst.stem+'_spec.png'))
    rgb = np.asarray(im.convert('RGB'),dtype='f')
    grey = rgb.mean(axis=2)
    # Do not confuse dark rays and individual shadowed crater floors with
    # contiguous no-data. The flat Voyager fill is treated separately.
    gap = grey < (6 if body=='Vesta' else 3)
    gap &= nd.uniform_filter(gap.astype('f'),7,mode=MODE)>.39
    if body=='Triton':
        # The source contains a dark green strip at the Voyager limit.
        # Remove the colour cast, preserving local luminance contrasts.
        rgb = .34*rgb+.66*grey[:,:,None]
        north = smooth((.58-np.arange(H,dtype='f')/H)/.23)
        rgb *= (1+.29*north[:,None,None])
    if body in URANUS:
        # Match only flat filler connected to the unobserved polar cap.
        flat = np.abs(grey-np.median(grey[-32:])) < 2.5
        flat = nd.uniform_filter(flat.astype('f'),11,mode=MODE)>.975
        gap |= nd.binary_propagation(np.broadcast_to(np.arange(H)[:,None]==H-1,grey.shape),mask=flat)
    if body in ('Ceres','Vesta','Callisto','Europa'):
        # Suppress the low-Sun brightness gradient without flattening geology.
        known = ~gap
        strip = np.sum(grey*known,1)/np.maximum(known.sum(1),1)
        level = np.median(strip)
        row_gain = np.clip(level/np.maximum(nd.gaussian_filter1d(strip,64),1),.78,1.56)
        rgb *= row_gain[:,None,None]
    if body in ('Мимас','Enceladus','Tethys','Rhea','Dione','Iapetus'):
        # Cassini colour composites are enhanced. Preserve the dark face of Iapetus.
        rgb = .45*rgb+.55*grey[:,:,None]
    rng = np.random.default_rng(int(hashlib.sha256(body.encode()).hexdigest()[:8],16))
    small = row['size'][0] < W
    if gap.any() or small:
        field = spherical_field(rng, body in ('Ariel','Miranda','Europa','Triton','Enceladus'))
        if gap.any():
            # Grow over interpolation contamination, then feather into valid terrain.
            gap = nd.maximum_filter(gap,size=11,mode=MODE)
            distance = nd.distance_transform_edt(~np.pad(gap,((0,0),(96,96)),mode='wrap'))[:,96:-96]
            weight = smooth((distance/(89 if body in URANUS or body=='Triton' else 19)).astype('f'))
            valid = weight>.96
            avg = np.median(rgb[valid][::13],axis=0)
            variation = np.clip(grey[valid].std()*.76,6,24)
            # Normalised low-frequency colours continue the nearby province.
            local = nd.uniform_filter(weight,size=155,mode=MODE)
            for k in range(3):
                c = rgb[:,:,k]
                tone = (nd.uniform_filter(weight*c,size=155,mode=MODE)+.12*avg[k])/(local+.12)
                c[:] = c*weight+(1-weight)*(tone+field*variation)
            print(body, 'masked %.2f%%' % (100*gap.mean()),flush=True)
        if small:
            # Added fine relief is synthetic, irrespective of the output file size.
            rgb += (3.4*field)[:,:,None]
    for k in range(3):
        c = rgb[:,:,k]
        # Close only the narrow border; no mirrored strips at the poles.
        strip = c[:,:24].copy()
        other = c[:,-1:-25:-1].copy()
        shift = .5*(strip-other)*smooth(1-np.arange(24)/23)
        c[:,:24] -= shift
        c[:,-1:-25:-1] += shift
        for side in [c,c[::-1]]:
            cap = side[:16]
            cap += (cap.mean(1)[:,None]-cap)*smooth(1-np.arange(16)[:,None]/15)
    out = Image.fromarray(np.uint8(np.clip(rgb,5,255)))
    for w,folder in [(W,dst.parent),(512,dst.parent/'preview')]:
        out.resize((w,w//2),Image.Resampling.LANCZOS).save(folder/dst.name,quality=94,subsampling=0,optimize=True)
