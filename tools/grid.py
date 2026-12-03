import sys, os
from PIL import Image
out=sys.argv[1]; files=[f for f in sys.argv[2:] if os.path.exists(f)]
cols=2; w=844
ims=[Image.open(f).convert('RGB') for f in files]
ims=[im.resize((w, int(im.height*w/im.width))) for im in ims]
h=max(i.height for i in ims); rows=(len(ims)+cols-1)//cols
m=Image.new('RGB',(cols*w+(cols-1)*8, rows*h+(rows-1)*8),(255,255,255))
for k,im in enumerate(ims): m.paste(im,((k%cols)*(w+8),(k//cols)*(h+8)))
m.save(out)
