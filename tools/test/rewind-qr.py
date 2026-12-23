# Scans the codes in the PDFs made by rewind.js and checks that each answer is printed behind its own code.
import cv2,json,re,shutil,subprocess,glob,os
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out')
ROOT=os.path.join(OUT,'../../..')
L={r[0]:r for r in (json.loads(x.rstrip(',')) for x in re.findall(r'^  (\[".*\]),?$',open(ROOT+'/games/rewind/songs.js').read(),re.M))}
def check(f,cols,rowsn,mm):
    n=int(re.search(r'Pages:\s+(\d+)',subprocess.run(['pdfinfo',f'{OUT}/{f}.pdf'],capture_output=True,text=True).stdout)[1]); d=cv2.QRCodeDetector(); ok=set(); bad=[]; n_cards=0
    os.makedirs(OUT+'/pg',exist_ok=True); subprocess.run(['pdftoppm','-r','250','-gray','-o',f'{OUT}/{f}.pdf',f'{OUT}/pg/{f}'])
    x0=(210-cols*mm)/2; y0=(296-rowsn*mm)/2
    for i,img in enumerate(sorted(glob.glob(f'{OUT}/pg/{f}-*.pgm'))):
        a=cv2.imread(img,0); px=a.shape[1]/210; pg=2*i+2
        W=[(float(m[0])/72*25.4,float(m[1])/72*25.4,m[2]) for m in re.findall(r'xMin="([\d.]+)" yMin="([\d.]+)"[^>]*>([^<]*)<',subprocess.run(['pdftotext','-bbox','-f',str(pg),'-l',str(pg),f'{OUT}/{f}.pdf','-'],capture_output=True,text=True).stdout)]
        for r in range(rowsn):
            for c in range(cols):
                bx=x0+(cols-1-c)*mm; by=y0+r*mm; ws=[w for x,y,w in W if bx<=x<bx+mm and by<=y<by+mm]
                if not ws: continue
                n_cards+=1
                crop=a[int((by)*px):int((by+mm)*px),int((x0+c*mm)*px):int((x0+(c+1)*mm)*px)]; u=''
                for s in (1,.6,.8,1.5,.45):
                    u=d.detectAndDecode(cv2.resize(crop,None,fx=s,fy=s,interpolation=cv2.INTER_AREA))[0]
                    if u: break
                k=u.split('#')[-1]
                if u.startswith('https://sirsirio.github.io/strangers-table/games/rewind/#') and k in L and k in ws and str(L[k][3]) in ws: ok.add(k)
                else: bad.append((pg-1,r,c,u,ws[-1]))
    print(f,'sheets',n//2,'| scanned and matched to their own answer:',len(ok),'of',n_cards,'| problems',bad[:8])

check('rewind-large-two',3,4,62)
check('rewind-small-two',4,6,47)
shutil.rmtree(OUT+'/pg')
