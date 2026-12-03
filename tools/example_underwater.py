"""An underwater example story for the story template: 'Shelly and the Old Net'."""
from reportlab.lib.colors import white
from make_example import Story, C, INK, SKIN, person, face, flowers

def bubbles(d,pts):
    for x,y,r in pts: d.circ(x,y,r,None,.35,white)

# ---- characters ----
def finn(d,cx,y):
    suit=C('#1d3557')
    person(d,cx,y,suit,legs=suit,style='short',hair=C('#e0a030'),arms=('out','wave'),shoes=C('#ffd60a'))
    for sx in (-1,1): d.poly([(cx+sx*3,y+45),(cx+sx*9,y+45),(cx+sx*10,y+50),(cx+sx*2,y+50)],C('#ffd60a'),.5)
    d.ln(cx-8,y+26,cx+8,y+26,.5,C('#4cc9f0'))
    d.curve([(cx-5.5,y+9),(cx-5.5,y+14.5),(cx+5.5,y+14.5),(cx+5.5,y+9),(cx+5.5,y+7),(cx-5.5,y+7),(cx-5.5,y+9)],C('#bde0fe'),.5,close=True)
    d.circ(cx-2,y+10.5,.6,INK,0); d.circ(cx+2,y+10.5,.6,INK,0)
    d.ln(cx+6,y+12,cx+8,y+12,.6); d.ln(cx+8,y+12,cx+8,y+1,1,C('#e63946'))
def shelly(d,cx,y):
    g=C('#52b788'); sh=C('#2d6a4f')
    for fx,fy,rx,ry in ((-10,y+19,7,3),(10,y+19,6,3),(-10,y+40,6,3),(10,y+40,6,3)): d.oval(cx+fx,fy,rx,ry,g,.5)
    d.poly([(cx+16,y+30),(cx+23,y+29),(cx+16,y+33)],g,.5)
    d.oval(cx-20,y+28,7,5.5,g); d.circ(cx-23,y+26.5,1.6,white,.3); d.circ(cx-23.4,y+26.5,.8,INK,0)
    d.curve([(cx-26,y+30.5),(cx-24,y+31.8),(cx-22,y+31.8),(cx-20.5,y+30.5)],lw=.4)
    d.oval(cx,y+30,16,11,sh)
    for px,py in ((-7,26),(0,24),(7,26),(-8,33),(0,32),(8,33)): d.circ(cx+px,y+py,3,C('#95d5b2'),.4)
def puff(d,cx,y):
    yel=C('#ffd166')
    for k in range(16):
        import math; a=k*math.pi/8; d.poly([(cx+12*math.cos(a-.12),y+26+12*math.sin(a-.12)),(cx+16*math.cos(a),y+26+16*math.sin(a)),(cx+12*math.cos(a+.12),y+26+12*math.sin(a+.12))],yel,.4)
    d.poly([(cx+12,y+26),(cx+22,y+19),(cx+22,y+33)],C('#f4a261'),.5)
    d.circ(cx,y+26,13,yel); d.oval(cx-2,y+31,8,5,C('#fff3b0'),0)
    for k in range(5): d.circ(cx-6+k*4,y+20+(k%2)*2,.8,C('#e09f3e'),0)
    d.circ(cx-5,y+23,3,white,.4); d.circ(cx-5.5,y+23,1.5,INK,0); d.oval(cx-10,y+28,1.8,1.4,C('#ef476f'),.3)
    d.oval(cx+3,y+30,3,2,C('#f4a261'),.4)
def inky(d,cx,y):
    pur=C('#9d4edd')
    for k in range(8):
        x0=cx-10+k*20/7; sgn=-1 if k<4 else 1; e=x0+sgn*(6+k%3*2)
        d.curve([(x0,y+28),(x0+sgn*1,y+38),(e,y+40),(e+sgn*2,y+46)],lw=2.6,stroke=INK); d.curve([(x0,y+28),(x0+sgn*1,y+38),(e,y+40),(e+sgn*2,y+46)],lw=1.8,stroke=pur)
        d.circ(e+sgn*1.2,y+44,.45,C('#e0aaff'),0)
    d.curve([(cx-13,y+30),(cx-15,y+4),(cx+15,y+4),(cx+13,y+30)],pur,.6,close=True)
    for sx in (-4.5,4.5): d.circ(cx+sx,y+19,3,white,.4); d.circ(cx+sx,y+19.5,1.4,INK,0)
    d.circ(cx-7,y+13,1.6,C('#c77dff'),0); d.circ(cx+6,y+12,1.1,C('#c77dff'),0)
    d.curve([(cx-3,y+24.5),(cx-1.5,y+26.5),(cx+1.5,y+26.5),(cx+3,y+24.5)],lw=.5)
def chomp(d,cx,y):
    grey=C('#8d99ae')
    d.poly([(cx-2,y+20),(cx+4,y+6),(cx+10,y+20)],grey,.6)
    d.poly([(cx+20,y+27),(cx+32,y+17),(cx+29,y+28),(cx+32,y+39)],grey,.6)
    d.poly([(cx-2,y+33),(cx+5,y+42),(cx+8,y+33)],grey,.5)
    d.curve([(cx-30,y+28),(cx-26,y+16),(cx+10,y+14),(cx+22,y+27),(cx+10,y+38),(cx-24,y+40),(cx-30,y+28)],grey,.6,close=True)
    d.curve([(cx-28,y+30),(cx-18,y+38),(cx+6,y+38),(cx+16,y+31),(cx+2,y+33),(cx-14,y+33),(cx-28,y+30)],white,0,close=True)
    d.circ(cx-19,y+23,1.8,white,.3); d.circ(cx-19,y+23.2,1,INK,0)
    for k in range(3): d.curve([(cx-8+k*3,y+22),(cx-9+k*3,y+25),(cx-9+k*3,y+28),(cx-8+k*3,y+30)],lw=.35)
    d.curve([(cx-28,y+30),(cx-24,y+33),(cx-18,y+33),(cx-14,y+30)],lw=.5)
    for k in range(4): d.poly([(cx-26+k*3,y+30.6+k*.4),(cx-24.5+k*3,y+32.6),(cx-23+k*3,y+30.9+k*.4)],white,.25)
def sunny(d,cx,y):
    import math
    pts=[]
    for k in range(10):
        r=18 if k%2==0 else 8; a=-math.pi/2+k*math.pi/5; pts.append((cx+r*math.cos(a),y+27+r*math.sin(a)))
    d.poly(pts,C('#f77f00'),.6)
    for k in range(5):
        a=-math.pi/2+k*2*math.pi/5
        for t in (9,13): d.circ(cx+t*math.cos(a),y+27+t*math.sin(a),.8,C('#ffd166'),0)
    face(d,cx,y+25)

# ---- backdrops ----
def sea(d,x,y,cols):
    n=len(cols); hh=99/n
    for i,col in enumerate(cols): d.box(x,y+i*hh,176,hh+.5,C(col))
def rays(d,xs):
    for x0 in xs: d.poly([(x0,25),(x0+6,25),(x0+20,95),(x0+12,95)],C('#d8f3ff'),0)
def seaweed(d,x,base,h,col='#2d6a4f'):
    d.curve([(x,base),(x-4,base-h*.3),(x+4,base-h*.6),(x,base-h)],lw=1.6,stroke=C(col))
def reef(d,x,y):
    sea(d,x,y,['#a8e6ff','#7fd3f5','#5bc0eb']); rays(d,[40,90,140])
    d.box(x,y+80,176,19,C('#f2d49b')); d.curve([(10,106),(60,96),(120,110),(186,100)],C('#f2d49b'),0,close=True); d.box(x,y+82,176,17,C('#f2d49b'))
    for bx,col in ((26,'#ff70a6'),(150,'#ff9770')):
        for a,b in ((0,-22),(-8,-16),(8,-18),(-4,-10),(5,-12)): d.ln(bx,104,bx+a,104+b,1.6,C(col))
    d.blob([(70,104,7),(78,101,8),(86,104,6)],C('#ffd670'));
    for k in range(3): d.curve([(70+k*5,98),(72+k*5,102),(73+k*5,104),(74+k*5,107)],lw=.35)
    d.poly([(116,106),(110,86),(124,80),(132,90),(128,106)],C('#c77dff'),.5)
    for k in range(4): d.ln(121,106,112+k*6,86,.35)
    for sx in (44,100,170): seaweed(d,sx,108,26)
    bubbles(d,[(60,60,1.6),(62,52,1.1),(130,44,1.4),(133,38,1),(170,60,1.2)])
def shipwreck(d,x,y):
    sea(d,x,y,['#5bc0eb','#3a9bd5','#2c7fb8']); rays(d,[60,120])
    d.box(x,y+84,176,15,C('#e9c891')); d.curve([(10,110),(60,104),(120,112),(186,106),(186,124),(10,124)],C('#e9c891'),0,close=True)
    d.poly([(40,112),(48,72),(150,64),(160,104)],C('#7f5539'),.7)
    for k in range(4): d.ln(44+k*2,98-k*8,154-k*2,94-k*9,.4,C('#5e3c22'))
    for px in (70,96,122): d.circ(px,86,4,C('#2c7fb8'),.6)
    d.ln(100,66,92,30,1.8,C('#7f5539')); d.ln(95,44,110,40,1.2,C('#7f5539'))
    net=C('#d4c5a0'); q=[(104,42),(122,40),(182,106),(150,110)]   # the old net, hanging from the mast to the sand
    lerp=lambda a,b,t:(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t)
    for k in range(8): t=k/7; a,b=lerp(q[0],q[1],t),lerp(q[3],q[2],t); d.ln(a[0],a[1],b[0],b[1],.4,net)
    for k in range(10): t=k/9; a,b=lerp(q[0],q[3],t),lerp(q[1],q[2],t); d.ln(a[0],a[1],b[0],b[1],.4,net)
    d.ln(30,104,30,92,.8); d.circ(30,90,2,None,.6); d.ln(26,95,34,95,.6); d.curve([(22,100),(24,106),(36,106),(38,100)],lw=.8)
    seaweed(d,18,112,22); seaweed(d,164,112,16)
    bubbles(d,[(70,56,1.4),(72,48,1),(122,30,1.2)])
def kelp(d,x,y):
    sea(d,x,y,['#90dbf4','#62c3e3','#3fa7d6']); rays(d,[30,110,150])
    d.box(x,y+86,176,13,C('#d9c49b'))
    for kx,h in ((20,90),(44,78),(70,92),(120,86),(146,94),(172,80)):
        d.curve([(kx,118),(kx-6,118-h*.33),(kx+6,118-h*.66),(kx,118-h)],lw=2,stroke=C('#606c38'))
        for t in (.25,.5,.75):
            ly=118-h*t; d.oval(kx+5,ly,5,1.8,C('#8a9a5b'),.35); d.oval(kx-5,ly-6,5,1.8,C('#8a9a5b'),.35)
    d.blob([(94,116,8),(104,112,9),(114,117,7)],C('#8d99ae'))
    bubbles(d,[(96,60,1.4),(98,52,1),(60,40,1.2)])
def cave(d,x,y):
    sea(d,x,y,['#3a86c8','#2b6cb0','#1f5a99'])
    d.box(x,y+82,176,17,C('#c9b38a'))
    d.poly([(86,112),(92,84),(104,62),(126,46),(156,38),(186,34),(186,112)],C('#6c757d'),.7)
    d.curve([(116,112),(116,70),(160,70),(160,112)],C('#1b263b'),.6,close=True)
    for rx,ry,r in ((100,60,3),(170,50,4),(130,46,2.5)): d.circ(rx,ry,r,C('#8d99ae'),.4)
    d.blob([(30,112,7),(40,108,9),(50,113,6)],C('#8d99ae'))
    for ax,col in ((70,'#ff70a6'),(84,'#ffd166')):
        for k in range(5): d.ln(ax,112,ax-6+k*3,103,1,C(col))
        d.oval(ax,112,4,2,C(col),.4)
    for sx,sy in ((20,120),(60,118),(104,121)): d.curve([(sx-3,sy),(sx-3,sy-4),(sx+3,sy-4),(sx+3,sy)],C('#ffe8d6'),.4,close=True)
    bubbles(d,[(140,62,1.4),(142,54,1),(40,50,1.2)])
def shallows(d,x,y):
    sea(d,x,y,['#caf0f8','#a8e6ff','#90dbf4']); rays(d,[20,70,120,160])
    d.curve([(10,32),(30,28),(50,36),(70,32),(90,28),(110,36),(130,32),(150,28),(170,36),(186,32),(186,25),(10,25)],C('#fff3b0'),.5,close=True)
    d.curve([(104,32),(110,44),(150,44),(158,32)],C('#e63946'),.6,close=True); d.ln(106,36,156,36,.5,white)
    d.box(x,y+86,176,13,C('#f2d49b'))
    for gx in range(16,186,14): d.curve([(gx,113),(gx-2,106),(gx+2,102),(gx,98)],lw=.8,stroke=C('#52b788'))
    for sx,sy in ((40,118),(130,120),(170,116)): d.curve([(sx-3,sy),(sx-3,sy-4),(sx+3,sy-4),(sx+3,sy)],C('#ffe8d6'),.4,close=True)
    bubbles(d,[(60,70,1.4),(62,62,1),(150,80,1.2)])

STORY=Story(file='story-example-underwater-A4.pdf',title='Shelly and the Old Net',
  cast=[('Finn','Loves snorkelling',['Float']),('Shelly','A gentle sea turtle',['Float']),
        ('Puff','A pufferfish, scared easily',['Hop']),('Inky','A clever octopus',['Sway']),
        ('Chomp','A shark. Big teeth, kind heart',['Sway']),('Sunny','A cheerful starfish',['Spin'])],
  draw=[finn,shelly,puff,inky,chomp,sunny],
  pages=[([1,2,3,6],'Underwater','Happy','Finn goes snorkelling at the coral reef. He waves to Shelly the turtle, Puff the pufferfish and Sunny the starfish.',
          'bubbles, waves above','"splash!" as Finn dives in'),
         ([1,2],'Underwater','Tense','Near an old shipwreck, Shelly gets stuck in a fishing net! "Help! I can\'t get out!" Finn pulls, but the net is too strong.',
          'creaky old ship','net stretching "creeak"'),
         ([1,3,4],'Underwater','Adventure','Finn swims into the kelp forest to find help. Puff gets a fright and puffs up! Inky says, "Only Chomp\'s teeth can cut that net."',
          'swishing kelp','"puff!", bubbles "blub blub"'),
         ([1,3,4,5],'Ocean','Spooky','They swim to Chomp\'s dark cave. Puff is shaking. A big shark swims out... "Of course I\'ll help!" says Chomp with a smile.',
          'deep water rumbling','"gulp!", a big "swoosh"'),
         ([1,2,3,4,5,6],'Underwater','Happy','Chomp bites through the net and Shelly is free! They all swim up to the sunny shallows for a happy dance. Finn takes the old net home to the bin.',
          'waves above, bubbles','"snip snap!", "splash!"')],
  backdrops=[reef,shipwreck,kelp,cave,shallows])
