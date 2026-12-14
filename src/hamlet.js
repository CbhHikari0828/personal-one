import * as THREE from 'three'

// Coordinates are in metres. The water cuts through the foot of the bank at y=0.
export function createHamlet() {
  const positions=[],colors=[],indices=[],lanterns=[]
  const {sin,cos,PI,exp}=Math
  let state=7025
  const random=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296)
  const pick=list=>list[Math.floor(random()*list.length)]
  const point=(x,y,z)=>[x,y,z]
  const paint=new THREE.Color()
  const sun=new THREE.Vector3(-.66,.68,.37).normalize()
  const normal=new THREE.Vector3(),edge=new THREE.Vector3()
  // Bake the warm sun and blue sky fill into flat facets for a single draw.
  const glass=['#3d565e','#4b4f62','#526b78','#73504a','#80a7ad']
  function face(color,...points){
    const [a,b,c]=points
    normal.set(b[0]-a[0],b[1]-a[1],b[2]-a[2])
    edge.set(c[0]-a[0],c[1]-a[1],c[2]-a[2])
    const light=Math.max(0,normal.cross(edge).normalize().dot(sun))
    paint.set(color)
    const lit=(glass.includes(color)&&color!==glass[1]&&color!==glass[2]) || color==='#344d59'
    const start=positions.length/3
    for(const p of points){
      positions.push(...p)
      lanterns.push(lit?1:0)
      colors.push(paint.r*(.54+.62*light),paint.g*(.61+.47*light),paint.b*(.76+.23*light))
    }
    for(let j=2;j<points.length;j++)indices.push(start,start+j-1,start+j)
  }
  function join(color,low,high){
    for(let j=0;j<low.length;j++){
      const k=(j+1)%low.length
      face(color,low[j],low[k],high[k],high[j])
    }
  }
  function box(p,color,x,y,z,w,h,d){
    const ring=v=>[p(x-w/2,v,z+d/2),p(x+w/2,v,z+d/2),p(x+w/2,v,z-d/2),p(x-w/2,v,z-d/2)]
    const top=ring(y+h)
    join(color,ring(y),top)
    face(color,...top)
  }

  const taper=x=>Math.max(0,1-(x/100)**2)
  const shore=x=>taper(x)*(11.4+2.2*cos(.123*x+.6)+1.3*sin(.22*x)+.47*cos(.54*x))
  const hill=(x,z)=>{
    const v=THREE.MathUtils.smoothstep(shore(x)-z,0,18)
    return taper(x)*(.78+v*(2.2+.4*cos(x*.32)+2.36*exp(-(((x+16)/22)**2))))+.06
  }
  // A continuous strip joins the promontory to the opposite shore. The
  // submerged toe and the rear extend beyond the visible waterline.
  function section(x){
    const front=shore(x)
    const width=1-THREE.MathUtils.smoothstep(Math.abs(x),88,100)
    const row=[[x,-1.2,front+1.4],[x,.12*width,front+.5*width]]
    for(const f of [0,.16,.44,.71,1]){
      const z=front-(front+15*width)*f
      row.push([x,hill(x,z)*width,z])
    }
    return row
  }
  const land=['#77868a','#c2ab86','#b1bf74','#91ae68','#769e62','#6c9865']
  let left=section(-100)
  for(let i=1;i<=80;i++){
    const x=-100+i*2.5,right=section(x)
    for(let j=0;j<land.length;j++){
      face(land[j],left[j],right[j],right[j+1],left[j+1])
    }
    if((x>-46 && x<-28)||(x>-21 && x<21)||(x>29 && x<45)){
      const cap=(u,y,d)=>[u,y,shore(u)+d]
      const wall=(y,d)=>[cap(x-2.5,y,d),cap(x,y,d)]
      const [a,b]=wall(1.03,.77)
      face(pick(['#b9a38b','#a29b92','#c0afa1']),...wall(-.75,.77),b,a)
      face('#f7e1bd',a,b,...wall(1.03,-1).reverse())
    }
    left=right
  }

  const plaster=['#fff8dc','#fff9ed','#ffe6bd','#ffeccf','#f4ccb0','#f9e9d8']
  const clay=['#df5937','#ec7346','#c64932','#df663e','#ac4937','#e59559']
  function house(x,z,w,d,h,rise,angle,church=false){
    const floor=hill(x,z),s=sin(angle),c=cos(angle)
    const p=(u,v,t)=>[x+c*u-s*t,v+floor,z+s*u+c*t]
    const wall=church?'#fff6de':pick(plaster)
    const roof=church?'#be4935':pick(clay)
    box(p,wall,0,-1.7,0,w,h+1.7,d)
    box(p,'#7d4a40',0,h-.38,0,w+.46,.4,d+.46)
    const a=w/2+.46,b=d/2+.51
    const ridge=t=>p(t,h+rise,0)
    face(roof,p(-a,h,b),p(a,h,b),ridge(a),ridge(-a))
    face(roof,p(a,h,-b),p(-a,h,-b),ridge(-a),ridge(a))
    for(const k of [-1,1]){
      face(wall,p(k*a,h,k*b),p(k*a,h,-k*b),ridge(k*a))
    }
    box(p,'#f89865',0,h+rise-.1,0,2*a,.2,.32)
    if(!church && random()<.74){
      const at=(random()-.5)*w*.68
      box(p,'#f7e2c7',at,h+.45,-.7,.99,rise+.44,.87)
      box(p,'#8d4b3c',at,h+rise+.8,-.7,1.21,.32,1.13)
    }
    // Windows on the two visible walls, with larger arched lights in the nave.
    const n=church?5:Math.max(2,Math.round(w/2.7))
    const balcony=!church && h>4.6 && z>0 && angle<.6
    if(balcony){
      box(p,'#88483b',0,h-3.14,d/2+.39,w*.84,.57,1.04)
      box(p,'#e18d60',0,h-2.67,d/2+.89,w*.88,.24,.29)
    }
    for(let i=0;i<n;i++){
      const u=w*((i+.5)/n-.5)
      for(let y=h-1.15;y>1.45;y-=church?10:2.64){
        const r=church?.68:.47,v=y-(church?3.76:1.46)
        const win=(offset,t)=>p(u+offset,t,d/2+.035)
        face(pick(glass),win(-r,v),win(r,v),win(r,y),win(0,y+(church?.76:0)),win(-r,y))
      }
      if(church)box(p,'#ead4ad',u-1.42,-.28,d/2,.5,h-.19,.97)
    }
    const gable=(v,t)=>p(a+.04,v,t)
    face('#694c49',gable(h+.29,.45),gable(h+.29,-.45),gable(h+1.33,-.45),gable(h+1.33,.45))
    for(const k of [-1,1]){
      const win=(v,t)=>p(w/2+.03,v,k*d*.205+t)
      face(pick(glass),win(h-2.64,.49),win(h-2.64,-.49),win(h-1.13,-.49),win(h-1.13,.49))
    }
  }

  // Set the roofs at different depths to leave notches of sky and glimpses
  // of grassy bank between groups. The spire stands just left of the centre.
  for(const row of [
    [-78,-7,6.2,5.2,3.85,2.83,1.18],[-64,-5.5,9,6.3,5.8,3.34,.23],
    [-54,-8,7.4,5,6.8,3.78,1.32],[-57,2,6.5,5.5,4.2,2.76,.44],
    [-41,-6,9.7,7.2,7.5,4.2,.34],[-31,-8,8.7,7.3,5.8,3.75,1.26],
    [-35,4,9.7,7.2,5.4,3.1,.19],[-46,5,7,5.7,4.2,2.7,1.44],
    [-9.1,-6.5,16.2,8.3,7.36,4.3,.09,true],
    [-9.6,4.7,7.3,5.2,3.8,2.56,.34],[-1.6,3.8,7,6.3,4.96,3.2,1.31],
    [6,-9,10.8,7,7.1,4.17,.27],[16.7,-5.5,7.9,6.7,6.2,4.2,1.25],
    [11,4.5,11,6,4.78,3.13,.09],[32,-7,7.4,6.1,6.5,3.4,1.26],
    [41,-8.3,10.1,6.8,7.82,3.52,.19],[49,-5,6.9,5.7,5.9,3.2,1.42],
    [36,3.7,10.45,6.3,4.7,3.32,.27],[46,5,6.6,5.2,3.8,2.6,1.15],
    [64,-5.5,9.4,5.6,5.6,3.14,.27],[72,-4,6.1,4.7,3.78,3.12,1.22],
    [85,-5.9,5.2,4.6,3.2,2.89,.35]
  ])house(...row)

  const tower=(u,v,t)=>[-20+u-.19*t,v,-4.8+t+.19*u]
  box(tower,'#fff5dc',0,2,0,5.95,17.65,5.95)
  for(const y of [14.3,19.25]){
    box(tower,'#af8365',0,y,0,6.42,.4,6.42)
    box(tower,'#fff4d1',0,y+.38,0,6.76,.42,6.76)
  }
  for(const k of [-1,1]){
    const front=(u,y)=>tower(k*1.24+u,y,3.08)
    face('#344d59',front(-.67,15.75),front(.67,15.75),front(.67,18.15),
         front(0,18.87),front(-.67,18.15))
  }
  const clock=Array.from({length:12},(_,i)=>tower(1.51*cos(i*PI/6),12+1.51*sin(i*PI/6),3.05))
  face('#345864',...clock)
  face('#fff3bd',tower(-.19,11.75,3.11),tower(.91,12.6,3.11),tower(.17,12.26,3.11),tower(0,13.15,3.11))
  face('#835244',tower(-1.05,2,3.05),tower(1.05,2,3.05),tower(1.05,7,3.05),
    tower(.65,7.84,3.05),tower(0,8.17,3.05),tower(-.65,7.84,3.05),tower(-1.05,7,3.05))
  const spire=(y,r)=>Array.from({length:8},(_,i)=>tower(r*cos(i*PI/4),y,-r*sin(i*PI/4)))
  const rim=spire(20,4.63),neck=spire(21.65,2.68)
  join('#357a7c',rim,neck)
  join('#245364',neck,spire(31.1,.14))
  box(tower,'#f5c35a',0,31,0,.37,1.72,.37)
  box(tower,'#ffdf87',0,32,0,1.46,.29,.29)

  function tree(x,z,h,r){
    const base=hill(x,z)-.37
    const leaf=pick(['#296856','#286452','#245d53','#396f55','#215858'])
    const lean=(random()-.5)*.76
    const ring=(v,width)=>Array.from({length:6},(_,i)=>{
      const a=i*PI/3+.27*random()
      return [x+lean*v+width*r*cos(a),base+h*v,z-width*r*sin(a)]
    })
    const waist=ring(.28,1),shoulder=ring(.7,.69)
    join(leaf,ring(0,.62),waist)
    join(leaf,waist,shoulder)
    join(leaf,shoulder,ring(1,.03))
  }
  for(const x of [-87,-81,-72,-69,-49,-47,-28,-25,-15,2,22,24,28,53,56,60,76,81,90]){
    tree(x,-2.5+random()*5,6+random()*8,.8+random()*.86)
  }
  for(let i=0;i<51;i++){
    const x=random()*192-96,z=shore(x)-.9-random()*2.8
    if(Math.abs(x)<94)tree(x,z,1.18+random()*2.5,1+random()*1.91)
  }
  // Stone quays meet the water, timber jetties project out into the lake.
  for(const x of [-36,16,39]){
    const start=shore(x)-.46,end=Math.min(20,start+7.1)
    box(point,'#b77a50',x,.65,(start+end)/2,2.57,.44,end-start)
    box(point,'#dba674',x+1,.65,end-.77,5.48,.44,1.55)
    for(const side of [-1,1])for(const z of [start+1.7,end-.35]){
      box(point,'#6e5240',x+side*1.32,-.67,z,.49,2.27,.49)
    }
  }
  const geometry=new THREE.BufferGeometry()
  geometry.setIndex(indices)
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  geometry.setAttribute('lantern',new THREE.Float32BufferAttribute(lanterns,1))
  return geometry
}
