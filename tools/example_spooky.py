"""A slightly spooky example story for the story template: 'The Thump in the Night'."""
import math
from reportlab.lib.colors import white
from make_example import Story, C, INK, SKIN, person, face, flowers

# ---- characters ----
def leo(d,cx,y):
    h=person(d,cx,y,C('#4895ef'),legs=C('#4895ef'),style='short',hair=C('#3b2a1a'),arms=('down','out'))
    for k in range(3): d.ln(cx-8+k*.5,y+22+k*5,cx+8.5,y+22+k*5,.35,white)
    hx,hy=h[1]; d.poly([(hx-1,hy-1.5),(hx+6,hy-2.5),(hx+6,hy+2.5),(hx-1,hy+1.5)],C('#ffd166'),.5)   # torch
    d.circ(hx+6.5,hy,2.6,C('#fff3b0'),.5)
def ava(d,cx,y):
    h=person(d,cx,y,C('#f78fb3'),dress=True,style='long',hair=C('#e0a030'),arms=('hold','down'),shoes=C('#f78fb3'))
    hx,hy=h[0]; d.circ(hx-1,hy-4,3.2,C('#b07d4f'),.5); d.circ(hx-3.5,hy-7,1.3,C('#b07d4f'),.4); d.circ(hx+1.5,hy-7,1.3,C('#b07d4f'),.4)  # teddy
    d.oval(hx-1,hy+1.5,3.6,3.4,C('#b07d4f'),.5)
def shadow_cat(d,cx,y):
    blk=C('#2f2f3a')
    d.curve([(cx+10,y+42),(cx+20,y+40),(cx+22,y+28),(cx+16,y+22)],lw=1.8,stroke=blk)
    d.oval(cx+2,y+36,11,10,blk); for_ears=[(cx-9,y+20),(cx-11,y+11),(cx-5,y+16)],[(cx+1,y+16),(cx+5,y+11),(cx+5,y+20)]
    for e in for_ears: d.poly(e,blk)
    d.circ(cx-3,y+22,7.5,blk)
    for ex in (-6,0): d.oval(cx+ex,y+21,1.9,1.4,C('#ffd60a'),0); d.oval(cx+ex,y+21,.5,1.3,INK,0)
    d.poly([(cx-3.6,y+24),(cx-2.4,y+24),(cx-3,y+24.9)],C('#f9b4c8'),0)
    for k in (-1,1):
        for w in (0,1.5): d.ln(cx-3+k*2,y+25+w*.5,cx-3+k*8,y+24+w*1.5,.25,white)
    for fx in (-6,3): d.oval(cx+fx,y+46,3,1.4,blk)
def hoot(d,cx,y):
    br=C('#9c6b3c')
    d.ln(cx-16,y+44,cx+16,y+44,1.4,C('#6d4c2f'))
    d.oval(cx,y+29,11,14,br); d.oval(cx,y+33,7,9,C('#e9d2a8'),0)
    for k in range(3): d.curve([(cx-3,y+30+k*3.5),(cx-1.5,y+31.5+k*3.5),(cx+1.5,y+31.5+k*3.5),(cx+3,y+30+k*3.5)],lw=.3)
    d.poly([(cx-10,y+16),(cx-8,y+9),(cx-4,y+15)],br); d.poly([(cx+10,y+16),(cx+8,y+9),(cx+4,y+15)],br)
    for ex in (-4.5,4.5): d.circ(cx+ex,y+20,4,white,.5); d.circ(cx+ex,y+20,2,C('#f4a300'),0); d.circ(cx+ex,y+20,1,INK,0)
    d.poly([(cx-1.2,y+23),(cx+1.2,y+23),(cx,y+26)],C('#f4a300'),.4)
    for fx in (-4,4): d.ln(cx+fx-1.5,y+43,cx+fx+1.5,y+43,.9,C('#f4a300'))
    d.curve([(cx-11,y+24),(cx-15,y+30),(cx-13,y+38),(cx-9,y+40)],lw=.5)
def boo(d,cx,y):
    d.curve([(cx-13,y+44),(cx-14,y+24),(cx-12,y+4),(cx,y+4),(cx+12,y+4),(cx+14,y+24),(cx+13,y+44),
             (cx+10,y+40),(cx+8,y+40),(cx+6,y+45),(cx+3,y+40),(cx,y+40),(cx-2,y+45),(cx-5,y+40),(cx-8,y+40),(cx-10,y+46),(cx-13,y+44)],white,.6,close=True)
    d.curve([(cx-13,y+24),(cx-20,y+24),(cx-21,y+17),(cx-19,y+15)],lw=.6); d.curve([(cx+13,y+24),(cx+19,y+22),(cx+21,y+28),(cx+19,y+30)],lw=.6)
    d.oval(cx-4,y+17,1.8,2.6,INK,0); d.oval(cx+4,y+17,1.8,2.6,INK,0); d.oval(cx,y+24,2,2.6,INK,0)
    d.circ(cx-8,y+21,1.8,C('#f9b4c8'),0); d.circ(cx+8,y+21,1.8,C('#f9b4c8'),0)
def bat(d,cx,y):
    pur=C('#4a3a6b')
    for sx in (-1,1):
        d.poly([(cx,y+22),(cx+sx*8,y+14),(cx+sx*26,y+12),(cx+sx*22,y+20),(cx+sx*24,y+27),(cx+sx*17,y+25),(cx+sx*14,y+32),(cx+sx*8,y+27)],pur)
    d.oval(cx,y+26,5.5,8,pur); d.poly([(cx-5,y+20),(cx-4,y+13),(cx-1,y+18)],pur); d.poly([(cx+5,y+20),(cx+4,y+13),(cx+1,y+18)],pur)
    d.circ(cx-2,y+21,1.1,white,0); d.circ(cx+2,y+21,1.1,white,0); d.circ(cx-2,y+21,.5,INK,0); d.circ(cx+2,y+21,.5,INK,0)
    d.poly([(cx-1.6,y+24.5),(cx-.6,y+24.5),(cx-1.1,y+26)],white,.2); d.poly([(cx+.6,y+24.5),(cx+1.6,y+24.5),(cx+1.1,y+26)],white,.2)

# ---- backdrops ----
NIGHT=C('#3d3b6e'); MOONC=C('#fff3b0')
def stars(d,pts):
    for x,y in pts: d.ln(x-1.2,y,x+1.2,y,.35,MOONC); d.ln(x,y-1.2,x,y+1.2,.35,MOONC)
def old_house(d,x,y):
    d.box(x,y,176,99,NIGHT); d.circ(160,42,9,MOONC); d.circ(156,40,1.5,C('#efe3a0'),0); d.circ(162,46,1,C('#efe3a0'),0)
    stars(d,[(20,34),(40,46),(70,32),(120,38),(132,30),(176,58),(100,50)])
    d.box(x,y+71,176,28,C('#355e3b')); d.poly([(88,98),(98,98),(102,124),(84,124)],C('#6b6b78'),.4)  # grass and a path to the door
    d.box(64,58,56,40,C('#6b5b7b'),.6); d.poly([(58,58),(92,36),(126,58)],C('#4a3f5c'),.6); d.box(106,38,6,14,C('#4a3f5c'),.5)
    for wx,wy in ((70,64),(104,64),(70,80)): d.box(wx,wy,10,9,C('#ffd166'),.5); d.ln(wx+5,wy,wx+5,wy+9,.4); d.ln(wx,wy+4.5,wx+10,wy+4.5,.4)
    d.box(88,80,10,18,C('#4a2e1f'),.5); d.circ(92,49,3.5,C('#ffd166'),.5); d.ln(88.5,49,95.5,49,.4); d.ln(92,45.5,92,52.5,.4)  # round attic window in the roof
    for k in range(9): d.poly([(130+k*6,108),(131.5+k*6,96-(k%3)),(133+k*6,108)],C('#8d8d99'),.4)
    d.ln(128,100,186,101,.6); d.ln(128,105,186,106,.6); d.ln(128,108,186,108,.5,C('#2a4a2f'))
    d.ln(28,124,30,70,2.2,C('#4a3a2a')); d.ln(29,86,16,70,1.2,C('#4a3a2a')); d.ln(30,78,44,62,1.2,C('#4a3a2a')); d.ln(40,67,48,66,.8,C('#4a3a2a')); d.ln(20,74,14,74,.8,C('#4a3a2a'))
def hallway(d,x,y):
    d.box(x,y,176,72,C('#7d5a7a'))
    for k in range(12): d.ln(16+k*15,25,16+k*15,97,.4,C('#6b4a68'))
    d.box(x,y+72,176,27,C('#8b5a2b'))
    for k in range(6): d.ln(10,100+k*4.5,186,100+k*4.5,.35,C('#6d4422'))
    for k in range(7): d.poly([(118+k*10,97-k*9),(186,97-k*9),(186,88-k*9),(118+k*10,88-k*9)],C('#a0703f'),.5)
    d.ln(118,97,182,34,.7); d.ln(118,88,118,70,.7)
    for fx,fy in ((24,38),(60,40)):
        d.box(fx,fy,22,26,C('#c9a227'),.6); d.box(fx+3,fy+3,16,20,C('#2e2a4f'),0); d.circ(fx+13,fy+9,3,MOONC,0); d.poly([(fx+3,fy+23),(fx+9,fy+15),(fx+19,fy+23)],C('#3f6b3f'),0)
    d.box(36,80,20,3,C('#5b3a21'),.5); d.ln(40,83,40,96,.6); d.ln(52,83,52,96,.6)
    d.box(44,71,4,9,white,.5); d.poly([(46,71),(44.6,67.5),(46,64),(47.4,67.5)],C('#ffb703'),.4)
    d.oval(70,112,30,6,C('#9d2b2b'),.6); d.oval(70,112,24,4,C('#c94c4c'),0)
def attic(d,x,y):
    d.box(x,y,176,99,C('#6e5038'))
    for k in range(9): d.ln(10+k*22,25,10+k*22,124,.4,C('#5a3f2b'))
    d.poly([(10,25),(98,25),(10,70)],C('#4a3426'),.6); d.poly([(186,25),(98,25),(186,70)],C('#4a3426'),.6)
    d.box(x,y+82,176,17,C('#8b6a4a')); d.ln(10,107,186,107,.6)
    d.circ(98,58,13,C('#2e2a4f'),.8); d.circ(103,53,4,MOONC,0); d.ln(85,58,111,58,.6); d.ln(98,45,98,71,.6)
    for bx,by,w,h in ((20,88,26,20),(40,94,22,14),(140,86,30,22),(160,98,20,10)):
        d.box(bx,by,w,h,C('#c69c6d'),.5); d.ln(bx,by+4,bx+w,by+4,.35)
    for cx0,cy0,sx in ((10,25,1),(186,25,-1)):
        for r in (6,11,16): d.curve([(cx0+sx*r,cy0),(cx0+sx*r*.8,cy0+r*.3),(cx0+sx*r*.3,cy0+r*.8),(cx0,cy0+r)],lw=.25,stroke=white)
        for a in (0,.5,1): d.ln(cx0,cy0,cx0+sx*16*math.cos(a*math.pi/2),cy0+16*math.sin(a*math.pi/2),.25,white)
    d.ln(70,25,70,52,.4); d.oval(70,55,5,3,C('#ffd166'),.5)
def attic_corner(d,x,y):
    d.box(x,y,176,99,C('#6e5038'))
    for k in range(9): d.ln(10+k*22,25,10+k*22,124,.4,C('#5a3f2b'))
    d.poly([(10,25),(70,25),(10,60)],C('#4a3426'),.6)
    d.box(x,y+80,176,19,C('#8b6a4a')); d.ln(10,105,186,105,.6)
    d.poly([(120,40),(150,40),(140,105),(110,105)],C('#fff3b0'),0); d.box(118,32,34,10,C('#2e2a4f'),.6)
    d.box(28,84,40,22,C('#7f4f24'),.6); d.curve([(28,84),(30,74),(66,74),(68,84)],C('#99582a'),.6,close=True); d.box(44,86,8,6,C('#c9a227'),.5)
    for sx in (0,):
        d.ln(150,72,150,108,.8); d.ln(170,72,170,108,.8); d.box(148,90,24,3,C('#99582a'),.5); d.box(150,68,20,22,C('#b5703a'),.5)
        d.curve([(144,108),(155,112),(165,112),(176,108)],lw=.9)
    d.ln(92,105,92,52,.8); d.ln(86,58,98,50,.6); d.oval(92,50,6,2,C('#3a3a4a'),.5); d.poly([(88,50),(90,44),(94,44),(96,50)],C('#3a3a4a'),.5)
def fireplace(d,x,y):
    d.box(x,y,176,99,C('#e9c46a'))
    for k in range(10): d.circ(16+k*18,40,1.2,C('#d4a94f'),0); d.circ(25+k*18,58,1.2,C('#d4a94f'),0)
    d.box(x,y+72,176,27,C('#8b5a2b'))
    for k in range(5): d.ln(10,103+k*5,186,103+k*5,.3,C('#7a4e25'))
    d.box(60,46,58,52,C('#b5651d'),.6); d.box(56,42,66,6,C('#7f4f24'),.6); d.box(72,62,34,36,C('#2b2b2b'),.5)
    d.poly([(76,98),(80,80),(84,88),(89,72),(94,88),(98,82),(102,98)],C('#f77f00'),.4); d.poly([(82,98),(86,86),(89,92),(92,84),(96,98)],C('#fcbf49'),0)
    d.ln(76,97,102,97,1.2,C('#6d4c2f'))
    d.box(140,40,30,26,C('#2e2a4f'),.6); d.circ(160,47,3,MOONC,0); d.ln(155,40,155,66,.6); d.ln(140,53,170,53,.6); d.box(138,38,34,3,C('#e76f51'),.5)
    d.oval(89,114,42,7,C('#2a9d8f'),.6); d.oval(89,114,34,5,C('#e9c46a'),0)
    d.box(18,78,26,22,C('#9d2b2b'),.6); d.box(14,72,6,30,C('#7a1f1f'),.6); d.box(42,72,6,30,C('#7a1f1f'),.6); d.box(18,66,26,14,C('#9d2b2b'),.6)
    d.box(130,96,24,3,C('#7f4f24'),.5); d.ln(134,99,134,110,.6); d.ln(150,99,150,110,.6)
    for mx in (135,145): d.box(mx,91,5,5,white,.4)

STORY=Story(file='story-example-spooky-A4.pdf',title='The Thump in the Night',
  cast=[('Leo','Brave (mostly), has a torch',['Hop']),('Ava','Leo\'s big sister, hugs Teddy',['Sway']),
        ('Shadow','Grandma\'s black cat',['Hop']),('Hoot','A wise old owl',['Sway']),
        ('Boo','A lonely little ghost',['Float']),('Flit','A bat who likes to swoop',['Float'])],
  draw=[leo,ava,shadow_cat,hoot,boo,bat],
  pages=[([1,2,3],'Night','Sleepy','Leo and Ava arrive at Grandma\'s old house for a sleepover. It is a dark, windy night. Shadow the cat waits for them at the door.',
          'wind, an owl far away','"meow!"'),
         ([1,2,3,6],'Night','Spooky','THUMP! THUMP! Something is upstairs! Leo grabs his torch. "Did you hear that?" whispers Ava. A bat swoops past them.',
          'a clock ticking','"thump, thump!", creaky stairs'),
         ([1,2,3,4],'Wind','Tense','They tiptoe up to the attic. It is dusty and full of cobwebs. Hoot the owl blinks at them from the round window.',
          'wind outside','owl "twit-twoo!", a door creaks'),
         ([1,2,5],'Night','Spooky','A white shape floats up from the old trunk. "Whooo!" Leo jumps! But it is Boo, a little ghost. "I just want a friend," says Boo.',
          'wind outside','a lid creaks open, "whooo!"'),
         ([1,2,3,5],'Campfire','Happy','They all go downstairs and drink hot chocolate by the fire. "Best friends?" asks Ava. "Best friends!" says Boo.',
          'the fire crackling','mugs clink, "slurp!"')],
  backdrops=[old_house,hallway,attic,attic_corner,fireplace])
