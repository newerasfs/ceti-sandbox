from mesh import *
from ecology import profiles
from catalog import worlds

def canopy(m,i,w,bark,leaf,light,flower,thick,crown):
    shape,_,habit,count,dip,rough,trans=profiles[worlds[w][0]]
    spread={2:.32,6:.16,23:.26,24:.17,25:.47,26:.31,27:.29,28:.42,29:.14}[i]
    levels={2:count+2,6:2,23:4,24:6,25:count,26:5,27:10,28:count+4,29:3}[i]
    start={2:.36,6:.24,23:.68,24:.12,25:.73,26:.58,27:.18,28:.38,29:.42}[i]
    clump=count if i in (6,29) else 1
    column=shape in ('spire','beam','chimney','blade')
    for j in range(clump):
        phi=j*tau/clump
        base=ray(phi,.18 if clump>1 else 0)
        h=1 if clump==1 else .58+.31*cos(j*2.39)**2
        lean=(.29 if clump>1 else .048)*(-1 if i==29 else 1)
        radius=(.098 if column or i==28 else .052)*thick*(1 if clump==1 else .47)
        def axis(y):return plus(base,ray(phi,lean*y,h*y))
        if clump==1:
            for k in range(count):
                a=k*tau/count
                root=ray(a,.34 if i==23 else .19)
                joint=ray(a,.125,.23 if i==23 else .06)
                m.stem(root,joint,.012,radius*.49,bark,8)
                m.stem(joint,axis(.38 if i in (23,28) else .19),radius*.49,radius*.72,bark,9)
        if column:
            taper={'beam':.77,'spire':.09,'blade':.04,'chimney':.57}[shape]
            prof=[(0,1.43,.57)]
            for k in range(1,levels+1):
                y=k/levels
                r=1-(1-taper)*y
                if not m.low:prof.extend([(y-.26/levels,r*.97,.78),(y-.11/levels,r*1.14,1.23)])
                prof.append((y,r,1))
            if shape=='chimney':prof.extend([(1,.36,1.34),(.89,.31,.31)])
            m.loft(base,radius,h,bark,prof,8 if shape=='blade' else 20,flat=.38 if shape=='blade' else 1,
                   flute=.21 if shape=='spire' else .09,lean=lean*cos(phi))
        else:
            for k in range(4):
                m.stem(axis(k*.25),axis((k+1)*.25),radius*(1.22-.21*k),radius*(1-.2*k),bark,12)
        for k in range(levels):
            t=k/levels
            y=start+(.97-start)*t
            a=phi+habit*.46+k*(1.19 if i==27 else 2.4)
            p=axis(y)
            r=spread*(1-(.77 if i==24 else .38)*t)*(.92+.09*sin(k*3.1+w))
            c=mix(leaf,light,.12+.53*t)
            if column:
                u=plus(p,ray(a,r*.51,.09))
                m.stem(p,u,radius*.47,radius*.28,bark,7)
                height=r*(.48+(k%3)*.51)
                prof=[(0,1,.48),(.68,.92,1),(.92,.79,1.15),(1,.06 if shape in ('blade','spire') else .79,1.34)]
                if shape=='chimney':prof.extend([(1,.49,1),(.72,.41,.26)])
                m.loft(u,radius*.46,height,c,prof,6 if shape=='blade' else 12,lean=r*.11,flute=.14,tissue=255)
                continue
            if shape in ('shelf','terrace','cup'):
                q=plus(p,ray(a,r*(.27 if shape=='terrace' else .6)))
                m.stem(p,q,.025,.023,bark)
                prof=[(0,.22,.46),(.32,.68,.77),(.48,1,1.21),(.63,.98,1.03),(1,.29,1.17)]
                if shape=='cup':prof=[(0,.18,.42),(.57,.53,.88),(1,1,1.32),(.93,.8,1),(.44,.31,.56)]
                m.loft(q,r*.8,r*(.86 if shape=='cup' else .32),c,prof,18,.065,flat=.68 if shape=='shelf' else 1,flute=.08,tissue=255)
                if not m.low and shape=='shelf':
                    for b in range(9):m.stem(q,plus(q,ray(b*.698,r*.48,r*.114)),.006,.002,light,4,255)
                continue
            if shape=='rosette':
                for b in range(5):m.blade(p,a+b*1.257,r,r*(.38+t),r*.21,c,habit,.09)
                continue
            elbow=plus(p,ray(a,r*.52,.064))
            tip=plus(elbow,ray(a+.28,r*.48,.12 if i!=25 else .022))
            m.stem(p,elbow,.024,.016,bark,8)
            m.stem(elbow,tip,.017,.01,bark,7)
            if not m.low:m.bud(plus(elbow,(0,-.021,0)),.023,.047,bark,n=8)
            if shape=='antler':
                for s in (-1,1):
                    q=plus(tip,ray(a+s*.81,r*.47,r*.42))
                    m.stem(tip,q,.024,.014,c,8,255)
                    for b in (-1,1):m.stem(q,plus(q,ray(a+s+b*.48,.051,r*.43)),.015,.004,light,6,255)
            elif shape=='bladder':
                m.bud(tip,r*.41,r*1.04,c,n=16,flute=.16,tissue=255)
                m.bud(plus(tip,(0,r*.91,0)),r*.147,r*.25,flower,n=8)
            elif shape in ('fan','plume','weeping'):
                for l in range(5 if m.low else 9):
                    u=l/(4 if m.low else 8)-.5
                    angle=a+u*2.49 if shape!='plume' else .3+u*1.09
                    length=r*(1.19-.8*u*u)
                    fall=-length*1.33 if shape=='weeping' else length*(.29+.48*cos(u*4))
                    m.blade(tip,angle,length*(.47 if shape=='weeping' else 1),fall,r*(.043 if shape=='plume' else .12),c,habit,r*.42)
            else:
                crown(tip,r*.48,a)
                for l in range(3 if m.low else 7):
                    m.blade(tip,a+l*.89,r*.57,-r*.73 if i==26 else r*.26,r*.15,c,habit,r*.24)
        if not column:crown(axis(1),spread*.47,phi)

def fracture(m,w,palette):
    _,fabric,habit,n,dip,rough,_=profiles[worlds[w][0]]
    c,d=palette[4:]
    h=max(y for x,y,z in m.v)-min(y for x,y,z in m.v)
    for k,(x,y,z) in enumerate(m.v):
        u=(y+dip*x)/h
        band=sin((n+1)*tau*u)
        if fabric=='bedded':
            y+=.018*h*band
            z*=1+.064*band
        elif fabric=='fluted':x+=.048*h*sin(14*z/h+3*u)
        elif fabric=='slab':x+=.056*h*int(5*u)
        elif fabric=='cleavage':x+=dip*.41*y
        elif fabric=='column':z+=.072*h*round(4*x/h)
        elif fabric=='reef':y+=.038*h*cos(8*x/h)*sin(9*z/h)
        elif fabric=='breccia':z+=.059*h*sin(13*x/h+4*u)
        else:x+=.023*h*cos(6*z/h+3*u)
        m.v[k]=(x,y,z)
        m.c[k]=shade(m.c[k],.95+(.19 if fabric in ('bedded','slab') else .095)*band)

def understory(m,i,w,palette):
    shape,_,habit,count,dip,rough,trans=profiles[worlds[w][0]]
    bark,leaf,light,flower=palette[:4]
    if shape=='broadleaf':return
    h=max(y for x,y,z in m.v)
    r=max(sqrt(x*x+z*z) for x,y,z in m.v)
    mat=i in (1,5,17,22)
    scale=min(h*1.6,r)
    n=count+(i*3%4)
    for k in range(n):
        a=tau*k/n+.37*i
        c=mix(leaf,light,.17+.5*(k%3)/3)
        d=scale*(.52+.28*cos(2.4*k+i))
        base=ray(a,r*(.27 if mat else .11))
        if shape in ('blade','spire','beam'):
            profile=[(0,1.22,.5),(.27,.96,.78),(.76,.88,1.12),(1,.06 if shape!='beam' else .76,1.37)]
            m.loft(base,scale*.105,d*1.53,c,profile,5 if shape=='blade' else 12,lean=.31*d*cos(a),
                   flat=.4 if shape=='blade' else .82,flute=.21 if shape=='spire' else .04,tissue=255)
        elif shape in ('cup','chimney'):
            neck=plus(base,ray(a,d*.42,d*.48))
            m.stem(base,neck,d*.14,d*.1,bark)
            m.loft(neck,d*.32,d*.94,c,[(0,.3,.47),(.52,.63,.94),(.94,1,1.16),(1,.8,1.34),(.51,.42,.49)],12,flute=dip*.21,tissue=255)
        elif shape=='antler':
            end=plus(base,ray(a,d,.42*d))
            m.stem(base,end,.093*d,.061*d,leaf,7,255)
            for s in (-1,1):
                q=plus(end,ray(a+.85*s,.42*d,d*.53))
                m.stem(end,q,.067*d,.043*d,c,6,255)
                m.bud(q,d*.079,d*.18,flower,n=6)
        elif shape=='bladder':
            m.bud(base,d*.31,d*1.33,c,n=13,flute=.16,lean=.45*d*cos(a),tissue=255)
            for z in (-1,1):m.stem(plus(base,ray(a+z*.51,d*.56)),plus(base,(0,d*.28,0)),.019*d,.051*d,bark)
        elif shape in ('shelf','terrace'):
            for j in range(2 if m.low else 3):
                q=plus(base,ray(a,d*.37,j*.19*d))
                m.loft(q,d*(.63-j*.11),d*.26,c,[(0,.41,.42),(.37,1,1),(.55,.98,1.21),(1,.38,1.05)],11,.09,flat=.78,tissue=255)
        else:
            plume=shape=='plume'
            for j in (-1,0,1):
                angle=.31+a*.16 if plume else a
                m.blade(base,angle+.19*j,d*1.39,d*(.87+.28*j) if shape!='weeping' else d*.16,
                        d*(.045 if plume else .21),c,habit,d*(.86 if shape=='weeping' else .29))
    if shape in ('plume','weeping','fan','rosette'):
        for j,(x,y,z) in enumerate(m.v):
            t=y/max(h,.001)
            if shape=='plume':x+=r*.81*t*t
            if shape=='weeping':y-=.16*h*t*min(1,(x*x+z*z)/(r*r))
            if shape=='fan':z*=.38+.17*t
            if shape=='rosette':x*=1.24;z*=1.24
            m.v[j]=(x,y,z)
