from art6 import ART as AD
def rows(n): 
    l=[x.ljust(16,'.') for x in AD[n][1].strip('\n').split('\n')]
    return l
def edit(l,ch):
    l=[list(r) for r in l]
    for (r,c),v in ch.items(): l[r][c]=v
    return [''.join(r) for r in l]
G='#ffd34a'
ART={}
for n,(p,t) in AD.items(): ART[n]=(p,t)
def legend(n,ed,pal,extra_top=None):
    r=rows(n)
    if extra_top: r=extra_top+r[len(extra_top):] if False else r
    r=edit(r,ed)
    p=dict(AD[n][0]); p.update(pal)
    return (p,'\n'+'\n'.join(r)+'\n')
LEG={}
# 흰수염고래
w=rows('흰수염고래')
w[0]='..........a.....'; w[1]='........a.aaa.a.'; w[2]='.........aaa....'
w=edit(w,{(4,1):'a',(4,4):'a',(5,9):'a',(6,12):'a',(6,5):'a'})
LEG['흰수염고래 전설']=({**AD['흰수염고래'][0],'f':'#3a5c9e','h':G,'a':G,'b':'#ffe9a8'},'\n'+'\n'.join(w)+'\n')
# 크라켄
k=rows('크라켄'); k[0]='.....a.aa.a.....'
k=edit(k,{(11,1):'a',(11,14):'a'})
LEG['크라켄 전설']=({**AD['크라켄'][0],'f':'#6a2f98','b':G,'e':'#ff5a4a'},'\n'+'\n'.join(k)+'\n')
# 해룡
d=rows('해룡')
d=edit(d,{(4,5):'a',(4,6):'a',(5,5):'a',(5,6):'a'})
LEG['해룡 전설']=({**AD['해룡'][0],'f':'#1fb8b0','a':G},'\n'+'\n'.join(d)+'\n')
# 범고래
o=rows('범고래'); o[0]='.........a.a....'
o=edit(o,{(5,1):'a',(5,2):'a',(5,4):'a',(5,5):'a',(6,11):'a',(6,12):'a',(6,13):'a',(7,11):'a',(7,13):'a',(2,9):'a',(3,9):'a'})
LEG['범고래 전설']=({**AD['범고래'][0],'a':G},'\n'+'\n'.join(o)+'\n')
ART2=dict()
for n in ['흰수염고래','크라켄','해룡','범고래']:
    ART2[n]=AD[n]; ART2[n+' 전설']=LEG[n+' 전설']
ART=ART2
