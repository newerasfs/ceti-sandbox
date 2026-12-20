"""Запуск из любой папки. Нужен Pillow. Для проверки оригиналов передайте путь к кешу."""
from pathlib import Path
import json, hashlib, sys
from PIL import Image
root=Path(__file__).resolve().parents[1]
config=json.JSONDecoder().raw_decode((root/'js/config.js').read_text(encoding='utf8').split('const SOLAR_MAPS=')[1].strip())[0]
data=json.loads((root/'assets/maps.json').read_text(encoding='utf8'))
assert len(data)==len(config)==39 and set(config)=={r['body'] for r in data}
for row in data:
    c=config[row['body']]
    assert c['color']==row['file'] and row['author'] and row['terms'] and row['license']
    for k in ('color','preview'):
        with Image.open(root/c[k]) as im:
            w,h=im.size
            assert w==2*h and w==(c['nativeWidth'] if k=='color' else 512)
            if k=='color': assert w>=4096
            im.load()
    if len(sys.argv)>1:
        with (Path(sys.argv[1])/row['key']).open('rb') as f:
            h=hashlib.sha256()
            for chunk in iter(lambda:f.read(1<<20),b''): h.update(chunk)
            assert h.hexdigest()==row['sha256'],row['body']
print('Проверено карт и эскизов',len(data),'из них с исходной шириной от 4096',sum(r['size'][0]>=4096 for r in data))
