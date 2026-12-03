"""Draws templates/story-example-A4.pdf: the story template filled in the way a child would, to show the class
what goes where. Backdrops show only the place; the characters are drawn once, on the cast page, with no background.
Red notes point this out. Run tools/make_templates.py (it calls build() here) from the repo folder."""
import os
from reportlab.lib.units import mm
from reportlab.lib.colors import HexColor, white
from reportlab.lib.utils import simpleSplit
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from make_templates import Sheet, cast_page, stage_page, SOUNDS, MUSIC, ANIM

HERE=os.path.dirname(os.path.abspath(__file__))
pdfmetrics.registerFont(TTFont('Kid',os.path.join(HERE,'fonts','ComicRelief-Regular.ttf')))  # Comic Relief, SIL Open Font License
pdfmetrics.registerFont(TTFont('KidB',os.path.join(HERE,'fonts','ComicRelief-Bold.ttf')))
INK=HexColor('#2b2b2b'); PEN=HexColor('#1f3f99'); RED=HexColor('#d01f2f')
C=lambda h:HexColor(h)

# ---- the story ----
TITLE='The Kite in the Tree'
CAST=[('Mia','Loves flying her new kite',['Hop']),
      ('Grandpa Ted','Kind and funny, walks slowly',[]),
      ('Pip','Mia\'s dog. Very jumpy!',['Hop']),
      ('The kite','Red and yellow, long tail',['Float']),
      ('Maggie the magpie','Clever and a bit bossy',['Float']),
      ('The Wind','Strong and sneaky',['Sway'])]
PAGES=[ # who is in it, background sound, music, what happens, background sounds, sound effects
  ([1,2,3,4],'Forest','Happy','Mia, Grandpa Ted and Pip go to the park on a sunny morning. Mia has a brand new red kite. She runs and it flies up high!',
   'birds, kids playing far away','Pip barks "woof woof!"'),
  ([1,2,3,4,6],'Wind','Tense','The Wind blows really hard. WHOOSH! The kite spins around and gets stuck at the very top of a tall gum tree. Mia is sad. She says "Oh no! My kite!"',
   'wind, leaves rustling','"whoosh!" as the kite spins'),
  ([1,2,3,4],'Forest','Silly','Mia jumps and jumps. Pip jumps too, but they can\'t reach it. Grandpa Ted tries with his walking stick, but it is too short!',
   'birds','"boing!" when they jump, "woof!"'),
  ([1,4,5],'Wind','Adventure','Maggie the magpie flies up into the branches. She pulls the kite string with her beak and the kite floats free!',
   'wind in the leaves','magpie song, "swish!"'),
  ([1,2,3,4,5],'Forest','Happy','The kite flies again! Mia says "Thank you, Maggie!" Everyone cheers "Yay!" and they have a picnic on the hill while the sun goes down.',
   'birds, a gentle breeze','the kite flapping in the wind'),
]

class Draw(Sheet):
    """Shapes in millimetres from the top-left of the page, with thick 'felt pen' outlines."""
    bb=None  # when a list [x0,y0,x1,y1], every shape drawn also stretches it (used to measure characters)
    def _bb(s,pts,pad=0):
        if s.bb is None: return
        for x,y in pts: s.bb[0]=min(s.bb[0],x-pad); s.bb[1]=min(s.bb[1],y-pad); s.bb[2]=max(s.bb[2],x+pad); s.bb[3]=max(s.bb[3],y+pad)
    def _style(s,fill,lw,stroke=INK):
        c=s.c; c.setLineWidth(lw*mm); c.setStrokeColor(stroke); c.setLineJoin(1); c.setLineCap(1)
        if fill is not None: c.setFillColor(fill)
    def poly(s,pts,fill=None,lw=.6,stroke=INK,close=True):
        s._bb(pts,lw/2); s._style(fill,lw,stroke); p=s.c.beginPath(); p.moveTo(pts[0][0]*mm,s.Y(pts[0][1]))
        for x,y in pts[1:]: p.lineTo(x*mm,s.Y(y))
        if close: p.close()
        s.c.drawPath(p,stroke=1 if lw else 0,fill=1 if fill is not None else 0)
    def curve(s,pts,fill=None,lw=.6,stroke=INK,close=False):
        """pts: start, then groups of 3 (control, control, end) for smooth curves."""
        s._bb(pts,lw/2); s._style(fill,lw,stroke); p=s.c.beginPath(); p.moveTo(pts[0][0]*mm,s.Y(pts[0][1]))
        for i in range(1,len(pts)-2,3): p.curveTo(*[v for q in pts[i:i+3] for v in (q[0]*mm,s.Y(q[1]))])
        if close: p.close()
        s.c.drawPath(p,stroke=1 if lw else 0,fill=1 if fill is not None else 0)
    def circ(s,x,y,r,fill=None,lw=.6,stroke=INK):
        s._bb([(x-r,y-r),(x+r,y+r)],lw/2); s._style(fill,lw,stroke); s.c.circle(x*mm,s.Y(y),r*mm,stroke=1 if lw else 0,fill=1 if fill is not None else 0)
    def oval(s,x,y,rx,ry,fill=None,lw=.6,stroke=INK):
        s._bb([(x-rx,y-ry),(x+rx,y+ry)],lw/2); s._style(fill,lw,stroke); s.c.ellipse((x-rx)*mm,s.Y(y+ry),(x+rx)*mm,s.Y(y-ry),stroke=1 if lw else 0,fill=1 if fill is not None else 0)
    def box(s,x,y,w,h,fill,lw=0,stroke=INK):
        s._bb([(x,y),(x+w,y+h)],lw/2); s._style(fill,lw,stroke); s.c.rect(x*mm,s.Y(y+h),w*mm,h*mm,stroke=1 if lw else 0,fill=1)
    def ln(s,x0,y0,x1,y1,lw=.6,col=INK): s._bb([(x0,y0),(x1,y1)],lw/2); s._style(None,lw,col); s.c.line(x0*mm,s.Y(y0),x1*mm,s.Y(y1))
    def blob(s,parts,fill,lw=.6):
        """Overlapping circles with one outline round the outside (cloud, tree tops, bushes)."""
        for x,y,r in parts: s.circ(x,y,r,None,lw)
        for x,y,r in parts: s.circ(x,y,r-lw/2,fill,0)
    def write(s,x,y,t,size=11,col=PEN,font='Kid'):
        s.c.setFillColor(col); s.c.setFont(font,size); s.c.drawString(x*mm,s.Y(y),t)
    def check(s,x,y,size):
        s.poly([(x+.6,y+size*.5),(x+size*.42,y+size-.5),(x+size+1.2,y-1.6)],lw=.55,stroke=PEN,close=False)
    def clip(s,x,y,w,h):
        s.c.saveState(); p=s.c.beginPath(); p.rect(x*mm,s.Y(y+h),w*mm,h*mm); s.c.clipPath(p,stroke=0,fill=0)
    def whiteout(s,x,y,w,h): s.box(x,y,w,h,white)
    def note(s,x,y,lines,size=8):
        for i,t in enumerate(lines): s.text(x,y+i*size*.42,t,size,bold=i==0,col=RED)
    def arrow(s,x0,y0,x1,y1):
        s.ln(x0,y0,x1,y1,.5,RED); dx,dy=x1-x0,y1-y0; L=(dx*dx+dy*dy)**.5; ux,uy=dx/L,dy/L
        s.poly([(x1,y1),(x1-ux*2.6-uy*1.4,y1-uy*2.6+ux*1.4),(x1-ux*2.6+uy*1.4,y1-uy*2.6-ux*1.4)],fill=RED,lw=0)

SKIN=C('#f6c9a2')
def face(d,x,y,smile=True):
    d.circ(x-2,y-.5,.55,INK,0); d.circ(x+2,y-.5,.55,INK,0)
    if smile: d.curve([(x-2.2,y+2),(x-1,y+3.6),(x+1,y+3.6),(x+2.2,y+2)],lw=.45)
    else: d.curve([(x-2,y+3.2),(x-1,y+2),(x+1,y+2),(x+2,y+3.2)],lw=.45)

ARMS={'down':(14,31),'wave':(16,11),'out':(18,24),'hold':(13,28),'up':(10,6)}
def person(d,cx,y,top,legs=None,dress=False,hair=C('#7a4a21'),style='short',skin=SKIN,arms=('down','down'),shoes=INK,smile=True,before=None):
    """A child-drawn person standing in a 52 mm box. Returns where the hands are, for things they hold."""
    if style=='long': d.box(cx-7,y+7,14,13,hair,.5)
    if before: before()
    if dress:
        for sx in (-1,1): d.ln(cx+sx*3.5,y+38,cx+sx*4.5,y+46.5); d.oval(cx+sx*5.5,y+47.3,2.6,1.4,shoes,.5)
    else:
        for sx in (-1,1): d.box(cx+sx*4.5-(3 if sx>0 else 0),y+33,3,12.5,legs or C('#3d5a80'),.5); d.oval(cx+sx*5,y+46.3,3.2,1.4,shoes,0)
    hands=[]
    for sx,a in zip((-1,1),arms):
        ex,ey=ARMS[a]; hx,hy=cx+sx*ex,y+ey; d.ln(cx+sx*6,y+20,hx,hy,.7); hands.append((hx,hy))
    if dress: d.poly([(cx-3,y+17),(cx+3,y+17),(cx+12,y+39),(cx-12,y+39)],top)
    else: d.poly([(cx-8,y+18),(cx+8,y+18),(cx+9,y+35),(cx-9,y+35)],top)
    for hx,hy in hands: d.circ(hx,hy,1.6,skin,.5)
    if style=='bunches': d.circ(cx-8.5,y+8,3,hair,.5); d.circ(cx+8.5,y+8,3,hair,.5)
    if style=='bun': d.circ(cx,y+3.5,3,hair,.5)
    d.circ(cx,y+11,6.2,skin)
    if style in ('short','bunches','long','bun'):
        d.curve([(cx-6.4,y+10),(cx-6,y+3),(cx+6,y+3),(cx+6.4,y+10),(cx+3,y+6),(cx-3,y+6),(cx-6.4,y+10)],hair,.5,close=True)
    if style=='wild': d.poly([(cx-7,y+10),(cx-9,y+4),(cx-5,y+5),(cx-4,y+1),(cx-1,y+4),(cx+2,y),(cx+4,y+4),(cx+8,y+2),(cx+7,y+6),(cx+9,y+9),(cx+5,y+7),(cx-4,y+7)],hair,.5)
    face(d,cx,y+12,smile)
    return hands

# ---- the six characters, each drawn in its own box with no background ----
def mia(d,cx,y):
    for sx in (-1,1): d.ln(cx+sx*3.5,y+38,cx+sx*4.5,y+47); d.oval(cx+sx*5.5,y+47.3,2.6,1.4,C('#e63946'),.5)
    d.ln(cx-5,y+21,cx-15,y+30); d.ln(cx+5,y+21,cx+16,y+12)
    d.circ(cx-15.5,y+30.5,1.6,SKIN,.5); d.circ(cx+16.5,y+11.5,1.6,SKIN,.5)
    d.poly([(cx-3,y+17),(cx+3,y+17),(cx+12,y+39),(cx-12,y+39)],C('#9b5de5'))
    for k in range(3): d.circ(cx-5+k*5,y+33,1.1,C('#fee440'),0)
    d.circ(cx-8.5,y+8,3,C('#7a4a21'),.5); d.circ(cx+8.5,y+8,3,C('#7a4a21'),.5)       # bunches
    d.circ(cx,y+11,6.2,SKIN); d.curve([(cx-6.4,y+10),(cx-6,y+3),(cx+6,y+3),(cx+6.4,y+10),(cx+3,y+6),(cx-3,y+6),(cx-6.4,y+10)],C('#7a4a21'),.5,close=True)
    face(d,cx,y+12)
def grandpa(d,cx,y):
    for sx in (-1,1): d.box(cx+sx*4.5-(3 if sx>0 else 0),y+33,3,12,C('#8d6e63'),.5); d.oval(cx+sx*5,y+46,3.2,1.4,INK,0)
    d.poly([(cx-9,y+18),(cx+9,y+18),(cx+10,y+35),(cx-10,y+35)],C('#2a9d8f'))
    for k in range(3): d.circ(cx,y+22+k*4,.7,C('#f4a261'),0)
    d.ln(cx-9,y+20,cx-14,y+31); d.circ(cx-14.5,y+32,1.6,SKIN,.5)
    d.ln(cx+9,y+20,cx+15,y+27); d.ln(cx+16.5,y+28,cx+18,y+48,.9,C('#6d4c41'))
    d.curve([(cx+16.5,y+28),(cx+16,y+24.5),(cx+12.5,y+24.5),(cx+13,y+27.5)],lw=.9,stroke=C('#6d4c41'))
    d.circ(cx+15.8,y+27.6,1.6,SKIN,.5)
    d.circ(cx,y+11,6.2,SKIN); d.blob([(cx-6,y+11,1.8),(cx+6,y+11,1.8)],white,.4)
    d.circ(cx-2.2,y+11.5,1.7,None,.4); d.circ(cx+2.2,y+11.5,1.7,None,.4); d.ln(cx-.5,y+11.5,cx+.5,y+11.5,.4)
    d.curve([(cx-3,y+14.6),(cx-1.5,y+13.5),(cx+1.5,y+13.5),(cx+3,y+14.6)],white,.4,close=True)
    d.box(cx-9,y+5.5,18,1.6,C('#795548'),.5); d.poly([(cx-5.5,y+5.5),(cx-4.5,y),(cx+4.5,y),(cx+5.5,y+5.5)],C('#795548'),.5)
def pip(d,cx,y):
    tan=C('#e0a96d')
    d.curve([(cx+16,y+28),(cx+20,y+25),(cx+22,y+19),(cx+25,y+16)],lw=1.4,stroke=INK); d.curve([(cx+16,y+28),(cx+20,y+25),(cx+22,y+19),(cx+25,y+16)],lw=.8,stroke=tan)
    for x0 in (-11,-5,7,13): d.box(cx+x0-1.5,y+33,3,13,tan,.5)
    d.oval(cx+1,y+31,17,8.5,tan); d.oval(cx+6,y+29,4,3,C('#8d5a2b'),0)
    d.circ(cx-16,y+22,7.5,tan); d.oval(cx-12,y+20,2.4,5,C('#8d5a2b'),.5)
    d.circ(cx-18,y+20.5,.8,INK,0); d.circ(cx-23.2,y+23,1.3,INK,0)
    d.curve([(cx-22,y+26),(cx-20,y+27.5),(cx-18,y+27.5),(cx-16.5,y+26)],lw=.45); d.oval(cx-19.5,y+28,1.2,1.6,C('#ef476f'),.3)
def kite(d,cx,y):
    d.curve([(cx,y+38),(cx+6,y+44),(cx+12,y+38),(cx+18,y+44),(cx+22,y+48),(cx+28,y+44),(cx+33,y+48)],lw=.45)
    for bx,by,col in ((cx+9,y+41,'#4cc9f0'),(cx+20,y+45.5,'#06d6a0'),(cx+30,y+46.5,'#4cc9f0')):
        d.poly([(bx,by),(bx-2.5,by-1.8),(bx-2.5,by+1.8)],C(col),.4); d.poly([(bx,by),(bx+2.5,by-1.8),(bx+2.5,by+1.8)],C(col),.4)
    d.poly([(cx,y+4),(cx-14,y+18),(cx,y+38)],C('#e63946')); d.poly([(cx,y+4),(cx+14,y+18),(cx,y+38)],C('#ffd60a'))
    d.ln(cx,y+4,cx,y+38,.45); d.ln(cx-14,y+18,cx+14,y+18,.45)
    face(d,cx,y+16)
def magpie(d,cx,y):
    for x0 in (-2,3): d.ln(cx+x0,y+35,cx+x0-1,y+45,.5); d.ln(cx+x0-3,y+45.3,cx+x0+1,y+45.3,.5)
    d.poly([(cx+11,y+25),(cx+29,y+19),(cx+30,y+25),(cx+12,y+30)],INK)
    d.oval(cx,y+28,14,8.5,INK); d.oval(cx+3,y+26,7,3.2,white,0); d.oval(cx+2,y+33,7,2.3,white,0)
    d.circ(cx-13,y+19,6.3,INK); d.oval(cx-8,y+22.5,2.6,3.2,white,0)
    d.poly([(cx-18.5,y+17.5),(cx-27,y+20),(cx-18.5,y+21.5)],C('#b8c0c8'),.45)
    d.circ(cx-14.5,y+17.5,1.5,C('#c1121f'),0); d.circ(cx-14.5,y+17.5,.6,INK,0)
def wind(d,cx,y):
    d.blob([(cx-14,y+26,7),(cx-6,y+20,9),(cx+5,y+19,8.5),(cx+13,y+25,7),(cx+2,y+29,8),(cx-9,y+29,7)],C('#cfe8fb'),.6)
    d.curve([(cx-9,y+21),(cx-8,y+19.5),(cx-6,y+19.5),(cx-5,y+21)],lw=.5); d.curve([(cx+1,y+21),(cx+2,y+19.5),(cx+4,y+19.5),(cx+5,y+21)],lw=.5)
    d.circ(cx-12,y+25,2,C('#f9b4c8'),0); d.circ(cx+8,y+25,2,C('#f9b4c8'),0); d.oval(cx-2,y+27,2,2.4,C('#4a5a6a'),.5)
    for k,yy in enumerate((y+14,y+23,y+32)):
        d.curve([(cx+21,yy),(cx+26,yy-2.5),(cx+30,yy+2.5),(cx+35,yy)],lw=.5,stroke=C('#5fa8d3'))
DRAW=[mia,grandpa,pip,kite,magpie,wind]

# ---- backdrops: only the place, right to the edges, no characters ----
SKY=C('#bde3f7'); GRASS=C('#68b84b'); HILL=C('#93d36c'); LEAF=C('#5e8f3e'); BARK=C('#8b5a2b'); GUM=C('#e9e1d2')
def cloud(d,x,y,k=1): d.blob([(x,y,4*k),(x+5*k,y-2*k,5*k),(x+10*k,y,4*k)],white,.5)
def flowers(d,pts):
    for x,y,c in pts:
        for a,b in ((0,-1.3),(1.3,0),(0,1.3),(-1.3,0)): d.circ(x+a,y+b,1,C(c),0)
        d.circ(x,y,.8,C('#ffd60a'),0)
def gum(d,x,top,w,bot):
    d.poly([(x-w,bot),(x-w*.45,top+30),(x-1.5,top),(x+1.5,top),(x+w*.45,top+30),(x+w,bot)],GUM,.6)
    for k in range(3): d.curve([(x-w*.3+k*2,top+35+k*14),(x-1,top+38+k*14),(x+1,top+33+k*14),(x+w*.25,top+37+k*14)],lw=.35,stroke=C('#b9ab92'))
def park(d,x,y):
    d.box(x,y,176,99,SKY); d.circ(165,40,8,C('#ffd60a'))
    for a in range(8):
        import math; t=a*math.pi/4; d.ln(165+11*math.cos(t),40+11*math.sin(t),165+15*math.cos(t),40+15*math.sin(t),.6,C('#f4a300'))
    cloud(d,38,40); cloud(d,100,34,.8)
    d.oval(70,118,95,40,HILL); d.box(x,y+75,176,24,GRASS)
    d.curve([(80,124),(90,110),(70,104),(95,99),(110,96),(115,99),(120,99)],lw=0,stroke=INK)
    d.poly([(78,124),(92,108),(84,103),(102,99),(108,99),(94,104),(103,110),(96,124)],C('#e9d8a6'),.5)
    d.box(24,72,6,30,BARK,.6); d.blob([(20,66,8),(28,60,9),(35,67,7),(27,71,7)],LEAF)
    d.box(132,94,22,2.5,C('#a0522d'),.5); d.box(132,90,22,2,C('#a0522d'),.5)
    for bx in (134,151): d.ln(bx,96,bx,103,.6)
    flowers(d,[(48,110,'#ef476f'),(56,116,'#9b5de5'),(130,113,'#ef476f'),(150,118,'#f78c6b'),(168,108,'#9b5de5'),(20,118,'#f78c6b')])
def tall_tree(d,x,y):
    d.box(x,y,176,99,C('#a7d5f0')); cloud(d,24,40,.9); cloud(d,150,36,1.1)
    d.box(x,y+80,176,19,GRASS)
    gum(d,98,48,13,112)
    for a,b,c,e in ((98,62,76,50),(98,70,122,54),(98,58,110,44)): d.ln(a,b,c,e,1.6,C('#d8ccb4'))
    d.blob([(74,44,10),(86,36,11),(100,31,12),(114,36,11),(126,44,10),(96,46,9),(112,48,9),(82,50,8)],LEAF)
    d.blob([(30,104,6),(38,101,7),(46,104,6)],C('#4f7d33')); d.blob([(150,105,6),(158,101,7),(166,105,6)],C('#4f7d33'))
    for lx,ly in ((60,118),(120,116),(138,120),(80,114)): d.oval(lx,ly,2.4,1,C('#7a9a4a'),.3)
def tree_bottom(d,x,y):
    d.box(x,y,176,99,C('#a7d5f0')); cloud(d,120,44)
    d.box(x,y+72,176,27,GRASS)
    for px in range(70,190,16): d.box(px,74,3.5,20,C('#c69c6d'),.5)
    d.box(66,78,124,2.5,C('#c69c6d'),.5); d.box(66,86,124,2.5,C('#c69c6d'),.5)
    d.poly([(8,124),(14,112),(22,60),(24,20),(54,20),(52,60),(58,112),(72,124)],GUM,.6)
    d.curve([(14,112),(6,118),(4,122),(2,124)],lw=.6); d.curve([(58,112),(66,118),(74,120),(80,124)],lw=.6)
    for k in range(4): d.curve([(28,45+k*16),(34,48+k*16),(40,42+k*16),(46,46+k*16)],lw=.4,stroke=C('#b9ab92'))
    d.blob([(18,26,10),(34,22,12),(52,24,11),(68,26,9),(84,24,8)],LEAF)
    flowers(d,[(100,112,'#ffd60a'),(130,116,'#ef476f'),(160,110,'#ffd60a')])
def branches(d,x,y):
    d.box(x,y,176,99,C('#8fcbee')); cloud(d,120,96,1.2); cloud(d,40,104)
    d.poly([(10,60),(70,74),(110,70),(110,76),(70,82),(10,72)],GUM,.6)
    d.poly([(186,40),(130,52),(104,50),(104,56),(130,60),(186,52)],GUM,.6)
    d.ln(60,76,48,94,1.4,C('#d8ccb4')); d.ln(140,57,160,80,1.4,C('#d8ccb4'))
    for pts in ([(12,36,9),(26,30,10),(40,36,8)],[(150,30,9),(166,26,10),(182,32,9)],[(92,70,7),(102,66,8),(112,70,7)],[(44,96,7),(54,92,8)],[(156,86,7),(166,82,8),(176,88,7)]):
        d.blob(pts,LEAF)
    d.oval(78,72,9,3.5,C('#a1784d'),.6)
    for k in range(6): d.ln(70+k*3,70,72+k*3,74.5,.3,C('#6d4c2f'))
def sunset(d,x,y):
    for i,col in enumerate(('#ffb4a2','#ffcd94','#ffe8a3','#fff4c7')): d.box(x,y+i*24,176,26,C(col))
    d.circ(140,96,16,C('#ff9f1c'))
    for hx,hy,col in ((22,92,'#e76f51'),(40,94,'#2a9d8f'),(168,94,'#e76f51')):
        d.box(hx,hy,12,9,C(col),.5); d.poly([(hx-1,hy),(hx+6,hy-6),(hx+13,hy)],C('#6d4c41'),.5)
    d.oval(80,126,120,30,C('#4f9a3a')); d.box(x,y+90,176,9,C('#4f9a3a'))
    d.poly([(66,106),(96,104),(100,114),(62,116)],C('#e63946'),.5)
    for k in range(4): d.ln(66+k*8,105.5,63+k*9,116,.35,white);
    d.ln(64,110,98,108.6,.35,white)
    d.box(84,104,8,5,C('#c69c6d'),.5); d.curve([(84,104),(85,100),(91,100),(92,104)],lw=.5)
    flowers(d,[(30,118,'#ffd60a'),(150,120,'#ef476f'),(170,114,'#ffd60a')])
BACKDROPS=[park,tall_tree,tree_bottom,branches,sunset]

# ---- the pages (shared by every example story) ----
from types import SimpleNamespace as Story
KITE=Story(file='story-example-A4.pdf',title=TITLE,cast=CAST,draw=DRAW,pages=PAGES,backdrops=BACKDROPS)

def header(d,st):
    d.write(24+d.c.stringWidth('Name: ','Helvetica-Bold',11)/mm,14.2,'Sample',13)
    d.write(110+d.c.stringWidth('Story: ','Helvetica-Bold',11)/mm,14.2,st.title,13)

def fit(d,draw,x,y,w=86,h=52,m=2.5):
    """Draw a character so all of it sits inside its box: measure it first, then shrink (never grow) and centre it."""
    import io
    from reportlab.pdfgen import canvas
    probe=Draw(canvas.Canvas(io.BytesIO())); probe.bb=[1e9,1e9,-1e9,-1e9]; draw(probe,x+w/2,y)
    x0,y0,x1,y1=probe.bb; k=min(1,(w-2*m)/(x1-x0),(h-2*m)/(y1-y0))
    tx=x+w/2-k*(x0+x1)/2; ty=y+h/2-k*(y0+y1)/2
    if k==1 and y0>=y+m and y1<=y+h-m: ty=0   # already fits: leave the feet where they were
    if k==1 and x0>=x+m and x1<=x+w-m: tx=0
    c=d.c; c.saveState(); from make_templates import H
    c.translate(tx*mm,H*mm-ty*mm-k*H*mm); c.scale(k,k); draw(d,x+w/2,y); c.restoreState()
    return k

def cast(d,st):
    cast_page(d); header(d,st)
    d.whiteout(8,18,200,6.5)
    d.text(10,22.5,'EXAMPLE: draw only the character in each box. No sky, no grass, no background, so the app can cut it out cleanly.',8.5,True,RED)
    for i,(name,about,moves) in enumerate(st.cast):
        x,y=10+(i%3)*95.5,30+(i//3)*83
        fit(d,st.draw[i],x,y)
        for m in moves: j=ANIM.index(m); d.check(x+j*86/4,y+52+1.5,4.5)
        d.write(x+11,y+63.6,name,11); d.write(x+20,y+70.6,about,10)
    d.note(10,107.2,['Each character is drawn once, here. The app puts them into every scene.'],8)

def stage(d,st,k,page):
    who,amb,mus,story,bgs,fx=st.pages[page]
    stage_page(d,k); header(d,st)
    name=['Orientation','Complication','What happens next','Resolution'][k]
    x=10+d.c.stringWidth(name,'Helvetica-Bold',14)/mm+3+d.c.stringWidth('Backdrop: draw the whole place, right to the edges','Helvetica-Bold',8.5)/mm+2
    d.text(x,21.5,'- only the place, no characters!',8.5,True,RED)
    d.clip(10,25,176,99); st.backdrops[page](d,10,25); d.c.restoreState(); d.rect(10,25,176,99)
    for n in who: d.check(196+((n-1)%3)*12,30+((n-1)//3)*8,5.5)
    d.check(196,62+SOUNDS.index(amb)*7.5,5.5); d.check(239,62+MUSIC.index(mus)*7.5,5.5)
    lines=simpleSplit(story,'Kid',11.5,166*mm); assert len(lines)<=4,(st.title,story)
    for i,t in enumerate(lines): d.write(14,150.7+i*10.5,t,11.5)
    d.write(200,153.3,bgs,9.5); d.write(200,175.8,fx,9.5)
    d.whiteout(195,115,93,22)
    d.note(196,119.5,['EXAMPLE','The backdrop is only the place.','The characters are on page 1, ticked above.','The app cuts them out and you move them.'],7.6)
    d.arrow(195,121,188,121)

def build(make):
    from reportlab.pdfgen import canvas
    import example_spooky, example_action, example_fantasy, example_underwater
    for st in (KITE,example_spooky.STORY,example_action.STORY,example_fantasy.STORY,example_underwater.STORY):
        c=canvas.Canvas('templates/'+st.file,pagesize=(297*mm,210*mm)); c.setTitle('Cutout Animator story example: '+st.title); d=Draw(c)
        cast(d,st); c.showPage()
        for p,k in enumerate((0,1,2,2,3)): stage(d,st,k,p); c.showPage()
        c.save()
