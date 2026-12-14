import * as THREE from 'three'

const {sin, cos, PI} = Math
const tau = PI*2

// One small brush atlas, never a whole tree. The upper rows hold clusters
// of broad leaves, the lower ones individual drooping evergreen boughs.
function leafBrushes(rand) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const ctx = canvas.getContext('2d')
  function mark(x,y,w,h,a,value) {
    ctx.fillStyle = 'rgb('+Math.round(value)+',0,0)'
    ctx.beginPath()
    ctx.ellipse(x,y,w,h,a,0,tau)
    ctx.fill()
  }
  for (let tile=0; tile<16; tile++) {
    ctx.save()
    ctx.translate((tile%4)*128,Math.floor(tile/4)*128)
    ctx.beginPath()
    ctx.rect(2,2,124,124)
    ctx.clip()
    if (tile < 8) {
      // Lay down dark foliage first, with flecks of sun on exposed lobes.
      mark(64,64,37,39,0,40)
      for(let i=0;i<19;i++) {
        const a = i*2.4, r = i<12 ? 29+11*rand() : rand()*21
        const x = 64+cos(a)*r, y = 64+sin(a)*r
        const light = 162-.87*y-.49*x+rand()*57
        mark(x,y,13+rand()*7,11+rand()*9,a,light)
        for (let j=0;j<38;j++) {
          const b = rand()*tau, d = 19*Math.sqrt(rand())
          const dx = cos(b)*d, dy = sin(b)*d
          const sun = light+rand()*74-dy*2-dx
          mark(x+dx,y+dy,2+rand()*5,1.4+rand()*3,b*.18-.65,sun)
        }
      }
      for(let i=0;i<105;i++) {
        const a = rand()*tau, r = Math.sqrt(rand())*53
        mark(63+r*cos(a),61+r*sin(a),2.8,1.5,rand()*PI,183+rand()*80)
      }
    } else {
      const bend = rand()*26
      for(let j=0;j<26;j++) {
        const q = j/25, x = 7+108*q
        const y = 28+q*32+bend*sin(q*PI)
        const drop = (1-q*.71)*(21+rand()*37)
        const light = 53+q*66+rand()*36
        mark(x,y,7,4,.2,light)
        for(let i=14;i>=0;i--) {
          const p = i/14
          const xx = x+p*(6+rand()*11)
          const yy = y-7+p*drop
          mark(xx,yy,3+rand()*7,1.4+rand()*2,.2+rand(),light-63*p+rand()*61)
        }
        mark(x+2,y-8,4+4*rand(),2+2*rand(),-.25,162+rand()*78)
      }
    }
    ctx.restore()
  }
  return new THREE.CanvasTexture(canvas)
}

export function createCopse(scene,u,terrain,land) {
  const {height,path,random,routeLength} = land
  const rand = random(93482)
  const between = (a,b) => a+(b-a)*rand()
  const jitter = d => between(-d,d)
  const vertices=[], uv=[], roots=[], brush=[], indices=[]
  const floor=[], shades=[], shadowIndex=[]

  // Shadows follow the actual slope rather than a horizontal disc.
  function shadow(s,z,h,r) {
    const base=floor.length/3
    for(let i=0;i<=3;i++) {
      for(let j=0;j<=3;j++) {
        const a=i/1.5-1, b=j/1.5-1
        const x=a*r-.12*h, zz=z+b*r*1.15+.2*h
        floor.push(x,height(s+x,zz)+.025,zz)
        shades.push(s,a,b)
        const k=base+i*4+j
        if(i && j) shadowIndex.push(k-5,k-4,k,k-5,k,k-1)
      }
    }
  }

  function tree(s,z,h,fir,warm) {
    const y = height(s,z)-.08
    const lean = jitter(fir ? .043 : .13)
    const rise = fir ? .94 : between(.66,.79)
    const radius = fir ? between(.135,.25) : between(.22,.42)
    const stem = f => [.045*f,f,lean*f]
    function add(p,x,yOffset,l,u,v) {
      vertices.push(...p.map(c=>c*h))
      roots.push(s,y,z)
      uv.push(u,v)
      brush.push(x*h,yOffset*h,l,warm)
    }
    function limb(start,end,r,tip) {
      const n=vertices.length/3
      for(let j=0;j<2;j++) {
        const [x,y,z] = j ? end : start
        const w = j ? tip : r
        for(let k=0;k<3;k++) {
          const a=tau*k/3
          add([x+w*cos(a),y,z+w*sin(a)],0,0,.5-.41*sin(a),-1,0)
          const i=n+k,b=n+(k+1)%3
          if(j) indices.push(i,b,b+3,i,b+3,i+3)
        }
      }
    }
    // Each dab is attached to a separate point within the moving 3D crown.
    function dab(p,width,depth,angle,light,needle=false) {
      const n=vertices.length/3
      const tile=Math.floor(rand()*8)+(needle ? 8 : 0)
      for(let k=0;k<4;k++) {
        const a=k%2,b=k>>1
        const dx=(a-.5)*width, dy=(b-.5)*depth
        add(p,dx*cos(angle)-dy*sin(angle),dx*sin(angle)+dy*cos(angle),light,
          (tile%4+a)/4,(3-Math.floor(tile/4)+b)/4)
      }
      indices.push(n,n+1,n+2,n+1,n+3,n+2)
    }
    limb(stem(-.035),stem(rise),.028,.003)
    if (fir) {
      const tiers=7+Math.floor(rand()*3)
      const skirt=between(.14,.32)
      for(let i=0;i<tiers;i++) {
        const f = i/tiers, k=skirt+(.97-skirt)*f
        const reach = radius*(1-.76*f)*between(.86,1.21)
        const p=stem(k)
        dab(p,reach*1.25,.24-.1*f,jitter(.34),.09+.28*f)
        for(const side of [-1,1]) {
          const w=reach*between(.94,1.42)
          dab([p[0]+jitter(.09),k+jitter(.029),p[2]+side*w*.41],
            side*w,.27-.16*f,side*jitter(.23),.18+.32*f-.09*side,true)
        }
      }
      dab(stem(.931),.23,.081,PI*.46,.53,true)
    } else {
      const shoots = 4+Math.floor(rand()*3)
      const phase = rand()*tau
      for(let j=0;j<shoots;j++) {
        const a = j*2.4+phase
        const r = radius*between(.42,.93)
        const k = rise+between(-.23,.08)
        const z = lean*k+sin(a)*r
        const end = [cos(a)*r,k,z]
        const l = .35+.39*(k-.6)-.117*sin(a)+jitter(.09)
        limb(stem(k*.62),end,.015,.005)
        dab(end,radius*1.42,between(.31,.49),jitter(.78),l)
        dab([end[0]-.066,k+.109,z+jitter(.093)],radius,between(.21,.36),jitter(.6),l+.18)
        dab([end[0]-.078,k-.087,z+jitter(.15)],radius*.73,.228,jitter(.6),l-.11)
      }
      dab(stem(rise),radius*1.49,.54,jitter(.83),.52)
      dab(stem(rise+.126),radius*1.15,.33,jitter(.38),.69)
    }
    shadow(s,z,h,h*(radius+.21))
  }

  // Groves are staggered between ridgelines. Low, warm saplings face the
  // valley, with the taller blue-green cedar spires further up the slope.
  for(const side of [-1,1]) {
    for(const [setback,groups,count] of [[24,5,10],[16,5,8],[11.6,4,5]]) {
      const start = rand()*routeLength/groups
      for(let i=0;i<groups;i++) {
        const middle = start+i*routeLength/groups+jitter(4)
        const depth = setback+jitter(setback>13 ? 2.5 : 1)
        const extent = between(3.9,8.7)
        const cedar = setback>13 ? between(.12,.65) : .12
        const base = between(.82,1.13)
        const quantity = Math.floor(count*between(.72,1.37))
        for(let j=0;j<quantity;j++) {
          const a = j*2.4, r = Math.sqrt(rand())
          const s = (middle+cos(a)*r*extent+routeLength)%routeLength
          const distance = Math.max(9.7,depth+sin(a)*r*extent*.49)
          const z=path(s)+distance*side
          const high=THREE.MathUtils.smoothstep(distance,10,23)
          const fir=rand()<cedar
          const h = between(1.92,3.36)*base*(1+.56*high)*(fir ? 1.22 : 1)
          tree(s,z,h,fir,between(.37,.91)-.26*high-(fir ? .22 : 0))
        }
      }
    }
  }

  const shared=terrain+`
    attribute vec3 anchor;
    float roadX(){return mod(anchor.x-travel+21.,len)-21.;}
    float cover(float x){return smoothstep(-11.,2.,x)*(1.-smoothstep(41.,61.,x));}
  `
  function mesh(positions,anchors,faces,material) {
    const geo=new THREE.BufferGeometry()
    geo.setIndex(faces)
    geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
    geo.setAttribute('anchor',new THREE.Float32BufferAttribute(anchors,3))
    const obj=new THREE.Mesh(geo,material)
    obj.frustumCulled=false
    scene.add(obj)
    return geo
  }
  mesh(floor,shades,shadowIndex,new THREE.ShaderMaterial({
    uniforms:u,transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,
    vertexShader:shared+`
      varying vec3 shadowData;
      void main(){
        float s=roadX(),x=s+position.x;
        shadowData=vec3(anchor.yz,cover(s)*(1.-smoothstep(22.,54.,s)));
        vec3 p=vec3(x,position.y+curve(x),position.z-center);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec3 shadowData;
      void main(){
        float r=dot(shadowData.xy,shadowData.xy);
        gl_FragColor=vec4(.024,.13,.136,.41*(1.-smoothstep(.05,.89,r))*shadowData.z);
        #include <colorspace_fragment>
      }`
  }))
  const crowns=mesh(vertices,roots,indices,new THREE.ShaderMaterial({
    uniforms:{...u,leaves:{value:leafBrushes(random(882))}},
    side:THREE.DoubleSide,
    vertexShader:shared+`
      attribute vec4 brush;
      varying vec4 style;
      varying float mist;
      void main() {
        float x=roadX(), size=cover(x);
        if(size<=0.) {gl_Position=vec4(2.,2.,2.,1.);return;}
        vec3 p=vec3(x,anchor.y+curve(x),anchor.z-center)+position*size;
        p.z+=.008*position.y*sin(1.9*t+anchor.x+position.z*2.);
        vec4 eye=viewMatrix*vec4(p,1.);
        eye.xy+=brush.xy*size;
        style=vec4(uv,brush.zw);
        mist=length(vec2(max(0.,x),p.z*.76));
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:terrain+`
      uniform sampler2D leaves;
      varying vec4 style;
      varying float mist;
      void main() {
        vec3 c;
        if(style.x<0.) {
          c=mix(vec3(.161,.248,.289),vec3(.49,.472,.396),style.z);
        } else {
          vec4 texel=texture2D(leaves,style.xy);
          if(texel.a<.42) discard;
          float l=style.z+.61*(texel.r-.39);
          float warmth=max(0.,style.w);
          vec3 dark=mix(vec3(.075,.293,.349),vec3(.096,.385,.289),warmth);
          vec3 middle=mix(vec3(.147,.505,.472),vec3(.328,.639,.319),warmth);
          vec3 sun=mix(vec3(.415,.705,.579),vec3(.774,.858,.347),warmth);
          c=mix(dark,middle,smoothstep(.01,.55,l));
          c=mix(c,sun,smoothstep(.47,1.02,l));
        }
        c=haze(c,mist+4.);
        gl_FragColor=vec4(pow(c,vec3(2.18)),1.);
        #include <colorspace_fragment>
      }`
  }))
  crowns.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
  crowns.setAttribute('brush',new THREE.Float32BufferAttribute(brush,4))
}
