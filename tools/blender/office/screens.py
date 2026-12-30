from PIL import Image, ImageDraw as D
def new(c): i=Image.new('RGB',(320,180),c); return i,D.Draw(i)
i,d=new('#f4f8ff'); d.rectangle((0,0,320,26),fill='#d8432f'); [d.rectangle((30+k*46,150-h,60+k*46,150),fill=c) for k,(h,c) in enumerate(zip((40,65,50,90,75,105),('#d8432f','#ffb81c','#2456e6','#12a594','#8a55e0','#d8432f')))]; i.save('s-sachi.png')
i,d=new('#ffffff'); d.rounded_rectangle((40,18,280,50),16,outline='#12a594',width=6); [d.rectangle((30+k%3*92,68+k//3*52,110+k%3*92,112+k//3*52),fill=c) for k,c in enumerate(('#7cc7e8','#ffb81c','#12a594','#e8412f','#8a55e0','#7fb069'))]; i.save('s-nofie.png')
i,d=new('#fbf7ff'); d.rectangle((0,0,320,24),fill='#8a55e0'); [d.rectangle((40,42+k*22,40+w,52+k*22),fill='#4a3b66') for k,w in enumerate((200,235,160,240,210,120))]; i.save('s-cloud.png')
i,d=new('#14171f'); d.rectangle((40,14,280,112),fill='#4f8fe8'); d.ellipse((215,28,245,58),fill='#ffd84a'); d.polygon([(40,112),(120,50),(190,112)],fill='#3d9b5c'); d.polygon([(140,40),(140,88),(182,64)],fill='white'); [d.rectangle((x,126,x+w,140),fill=c) for x,w,c in ((10,90,'#ffb81c'),(104,120,'#e8412f'),(228,80,'#12a594'))]; [d.rectangle((x,148,x+w,162),fill=c) for x,w,c in ((10,160,'#8a55e0'),(174,134,'#2456e6'))]; i.save('s-bruno.png')
i,d=new('#fff6e3'); d.rectangle((0,0,320,26),fill='#ffb81c')
for k,c in enumerate(('#e8412f','#2456e6','#111111')): x=28+k*94; d.rounded_rectangle((x,44,x+76,152),10,fill=c); d.polygon([(x+28,80),(x+28,114),(x+54,97)],fill='white')
i.save('s-oreo.png')
