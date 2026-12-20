"""Fetch the original data. Run from the project root, preserve failure messages for ASSETS.md."""
from pathlib import Path
import subprocess,sys,concurrent.futures,hashlib
Path('assets/sources').mkdir(parents=True,exist_ok=True)
def get(row):
    name,url=row.split()
    file=Path('assets/sources')/name
    if file.exists() and file.stat().st_size>0:return
    result=subprocess.run(['curl','-fLsS','--connect-timeout','20','--max-time','120',url,'-o',str(file)+'.part'],capture_output=True,text=True)
    if result.returncode: status=result.stderr.strip()
    else:
        Path(str(file)+'.part').rename(file)
        status=hashlib.sha256(file.read_bytes()).hexdigest()+' '+str(file.stat().st_size)
    with open('tools/source-log.tsv','a') as out:out.write(name+'\t'+url+'\t'+status+'\n')
    print(name,status,flush=True)
rows=[r for r in Path(sys.argv[1]).read_text().splitlines() if r and not r.startswith('#')]
with concurrent.futures.ThreadPoolExecutor(5) as pool:list(pool.map(get,rows))
