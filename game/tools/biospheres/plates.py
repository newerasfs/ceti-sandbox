"""Optional print index. Requires ReportLab."""
import json
from pathlib import Path
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from catalog import worlds
worlds=[w for w in worlds if w[7]!="cloud"]

root=Path(__file__).resolve().parents[2]
for family in ('Plex','Manrope'):
    pdfmetrics.registerFont(TTFont(family,root/'assets/ui'/(family+'.ttf')))
world_data=json.loads((root/'data/planet_biospheres.json').read_text())
ink='#132D34'
grey='#496065'
sea='#145D59'
paper='#F6F5ED'
W,H=860,1170
c=Canvas('Field-Atlas.pdf',pagesize=(W,H))
c.setTitle('Ceti Sandbox • Field atlas')
def text(x,y,s,size=10,face='Manrope',color=ink,align='left',width=None):
    if width:
        size=min(size,width*size/max(1,pdfmetrics.stringWidth(s,face,size)))
    c.setFont(face,size)
    c.setFillColor(HexColor(color))
    fn={'left':c.drawString,'center':c.drawCentredString,'right':c.drawRightString}[align]
    fn(x,H-y,s)

def box(x,y,w,h,color):
    c.setFillColor(HexColor(color))
    c.rect(x,H-y-h,w,h,fill=1,stroke=0)

for page,world in enumerate(worlds,1):
    key,region,g,atm,temp,liquid,palette,env,curve,science=world
    title=key.replace('_',' ').title().replace('Super Earth','Super-Earth').replace('Titan Like','Titan-like')
    doc=world_data[key]
    c.bookmarkPage(key)
    c.addOutlineEntry(title,key)
    box(0,0,W,H,paper)
    box(0,0,W,7,sea)
    text(32,32,'CETI SANDBOX   /   FIELD ATLAS',11,'Plex',sea)
    text(828,32,f'SURVEY   {page:02}   /   {len(worlds)}',11,'Plex',sea,'right')
    text(30,77,title,36)
    for k,color in enumerate(palette.split()):box(655+k*29,54,29,25,'#'+color)
    text(32,103,f'REFERENCE    {g} g    /    {atm} bar    /    {temp} K    /    {liquid}',11,'Plex',grey)
    for k,line in enumerate(science.split('. ')):
        text(32,127+16*k,line.rstrip('.')+'.',12,width=785)
    for group,heading in enumerate(['Flora and colonies','Rocks and minerals','Landforms'] if env!='cloud' else
                                   ['Hypothetical aerostats','Suspended condensates','Cloud formations']):
        y=163+group*320
        box(32,y,796,1,'#9EB1AC')
        text(32,y+21,heading,15)
        text(828,y+20,'30 SPECIMENS',10,'Plex',grey,'right')
        for k,entry in enumerate(doc['assets'][group*30:(group+1)*30]):
            x=32+79.6*(k%10)
            bottom=y+97+k//10*95
            c.drawImage(str(root/entry['sprite']),x+9,H-bottom,61,61,mask='auto')
            label=entry['name'][len(region)+1:].replace('aerostat ','')
            text(x+39.8,bottom+9,label,8.5,color=ink,align='center',width=76)
            text(x+39.8,bottom+20,f"{k+1:02}  {entry['height']:.2g} m" if entry['height']<1 else
                 f"{k+1:02}  {entry['height']:.1f} m",7.5,'Plex',sea,'center')
    box(32,1134,796,1,'#9EB1AC')
    text(32,1153,'Forms shown at independent scales. Extraterrestrial organisms are hypothetical.',9,color=grey)
    text(828,1153,key+' / manifest.json',9,'Plex',sea,'right')
    c.showPage()
c.save()
