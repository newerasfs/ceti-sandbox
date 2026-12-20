from architecture import canopy, fracture, understory
from catalog import worlds
from mesh import *

# Crown architecture, leaf section, branching order, geological fabric.
traits=[
 (0,0,5,0),(7,5,4,4),(8,4,6,2),(4,1,7,5),(2,5,8,1),(3,3,7,3),
 (1,2,5,2),(6,0,6,5),(4,4,5,0),(9,5,7,4),(5,5,3,3),(8,2,3,1),
 (7,1,6,2),(1,3,4,5),(9,4,5,4),(6,2,4,2),(2,3,5,3),(5,2,6,0),
 (8,5,4,1),(3,4,4,5),(6,3,8,0),(2,1,6,4),(4,3,6,1),(7,4,8,5),
 (9,3,7,0),(5,0,5,2),(3,2,6,1),(1,1,8,3),(8,3,5,4),(7,2,5,0),
 (4,5,4,3),(2,0,7,2),(0,1,8,4),(6,5,5,3),(9,0,6,1),(1,4,3,0),(5,3,4,5)]
O=(0,0,0)
cone=[(0,1,.6),(.2,.8,.82),(.53,.54,1),(.89,.18,1.21),(1,.042,1.28)]
disk=[(0,.64,.65),(.21,.98,.85),(.69,1,1),(1,.78,1.2)]
prism=[(0,.91,.62),(.13,1,.9),(.79,1,1),(1,.12,1.34)]
cup=[(0,.27,.54),(.36,.43,.75),(.8,.77,1),(1,1,1.33),(.94,.8,1.05),(.58,.36,.33)]
cap=[(0,.72,.68),(.15,1,1),(.75,.74,1.19),(1,.21,1.32)]
block=[(0,.93,.69),(.18,1,.88),(.85,.89,1),(1,.63,1.28)]
hourglass=[(0,.96,.58),(.46,.51,.85),(.76,.71,1),(.85,1,1.3),(1,.87,1.14)]

def plant(m,i,w,palette):
    bark,leaf,light,flower=palette[:4]
    style,habit,order,fabric=traits[w]
    g,atm=worlds[w][2:4]
    leaf=mix(leaf,light,(i*7%13)/23)
    n=order
    if w in (1,2,3,10):
        m.bud((0,-.17,0),.39,.33,light,n=12,flat=.87,flute=.14,tissue=255)
        for k in range(order):
            a=k*tau/order
            m.stem(ray(a,.28,-.04),ray(a+.4,.38,-.2-.09*(k%3)),.012,.003,leaf)
    width=min(1.46,.74+.21*sqrt(atm)+.08*(habit%3))
    thick=.68+.34*sqrt(g)
    spread=.85+.073*order
    def axes(num,phase=0):
        for k in range(num):
            yield k,phase+k*tau/num
    def fan(p,r,angle=0,c=leaf,num=n):
        for k,a in axes(num if not m.low else max(3,num//2),angle):
            h=(.07+.21*(k%3)+.2*(style%3))*r
            m.blade(p,a,r*spread,h,r*width*(.13+.035*(habit%3)),mix(c,light,(k%3)*.17),habit,r*.27)
    def crown(p,r,a):
        c=mix(leaf,light,.12+.17*sin(a)**2)
        if style==0:
            m.bud(p,r,r*1.27,c,n=11,rough=.19,flute=.11,lean=r*.24*cos(a),tissue=255)
            for k,b in axes(2 if m.low else 4,a):
                m.bud(plus(p,ray(b,r*.64,.21*r)),r*.6,r*m.r(.62,1.2),shade(c,m.r(.76,1.3)),n=7,rough=.22,tissue=255)
        if style==1:
            for j in range(2 if m.low else 4):
                m.loft(plus(p,(0,j*.48*r,0)),r*(1-.18*j),1.25*r,c,cone,9,.21,phase=a+j,tissue=255)
        if style==2:
            for j in range(2):
                m.loft(plus(p,(0,.38*r*j,0)),r*(1.34-.38*j),r*.63,c,cap,12,.13,phase=a+j,tissue=255,flute=.09)
        if style==3:
            fan(p,r*1.47,a,c)
            for k,b in axes(n,a):
                m.blade(p,b+.3,r*.96,-r*.64,.15*r,c,habit,.62*r)
        if style==4:
            for k,b in axes(n,a):
                t=plus(p,ray(b,r*.71,r*(.58+.28*sin(b*3))))
                m.stem(p,t,.09*r,.055*r,c)
                m.loft(t,.43*r,.97*r,light,cup,8,flute=.15,tissue=255)
        if style==5:
            for k,b in axes(n,a):
                m.bud(plus(p,ray(b,r*.36)),.33*r,r*(1.1+.44*cos(3*b)),c,n=8,lean=r*.62*cos(b),tissue=255,flute=.2)
            m.bud(p,.35*r,r*1.91,flower,tissue=255)
        if style==6:
            m.loft(p,r,r*.79,c,cap,13,.13,phase=a,tissue=255)
            for k,b in axes(n,a):
                v=plus(p,ray(b,.8*r,.2*r))
                m.blade(v,b,r*.29,-r*(1.04+.43*sin(b*4)),.18*r,c,habit,.07*r)
        if style==7:
            m.loft(p,.79*r,1.8*r,c,[(0,.2,.4),(.31,.9,.8),(.74,1,1),(.94,.67,1.3),(1,.06,1.4)],14,flute=.13,tissue=255)
            fan(p,.9*r,a,light)
        if style==8:
            for k in range(n):
                b=a+(k/(n-1)-.5)*2.46
                m.blade(p,a+tau/4,r*sin(b-a)*1.44,r*cos(b-a)*1.55,.18*r,c,habit,.1*r)
        if style==9:
            for k,b in axes(n,a):
                t=plus(p,ray(b,r*.7,r*.55))
                m.stem(p,t,.13*r,.07*r,c)
                for s in [-1,1]:
                    u=plus(t,ray(b+s*.7,r*.6,r*(.42+.2*s)))
                    m.stem(t,u,.078*r,.04*r,light)
                    m.bud(u,.26*r,.44*r,c,n=6,tissue=255)
    if i==0:
        m.stem(O,(0,.81,0),.026,.018,bark)
        for k,a in axes(n):
            m.blade((0,.8,0),a,.29,.07+.05*(style%4),.117,flower,habit,.035)
        fan(O,.39)
        m.bud((0,.79,0),.086,.1+.022*habit,light)
    elif i in (1,5,22):
        for k in range((8 if m.low else 16)+n):
            p=ray(k*2.4,sqrt(k)*(.29+.042*habit),(.027 if i==22 else 0)*k)
            if i==1:m.bud(p,.44,m.r(.38,.93),mix(leaf,light,m.r(0,.82)),rough=.21,tissue=255,flute=.036*habit)
            else:m.loft(p,.54+.05*habit,m.r(.11,.26),mix(leaf,light,m.r(.1,.8)),cap,n+3,.14,flat=.58+.07*habit,phase=k,tissue=255)
        if i!=5:crown((0,.26,0),.23,1)
    elif i in (2,6,23,24,25,26,27,28,29):
        canopy(m,i,w,bark,leaf,light,flower,thick,crown)
    elif i in (3,4,16,19,20):
        for k,a in axes((n if i in (4,16) else 1 if i==20 else 2*n+2)):
            p=ray(a,m.r(.01,.27) if i!=20 else 0)
            h=m.r(.49,.94)
            q=plus(p,ray(a,.19,h))
            if i in (3,19):
                m.blade(p,a,.1 if i==19 else m.r(.3,.72),h,.026 if i==19 else .053,light if k%4==0 else leaf,habit,.18 if i==19 else .38)
            else:
                m.stem(p,q,.017,.009,leaf)
                if i==20:
                    for j in range(4):fan(mix(p,q,.33+j*.18),.22-j*.029,j,flower)
                else:
                    m.bud(q,.048 if i==4 else .099,.25 if i==4 else .12,flower,n=n+1,flute=.07*habit)
                    m.blade(p,a+.42,.29,.42,.048,leaf,habit)
        if i==19:crown(O,.14,0)
    elif i in (7,17,21):
        if i==7:m.stem(O,(0,1,0),.052,.024,bark)
        last=O
        for k in range(1,16):
            p=(k*.15-1,.04+.036*cos(k*2),.23*sin(.7*k)) if i==17 else ray(k*.88,.12+.009*k,k*.071 if i==7 else .11+.84*sin(k*.2))
            if k>1:m.stem(last,p,.03,.021,leaf)
            m.blade(p,k*.88,.18,.08,.068,light,habit,.06)
            if i==21:m.bud(p,.074,.15,flower)
            if i==17 and k%3==0:fan(p,.25,k)
            last=p
    elif i in (8,9,18):
        for k,a in axes(n if i==9 else max(2,n-2)):
            p=ray(a,.35)
            h=.3+.65*k/n
            q=plus(p,ray(a,.09,h))
            m.stem(p,q,.071,.037,bark)
            m.loft(q,.16 if i==18 else .38,.26 if i!=9 else .089,flower if i!=9 else light,cup if i==18 else cap,20+habit,.063,tissue=255,flat=.66 if i==9 else 1,flute=.035*style)
            if i!=18 and not m.low:
                for j in range(13):
                    b=j*tau/13
                    m.stem(q,plus(q,ray(b,.24,.02 if i==9 else .039)),.01,.003,light,4,255)
    elif i==10:
        def fork(p,a,r,depth):
            q=plus(p,ray(a,r*.55,r))
            m.stem(p,q,r*.21,r*.136,leaf)
            if depth:
                for s in [-1,1]:fork(q,a+s*(.48+.09*style),r*.72,depth-1)
            else:m.bud(q,.044,.08,flower,n=6)
        for k,a in axes(n):fork(O,a,.37,1 if m.low else 2)
    elif i==11:
        m.loft(O,.62,.23,leaf,cap,n+6,flute=.15)
        for k,a in axes(n):
            m.bud(ray(a,.57),.21,.38,light,flute=.14)
        crown((0,.16,0),.24,.42)
    elif i==12:
        m.bud(O,.47,.86,leaf,n=22,flute=.29)
        for k,a in axes(n):m.bud(ray(a,.26,.56),.083,.22,flower,n=6)
    elif i==13:
        for j in range(3):fan((0,j*.15,0),.77-.17*j,j*.56,leaf if j==0 else light)
    elif i==14:
        for k,a in axes(n):
            end=ray(a,.75,.66+.23*sin(k*2.4))
            m.stem(O,end,.024,.009,bark)
            for j in range(1,5 if m.low else 8):
                t=j/(5 if m.low else 8)
                for s in [-1,1]:m.blade(mix(O,end,t),a+s*1.17,.23*(1-t*.58),.07,.043,leaf,habit,.05)
    elif i==15:
        for k in range(n+4):
            a=(k/(n+3)-.5)*2.61
            p=(sin(a)*.5,cos(a)*.47,0)
            m.stem(O,p,.026,.014,bark)
            m.blade(p,0,.62*sin(a),.62*cos(a),.123,leaf if k%2 else light,habit,.1)
        fan(O,.27)

def rock(m,i,w,palette):
    c,d=palette[4:]
    style,habit,n,fabric=traits[w]
    c=mix(c,d,(i%7)*.043)
    rough=.12+.03*fabric
    count=n+habit
    ratio=.49+.097*habit
    angle=style*.41
    def piece(p,r,h,shape=block,col=c,flat=ratio,lean=0,facets=n+2):
        m.loft(p,r,h,col,shape,facets,rough,flat,lean,angle+p[0],flute=.018*habit)
    def heap(num,r,shape):
        if i==17 and w==36:
            m.loft(O,.38,.26,c,cup,13,.22,flute=.22)
            num=15
        if i==17 and w==19:
            m.loft(O,.29,.63,d,prism,6,lean=.24)
            num=7
        for k in range(num):
            a=k*2.4
            dist=sqrt(k/num)
            p=ray(a,dist*r)
            piece(p,m.r(.18,.48),m.r(.38,.93)*(1-.65*dist),shape,mix(c,d,m.r(0,.63)),lean=.1*sin(a))
    if i in (0,3,10,15,26):
        if i==0:heap(count,1.04,cap)
        if i==10:
            for k in range(n):
                m.bud(ray(k*2.4,sqrt(k)*.42),.43,m.r(.27,.74),mix(c,d,.31+.19*sin(k)),n=n+4,flute=.04*habit)
        if i==15:
            for k in range(count):
                piece(ray(k*2.4,.31*sqrt(k)),m.r(.22,.69),.08,disk,mix(c,d,m.r(.1,.77)),lean=.09)
        if i==3:
            for k in range(count*2):
                t=k/(count*2)
                piece((t*2,0,m.r(-t,t)),.25*(1-.63*t),.41*(1-.78*t),block,lean=.07)
        if i==26:
            piece(O,1.6,.89,cone)
            heap(2*count,1.65,block)
    elif i in (1,5,9,12,16,19,20,23,25,28,29):
        shape={1:block,5:cap,9:disk,12:block,16:hourglass,19:cap,20:disk,23:cone,25:cap,28:prism,29:cone}[i]
        piece(O,.68,.94,shape,lean=.065*(style-4),facets=n+6)
        if i==5:piece((.54,0,0),.32,.82,block,d,lean=.29)
        if i==9:
            for k in range(n):
                m.stem((-.49+.17*k,0,.24),(-.32+.17*k,.97,.19),.049,.021,d,4)
        if i in (12,16,23,28):
            for k in range(count+3):
                a=k*2.4
                p=ray(a,.53 if i==12 else .43,m.r(.04,.67))
                if i==12:piece(p,.17,.23,prism,mix(c,d,m.r(.14,.83)),lean=.15*sin(a))
                else:m.bud(p,.26 if i==16 else .16,.24 if i==28 else .47,mix(c,d,m.r(.11,.54)),n=7,rough=rough)
        if i==19:
            for k in range(3):piece((0,.29+.13*k,0),.79-.09*k,.08,disk,d,lean=.06)
        if i==20:piece((.12,.35,0),.61,.71,block,d,lean=-.17)
        if i in (25,29):
            for k in range(count+4):
                a=tau*k/(count+4)
                m.stem(ray(a,.64),ray(a,.08 if i==29 else .32,.9),.064,.02,d if k%4==0 else c,5)
    elif i in (2,7,8,13,17,18,24):
        num={2:n,7:n+2,8:count,13:count*2,17:n+5,18:n,24:2}[i]
        if i==17 and w==36:
            m.loft(O,.38,.26,c,cup,13,.22,flute=.22)
            num=15
        if i==17 and w==19:
            m.loft(O,.29,.63,d,prism,6,lean=.24)
            num=7
        for k in range(num):
            a=k*2.4
            if i==8:
                piece(ray(a,sqrt(k)*.21),.205,m.r(.34,1),disk,mix(c,d,m.r(.02,.31)),1,.03,6)
            elif i==18:
                piece(((k-n/2)*.24,0,.08*sin(k)),.19,m.r(.46,1),cone,flat=.78,lean=.29)
            elif i in (7,13,17,24):
                h=m.r(.49,1)
                r={7:.15,13:.027,17:.12,24:.19}[i]
                b=ray(a,.11)
                q=ray(a,.17 if i==24 else .85 if i==17 else .44,h*.63 if i==17 else h)
                if i==17:q=ray(a,.46+.26*sin(k),.5+.35*cos(k))
                m.stem(b,q,r,r*.48 if i!=13 else .002,mix(c,d,m.r(.42,1)),4 if i in (7,17) else n)
            else:piece(ray(a,.25),.12,m.r(.35,.98),prism,d,flat=.84,lean=.29*cos(a),facets=6)
    elif i==6:
        for k in range(14+habit):
            a=k*tau/(14+habit)
            p=(cos(a)*.58,.59+sin(a)*.54,0)
            piece(p,.23,.26,block,flat=1.44)
            m.stem(plus(p,(0,.11,.08)),(.33*cos(a),.69+.31*sin(a),.16),.103,.012,d,n)
    elif i in (4,11,14,21,22,27):
        if i==4:
            for k in range(3):piece((.21*k,.1*k,.09*k),.81,.12,disk,lean=.05)
        if i==11:
            for k in range(n+2):piece((.12*sin(k),k*.12,0),1.2-.045*k,.14,disk,mix(c,d,.16*(k%4)),lean=.07)
        if i==14:
            for k in range(n):piece((k*.72,0,.21*sin(k)),.47,.96-.63*k/n,block,lean=.15)
        if i==21:
            for k in range(n):piece((0,k*.16,0),.74-.53*k/n,.21,disk,d,flat=1,facets=4)
        if i==22:
            for k in range(2*n):piece(ray(k*2.4,.37*sqrt(k)),.32,m.r(.06,.12),disk,facets=6)
        if i==27:
            for k in range(count):piece(((k-count/2)*.26,0,.084*sin(k)),.24,.39+.56*sin(k*3.14/count),block,flat=1.64,lean=-.16)
    # Joint spacing and preferential removal along a world-specific fabric.
    transform(m,w,i,False)

def transform(m,w,i,large):
    style,habit,n,fabric=traits[w]
    rng=Random(w*171+i*83)
    x,y,z=zip(*m.v)
    size=max(y)-min(y)
    sx=.83+.12*(style%4)+.036*habit
    sz=.64+.11*n
    strength=.08+.029*habit
    phase=rng.random()*tau
    base=min(y)
    for k,(x,y,z) in enumerate(m.v):
        u=(y-base)/size
        seam=sin(phase+x*(2+habit)+z*3.4)
        if fabric==0:x+=strength*sin(5*u+phase)*y
        if fabric==1:x+=.32*y;z+=strength*x
        if fabric==2:y+=.087*size*seam*u;z+=strength*sin(4*x)*y
        if fabric==3:x+=strength*y*seam;z+=strength*y*cos(x*3+phase)
        if fabric==4:z+=strength*size*u*sin(u*6+phase);x*=1+.18*u
        if fabric==5:x*=1-.24*u;z*=1+.24*u
        m.v[k]=(x*sx,y,z*sz)
        if large or i not in (2,7,13,17,24):
            m.c[k]=shade(m.c[k],.95+.13*sin((5+n)*u+.24*seam+phase))

def terrain(m,i,w,palette):
    c,d=palette[4:]
    style,habit,n,fabric=traits[w]
    cloud=worlds[w][7]=='cloud'
    def mass(x,y,z,r,h,shape=block,flat=1,tone=0,lean=0):
        m.loft((x,y,z),r,h,mix(c,d,tone),cap if cloud else shape,n+4,.18+.026*habit,
               flat,lean,phase=x+y*1.7,flute=.014*style)
    def arc(x,r,depth=1):
        steps=10+n
        for k in range(steps+1):
            a=k*tau/(2*steps)
            mass(x+r*cos(a),.88*r*sin(a),0,.242*r,.4*r,block,depth,(k%3)*.1)
    def ring(r,y,h,ratio=1,gap=0):
        steps=n+14
        for k in range(steps-gap):
            a=k*tau/steps
            mass(r*cos(a),y,ratio*r*sin(a),r*.27,h*m.r(.7,1.17),cap if i==1 else block,1,.12*(k%3))
    def ridge(x,z,height,length,slope):
        for k in range(n+4):
            t=k/(n+3)
            mass(x+sin(t*5)*slope,0,z+t*length,.41,height*m.r(.55,1.22),block,1.21,.17*t)
    if i in (0,6,28):
        arc(0,1,3.8 if i==6 else .98)
        if i==6:mass(0,.95,.1,1.14,.42,cap,1.49)
        if i==28:arc(1.63,.69)
    elif i in (1,3,5,8,13,18):
        if i==1:ring(2.5,0,.82)
        if i==3:
            for k in range(3):ring(1.1+k*.61,0,.27*(1+k),.71,2)
        if i==5:
            ring(.42,0,.91)
            ring(.66,0,.32)
        if i==8:
            ring(1.53,0,.86,.75,3)
            ring(.99,0,.37,.75,5)
        if i==13:
            ring(2.44,0,1,.83)
            ring(1.49,0,.46,.74)
            mass(.26,0,.13,.71,.67,cone)
        if i==18:
            for k in range(4):ring(1.48-.28*k,0,.28+.26*k)
    elif i in (2,10,14,24,29):
        if i==2:mass(0,0,0,.31,1,cone,lean=.09)
        if i==10:
            mass(0,0,0,.31,.89,hourglass)
            mass(0,.78,0,.55,.21,disk,tone=.31)
        if i==14:
            for j in range(5):mass(0,.184*j,0,1.38-.12*j,.23,disk,.78,.13*(j%3))
        if i==24:
            for k in [-1,1]:mass(.22*k,0,0,.21,1+.17*k,block,.76,lean=.12*k)
        if i==29:
            mass(0,0,0,.78,1.1,cone)
            for k in range(n+2):
                x,y,z=ray(k*2.4,.56)
                mass(x,0,z,.34,m.r(.32,.87),cone,lean=-x*.4)
    elif i in (4,7,9,19,21,27):
        for s in [-1,1]:
            ridge(s*(.29 if i==7 else .56 if i==9 else .91),-1.6,1 if i!=19 else .46,3.3,.46 if i==19 else .14)
        if i==4:ridge(1.84,.12,.87,2.1,.48)
        if i==7:
            for k in range(n):mass(.1,0,k*.45-1.6,.28,.97,prism,lean=.36)
        if i==9:ridge(1.82,-.81,.58,2.46,.06)
        if i==21:
            for k in range(n):mass(0,0,k*.51-1.5,1.2,.87,disk,.23)
        if i==27:
            for k in range(2*n):mass(m.r(-.52,.52),0,k*.21-1.4,.25,.42*m.r(.27,1),block)
    elif i in (11,12,20,22,23,26):
        for k in range(2*n+3):
            a=k*2.4
            t=k/(2*n+3)
            if i==11:mass(sin(k)*.66,0,t*3,.84,.97-.73*t,cap,1.21,.24*t)
            if i==12:mass(m.r(-t,t)*2,0,t*3,.58,.55-.43*t,cone,1.51)
            if i==20:mass(t*3,0,.28*sin(k),.56,1-.67*t,block,1.5,lean=.23)
            if i==22:mass(cos(a)*sqrt(k)*.48,0,sin(a)*sqrt(k)*.48,.61,m.r(.39,1),cap)
            if i==23:mass(cos(a)*.94,0,sin(a)*.94,.131,.41,prism,flat=1.3,lean=.64*cos(a))
            if i==26:mass(cos(a)*sqrt(k)*.94,0,sin(a)*sqrt(k)*.94,.83,.21,disk,1,.13*(k%3))
    else:
        for k in range(n+3):
            t=k/(n+3)
            if i==15:mass(t*3,0,.24*cos(k),.54,m.r(.61,1.31),cone,lean=.17)
            if i==16:mass(0,0,k*.64,2.37,.19+.071*sin(k),cap,.18,lean=.26)
            if i==17:mass(0,0,k*.43,1.23,.17+.86*t,disk,.4,.23*t)
            if i==25:mass(2.1*cos(t*3),0,1.21*sin(t*3),.67,m.r(.64,1.15),hourglass)
    transform(m,w,i,True)

def adapt(m,i,w,palette):
    style,habit,n,fabric=traits[w]
    key,_,g,atm,temp,fluid,pal,env,*_=worlds[w]
    high=max(p[1] for p in m.v)
    low=min(p[1] for p in m.v)
    radius=max(sqrt(x*x+z*z) for x,y,z in m.v)
    if i not in (2,6,23,24,25,26,27,28,29) and w:
        understory(m,i,w,palette)
    span=max(.4,min(1.47,.76+.29*sqrt(g)+.037*habit))
    for k,(x,y,z) in enumerate(m.v):
        u=(y-low)/(high-low)
        a=(style-4)*.17*u
        bend=(.13 if env in ('coast','cloud','dry') else .035)*(habit-2)*u*u
        m.v[k]=(span*(x*cos(a)-z*sin(a))+radius*bend,y,(z*cos(a)+x*sin(a))*(.62+.095*n))

def geology(m,i,w,palette,large):
    _,_,g,atm,temp,fluid,pal,env,*_=worlds[w]
    style,habit,n,fabric=traits[w]
    c,d=palette[4:]
    height=max(y for x,y,z in m.v)
    r=min(height*.24,max(abs(x) for x,y,z in m.v)*.58)
    if env=='cloud':
        for k in range(n+4):
            a=k*2.4
            m.bud(ray(a,.9*r,m.r(.02,.69)*height),r*m.r(.62,1.35),r*1.49,d,flat=.78,flute=.16)
    elif w and (large or i not in (0,3,7,13,15,17,24)):
        x,y,z=max(m.v,key=lambda p:p[0]-.43*p[1])
        for k in range(n):
            a=tau*k/n
            p=(x+r*.45*cos(a),0,z+.75*r*sin(a))
            if env in ('ice','salt','cryo','volcanic'):
                m.loft(p,.29*r,r*m.r(.58,1.78),d,prism,4 if env=='salt' else 6,lean=.44*r*cos(a))
            elif env in ('sea','coast','lake','temperate'):
                m.loft(p,.6*r,r*(.3+.16*(k%3)),mix(c,d,.35),disk,8,.27,flat=.67)
            elif env in ('thermal','rift','hot','lava'):
                m.loft(p,.41*r,r*m.r(.45,1.61),mix(c,d,.31),block,6,.12,lean=-.18*r)
            else:m.loft(p,.67*r,r*m.r(.21,.98),c,cone,n,.26,lean=.33*r)
    fracture(m,w,palette)
