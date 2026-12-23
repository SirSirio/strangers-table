# Asks Apple for the first bytes of every Rewind clip.
import json,os,re,urllib.request,concurrent.futures as cf
ROOT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../..')
rows=[json.loads(x.rstrip(',')) for x in re.findall(r'^  (\[".*\]),?$',open(ROOT+'/games/rewind/songs.js').read(),re.M)]
def t(r):
    for i in range(3):
        try:
            q=urllib.request.Request('https://audio-ssl.itunes.apple.com/itunes-assets/'+r[7],headers={'Range':'bytes=0-1023'}); a=urllib.request.urlopen(q,timeout=20); b=a.read(1024); return b[4:8]==b'ftyp',r
        except Exception as e: err=str(e)
    return err,r
with cf.ThreadPoolExecutor(6) as ex: R=list(ex.map(t,rows))
print('clips ok:',sum(x is True for x,_ in R),'of',len(R),[ (x,r[1]) for x,r in R if x is not True])
print('codes unique:',len({r[0] for r in rows})==len(rows),'| tracks unique:',len({r[6] for r in rows})==len(rows)); from collections import Counter; print(Counter((r[3]-1980)//10 for r in rows), 'italian',sum(r[4] for r in rows))
