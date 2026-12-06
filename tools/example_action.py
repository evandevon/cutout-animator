"""An action example story for the story template: 'Super Kai and the Runaway Train'."""
from reportlab.lib.colors import white
from make_example import Story, C, INK, SKIN, person, face, cloud, flowers

# ---- characters ----
def kai(d,cx,y):
    cape=C('#e63946')
    person(d,cx,y,C('#1d70b8'),legs=C('#1d70b8'),style='short',hair=C('#2b1d12'),skin=C('#c68a5a'),arms=('up','out'),shoes=cape,
           before=lambda:d.poly([(cx-7,y+18),(cx+7,y+18),(cx+20,y+44),(cx+6,y+40),(cx-4,y+44)],cape))
    d.poly([(cx-4,y+22),(cx+4,y+22),(cx,y+29)],C('#ffd60a'),.5); d.box(cx-9,y+31,18,2.5,C('#ffd60a'),.4)
    d.box(cx-6.2,y+9.4,12.4,3,C('#e63946'),0); d.circ(cx-2,y+11,.7,white,0); d.circ(cx+2,y+11,.7,white,0)
def gloop(d,cx,y):
    h=person(d,cx,y,white,legs=C('#6c757d'),style='wild',hair=C('#9be564'),arms=('down','out'),shoes=INK)
    d.ln(cx,y+18,cx,y+35,.4); d.box(cx+3,y+21,4,5,C('#9be564'),.35)
    for ex in (-2.3,2.3): d.circ(cx+ex,y+11.5,2.2,C('#06d6a0'),.5)
    d.ln(cx-6,y+11.5,cx-4.5,y+11.5,.5); d.ln(cx+4.5,y+11.5,cx+6,y+11.5,.5)
    hx,hy=h[1]; d.box(hx-1,hy-5,4,6,C('#e9ecef'),.4); d.box(hx-1,hy-2,4,3,C('#80ed99'),0)  # a test tube of goo
def gloopbot(d,cx,y):
    grey=C('#adb5bd')
    for sx in (-1,1): d.box(cx+sx*6-2.5,y+36,5,9,grey,.5); d.box(cx+sx*6-4,y+45,8,2.5,C('#495057'),.4)
    for sx in (-1,1): d.box(cx+sx*15-2.5,y+22,5,12,grey,.5); d.circ(cx+sx*15,y+36,2.6,C('#80ed99'),.5)
    d.box(cx-12,y+20,24,17,grey,.6); d.box(cx-6,y+24,12,8,C('#80ed99'),.5)
    for k in range(3): d.circ(cx-3+k*3,y+28,1,C('#38b000'),0)
    d.box(cx-8,y+6,16,13,grey,.6); d.ln(cx,y+6,cx,y+1,.5); d.circ(cx,y+1,1.4,C('#e63946'),.4)
    d.circ(cx-3.5,y+11.5,2.2,C('#ffd60a'),.5); d.circ(cx+3.5,y+11.5,2.2,C('#ffd60a'),.5); d.box(cx-4,y+15,8,1.6,INK,0)
def train(d,cx,y):
    red=C('#d62828')
    d.blob([(cx-8,y+8,3),(cx-12,y+4,3.5),(cx-17,y+2,4)],C('#e9ecef'),.4)
    d.box(cx-24,y+22,30,14,C('#2b2d42'),.6); d.box(cx-9,y+10,6,12,C('#2b2d42'),.6); d.box(cx-10.5,y+8,9,3,C('#2b2d42'),.5)
    d.box(cx+6,y+12,18,24,red,.6); d.box(cx+4,y+10,22,3,C('#2b2d42'),.5); d.box(cx+10,y+16,10,8,C('#a8dadc'),.5)
    d.poly([(cx-24,y+36),(cx-30,y+40),(cx-24,y+40)],C('#ffd60a'),.5)
    d.box(cx-28,y+36,54,3,C('#495057'),.5)
    for wx,r in ((-18,4.5),(-6,4.5),(14,5.5)):
        d.circ(cx+wx,y+43,r,C('#495057'),.6); d.circ(cx+wx,y+43,1.5,C('#ffd60a'),.4)
    d.ln(cx-18,y+43,cx+14,y+43,.7)
    face(d,cx-16,y+28)
def nana(d,cx,y):
    h=person(d,cx,y,C('#7b2cbf'),dress=True,style='bun',hair=C('#ced4da'),arms=('hold','down'),shoes=INK)
    d.circ(cx-2.2,y+11.5,1.8,None,.4); d.circ(cx+2.2,y+11.5,1.8,None,.4); d.ln(cx-.4,y+11.5,cx+.4,y+11.5,.4)
    hx,hy=h[0]; d.box(hx-5,hy,8,7,C('#e76f51'),.5); d.curve([(hx-4,hy),(hx-3.5,hy-3.5),(hx+1,hy-3.5),(hx+2,hy)],lw=.5)
    for k in range(3): d.circ(cx-3+k*3,y+24,.8,white,0)
def zip_dog(d,cx,y):
    fur=C('#f2f2f2'); spot=C('#3d405b')
    d.poly([(cx+14,y+22),(cx+21,y+18),(cx+28,y+22),(cx+21,y+26)],C('#ffb703'),.4); d.poly([(cx+18,y+22),(cx+21,y+20),(cx+25,y+22),(cx+21,y+24)],C('#fb8500'),0)
    d.box(cx+2,y+17,12,7,C('#adb5bd'),.5)
    for x0 in (-11,-5,7,13): d.box(cx+x0-1.5,y+33,3,11,fur,.5)
    d.oval(cx+1,y+29,16,8,fur); d.oval(cx+5,y+27,4,3,spot,0); d.oval(cx-4,y+32,3,2,spot,0)
    d.circ(cx-15,y+20,7.5,fur); d.oval(cx-11,y+17,2.4,5,spot,.5)
    d.box(cx-21,y+14.5,9,3,C('#ffb703'),.4)
    d.circ(cx-17,y+19,.8,INK,0); d.circ(cx-22.2,y+21.5,1.3,INK,0)
    d.curve([(cx-21,y+24.5),(cx-19,y+26),(cx-17,y+26),(cx-15.5,y+24.5)],lw=.45)
    d.box(cx-9,y+24,4,1.8,C('#e63946'),.3)

# ---- backdrops ----
def city(d,x,y):
    d.box(x,y,176,99,C('#90e0ef')); cloud(d,30,40); cloud(d,130,34,1.2)
    for bx,bw,bh,col in ((10,22,50,'#adb5bd'),(30,18,64,'#6c757d'),(48,26,42,'#e9c46a'),(72,20,72,'#8d99ae'),(92,28,56,'#f4a261'),(120,18,46,'#adb5bd'),(138,24,68,'#6c757d'),(162,24,52,'#e9c46a')):
        d.box(bx,112-bh,bw,bh,C(col),.5)
        for wy in range(int(116-bh),108,7):
            for wx in range(bx+3,bx+bw-3,6): d.box(wx,wy,3,3.5,C('#caf0f8'),0)
    d.box(x,y+87,176,12,C('#495057')); for_lines=[d.box(lx,117.5,10,1.5,white) for lx in range(14,186,20)]
    d.box(76,24,1,10,INK); d.poly([(77,24),(86,27),(77,30)],C('#e63946'),.3)
def lab(d,x,y):
    d.box(x,y,176,99,C('#b7c9b3'))
    for k in range(8): d.ln(10,30+k*9,186,30+k*9,.25,C('#a3b59f'))
    d.box(x,y+80,176,19,C('#6c757d'))
    for k in range(10): d.ln(10+k*18,105,10+k*18,124,.4,C('#5c636a'))
    d.box(18,40,50,64,C('#8d99ae'),.6)
    for k in range(3): d.circ(30+k*13,52,4.5,white,.5); d.ln(30+k*13,52,31.5+k*13,49,.4)
    for k in range(4): d.circ(26+k*10,70,2.2,C(['#e63946','#ffd60a','#06d6a0','#4cc9f0'][k]),.4)
    d.box(26,80,34,14,C('#2b2d42'),.5); d.curve([(28,88),(34,82),(40,94),(46,86),(50,82),(56,90),(58,88)],lw=.5,stroke=C('#80ed99'))
    d.box(80,34,46,30,C('#2b2d42'),.6); d.box(83,37,40,24,C('#4cc9f0'),0)
    d.curve([(86,55),(94,40),(102,58),(110,44),(114,40),(118,50),(120,46)],lw=.6,stroke=white)
    d.box(130,86,52,4,C('#7f4f24'),.5); d.ln(134,90,134,105,.6); d.ln(178,90,178,105,.6)
    for k,col in enumerate(('#80ed99','#ff70a6','#ffd60a')):
        bx=140+k*14; d.poly([(bx,72),(bx+4,72),(bx+4,77),(bx+8,86),(bx-4,86),(bx,77)],white,.5); d.poly([(bx-2.5,82),(bx+6.5,82),(bx+8,86),(bx-4,86)],C(col),0)
        d.circ(bx+2,69,1.2,C(col),0); d.circ(bx+3,65,.9,C(col),0)
    d.ln(130,25,130,40,1.4,C('#6c757d')); d.ln(130,40,186,40,1.4,C('#6c757d'))
def hills_tunnel(d,x,y):
    d.box(x,y,176,99,C('#a2d2ff')); cloud(d,50,38); cloud(d,140,44,.8)
    d.oval(150,110,70,50,C('#7fb069')); d.oval(40,118,60,30,C('#9bc87c'))
    d.box(x,y+82,176,17,C('#bfd98a'))
    d.poly([(126,92),(129,68),(153,68),(156,92)],C('#adb5bd'),.6)                 # stone tunnel mouth
    for k in range(3): d.ln(127.5+k*.5,76+k*6,154.5-k*.5,76+k*6,.3,C('#8d99ae'))
    d.curve([(131,92),(131,72),(151,72),(151,92)],C('#2b2b2b'),.6,close=True)
    # the track: two rails narrowing into the distance, with sleepers straight across them, closer together far away
    A0,A1,B0,B1=(4,110),(136,91),(42,128),(146,91)
    L=lambda p,q,t:(p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t)
    for k in range(17):
        t=1-(1-k/16)**1.7; a,b=L(A0,A1,t),L(B0,B1,t); e=.12
        d.ln(a[0]+(a[0]-b[0])*e,a[1]+(a[1]-b[1])*e,b[0]+(b[0]-a[0])*e,b[1]+(b[1]-a[1])*e,2.2*(1-t*.7),C('#8b5a2b'))
    d.ln(*A0,*A1,.9,C('#495057')); d.ln(*B0,*B1,.9,C('#495057'))
    flowers(d,[(160,110,'#ffd60a'),(90,118,'#ef476f'),(176,118,'#ffd60a')])
def canyon(d,x,y):
    d.box(x,y,176,99,C('#ffc8a2'))
    d.poly([(10,60),(40,64),(66,70),(70,124),(10,124)],C('#d9773a'),.6); d.poly([(186,58),(150,62),(124,72),(120,124),(186,124)],C('#d9773a'),.6)
    for k in range(4): d.ln(14,74+k*12,60,78+k*12,.35,C('#b85f2a')); d.ln(130,80+k*12,182,74+k*12,.35,C('#b85f2a'))
    d.box(66,110,58,14,C('#4cc9f0'),.5); d.curve([(70,116),(78,113),(86,119),(94,116),(102,113),(110,119),(118,116)],lw=.4,stroke=white)
    d.box(10,58,70,4,C('#8d99ae'),.5); d.box(112,58,74,4,C('#8d99ae'),.5)
    for k in range(5): d.ln(14+k*14,62,21+k*14,74,.6); d.ln(21+k*14,62,14+k*14,74,.6)
    for k in range(5): d.ln(118+k*14,62,125+k*14,74,.6); d.ln(125+k*14,62,118+k*14,74,.6)
    d.poly([(80,58),(86,63),(82,66),(78,62)],C('#8d99ae'),.5); d.poly([(112,58),(106,64),(110,66),(114,62)],C('#8d99ae'),.5)
    d.ln(10,57,80,57,.8,C('#495057')); d.ln(112,57,186,57,.8,C('#495057'))
def station(d,x,y):
    d.box(x,y,176,99,C('#cde7f0'))
    d.box(x,y+22,176,52,C('#e9c46a')); for_b=[d.box(bx,48,1,52,C('#d4a94f')) for bx in range(20,186,14)]
    d.poly([(10,25),(186,25),(186,40),(10,40)],C('#2a9d8f'),.6)
    for px in (30,96,162): d.box(px,40,4,56,C('#264653'),.5)
    d.circ(98,56,8,white,.6); d.ln(98,56,98,51,.6); d.ln(98,56,102,57,.6)
    d.box(126,50,40,9,C('#264653'),.5); d.text(129,56.8,'SUNNYVALE',7,True,white)
    d.box(x,y+71,176,10,C('#adb5bd')); d.ln(10,96,186,96,.6); d.box(x,y+80,176,3,C('#ffd60a'))
    d.box(x,y+83,176,16,C('#6c584c'))
    for k in range(18): d.box(12+k*10,110,5,10,C('#8b5a2b'))
    d.ln(10,111,186,111,.9,C('#495057')); d.ln(10,119,186,119,.9,C('#495057'))
    d.box(46,82,24,3,C('#8b5a2b'),.5); d.box(46,76,24,3,C('#8b5a2b'),.5); d.ln(48,85,48,96,.6); d.ln(68,85,68,96,.6)

STORY=Story(file='story-example-action-A4.pdf',title='Super Kai and the Runaway Train',
  cast=[('Super Kai','Super fast and super strong',['Float']),('Dr Gloop','Loves goo. Not very nice',['Sway']),
        ('Gloop-bot','Dr Gloop\'s robot',['Hop']),('The train','Red and fast, can\'t stop!',['Sway']),
        ('Nana Rose','On the train, very calm',['Sway']),('Zip','Kai\'s rocket dog',['Float'])],
  draw=[kai,gloop,gloopbot,train,nana,zip_dog],
  pages=[([1,6],'Wind','Adventure','Super Kai and Zip fly high over the city of Sunnyvale, looking for anyone who needs help. Everything is quiet... for now.',
          'city traffic, wind','"whoosh!" as they fly'),
         ([2,3],'Underwater','Tense','In his secret lab, Dr Gloop laughs. "Gloop-bot, go and break the train tracks! Ha ha ha!" The robot stomps away.',
          'bubbling potions','robot stomps "clank, clank"'),
         ([1,3,4,5,6],'Wind','Adventure','The train is going too fast and can\'t stop! Nana Rose is on board. Zip grabs Gloop-bot, and Kai zooms after the train.',
          'the train rumbling','train horn "toot toot!"'),
         ([1,4,5],'Wind','Tense','The bridge is broken! Super Kai holds up the tracks with all his strength. "Hold on, Nana Rose!" The train rolls safely across.',
          'wind in the canyon','screeching wheels, "crash!"'),
         ([1,2,3,4,5,6],'Wind','Happy','The train stops at Sunnyvale Station. Nana Rose gives Kai a big hug. Dr Gloop says sorry and fixes the tracks.',
          'a busy crowd','train brakes "pssshhh"')],
  backdrops=[city,lab,hills_tunnel,canyon,station])
