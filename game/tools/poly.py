import json
for l in open('tools/poly.txt'):
 m=l.split('.')[0]; x=json.load(open('assets/sources/'+m+'.json'))
 if m in ['rocky_terrain_02','coast_sand_01','forest_ground_04','snow_02']:
  for k in ['Diffuse','Displacement','Rough','nor_gl']:
   obj=x[k]['1k']['jpg'];print(m+'_'+k+'.jpg',obj['url'])
 elif m!='fern_02':
  g=x['gltf']['1k']['gltf']
  print(m+'.gltf',g['url'])
  for file,obj in g['include'].items():
   if 'diff' in file or '.bin' in file:print(file.split('/')[-1],obj['url'])
