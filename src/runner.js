import * as THREE from 'three'
import { makeHead } from './dragon-head.js'

const { sin, cos, PI, sqrt, atan2 } = Math
const tau = PI * 2
const stride = 0.68
const cloth = ['#fffdfb', '#b1a1d1']
const pearl = ['#faf9ff','#9c90c3']
const lilac = ['#e5dff3','#8773ac']
const silver = ['#9f99b5','#514668']
const crystal = ['#f3ebff','#8679af']
const skin = ['#fff0ed','#ecb4b2']

// Interpolate elliptical cross-sections or cyclic animation keyframes.
function curve(points, position, wrap = false) {
  const n = points.length
  const i = Math.min(Math.floor(position), n - 2)
  const t = position - i
  const a = points[i - 1] || points[wrap ? n - 2 : 0]
  const b = points[i]
  const c = points[i + 1]
  const d = points[i + 2] || points[wrap ? 1 : n - 1]
  return b.map((x, j) => x + .5*t*((c[j]-a[j]) + t*((2*a[j]-5*x+4*c[j]-d[j]) + t*(3*(x-c[j])+d[j]-a[j]))))
}

function paint() {
  const cel = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexShader: `
      attribute vec3 sunlit;
      attribute vec3 shade;
      varying vec3 day, night, norm;
      void main() {
        day = sunlit;
        night = shade;
        norm = normalMatrix * normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec3 day, night, norm;
      void main() {
        vec3 n = normalize(norm) * (gl_FrontFacing ? 1. : -1.);
        float light = dot(n,vec3(-.58,.70,.413));
        float band = .59*smoothstep(.03,.1,light) + .41*smoothstep(.50,.58,light);
        vec3 col = mix(night,day,band);
        float rim = smoothstep(.28,.72,light) * (1.0-smoothstep(.18,.53,n.z));
        col = mix(col,vec3(1.,.94,.91),rim*.79);
        gl_FragColor = vec4(col,1.);
        #include <colorspace_fragment>
      }`
  })
  // Back-facing shell gives the model an inked silhouette at game scale.
  const line = new THREE.ShaderMaterial({
    side:THREE.BackSide,
    vertexShader:`
      attribute float outline;
      varying float ink;
      void main(){
        ink=outline;
        vec4 p = modelViewMatrix * vec4(position,1.);
        // Maintain a legible contour in the distant aerial shot.
        float scale = 1.+.93*smoothstep(6.,16.,-p.z);
        p.xyz += scale*outline*(normalMatrix*normal);
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader:`
      varying float ink;
      void main(){
        if(ink<.0001)discard;
        gl_FragColor = vec4(.021,.017,.058,1.);
        #include <colorspace_fragment>
      }`
  })
  return {cel,line}
}

// Consolidate all the surfaces of a body part into one draw call.
function part(parent, material, x=0, y=0, z=0, dim=1) {
  const vertices = [], daylight = [], shade = [], indices = [], animators = [], widths = []
  const geometry = new THREE.BufferGeometry()
  const node = new THREE.Mesh(geometry, material.cel)
  node.position.set(x,y,z)
  parent.add(node)
  function surface(rows, sides, palette, point, animated=false, tint=null, outline=.0038) {
    const offset = vertices.length/3
    const colors = typeof palette==='function' ? null : palette.map(value=>new THREE.Color(value).multiplyScalar(dim))
    for(let row=0; row<=rows; row++) {
      const [sun,shadow]=colors||palette(row/rows)
      for(let k=0; k<sides; k++) {
        vertices.push(0,0,0)
        widths.push(typeof outline === 'function' ? outline(row/rows) : outline)
        const f = tint ? tint(row/rows,k*tau/sides) : 1
        daylight.push(sun.r*f,sun.g*f,sun.b*f)
        shade.push(shadow.r*f,shadow.g*f,shadow.b*f)
        if(row===rows) continue
        const a=offset+row*sides+k, b=offset+row*sides+((k+1)%sides)
        if(animated) indices.push(a,b,a+sides,b,b+sides,a+sides)
        else indices.push(a, a+sides, b, b, a+sides, b+sides)
      }
    }
    function draw(dest,time) {
      let index = offset * 3
      for(let row=0; row<=rows; row++) {
        const section = point(row/rows,time)
        for(let k=0;k<sides;k++) {
          const p = section(k*tau/sides,k)
          dest[index++] = p[0]
          dest[index++] = p[1]
          dest[index++] = p[2]
        }
      }
    }
    if(animated) animators.push(draw)
    else draw(vertices,0)
  }
  // Each row stores height, horizontal centre, width radius, depth radius, depth centre.
  function profile(palette, rows, sides=14, steps=2) {
    surface((rows.length-1)*steps,sides,palette,u=>{
      const [h,c,w,d,z=0] = curve(rows,u*(rows.length-1))
      return a=>[c+w*cos(a), h, z+d*sin(a)]
    })
  }
  function oval(palette,x,y,z,w,h,d,tilt=0,sides=12) {
    surface(8,sides,palette,t=>{
      const v=(t-.5)*PI, ry=h*sin(v)
      return a=>{
        const rx=w*cos(v)*cos(a)
        return [x+rx*cos(tilt)-ry*sin(tilt), y+rx*sin(tilt)+ry*cos(tilt), z+d*cos(v)*sin(a)]
      }
    })
  }
  // Tapered stroke in the plane of the silhouette, with a rounded cross-section.
  function stroke(palette,points,sides=7,steps=2) {
    surface((points.length-1)*steps,sides,palette,t=>{
      const u = t*(points.length-1)
      const [x,y,z,w,d=w] = curve(points,u)
      const [xx,yy] = curve(points,t===1 ? u-.001 : Math.min(points.length-1,u+.001))
      const dir = t===1 ? atan2(y-yy,x-xx) : atan2(yy-y,xx-x)
      return a=>[x-sin(dir)*w*cos(a),y+cos(dir)*w*cos(a),z-d*sin(a)]
    }, false, null, .0008)
  }
  function finish() {
    geometry.setIndex(indices)
    const coords = new THREE.Float32BufferAttribute(vertices,3)
    geometry.setAttribute('position',coords)
    geometry.setAttribute('sunlit',new THREE.Float32BufferAttribute(daylight,3))
    geometry.setAttribute('shade',new THREE.Float32BufferAttribute(shade,3))
    geometry.setAttribute('outline',new THREE.Float32BufferAttribute(widths,1))
    if(animators.length===0) {
      geometry.computeVertexNormals()
    } else {
      coords.setUsage(THREE.DynamicDrawUsage)
      node.frustumCulled = false
      node.animate = time=>{
        for(const fn of animators) fn(coords.array,time)
        coords.needsUpdate=true
        geometry.computeVertexNormals()
      }
    }
    if(widths.some(w=>w>0)) {
      const strokes=new THREE.Mesh(geometry,material.line)
      strokes.frustumCulled=node.frustumCulled
      node.add(strokes)
    }
    return node
  }
  return {node, surface,profile,oval,stroke,finish}
}


// Small cut stones, wire settings and tassels are part of the same mesh
// as the garment that carries them, including the animated arm cuffs.
function gem(piece,x,y,z,r,palette=crystal) {
  piece.profile(silver,[[y-1.52*r,x,.001,.001,z],[y,x,r,r,z],[y+1.52*r,x,.001,.001,z]],4,1)
  piece.profile(palette,[[y-1.21*r,x,.001,.001,z],[y,x,1.13*r,.82*r,z],[y+1.21*r,x,.001,.001,z]],4,1)
}

function tassel(piece,x,y,z,length) {
  piece.profile(lilac,[[y-length,x,.01,.01,z],[y-.021,x,.005,.005,z],[y,x,.002,.002,z]],9,1)
  gem(piece,x,y-.011,z,.007)
}

function knot(piece,x,y,z,r) {
  // Six interleaved silk loops on a silver mount.
  for(let k=0;k<6;k++) {
    const a=k*tau/6
    piece.surface(10,6,pearl,t=>{
      const arc=PI*(t-.5), phi=a+.97*sin(arc)+.43
      const reach=r*(.45+.43*cos(arc))
      const h=reach*cos(phi),w=reach*sin(phi)
      return b=>[x+r*(.16*sin(b)+.18*sin(arc)),y+h+r*.14*cos(b)*cos(phi),z+w+r*.14*cos(b)*sin(phi)]
    },false,null,.0019)
  }
}

function makeBody(root,material) {
  const body=part(root,material)
  const {oval,profile,stroke}=body
  // The open back meets the bodice below the shoulder blades.
  profile(skin,[
    [.113,0,.069,.103],[.196,-.004,.083,.108],[.278,-.004,.088,.118],
    [.351,-.004,.089,.123],[.412,-.005,.084,.142],[.443,0,.064,.163],
    [.467,0,.051,.138],[.49,0,.046,.072],[.515,.003,.043,.044],[.575,.015,.042,.042]
  ],22)
  profile(cloth,[
    [.028,0,.11,.136],[.074,-.004,.105,.126],[.123,-.004,.096,.115],
    [.164,-.005,.092,.108],[.215,-.005,.085,.104],[.248,0,.074,.096]
  ],24)
  profile(cloth,[
    [.105,.021,.064,.104],[.175,.023,.063,.11],[.245,.025,.066,.113],
    [.302,.051,.061,.131],[.346,.065,.076,.137],[.375,.066,.082,.129],
    [.405,.058,.07,.113],[.441,.045,.051,.089],[.475,.029,.04,.059],[.495,.02,.027,.047]
  ],22)
  profile(lilac,[[.481,.004,.065,.07],[.496,.004,.055,.057],[.53,.008,.053,.056]],18)
  profile(silver,[[.524,.009,.055,.057],[.531,.009,.054,.058]],18)
  for(const s of [-1,1]) {
    stroke(silver,[[.042,.485,s*.04,.005],[.061,.42,s*.103,.004],[.053,.349,s*.134,.004],[.007,.29,s*.124,.005],[-.036,.234,s*.102,.004],[-.097,.191,0,.003]])
    stroke(lilac,[[.044,.455,s*.076,.003],[.068,.381,s*.129,.008],[.042,.308,s*.13,.006],[.011,.235,s*.113,.007],[-.018,.137,s*.115,.004]])
    stroke(silver,[[-.048,.474,s*.052,.003],[-.074,.446,s*.066,.004],[-.086,.378,s*.063,.003],[-.093,.28,s*.034,.003],[-.096,.188,0,.003]])
    stroke(silver,[[-.093,.189,0,.004],[-.079,.16,s*.066,.003],[-.04,.082,s*.115,.003]])
    for(let i=0;i<3;i++) {
      const y=.452-.026*i
      stroke(lilac,[[.083+.017*i,y+.012,s*.014,.0025],[.099+.014*i,y,0,.003],[.114+.011*i,y-.013,-s*.014,.0025]])
    }
  }
  gem(body,-.102,.188,0,.014)
  gem(body,.068,.488,0,.012)
  gem(body,.116,.301,0,.015)
  gem(body,.097,.249,0,.012)
  return body.finish()
}

// The inside and outside of these thin fabrics meet on the same rolled
// seam. We colour the perimeter here rather than overlap separate shells.
function piping(v,a) {
  const c=cos(a), u=sin(v*PI*.5)
  const trim=u>.868 && u<.913 ? .56 : u>.94 ? .82 : 1
  return trim*(.864+.108*cos(6*c))*(Math.abs(c)>.92 ? .79 : 1)
}

// Sew a narrow violet cord into the three exposed edges of a fabric sheet.
// The curve shares the exact same vertices as the animated ruffles.
function panel(piece,rows,cols,shape) {
  const edge=[], length=2*rows+cols/2
  piece.surface(rows,cols,cloth,(u,time)=>{
    const row=Math.round(u*rows),point=shape(u,time)
    return (a,k)=>{
      const p=point(a)
      if(k===0) edge[row]=p
      if(row===rows && k<=cols/2) edge[rows+k]=p
      if(k===cols/2) edge[length-row]=p
      return p
    }
  },true,piping,0)
  const along=new THREE.Vector3(), across=new THREE.Vector3(), up=new THREE.Vector3()
  piece.surface(length,5,['#584d78','#40355c'],u=>{
    const i=Math.round(length*u)
    const [x,y,z]=edge[i]
    const next=edge[Math.min(length,i+1)], prev=edge[Math.max(0,i-1)]
    along.set(next[0]-prev[0],next[1]-prev[1],next[2]-prev[2]).normalize()
    if(Math.abs(along.x)<.9) across.set(0,-along.z,along.y)
    else across.set(-along.y,along.x,0)
    across.normalize()
    up.crossVectors(across,along)
    return a=>{
      const c=.0026*cos(a),s=.0026*sin(a)
      return [x+c*up.x+s*across.x,y+c*up.y+s*across.y,z+c*up.z+s*across.z]
    }
  },true,null,0)
}

function makeSleeve(upper,material,side) {
  const piece=part(upper,material)
    panel(piece,32,30,(row,time)=>{
      const u=sin(row*PI*.5)
      const d=time-.22*u
      const flick=.06*sin(6.7*d+side)+.036*cos(9.5*d)
      const lift=.035*(cos(2*tau*time/stride)-cos(2*tau*d/stride))
      const t=8.6*u-7.1*time+.81*side
      const r=.052+.114*Math.sin(u*1.96)
      const length=u*(.658+.063*cos(d*2.4+side))
      // Delay the fall of the fabric until it sweeps behind the wing root.
      const rise=sin(PI*Math.min(1,u*1.72))**2
      return a=>{
        const v=cos(a)
        const round=u**5*v**4
        const fold=.026*sin(v*5.3+t*.48)+.012*cos(v*9+t*.43)
        const flounce=u*(.031*cos(15*u-6*d+side)*v**4+.027*cos(t))
        const x=-.045-length*.94+r*v*.32-.093*sin(PI*u)+fold*u+.039*round
        const y=-.161-.35*u-r*v*.95+flounce+.035*u*cos(4.8*d)+.019*round+.035*rise
        const z=-side*(.01+length*.391+.015*sin(PI*u)+u*flick+lift+fold+flounce+.001*sin(a)-.033*round-.062*rise)
        return [x,y,z]
      }
    })
  return piece.finish()
}

function makeArm(torso, material, side) {
  const upper=part(torso,material,0,.44,side*.148)
  upper.profile(skin,[
    [-.316,0,.001,.001],[-.301,0,.029,.032],[-.275,0,.037,.036],
    [-.212,-.004,.041,.04],[-.118,-.002,.049,.046],[-.073,0,.055,.049],
    [-.02,.002,.061,.058],[.016,.002,.057,.053],[.045,0,.032,.038],[.05,0,.001,.001]
  ])
  upper.profile(cloth,[[-.236,0,.05,.049],[-.192,0,.06,.056],[-.144,0,.061,.057],[-.1,0,.058,.054]])
  upper.surface(5,40,pearl,t=>a=>{
    const r=.055+.009*t
    return [r*cos(a),-.15+.047*t+.009*t*cos(10*a),r*sin(a)]
  },false,null,.0017)
  upper.profile(silver,[[-.146,0,.064,.061],[-.138,0,.063,.059]])
  gem(upper,-.061,-.13,0,.016)
  const lower=part(upper.node,material,0,-.279,0)
  lower.profile(skin,[
    [-.247,0,.024,.022],[-.227,0,.026,.022],[-.155,-.004,.03,.024],
    [-.075,.001,.039,.033],[-.04,.003,.041,.037],[0,0,.035,.036],
    [.023,0,.023,.021],[.031,0,.001,.001]
  ])
  lower.profile(lilac,[[-.23,0,.032,.03],[-.2,-.002,.032,.032],[-.159,-.003,.04,.036]])
  lower.profile(silver,[[-.229,0,.033,.031],[-.22,-.001,.033,.031]])
  lower.profile(silver,[[-.17,-.003,.041,.037],[-.159,-.003,.042,.039]])
  gem(lower,-.037,-.198,0,.014)
  lower.stroke(silver,[[-.029,-.21,0,.002],[-.072,-.21,-.018*side,.002],[-.108,-.218,-.034*side,.002]])
  lower.stroke(lilac,[[-.105,-.218,-.034*side,.004],[-.121,-.22,-.045*side,.007],[-.159,-.22,-.059*side,.012]])
  const sleeve=makeSleeve(upper.node,material,side)
  const hand=part(lower.node,material,0,-.233,0)
  hand.profile(skin,[
    [-.092,-.002,.025,.01],[-.076,0,.039,.014],[-.044,.002,.04,.019],
    [-.022,.002,.033,.019],[0,0,.025,.021],[.009,0,.02,.019]
  ])
  for(let i=0;i<4;i++) {
    const x=.026-i*.0178
    const tip=-[.154,.161,.151,.135][i]
    const spread=(1.6-i)*.009
    const bend=side*(.005+.003*i)
    hand.profile(skin,[
      [tip,x+spread,.001,.001,-bend],
      [tip+.007,x+spread,.006,.006,-bend*.9],
      [tip+.025,x+spread*.82,.007,.007,-bend*.4],
      [-.089,x,.009,.009,0],[-.071,x,.01,.01,0]
    ],8)
  }
  hand.stroke(skin,[[.021,-.027,0,.013],[.038,-.044,-.006*side,.014],[.052,-.063,-.01*side,.011],[.063,-.082,-.015*side,.007],[.064,-.09,-.017*side,.001]])
  return {upper:upper.finish(), lower:lower.finish(), hand:hand.finish(), sleeve, side}
}

const thighLength=.435, shinLength=.415

function makeLeg(root,material,side) {
  const dim = 1
  const thigh=part(root,material,0,0,side*.076,dim)
  thigh.profile(skin,[
    [-.48,0,.001,.001],[-.461,.004,.032,.036],[-.437,.004,.048,.05],
    [-.389,.002,.054,.052],[-.296,.002,.062,.059],[-.186,.006,.081,.078],
    [-.121,0,.084,.078],[0,-.007,.083,.072],[.055,0,.035,.039]
  ],16)

  if(side===1) {
    thigh.profile(silver,[[-.412,.003,.056,.053],[-.401,.003,.057,.054]])
    gem(thigh,.003,-.404,.056,.012)
    gem(thigh,.003,-.427,.056,.008)
  }
  const shin=part(thigh.node,material,0,-thighLength,0)
  shin.profile(skin,[
    [-.431,0,.026,.025],[-.396,0,.028,.026],[-.334,-.001,.03,.028],[-.235,-.008,.042,.037],
    [-.147,-.014,.055,.049],[-.098,-.011,.054,.049],[-.033,-.002,.045,.046],
    [.001,.001,.046,.046],[.03,0,.028,.027],[.041,0,.001,.001]
  ],16)
  // Diamond-set anklet with a short chain and silk drop.
  shin.profile(lilac,[[-.369,-.001,.035,.033],[-.351,-.002,.035,.033]])
  shin.profile(silver,[[-.369,-.001,.036,.034],[-.364,-.001,.036,.034]])
  gem(shin,-.03,-.36,.018*side,.01)
  gem(shin,-.005,-.36,.034*side,.014)
  gem(shin,-.025,-.389,.041*side,.006)
  shin.stroke(silver,[[-.013,-.361,.03*side,.002],[-.026,-.38,.042*side,.002],[-.042,-.407,.044*side,.002]])
  tassel(shin,-.042,-.397,.044*side,.06)
  const shoe=part(shin.node,material,0,-shinLength,0)
  shoe.stroke(skin,[[-.031,-.013,0,.02,.028],[.006,-.016,0,.03,.036],[.065,-.04,0,.023,.037],[.11,-.063,0,.016,.031]],14)
  shoe.profile(pearl,[[-.095,-.024,.01,.01],[-.075,-.024,.01,.01],[-.048,-.021,.015,.018],[-.026,-.015,.025,.028]])
  shoe.profile(silver,[[-.095,-.024,.011,.011],[-.089,-.024,.011,.011]])
  shoe.stroke(lilac,[[-.05,-.033,0,.006,.016],[-.02,-.038,0,.01,.039],[.034,-.053,0,.007,.034],[.091,-.086,0,.007,.041],[.137,-.084,0,.006,.037],[.178,-.076,0,0,.003]],16)
  shoe.oval(cloth,-.03,-.013,0,.025,.028,.038)
  shoe.stroke(cloth,[[.077,-.072,0,.009,.037],[.112,-.066,0,.023,.047],[.146,-.068,0,.017,.029],[.18,-.075,0,.001,.001]],14)
  shoe.oval(pearl,.119,-.043,0,.016,.009,.016)
  gem(shoe,.121,-.043,0,.008)
  for(const s of [-1,1]){
    shoe.stroke(silver,[[-.028,.003,.031*s,.003],[.008,-.017,.039*s,.004],[.041,-.028,.036*s,.004],[.057,-.018,0,.003]])
  }
  return {thigh:thigh.finish(),shin:shin.finish(),shoe:shoe.finish(),side}
}

function makeSkirt(root,material) {
  const skirt=part(root,material)
  let front, back, legDrive, twist
  const arc = Array.from({length:64},(_,k)=>{
    const a=k*tau/64
    return [Math.sign(cos(a))*Math.abs(cos(a))**.72, Math.sign(sin(a))*Math.abs(sin(a))**.76]
  })
  // The overlapping inner lining clears the knee as it moves forward.
  function lining(palette,start,end,offset,rows) {
    skirt.surface(rows,64,palette,(u,time)=>{
      const f=start+(end-start)*u
      const v=f*(.59+.41*f)
      const swing=.027*sin(tau*time/stride-f*1.57-1.8)+.012*sin(time*6.8-.9*f)
      const flutter=.016*sin(2*tau*time/stride-f*2.3)
      return (a,k)=>{
        const fold=cos(a*11+.32*sin(time*10-2*f))
        const flap=sin(a*6-time*9.4+f*.29)
        const r=.91+.09*f+.026*fold*f+offset
        const [x,z]=arc[k]
        const flare=x>0 ? .141+front*.203 : .26+back*.107
        const hem=.407-.352*Math.max(x,0)*front**3-.031*back+.081*Math.min(x,0)
        const height=.071-f*hem+v*(.009*fold+.02*flap-.053*z*legDrive+flutter)
        return [x*(.129+v*flare)*r-.003+.006*f+twist*z*f,
          height,(.158+.142*f)*z*r+v*swing]
      }
    },true,(u,a)=>.894+.125*cos(11*a+.59),.0021)
  }
  lining(pearl,0,1,0,9)
  lining(lilac,.906,.938,.012,1)
  // The asymmetrical front wrap falls away to one side of the slit.
  function wrap(palette,lo,hi,offset,rows) {
    skirt.surface(rows,26,palette,(u,time)=>{
      const f=lo+(hi-lo)*u
      const sway=sin(time*6.1-5*f)
      const tuck=THREE.MathUtils.smoothstep(f,.08,.75)
      return a=>{
        const s=cos(a)
        const fold=.02*sin(7*s+3*f+.71*sway)
        const drop=.615+.117*s
        const y=.041-f*drop+.19*tuck*front**2+.035*f*sway
        const x=.146-.046*s*s+f*(.48+.37*front)-tuck*f*(.44+.19*s)+f*fold+offset+.005*sin(a)
          const z=-.031-.17*tuck-s*(.116+.053*f)+.017*f*sway
        return [x,y,z]
      }
    },true,(v,a)=>.915+.079*sin(8*cos(a)),0)
  }
  wrap(cloth,0,1,0,18)
  wrap(lilac,.931,.957,.011,2)
  // Two long, parted trains stream to the sides. The different frequencies
  // of their rolling folds keep the hem from moving as a single flat sheet.
  for (const side of [-1,1]) {
      panel(skirt,34,36,(v,t)=>{
        const u=sin(v*PI*.5)
        const d=t-u*.25, phi=6.3*u-6.8*t+side*.76
        const lag=.051*(cos(2*tau*t/stride-1.41)-cos(2*tau*d/stride-1.41))
        const lift=lag+.049*sin(phi)+.023*cos(12.1*u-9*t+side)
        const spread=.068*sin(t*4.7-u*4+.85*side)
        return a=>{
          const s=cos(a)
          const round=.47*u**5*s**4
          const fold=sin(s*6.1+phi*.47)
          const curl=sin(15*u+phi*.4)*(1-.75*u**4)
          const ripples=u*(.043*curl*s**6+.032*fold)
          const flare=u*(.224+.132*s+.029*fold+spread)
          const x=-.011+.114*s-.638*u+.26*u*s-.052*u*u*(1-s*s)+ripples+.045*round
          const y=.077-u*(.46+.15*s)+.06*u*sin(3.4*u)+u*(lift+.025*fold)+ripples*.31+.001*sin(a)+.058*round
          const z=side*(.146-.03*s*s+flare+u*.022*curl*s**8+.001*sin(a)-.03*round)
          return [x,y,z]
        }
      })
  }
  const node=skirt.finish()
  return function(time,left,right,hipTurn) {
    front=Math.max(0,sin(left),sin(right))
    back=Math.max(0,-sin(left),-sin(right))
    legDrive=sin(right)-sin(left)
    twist=hipTurn
    node.animate(time)
  }
}

function makeWaist(root,material){
  const belt=part(root,material)
  belt.profile(cloth,[[.016,-.005,.131,.165],[.046,-.006,.123,.149],[.086,-.007,.108,.129]],28)
  for(const sign of [-1,1]){
    belt.stroke(silver,[[-.136,.026,0,.003],[-.132,.015,.083*sign,.003],[-.077,-.01,.168*sign,.003],[.05,.001,.175*sign,.003],[.122,.027,.088*sign,.003],[.129,.034,0,.003]])
    knot(belt,-.077,.042,.151*sign,.041)
    knot(belt,.081,.041,.148*sign,.042)
    gem(belt,-.084,-.012,.174*sign,.014)
    tassel(belt,-.085,-.032,.185*sign,.088)
    gem(belt,.042,-.007,.172*sign,.018)
    tassel(belt,.043,-.032,.183*sign,.119)
  }
  gem(belt,.125,.04,0,.015)
  gem(belt,-.136,.037,0,.016)
  return belt.finish()
}

// Nominal 3.8 m/s, sampled every twentieth of one stride. X is relative to
// the hip. In stance the planted shoe rolls heel to toe without sliding.
const ankleKeys=[
  [.24,.093,0],[.1108,.093,0],[-.0184,.093,0],[-.1476,.093,0],
  [-.255,.123,-.2],[-.331,.168,-.58],[-.403,.195,-.978],
  [-.539,.307,-1.18],[-.617,.447,-1.37],[-.598,.538,-1.53],
  [-.513,.553,-1.62],[-.396,.507,-1.64],[-.259,.461,-1.54],
  [-.146,.424,-1.34],[-.04,.398,-1.05],[.087,.349,-.76],
  [.218,.302,-.46],[.324,.253,-.21],[.377,.202,.015],
  [.334,.14,.097],[.24,.093,0]
]

function poseLeg(leg,p,hip,turn,roll,energy,time) {
  const side=leg.side
  const flight=Math.max(0,sin(PI*(p-.3)/.7))**2
  const heel=Math.max(0,cos(tau*(p-.485)))**2
  // Recovery is looser than stance. Vary the heel kick and when the foot
  // passes underneath the pelvis without shifting the instant of contact.
  const drift=side*.005+.011*sin(1.74*time+side)+.006*sin(4.34*time)
  const [forward,lift,pitch]=curve(ankleKeys,(p+flight*drift)*(ankleKeys.length-1),true)
  const foot=pitch+flight*(.067*sin(2.3*time)+side*.035)
  const h=lift+heel*(.048*energy+.019*side+.023*sin(3.25*time+side))
  leg.thigh.position.x=side*turn
  leg.thigh.position.y=side*roll
  const x=forward-side*turn
  // The heel, forefoot and toe of the sole give the minimum ankle height.
  const y = Math.max(h,.095*cos(foot)+.046*sin(foot),.087*cos(foot)-.172*sin(foot),.073*cos(foot)-.18*sin(foot))
  const track=side*(.046+heel*(.068+.012*sin(3.24*time+side))+.027*flight)
  const lateral=leg.thigh.position.z+leg.thigh.parent.position.z-track
  const vertical=hip+side*roll-y
  const dy=sqrt(vertical*vertical+lateral*lateral), d=sqrt(dy*dy+x*x)
  const angle=atan2(x,dy)+Math.acos(Math.min(1,(d*d+thighLength**2-shinLength**2)/(2*d*thighLength)))
  const calf=atan2(x-thighLength*sin(angle),dy-thighLength*cos(angle))
  // Keep the weight-bearing foot close to centre as the pelvis shifts.
  leg.thigh.rotation.x=atan2(lateral,vertical)
  leg.thigh.rotation.z=angle
  leg.shin.rotation.z=calf-angle
  leg.shoe.rotation.z=foot-calf
  leg.shoe.rotation.y=-side*(.058+.093*heel)
  leg.shoe.rotation.x=side*.102*heel
  return angle
}

// Build each segment's frame from its pointing direction and the leading
// edge of the hand. Both palms can turn independently into the wind.
const xAxis=new THREE.Vector3(), yAxis=new THREE.Vector3(), zAxis=new THREE.Vector3()
const basis=new THREE.Matrix4(), local=new THREE.Quaternion()
function pointArm(bone,side,sweep,lift,roll) {
  yAxis.set(sin(sweep)*cos(lift),-sin(lift),-side*cos(sweep)*cos(lift))
  zAxis.set(0,-yAxis.z,yAxis.y).normalize()
  xAxis.crossVectors(yAxis,zAxis)
  bone.quaternion.setFromRotationMatrix(basis.makeBasis(xAxis,yAxis,zAxis))
  bone.rotateY(side*roll)
}

function poseArm(arm,gait,energy,t) {
  const {upper,lower,hand,side}=arm
  const gust=.177*sin(1.32*t+.84)+.082*cos(2.51*t+.8)
  const drift=side*.11*sin(1.12*t-.48)+.046*sin(t*3.21+side)
  const lift=.081+gust+drift+.032*cos(2*gait-.81)
  const sweep=.319+.081*sin(t*1.8-.34*side)+.037*energy
  const flex=.199+.081*cos(1.91*t+.35*side)
  const lag=.067*sin(2*gait-2.73)+.085*cos(2.63*t+side)
  upper.position.y=.441+.013*gust+.007*side*cos(gait-2.19)
  upper.position.x=.013*side*cos(gait-2.19)
  pointArm(upper,side,sweep,lift-.049,0)
  pointArm(lower,side,sweep-flex,lift+.126+lag,.125)
  pointArm(hand,side,sweep-.072,lift+.064+lag-.104*sin(2.1*t+.48*side),.134+.177*sin(1.63*t-side))
  hand.quaternion.premultiply(local.copy(lower.quaternion).invert())
  lower.quaternion.premultiply(local.copy(upper.quaternion).invert())
}

export function createRunner(dragonRig) {
  const group=new THREE.Group()
  const pelvis=new THREE.Group()
  group.add(pelvis)
  const material=paint()
  const torso=makeBody(pelvis,material)
  const {head,hair:locks}=makeHead(torso,material,part,curve)
  makeWaist(pelvis,material)
  const skirt=makeSkirt(pelvis,material)
  const legs=[makeLeg(pelvis,material,1), makeLeg(pelvis,material,-1)]
  const arms=[makeArm(torso,material,1),makeArm(torso,material,-1)]
  const updateRig=dragonRig?.({head,torso,pelvis,part,material,curve})
  // Supply a fixed nominal speed and vary the simulation clock for slow motion.
  function update(time, speedMps=3.8) {
    const p=(time*speedMps/(3.8*stride))%1
    const q=(p+.5)%1
    const gait=tau*p
    const breath=sin(time*2.41)
    const energy=.55*sin(1.46*time)+.27*cos(3.21*time)+.18*sin(4.38*time)
    const glance=.325*Math.max(0,cos(time*.83-2.61))**4-.26*Math.max(0,cos(time*.73+.91))**5
    const drive=cos(gait-.78)
    // Short compression of the support leg, then a longer float.
    const load=cos(2*gait-1.41+.072*energy)
    const hip=.871-(.042+.004*energy)*load-.008*load*load+.003*drive
    const lean=-.026-.021*energy-.023*sin(2*gait-.82)+.011*breath
    const turn=-.017*cos(gait-2.19)
    const roll=.0085*drive
    pelvis.position.y=hip
    pelvis.position.z=.026*drive+.008*cos(1.73*time)
    torso.rotation.z=lean
    torso.rotation.x=.037*sin(gait-1.64)+.018*breath+.062*glance+.095*sin(1.18*time-.28)
    torso.rotation.y=(.077+.015*energy)*cos(gait-2.15)+.178*glance+.013*breath
    head.rotation.z=-lean+.228+.018*sin(2*gait-1.75)+.052*sin(time*1.51)
    head.rotation.y=-torso.rotation.y*.78+glance+.028*sin(time*2.6)
    head.rotation.x=-.68*torso.rotation.x+.12*glance
    const near=poseLeg(legs[0],p,hip,turn,roll,energy,time)
    const far=poseLeg(legs[1],q,hip,turn,roll,energy,time)
    poseArm(arms[0],gait,energy,time)
    poseArm(arms[1],gait,energy,time)
    arms[0].sleeve.animate(time)
    arms[1].sleeve.animate(time)
    locks.animate(time)
    skirt(time,near,far,turn)
    updateRig?.(time)
  }
  update(0)
  return {group,update}
}



