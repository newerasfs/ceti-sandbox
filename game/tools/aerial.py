import json
for asset in ('aerial_grass_rock','aerial_rocks_02'):
 meta=json.load(open('assets/sources/'+asset+'.json'))
 for layer in ['Diffuse','Displacement']:
  print(asset+'_'+layer+'.jpg',meta[layer]['2k']['jpg']['url'])
