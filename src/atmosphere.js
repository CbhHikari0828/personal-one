import { createLakeside } from './lakeside.js'
import { createSwifts } from './swifts.js'
import * as THREE from 'three'

function shoreHeight(camera){
  const pitch=Math.asin(camera.matrixWorld.elements[9])
  return THREE.MathUtils.clamp(.305-.66*(pitch-.438),.25,.369)
}

function screenPlane(uniforms, fs) {
  const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,
    vertexShader:`
    varying vec2 v;
    void main() {
      v=uv;
      gl_Position=vec4(position.xy,1.,1.);
    }`,
    fragmentShader:'varying vec2 v;\n'+fs
  }))
  quad.frustumCulled=false
  quad.renderOrder=-100
  return quad
}

// The horizon follows camera pitch. Distant peaks turn more slowly than
// the shoreline. Ease the edges of wide views to fit the panorama and
// sharpen the mountain ridges with neighbours from the original painting.
// Sky alpha stays above .52 to distinguish it from lights in the village.
export async function sky(scene,night) {
  const mountains=await new THREE.TextureLoader().loadAsync('/range.png')
  mountains.colorSpace=THREE.SRGBColorSpace
  mountains.anisotropy=8
  const u={
    rangeMap:{value:mountains},ratio:{value:1},t:{value:0},night,
    heading:{value:0},shore:{value:.29},pan:{value:0}
  }
  scene.add(screenPlane(u,/* glsl */`
    uniform sampler2D rangeMap;
    uniform float ratio,t,heading,night,shore;
    float hash(vec2 p){
      vec3 h=fract(p.xyx*vec3(.1031,.103,.0973));
      h+=dot(h,h.yzx+31.32);
      return fract((h.x+h.y)*h.z);
    }
    float noise(vec2 p){
      vec2 cell=floor(p),f=fract(p);
      f=f*f*(3.-2.*f);
      return mix(mix(hash(cell),hash(cell+vec2(1.,0.)),f.x),
        mix(hash(cell+vec2(0.,1.)),hash(cell+1.),f.x),f.y);
    }
    float valleyMist(vec2 uv){
      float ridge=.319+.018*sin(uv.x*27.)+.033*sin(uv.x*13.+1.);
      vec2 q=vec2(uv.x*22.-t*.033,(uv.y-ridge)*35.);
      float f=.59*noise(q)+.28*noise(q*2.4+vec2(t*.028,1.))+.13*noise(q*5.7);
      return smoothstep(.22,.71,f)*exp(-q.y*q.y*.78);
    }
    float glints(vec2 p, float speed) {
      vec2 i=floor(p);
      float h=hash(i);
      float light=sin(t*speed+h*41.+i.y*.3);
      vec2 f=fract(p)-.5;
      float shape=1.-smoothstep(.08,.48,length(f*vec2(1.,1.53)));
      return shape*smoothstep(.54,.95,light)*smoothstep(.61,.97,h);
    }
    vec3 lake(float u,float depth) {
      float z=depth/(.16+depth);
      vec2 p=vec2(u*1.87,z);
      float chop=sin(z*139.+t*1.94+sin(u*51.))+sin(46.*z+u*26.-t*1.13);
      float y=.136-.132*tanh(2.75*z);
      vec2 uv=vec2(u,clamp(y+.0026*chop,.002,.136));
      vec3 water=texture2D(rangeMap,uv).rgb;
      vec3 bank=texture2D(rangeMap,vec2(u+chop*.0017,.14+z*.38+.008*chop)).rgb;
      water=mix(water,bank*vec3(.52,.78,.89),.32*(1.-smoothstep(.06,.34,z)));
      water=mix(water,vec3(.029,.496,.628),smoothstep(.21,.55,z)*.68);
      vec2 swells=vec2(188.,170.)*p;
      vec2 drift=vec2(.43*t+.08*chop,.093*t);
      float flare=glints(swells+drift,2.35)+.43*glints(swells*vec2(1.84,1.27)-drift,3.13);
      float gleam=.22+.67*exp(-pow(abs(u-.61)*7.8,2.));
      water+=vec3(.89,1.,1.)*gleam*flare;
      float shaft=exp(-pow(abs(u-.706)*22.,2.));
      water+=night*shaft*(.19+.55*flare+.053*chop)*vec3(.88,.96,1.);
      return water;
    }
    void main(){
      vec2 p=vec2((v.x-.5)*ratio,v.y+shore-1.);
      float desktop=smoothstep(.55,1.48,ratio);
      float bearing=mix(.698,.661,desktop)+heading;
      float span=.469*atan(ratio*.5);
      float dx=.469*atan(p.x);
      float x=bearing+dx;
      x-=max(0.,bearing+span-.998)*smoothstep(0.,span,dx);
      x+=max(0.,span-bearing+.002)*smoothstep(0.,span,-dx);
      float above=p.y/.433;
      vec2 uv=vec2(x,.137+above);
      vec3 rgb;
      float sky=0.;
      if(p.y<0.){
        rgb=lake(x,-p.y);
      }else{
        vec2 pixel=1./vec2(textureSize(rangeMap,0));
        vec3 mid=texture2D(rangeMap,uv).rgb;
        vec3 around=.25*(
          texture2D(rangeMap,uv+pixel*vec2(1.7,0.)).rgb+
          texture2D(rangeMap,uv-pixel*vec2(1.7,0.)).rgb+
          texture2D(rangeMap,uv+pixel*vec2(0.,2.)).rgb+
          texture2D(rangeMap,uv-pixel*vec2(0.,2.)).rgb);
        rgb=max(mid*.75,mid+.48*(mid-around));
        float peak=.426+.173*exp(-pow(abs(x-.723)*10.2,2.))+.082*smoothstep(.8,.94,x);
        sky=smoothstep(peak,peak+.035,uv.y);
        float mist=1.-smoothstep(.13,.48,uv.y);
        rgb=mix(rgb,vec3(.43,.712,.932),.087*mist);
        if(uv.y<.51)rgb=mix(rgb,vec3(.852,.926,1.),.21*valleyMist(uv));
        rgb+=vec3(.011,.036,.014)*sky;
        rgb+=vec3(.023,.04,.006)*sky*pow(1.-v.x,2.);
        if(night>.001){
          vec2 coord=(p+vec2(1.74*heading,0.))*51.;
          vec2 cell=floor(coord);
          float value=hash(cell);
          vec2 loc=.15+.7*vec2(hash(cell+2.13),hash(cell-6.7));
          float radius=.06+.076*hash(cell+32.4);
          float star=(1.-smoothstep(.0,radius,length(fract(coord)-loc)))*step(.927,value);
          rgb+=night*star*(.72+.28*sin(t*1.7+value*660.))*sky*5.;
        }
      }
      gl_FragColor=vec4(rgb,1.-.48*sky);
      #include <colorspace_fragment>
    }`))
  createLakeside(scene,u)
  const birds=createSwifts(scene,night)
  return (t,yaw,aspect,cam)=>{
    const turn=Math.sin(yaw)
    u.shore.value=shoreHeight(cam)
    u.heading.value=THREE.MathUtils.lerp(.132,.197,THREE.MathUtils.smoothstep(aspect,.55,1.48))*Math.tanh(1.64*turn)
    u.pan.value=.815*turn+cam.position.z*.0028
    u.t.value=t
    u.ratio.value=aspect
    birds(t,yaw,aspect,cam)
  }
}


export function createPost(renderer, flow, night) {
  const hardware=renderer.getContext().getParameter(renderer.getContext().MAX_SAMPLES)
  const frame=new THREE.WebGLRenderTarget(2,2,{
    samples:Math.min(4,hardware), colorSpace:THREE.SRGBColorSpace, stencilBuffer:false
  })
  const u={
    picture:{value:frame.texture},flow:{value:flow},warm:{value:0},night,
    pixel:{value:new THREE.Vector2()},aspect:{value:1},t:{value:0},shore:{value:.3}
  }
  const quad=screenPlane(u,`
    uniform sampler2D picture,flow;
    uniform float night,warm,aspect,t,shore;
    uniform vec2 pixel;
    vec3 sampleFrame(vec2 uv,float size) {
      vec2 r=pixel*size;
      vec3 c=texture2D(picture,uv).rgb;
      if(size>.01){
        vec2 h=vec2(r.x,0.);
        vec2 k=vec2(0.,r.y);
        c=.28*c+.12*(texture2D(picture,uv-h).rgb+texture2D(picture,uv+h).rgb+
          texture2D(picture,uv+2.*h+k).rgb+texture2D(picture,uv-2.*h-k).rgb+
          texture2D(picture,uv-2.6*h+k).rgb+texture2D(picture,uv+2.6*h-k).rgb);
      }
      return c;
    }
    void main(){
      vec3 f=texture2D(flow,v).rgb;
      vec2 p=v-f.xy*.033;
      float blur=(1.-smoothstep(-.04,.155,v.y))*smoothstep(.07,.48,abs(v.x-.5));
      vec3 c=sampleFrame(p,blur*4.1);
      c+=vec3(.048,.026,.003)*exp(-length((v-vec2(.10,.57))*vec2(aspect,1.))*3.);
      float luma=dot(c,vec3(.30,.56,.14));
      float horizon=1.-smoothstep(.0,.34,abs(v.y-.66));
      float sky=smoothstep(.32,.7,v.y);
      if(warm>.001){
        vec3 dusk=vec3(.92,.47,.61)*c+vec3(.51,.139,.004)*luma;
        dusk+=vec3(.4,.071,.02)*horizon*(.42+luma*.57);
        dusk+=vec3(.086,.007,.03)*sky;
        dusk*=.94-.37*(1.-sky);
        c=mix(c,dusk,warm);
      }
      if(night>.001){
        vec3 blue=vec3(.16,.215,.49)*c+vec3(.037,.054,.139)*luma;
        blue*=.88-.5*sky;
        blue+=vec3(.017,.052,.121)*horizon*.49;
        blue+=vec3(.47,.48,.76)*smoothstep(.89,1.4,luma);
        c=mix(c,blue,night);
      }
      if(warm+night>.002){
        float mask=texture2D(picture,p).a;
        float skyMask=clamp((1.-mask)/.48,0.,1.);
        // Alpha carries the fractional window coverage after MSAA.
        // Only gather a glow near the waterline, well below the sky.
        float altitude=p.y+shore-1.;
        if(altitude>-.012 && altitude<.047){
          vec2 h=vec2(pixel.x,0.);
          vec2 k=vec2(0.,pixel.y);
          float glow=4.-texture2D(picture,p+h).a-texture2D(picture,p-h).a
            -texture2D(picture,p+k).a-texture2D(picture,p-k).a;
          float light=(1.-mask)*1.62+.15*glow;
          c+=vec3(1.,.487,.092)*light*(night+.4*warm);
        }
        float longitude=mix(.264,.684,smoothstep(.6,1.28,aspect));
        vec2 relative=(p-vec2(longitude,.928))*vec2(aspect,1.);
        float d=length(relative);
        float orb=1.-smoothstep(.024,.026,d);
        float halo=.32*exp(-d*18.)+.22*exp(-d*54.);
        vec3 celestial=mix(vec3(1.,.55,.26),vec3(.63,.79,1.),night);
        float limb=1.-.18*night*smoothstep(.0,.026,d);
        c=mix(c,celestial*limb,skyMask*orb*(night+warm));
        c+=skyMask*celestial*halo*(night+warm)*(1.-.64*orb);
      }
      float dye=f.b;
      float edge=clamp(length(vec2(dFdx(dye),dFdy(dye)))*12.,0.,1.);
      float a=smoothstep(.0,.8,dye);
      vec3 tint=mix(vec3(.20,.88,1.),vec3(1.,.51,.76),.5+.5*sin(dye*7.+t*2.));
      c=mix(c,tint,a*.19);
      c+=vec3(.95,.97,1.)*(edge*.25+dye*.17);
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`)
  const camera=new THREE.Camera()
  return {
    resize(w,h) {
      const res=renderer.getDrawingBufferSize(new THREE.Vector2())
      u.aspect.value=w/h
      u.pixel.value.set(1/w,1/h)
      frame.setSize(res.x,res.y)
    },
    render(scene,cam,time,tones){
      u.t.value=time
      u.shore.value=shoreHeight(cam)
      u.warm.value=tones.y
      night.value=tones.z
      renderer.setRenderTarget(frame)
      renderer.render(scene,cam)
      renderer.setRenderTarget(null)
      renderer.render(quad,camera)
    }
  }
}
