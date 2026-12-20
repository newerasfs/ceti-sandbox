"""Reproject the two GMT MOLA pixel-registered tiles into signed metre grids."""
from pathlib import Path
import numpy as np
from PIL import Image
def bake():
    pieces=[]
    for tile in ('S90W180','S90E000'):
        # Pillow rebiases signed Int16 JP2 by 32768. GMT encodes (z - 6000) / 0.5.
        code=np.asarray(Image.open('assets/sources/'+tile+'.jp2'),dtype=np.float32)
        pieces.append((code-32768)*.5+6000)
    grid=Image.fromarray(np.concatenate(pieces,axis=1))
    # Keep one full-resolution file. Decimate in metres in the loading worker.
    path=Path('assets/textures/mola.i16')
    heights=np.asarray(grid).round().astype('<i2')
    print(heights.shape,heights.min(),heights.max(),np.unravel_index(heights.argmax(),heights.shape))
    heights.tofile(path)
bake()
