"""Повторная сборка карт. Python 3.10+, Pillow, NumPy, SciPy. Исходники проверяются по SHA-256."""
import argparse, hashlib, json, tempfile, urllib.request, shutil
from pathlib import Path
import numpy as np
from PIL import Image, ImageChops
ROOT=Path(__file__).resolve().parents[1]
def digest(p):
    with p.open('rb') as f:
        h=hashlib.sha256()
        for data in iter(lambda:f.read(1048576),b''): h.update(data)
        return h.hexdigest()
def build(row,path):
    # Большие TIFF допустимы только после проверки контрольной суммы.
    if digest(path)!=row['sha256']: raise ValueError('Изменился исходник '+row['body'])
    Image.MAX_IMAGE_PIXELS=400000000
    with Image.open(path) as src:
        dst=ROOT/row['file']
        if row.get('reconstruct'):
            from mosaic import repair
            return repair(row, src, dst)
        if row['keep']:
            if not dst.exists():
                if row['body']=='Titan':src.convert('RGB').save(dst,quality=95)
                else:shutil.copyfile(path,dst)
            return
        if row['body']=='Io':src.getchannel('A').save(dst.with_name('io_spec.png'))
        im=src.resize((4096,2048),Image.Resampling.LANCZOS) if src.mode!='RGBA' else src.convert('RGB').resize((4096,2048),Image.Resampling.LANCZOS)
    if row['shift']:im=ImageChops.offset(im,2048,0)
    if row['fill']:
        a=np.array(im.convert('L'))
        # Продолжение ближайших полос рельефа к полюсам с отражением.
        for col in a.T:
            ok=np.flatnonzero(col>6)
            if ok.size<2:continue
            i,j=ok[0],ok[-1]
            col[:i]=col[i+np.arange(i,0,-1)%(j-i)]
            col[j+1:]=col[j-np.arange(1,len(col)-j)%(j-i)]
            holes=np.flatnonzero(col<=3)
            col[holes]=np.interp(holes,ok,col[ok])
        im=Image.fromarray(a)
    im=im.convert('RGB')
    im.save(dst,quality=94,subsampling=0,optimize=True)
    im.resize((512,256),Image.Resampling.LANCZOS).save(dst.parent/'preview'/dst.name,quality=90)
def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('bodies',nargs='*',help='Имена из таблицы, по умолчанию все')
    parser.add_argument('--cache',type=Path)
    args=parser.parse_args()
    with tempfile.TemporaryDirectory() as temp:
        cache=args.cache or Path(temp)
        cache.mkdir(exist_ok=True,parents=True)
        for row in json.loads((ROOT/'assets/maps.json').read_text()):
            if args.bodies and row['body'] not in args.bodies:continue
            p=cache/row['key']
            if not p.exists() or digest(p)!=row['sha256']:
                with urllib.request.urlopen(row['url'],timeout=180) as src,p.open('wb') as out:shutil.copyfileobj(src,out)
            print(row['body'],flush=True)
            build(row,p)
if __name__=='__main__':main()
