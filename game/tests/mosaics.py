"""Check the shipped reconstructed maps. Pass the original cache to verify sources too."""
from pathlib import Path
import hashlib, json, sys
from PIL import Image, ImageStat

game = Path(__file__).resolve().parents[1]
maps = [r for r in json.loads((game/'assets/maps.json').read_text()) if r.get('reconstruct')]
assert len(maps)==26
for row in maps:
    if len(sys.argv)>1:
        src=Path(sys.argv[1])/row['key']
        h=hashlib.sha256()
        with src.open('rb') as stream:
            for chunk in iter(lambda:stream.read(1<<20),b''):
                h.update(chunk)
        assert h.hexdigest()==row['sha256'],row['body']
        Image.MAX_IMAGE_PIXELS=400000000
        with Image.open(src) as original:
            assert list(original.size)==row['size'],row['body']
    with Image.open(game/row['file']) as image:
        im=image.convert('L')
        w,h=im.size
        assert (w,h)==(4096,2048)
        west=im.crop((0,0,1,h)).tobytes()
        east=im.crop((w-1,0,w,h)).tobytes()
        edge=sum(abs(a-b) for a,b in zip(west,east))/h
        cap=max(ImageStat.Stat(im.crop((0,y,w,y+1))).stddev[0] for y in [0,h-1])
        # Tolerance includes the residual JPEG error in the first and last blocks.
        darkest=min(im.resize((256,128),Image.Resampling.BOX).tobytes())
        print(row['body'],round(edge,3),round(cap,3),darkest)
        assert edge<4 and cap<4 and darkest>0,row['body']
