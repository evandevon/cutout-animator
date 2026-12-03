"""A fantasy example story for the story template: 'Ember Loses Her Fire'."""
from reportlab.lib.colors import white
from make_example import Story, C, INK, SKIN, person, face, cloud, flowers

GOLD=C('#ffd60a')
def sparkle(d,x,y,r=2,col=GOLD):
    d.poly([(x,y-r),(x+r*.3,y-r*.3),(x+r,y),(x+r*.3,y+r*.3),(x,y+r),(x-r*.3,y+r*.3),(x-r,y),(x-r*.3,y-r*.3)],col,.3)

# ---- characters ----
def rosie(d,cx,y):
    h=person(d,cx,y,C('#ced4da'),legs=C('#6c757d'),style='bunches',hair=C('#e85d04'),arms=('out','hold'),shoes=C('#7f4f24'))
    d.ln(cx-8,y+26,cx+8,y+26,.4); d.ln(cx-8,y+30,cx+8,y+30,.4)
    hx,hy=h[1]; d.curve([(hx-1,hy-6),(hx+9,hy-6),(hx+9,hy+4),(hx+4,hy+8),(hx-1,hy+4),(hx-1,hy-6)],C('#1d70b8'),.6,close=True)  # shield
    d.ln(hx+4,hy-5,hx+4,hy+6,.6,GOLD); d.ln(hx,hy,hx+8,hy,.6,GOLD)
    d.ln(cx,y+4.2,cx,y-1,.4); d.oval(cx+2,y-1.5,3,1.6,C('#e63946'),.4)
def ember(d,cx,y):
    red=C('#e85d04'); belly=C('#ffd166')
    d.curve([(cx+10,y+38),(cx+22,y+42),(cx+26,y+32),(cx+30,y+26)],lw=2.4,stroke=INK); d.curve([(cx+10,y+38),(cx+22,y+42),(cx+26,y+32),(cx+30,y+26)],lw=1.6,stroke=red)
    d.poly([(cx+28,y+27),(cx+34,y+22),(cx+32,y+30)],red,.5)
    d.poly([(cx+2,y+24),(cx+12,y+8),(cx+18,y+14),(cx+22,y+10),(cx+20,y+22),(cx+10,y+28)],C('#f48c06'),.6)
    for x0 in (-6,6): d.box(cx+x0-2,y+38,4,8,red,.5); d.oval(cx+x0,y+46,3,1.3,red,.4)
    d.oval(cx,y+33,11,10,red); d.oval(cx-2,y+35,6,7,belly,0)
    for k in range(3): d.ln(cx-6,y+31+k*3,cx+2,y+31+k*3,.3,C('#e0a030'))
    d.circ(cx-8,y+18,8,red); d.oval(cx-14,y+21,4.5,3.5,red,.5)
    d.poly([(cx-12,y+11),(cx-14,y+5),(cx-9,y+10)],belly,.4); d.poly([(cx-5,y+11),(cx-3,y+5),(cx-1,y+12)],belly,.4)
    d.circ(cx-9,y+16.5,1.6,white,.3); d.circ(cx-9.3,y+16.5,.8,INK,0); d.circ(cx-16.5,y+20,.5,INK,0)
    d.curve([(cx-15,y+23.5),(cx-12,y+25),(cx-9,y+24),(cx-7,y+22.5)],lw=.4)
def wizard(d,cx,y):
    blue=C('#3a0ca3')
    h=person(d,cx,y,blue,dress=True,style='none',arms=('down','out'),shoes=blue)
    d.poly([(cx-12,y+39),(cx+12,y+39),(cx+13,y+46),(cx-13,y+46)],blue,.6)
    for sx,sy in ((cx-5,y+30),(cx+4,y+36),(cx+1,y+24)): sparkle(d,sx,sy,1.6)
    d.poly([(cx-5,y+14),(cx+5,y+14),(cx+3,y+28),(cx,y+31),(cx-3,y+28)],white,.5)
    d.poly([(cx-10,y+6),(cx+10,y+6),(cx+2,y-6),(cx+6,y-9)],blue,.6); sparkle(d,cx+1,y+1,1.6)
    hx,hy=h[1]; d.ln(hx+1,hy-14,hx+1,hy+22,1,C('#7f4f24')); d.circ(hx+1,hy-15,2.4,C('#4cc9f0'),.5); d.circ(hx,hy,1.6,SKIN,.5)
def twinkle(d,cx,y):
    for sx in (-1,1):
        d.oval(cx+sx*9,y+13,8,5,C('#bde0fe'),.5); d.oval(cx+sx*8,y+22,6,3.5,C('#bde0fe'),.5)
    h=person(d,cx,y+2.5,C('#ff70a6'),dress=True,style='short',hair=C('#9d4edd'),arms=('hold','wave'),shoes=C('#ff70a6'))
    hx,hy=h[1]; d.ln(hx,hy,hx+5,hy-6,.6); sparkle(d,hx+6,hy-7.5,2.6)
    for sx,sy in ((cx-18,y+38),(cx+17,y+40),(cx-15,y+5)): sparkle(d,sx,sy,1.4)
def grumble(d,cx,y):
    g=C('#6a994e')
    for sx in (-1,1): d.box(cx+sx*8-4,y+36,8,9,C('#7f4f24'),.5); d.oval(cx+sx*8,y+46,6,1.8,g,.5)
    for sx in (-1,1): d.ln(cx+sx*14,y+22,cx+sx*20,y+38,2,INK); d.ln(cx+sx*14,y+22,cx+sx*20,y+38,1.3,g); d.circ(cx+sx*20,y+39,2.6,g,.5)
    d.oval(cx,y+28,15,12,g); d.oval(cx,y+34,10,6,C('#a7c957'),0)
    d.poly([(cx-13,y+34),(cx+13,y+34),(cx+12,y+40),(cx-12,y+40)],C('#7f4f24'),.5)
    d.circ(cx,y+13,8.5,g)
    for sx in (-1,1): d.poly([(cx+sx*8,y+10),(cx+sx*13,y+7),(cx+sx*9,y+14)],g,.5)
    d.poly([(cx-3,y+5),(cx-1,y+1),(cx,y+5),(cx+2,y+1),(cx+3,y+5)],C('#7f4f24'),.4)
    d.circ(cx-3,y+11,1,INK,0); d.circ(cx+3,y+11,1,INK,0); d.ln(cx-5,y+8.5,cx-1.5,y+9.5,.6); d.ln(cx+5,y+8.5,cx+1.5,y+9.5,.6)
    d.oval(cx,y+14.5,2.6,2,C('#588157'),.4)
    d.curve([(cx-4,y+19),(cx-2,y+17.5),(cx+2,y+17.5),(cx+4,y+19)],lw=.5)
    d.poly([(cx-3,y+18),(cx-2.3,y+16.6),(cx-1.6,y+18)],white,.25)
def crystal(d,cx,y):
    pur=C('#9d4edd')
    d.oval(cx,y+44,16,3,C('#adb5bd'),.5)
    d.poly([(cx,y+6),(cx+9,y+18),(cx+6,y+44),(cx-6,y+44),(cx-9,y+18)],pur,.7)
    d.poly([(cx,y+6),(cx+3,y+18),(cx,y+44),(cx-3,y+18)],C('#c77dff'),.4); d.ln(cx-9,y+18,cx+9,y+18,.4)
    d.poly([(cx-9,y+30),(cx-16,y+24),(cx-15,y+44),(cx-8,y+44)],C('#7b2cbf'),.6); d.poly([(cx+9,y+28),(cx+15,y+22),(cx+15,y+44),(cx+8,y+44)],C('#7b2cbf'),.6)
    for sx,sy in ((cx-14,y+10),(cx+14,y+12),(cx+2,y+2),(cx-20,y+32),(cx+20,y+34)): sparkle(d,sx,sy,1.8)

# ---- backdrops ----
STONE=C('#b8b8c8'); DARKSTONE=C('#8d8da3')
def tower(d,x,y,w,h,top=C('#5a4fcf')):
    d.box(x,y,w,h,STONE,.6); d.poly([(x-2,y),(x+w/2,y-w*.9),(x+w+2,y)],top,.6); d.box(x+w/2-2,y+8,4,6,C('#2b2d42'),.4)
def castle_hill(d,x,y):
    d.box(x,y,176,99,C('#bde0fe')); cloud(d,24,40); cloud(d,150,36,.9)
    d.oval(100,124,110,40,C('#80b918')); d.box(x,y+86,176,13,C('#55a630'))
    d.box(74,56,52,32,STONE,.6)
    for k in range(7): d.box(74+k*8,53,5,4,STONE,.4)
    tower(d,64,48,14,40); tower(d,122,48,14,40); tower(d,93,38,14,22,C('#ef476f'))
    d.ln(100,25.5,100,18,.5); d.poly([(100,18),(108,20),(100,22)],C('#ef476f'),.3)
    d.curve([(92,88),(92,76),(108,76),(108,88)],C('#7f4f24'),.6,close=True)
    d.poly([(94,88),(106,88),(124,124),(80,124)],C('#e9d8a6'),.5)
    d.box(24,72,5,22,C('#7f4f24'),.5); d.blob([(20,66,7),(28,62,8),(34,68,6)],C('#2d6a4f'))
    d.box(160,78,5,18,C('#7f4f24'),.5); d.blob([(156,72,6),(164,68,7),(170,74,6)],C('#2d6a4f'))
    flowers(d,[(40,116,'#ef476f'),(60,112,'#9b5de5'),(140,114,'#ffd60a'),(170,118,'#ef476f')])
def courtyard(d,x,y):
    d.box(x,y,176,99,C('#bde0fe'))
    d.box(x,y+14,176,62,STONE)
    for r in range(8):
        for k in range(12): d.rect(10+k*16-(8 if r%2 else 0),39+r*8,16,8,.25,DARKSTONE)
    d.curve([(78,76),(78,46),(118,46),(118,76)],C('#7f4f24'),.6,close=True)
    for k in range(4): d.ln(84+k*9,52,84+k*9,76,.4)
    for bx,col in ((30,'#ef476f'),(150,'#3a86ff')): d.poly([(bx,40),(bx+14,40),(bx+14,62),(bx+7,58),(bx,62)],C(col),.5); sparkle(d,bx+7,48,2.4)
    d.box(x,y+76,176,23,C('#d6ccc2'))
    for k in range(10): d.ln(10+k*18,101,4+k*18,124,.3,C('#b5a99a'))
    d.box(86,94,24,18,STONE,.6); d.oval(98,94,12,3,C('#4cc9f0'),.5); d.ln(88,94,88,80,.8,C('#7f4f24')); d.ln(108,94,108,80,.8,C('#7f4f24'))
    d.poly([(84,82),(112,82),(98,74)],C('#9c6644'),.5)
    for px in (30,160): d.poly([(px-6,104),(px+6,104),(px+4,114),(px-4,114)],C('#bc6c25'),.5); flowers(d,[(px-3,101,'#ef476f'),(px+3,100,'#ffd60a')])
def wizard_room(d,x,y):
    d.box(x,y,176,99,C('#6d6a8a'))
    for r in range(10):
        for k in range(12): d.rect(10+k*16-(8 if r%2 else 0),25+r*8,16,8,.25,C('#5d5a78'))
    d.box(x,y+80,176,19,C('#7f5539'))
    d.circ(98,52,16,C('#240046'),.8); d.ln(82,52,114,52,.6); d.ln(98,36,98,68,.6)
    for sx,sy in ((90,44),(106,46),(92,60),(104,62)): sparkle(d,sx,sy,1.5,white)
    for sy in (40,62):
        d.box(18,sy,46,3,C('#7f4f24'),.5)
        for k,col in enumerate(('#e63946','#3a86ff','#ffd60a','#06d6a0','#9d4edd','#f77f00','#e63946')):
            d.box(20+k*6,sy-12+(k%2)*2,5,12-(k%2)*2,C(col),.4)
    for k,col in enumerate(('#80ed99','#ff70a6','#4cc9f0')):
        bx=136+k*14; d.box(bx,62,10,3,C('#7f4f24'),.4); d.circ(bx+5,57,4,C(col),.5); d.box(bx+3.5,50,3,4,white,.4)
    d.box(130,65,44,3,C('#7f4f24'),.5)
    d.oval(98,104,20,10,C('#2b2d42'),.6); d.oval(98,96,18,3,C('#80ed99'),.5)
    for k in range(3): d.circ(92+k*6,90-k*3,1.6,C('#80ed99'),.3)
    d.poly([(84,114),(80,124),(86,124)],C('#2b2d42'),.5); d.poly([(112,114),(116,124),(110,124)],C('#2b2d42'),.5)
    d.poly([(84,122),(112,122),(106,112),(90,112)],C('#f77f00'),.4)
def troll_bridge(d,x,y):
    d.box(x,y,176,99,C('#cdb4db'))
    for tx,col in ((20,'#7b2cbf'),(56,'#5a189a'),(150,'#7b2cbf'),(176,'#5a189a')):
        d.box(tx-2,60,5,44,C('#6c584c'),.5); d.blob([(tx-6,58,8),(tx+4,52,9),(tx+8,62,7)],C(col))
    d.box(x,y+70,176,29,C('#90be6d'))
    d.poly([(60,95),(140,95),(150,124),(50,124)],C('#4cc9f0'),.5)
    for k in range(3): d.curve([(64+k*20,104+k*6),(70+k*20,102+k*6),(76+k*20,106+k*6),(82+k*20,104+k*6)],lw=.4,stroke=white)
    d.poly([(40,104),(52,82),(148,82),(160,104)],STONE,.7)
    d.curve([(72,104),(74,86),(126,86),(128,104)],C('#4cc9f0'),.6,close=True)
    for k in range(9): d.ln(56+k*11,82,56+k*11,86,.3,DARKSTONE)
    for k in range(10): d.box(50+k*10.4,78,6,4,STONE,.5)
    d.ln(46,96,66,96,.3,DARKSTONE); d.ln(134,96,154,96,.3,DARKSTONE)
    for mx,my,col in ((26,108,'#e63946'),(170,110,'#f77f00')):
        d.box(mx-2,my,4,8,C('#f1e3d3'),.4); d.curve([(mx-8,my),(mx-7,my-8),(mx+7,my-8),(mx+8,my)],C(col),.5,close=True)
        for k in (-4,0,4): d.circ(mx+k,my-3,1,white,0)
    for fx,fy in ((40,48),(80,40),(120,52),(160,44),(100,60)): sparkle(d,fx,fy,1.6)
def crystal_cave(d,x,y):
    d.box(x,y,176,99,C('#3c096c'))
    d.poly([(10,25),(60,25),(40,50),(20,46),(10,60)],C('#240046'),.6); d.poly([(186,25),(130,25),(150,46),(172,44),(186,58)],C('#240046'),.6)
    for k in range(7): d.poly([(30+k*22,25),(36+k*22,25),(33+k*22,36+(k%3)*4)],C('#5a189a'),.4)
    d.box(x,y+80,176,19,C('#5a189a'))
    d.oval(98,114,34,7,C('#4cc9f0'),.6); d.oval(98,113,26,4,C('#90e0ef'),0)
    for gx,gy,s in ((24,106,1),(160,104,1.2),(60,104,.7),(132,108,.7)):
        for dx,h,col in ((-5,16,'#c77dff'),(0,24,'#e0aaff'),(5,14,'#9d4edd')):
            d.poly([(gx+dx*s-3*s,gy),(gx+dx*s,gy-h*s),(gx+dx*s+3*s,gy)],C(col),.5)
    for sx,sy in ((40,70),(70,56),(120,62),(150,74),(98,48),(170,90),(16,84)): sparkle(d,sx,sy,1.8,C('#e0aaff'))

STORY=Story(file='story-example-fantasy-A4.pdf',title='Ember Loses Her Fire',
  cast=[('Rosie','A young knight, never gives up',['Hop']),('Ember','A baby dragon, Rosie\'s friend',['Hop']),
        ('Wizard Fen','Very old and very wise',['Sway']),('Twinkle','A tiny, giggly fairy',['Float']),
        ('Grumble','A troll who loves jokes',['Sway']),('The crystal','Magic! It glows purple',['Spin'])],
  draw=[rosie,ember,wizard,twinkle,grumble,crystal],
  pages=[([1,2],'Forest','Happy','In the kingdom of Willowmere, Rosie and her best friend Ember the baby dragon play on the hill near the castle.',
          'birds, a gentle breeze','Ember\'s wings "flap flap"'),
         ([1,2],'Wind','Sad','Ember sneezes and her fire goes out! She tries and tries, but only smoke comes out. "My fire is gone!" she cries.',
          'wind, a fountain','a big "ACHOO!", "puff"'),
         ([1,2,3],'Campfire','Spooky','They visit Wizard Fen. "Only the Magic Crystal can bring back your fire," he says. "It is in a cave past the troll bridge."',
          'the cauldron bubbling','pages turning, "poof!"'),
         ([1,2,4,5],'Forest','Silly','Grumble the troll blocks the bridge. "Tell me a joke or you can\'t cross!" Twinkle tells a silly joke and Grumble laughs and laughs.',
          'the river flowing','"tee hee!", a big belly laugh'),
         ([1,2,4,6],'Night','Happy','In the sparkly cave they find the Magic Crystal. Ember touches it and WHOOSH! Her fire is back. They fly home together.',
          'water dripping','magic "sparkle" sound, "whoosh!"')],
  backdrops=[castle_hill,courtyard,wizard_room,troll_bridge,crystal_cave])
