import sys,os
from PIL import Image
d=sys.argv[1]; out=sys.argv[2]; ids=sys.argv[3].split()
cols=10; rows=(len(ids)+cols-1)//cols
sheet=Image.new('RGBA',(cols*128,rows*128),(40,120,90,255))
for i,c in enumerate(ids):
    p=os.path.join(d,c+'.webp')
    if not os.path.exists(p): p=os.path.join(d,c+'-fe0f.webp')
    im=Image.open(p).convert('RGBA').resize((128,128))
    sheet.alpha_composite(im,((i%cols)*128,(i//cols)*128))
sheet.save(out)
