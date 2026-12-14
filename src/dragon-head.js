import { Vector3 } from 'three'

const { sin, cos, PI, sqrt, exp } = Math
const tau = PI * 2
const pearl = ['#fffaff','#b8a1df']
const silver = ['#e9dfff','#8f77b9']
const lilac = ['#d2c3f3','#735c9b']
const white = ['#ffffff','#d3c6f6']
const ink = ['#473355','#2e1b42']
const skin = ['#ffefe7','#eebec0']
const blush = ['#ffcccb','#db93a3']

// The face is a set of elliptical sections, with a tiny raised nose. Place
// the eye and lip contours on this same surface, including in profile.
function face(surface, curve) {
  const rows = [
    [-.113,.065,.003,.003],[-.106,.054,.025,.023],[-.089,.031,.056,.055],
    [-.07,.016,.075,.074],[-.053,.009,.085,.083],[-.033,.004,.092,.089],
    [-.01,.001,.097,.092],[.023,-.002,.099,.094],[.065,-.008,.084,.081],
    [.101,-.014,.047,.043],[.112,-.014,0,0]
  ]
  const nose = (y,z) => .009*exp(-((y+.048)**2/.000046 + z*z/.000074))
  surface(45,48,skin,t=>{
    const [y,c,w,d] = curve(rows,t*10)
    return a=>{
      const z = d*sin(a)
      return [c+w*cos(a)+(cos(a)>0 ? nose(y,z) : 0),y,z]
    }
  },false,null,.0019)

  function front(y,z) {
    let a = 0, b = 10
    for (let i=0;i<13;i++) {
      const u = (a+b)*.5
      if(curve(rows,u)[0]<y) a=u
      else b=u
    }
    const [,c,w,d] = curve(rows,(a+b)*.5)
    return c+w*sqrt(Math.max(0,1-(z/d)**2))+nose(y,z)
  }
  function spot(palette,z,y,w,h,bias,tilt=0) {
    surface(10,12,palette,t=>{
      const angle = PI*(t-.5), v = h*sin(angle)
      return a=>{
        const zz = z+w*cos(angle)*sin(a)
        const yy = y+v+(zz-z)*tilt
        return [front(yy,zz)+bias+.00018*cos(a),yy,zz]
      }
    },false,null,0)
  }
  function pen(palette,points,bias) {
    surface((points.length-1)*4,6,palette,t=>{
      const [z,y,w] = curve(points,t*(points.length-1))
      return a=>[front(y-w*sin(a),z)+bias+.00017*cos(a),y-w*sin(a),z]
    },false,null,0)
  }
  for (const s of [-1,1]) {
    const draw = (p,rows,h)=>pen(p,rows.map(([z,y,w])=>[z*s,y,w]),h)
    spot(blush,.054*s,-.047,.014,.0037,.0004,.05*s)
    spot(white,.039*s,-.031,.022,.011,.0009,.18*s)
    spot(ink,.038*s,-.03,.012,.0125,.0014)
    spot(['#9d83d2','#7b63b0'],.038*s,-.031,.011,.0115,.002)
    spot(['#e6caff','#c2ade9'],.038*s,-.035,.0094,.0073,.0026)
    spot(['#604581','#432b65'],.038*s,-.029,.0034,.0073,.0032)
    spot(white,.044*s,-.028,.0028,.0028,.0039)
    spot(white,.033*s,-.036,.0015,.0015,.0039)
    draw(ink,[[.014,-.032,0],[.023,-.024,.0016],[.037,-.019,.0029],[.052,-.018,.0034],
      [.061,-.021,.0025],[.07,-.017,0]],.0045)
    draw(ink,[[.052,-.018,.002],[.059,-.023,.0025],[.061,-.03,.001],[.058,-.035,0]],.0045)
    draw(ink,[[.048,-.018,.0007],[.055,-.017,.0013],[.061,-.013,0]],.0045)
    draw(['#a57c9c','#886084'],[[.055,-.035,0],[.051,-.038,.00075],[.044,-.041,0]],.003)
    draw(['#a97b91','#966f87'],[[.014,-.006,0],[.035,.001,.0018],[.054,.002,.0011],[.064,0,0]],.0011)
    for(let i=0;i<3;i++) draw(white,[[.046+i*.006,-.047,.00055],[.048+i*.006,-.045,0]],.0012)
  }
  pen(['#9e6073','#845366'],[[-.009,-.08,0],[-.003,-.078,.001],[.004,-.078,.001],[.009,-.079,0]],.0015)
  spot(white,-.001,-.047,.0016,.0016,.0015)
}

function ornaments(surface,stroke) {
  for(const s of [-1,1]) {
    // The rim of the ear rises into a long point behind the side locks.
    surface(16,14,skin,u=>{
      const h = .027*(1-u)**1.29
      return a=>[-.005-.037*u+.52*h*cos(a),-.041+.028*u-s*h*sin(a),s*(.077+.088*u)]
    },false,null,u=>.0018*(1-u*u))
    surface(12,10,blush,u=>a=>[
      .006-.046*u+.005*(1-u)*cos(a),-.037+.022*u-.013*s*(1-u)*sin(a),s*(.089+.069*u)
    ],false,null,.0006)
  }
  // Six interlaced loops on a silver setting at the left temple.
  for(let i=0;i<6;i++){
    const a=i*tau/6+.1
    const cord=[]
    for(let k=0;k<=16;k++){
      const t=k*tau/16
      const u=.016+.013*cos(t),v=.009*sin(t)+.006*cos(t)
      const dx=u*cos(a)-v*sin(a),dy=u*sin(a)+v*cos(a)
      cord.push([.018+.92*dx,.005+dy,-.13+.39*dx+.003*sin(t),.0037])
    }
    stroke(ink,cord.map(([x,y,z])=>[x-.001,y,z+.002,.0053]),6,1)
    stroke(white,cord,7,1)
  }
  stroke(ink,[[.011,-.015,-.118,.0025],[.003,-.048,-.121,.0018],[-.004,-.07,-.122,.002]])
  for (let i=0;i<3;i++) {
    const y = -.039-i*.013
    stroke(i===1 ? white : lilac,[[.01,y+.006,-.122,0],[.005-i*.003,y,-.123,.0048],[0,y-.006,-.122,0]],8,3)
  }
  stroke(pearl,[[-.004,-.068,-.122,.002],[-.011,-.082,-.123,.006],[-.027,-.117,-.128,.009],[-.028,-.118,-.128,0]],9,3)
  stroke(lilac,[[-.006,-.071,-.126,.001],[-.013,-.085,-.13,.001],[-.028,-.116,-.138,.0014]])
}

function crown(surface,stroke) {
  surface(20,44,pearl,t=>a=>{
    const lift = .69*cos(a)-.31
    const el = lift + (PI/2-lift)*t
    return [-.015+.127*cos(el)*cos(a),.009+.130*sin(el),.111*cos(el)*sin(a)]
  },false,null,.0019)
  for (const s of [-1,1]) {
    const lock = (p,rows)=>stroke(p,rows.map(([x,y,z,w,d])=>[x,y,z*s,w,d]),10,4)
    lock(silver,[[.026,.119,.035,.014,.022],[.074,.085,.058,.024,.029],[.09,.036,.056,.018,.025],
      [.09,.001,.05,.011,.018],[.098,-.016,.055,0,0]])
    lock(pearl,[[.018,.118,.04,.018,.016],[.058,.081,.071,.025,.021],[.072,.017,.083,.022,.016],
      [.069,-.025,.08,.014,.011],[.076,-.052,.063,.007,.007],[.087,-.056,.05,0,0]])
    lock(white,[[.021,.124,.029,.005,.006],[.071,.081,.061,.015,.016],[.09,.034,.065,.011,.011],
      [.095,-.005,.068,0,0]])
    lock(pearl,[[.031,.098,.059,.02,.026],[.03,.027,.094,.029,.018],[.037,-.053,.098,.017,.012],
      [.055,-.103,.084,.013,.011],[.09,-.148,.072,.01,.008],[.087,-.207,.082,.004,.004],[.074,-.218,.091,0,0]])
    lock(white,[[.06,.039,.087,0,0],[.053,-.025,.097,.006,.006],[.061,-.093,.089,.006,.005],
      [.083,-.142,.073,.003,.004],[.091,-.173,.075,0,0]])
    lock(pearl,[[.009,.08,.079,.011,.01],[-.021,.048,.102,.012,.009],[-.066,-.009,.111,.009,.008],
      [-.115,-.049,.143,.005,.005],[-.158,-.048,.166,0,0]])
  }
  // Staggered fringe with one longer lock falling between the eyes.
  stroke(pearl,[[.014,.128,.005,.011,.019],[.073,.103,-.012,.018,.029],[.105,.055,-.021,.015,.031],
    [.107,.008,-.022,.011,.018],[.109,-.015,-.027,0,0]],12,5)
  stroke(white,[[.014,.128,.014,.008,.012],[.088,.089,.022,.019,.025],[.111,.043,.021,.014,.027],
    [.112,.001,.009,.011,.019],[.116,-.022,-.019,0,0]],12,5)
  stroke(silver,[[.062,.112,.008,0],[.1,.087,.002,.0018],[.119,.037,-.005,.001],[.116,.007,-.015,0]],6,4)
  stroke(pearl,[[.048,.119,0,.002,.004],[.037,.151,.009,.006,.007],[.018,.173,.006,.005,.007],
    [-.008,.183,-.014,.004,.004],[-.021,.178,-.029,.003,.003],[-.021,.17,-.037,0,0]],9,4)
}

export function makeHead(torso,material,part,curve) {
  const { node, stroke, surface, finish } = part(torso,material,.016,.631,0)
  face(surface,curve)
  ornaments(surface,stroke)
  crown(surface,stroke)
  finish()
  const locks = part(node,material)

  // Each lock has a curved spine with a flattened cross-section. Cache the
  // section frames, then propagate waves from the scalp towards the ends.
  function lock(palette,keys,phase,fine=false) {
    const rows = (keys.length-1)*4
    const sections = []
    const end = keys[keys.length-1]
    const weight = Math.min(1,.1+Math.hypot(keys[0][0]-end[0],keys[0][1]-end[1])*1.75)
    // Parallel transport keeps the ribbon from flipping over at a tight curl.
    const width = new Vector3(0,0,1)
    let previous
    for(let i=0;i<=rows;i++) {
      const v = i/4
      const [x,y,z,w,d] = curve(keys,v)
      const hi = new Vector3().fromArray(curve(keys,Math.min(keys.length-1,v+.01)))
      const lo = new Vector3().fromArray(curve(keys,Math.max(0,v-.01)))
      const axis = hi.sub(lo).normalize()
      if (previous) width.addScaledVector(previous.clone().add(axis),-width.dot(axis)/(1+previous.dot(axis)))
      else width.addScaledVector(axis,-width.dot(axis)).normalize()
      previous=axis
      sections.push([x,y,z,w,d,width.clone(),new Vector3().crossVectors(axis,width)])
    }
    locks.surface(rows,fine?5:9,palette,(u,t)=>{
      const [x,y,z,w,d,axis,normal] = sections[Math.round(u*rows)]
      const drift = weight*u*u*(2-u)
      const a = 5.1*t-5.6*u+phase
      const b = 9.24*t-7*u+.6*phase
      const px = x+drift*(.018*cos(a)+.009*sin(b))
      const py = y+drift*(.031*sin(a)+.015*cos(b))
      const pz = z+drift*(.083*sin(3.4*t-3.3*u)+.035*cos(a)+.014*sin(b))
      const twist = .48*sin(8*u+phase)+drift*.29*cos(a)
      const c = cos(twist), s = sin(twist)
      return angle=>{
        const wa = w*cos(angle), da = d*sin(angle)
        const bulge = wa*s+da*c, across = wa*c-da*s
        return [px+normal.x*bulge+axis.x*across,
                py+normal.y*bulge+axis.y*across,
                pz+normal.z*bulge+axis.z*across]
      }
    },true,(u,a)=>.81+.17*sin(a)+.14*exp(-160*(u-.45)**2),
    u=>(fine?.00125:.00315)*(1-u**6))
  }
  for(const s of [-1,1]) {
    const side = (p,keys,a,fine)=>lock(p,keys.map(([x,y,z,w,d])=>[x,y,z*s,w,d]),a+s*.31,fine)
    side(lilac,[[-.041,.042,.049,.039,.042],[-.093,-.046,.059,.06,.05],
      [-.124,-.141,.059,.066,.047],[-.2,-.232,.09,.069,.035],
      [-.333,-.295,.074,.064,.028],[-.406,-.334,.019,.039,.021],[-.449,-.32,.012,0,0]],2)
    side(silver,[[-.032,.09,.045,.022,.032],[-.066,.014,.091,.029,.034],
      [-.093,-.085,.102,.036,.029],[-.179,-.158,.139,.038,.023],[-.309,-.187,.15,.032,.017],
      [-.402,-.22,.118,.025,.013],[-.446,-.28,.127,.014,.01],[-.411,-.296,.159,0,0]],1.26)
    side(pearl,[[-.042,.084,.055,.02,.024],[-.092,.008,.089,.032,.024],
      [-.135,-.078,.099,.038,.028],[-.24,-.146,.076,.042,.026],[-.326,-.213,.103,.034,.017],
      [-.386,-.228,.144,.022,.012],[-.441,-.203,.166,0,0]],.5)
    side(white,[[-.027,.074,.074,.007,.009],[-.061,-.012,.105,.012,.01],
      [-.138,-.077,.134,.011,.009],[-.179,-.056,.164,.005,.006],[-.188,-.031,.176,0,0]],1.8,true)
    side(pearl,[[-.072,.03,.079,.013,.01],[-.111,-.065,.102,.014,.011],
      [-.207,-.119,.145,.011,.008],[-.282,-.145,.19,.008,.005],[-.333,-.188,.191,.005,.004],
      [-.337,-.222,.154,0,0]],.64,true)
    side(silver,[[-.106,-.006,.046,.006,.006],[-.164,-.095,.103,.008,.005],
      [-.275,-.184,.112,.007,.006],[-.35,-.232,.158,.004,.004],[-.442,-.256,.163,.003,.003],
      [-.47,-.234,.119,0,0]],2.7,true)
  }
  lock(silver,[[-.076,.089,.007,.054,.034],[-.115,.014,.006,.078,.06],
    [-.126,-.098,.009,.085,.052],[-.222,-.191,.019,.089,.046],[-.329,-.239,-.048,.081,.04],
    [-.43,-.243,-.037,.057,.032],[-.505,-.263,.032,.044,.028],[-.535,-.28,.072,.026,.016],
    [-.582,-.304,.048,.016,.012],[-.566,-.321,-.017,0,0]],.78)
  lock(pearl,[[-.057,.11,-.006,.044,.025],[-.12,.051,-.037,.049,.028],
    [-.151,-.04,-.034,.056,.033],[-.194,-.119,-.004,.057,.034],[-.293,-.197,.043,.045,.03],
    [-.373,-.207,.04,.037,.022],[-.443,-.207,-.025,.034,.018],[-.52,-.225,-.07,.031,.017],
    [-.564,-.243,-.051,.023,.012],[-.581,-.26,.012,.012,.007],[-.54,-.26,.037,0,0]],.31)
  lock(white,[[-.059,.111,.017,.024,.019],[-.119,.056,.044,.036,.024],
    [-.148,-.007,.049,.043,.021],[-.181,-.088,.024,.033,.02],[-.259,-.156,-.043,.027,.017],
    [-.348,-.185,-.06,.024,.011],[-.417,-.219,-.025,0,0]],.65)
  lock(white,[[-.145,-.018,-.017,.013,.009],[-.195,-.085,-.003,.024,.014],
    [-.28,-.16,.048,.021,.012],[-.375,-.175,.031,.017,.01],[-.425,-.18,-.024,.012,.009],
    [-.477,-.19,-.036,0,0]],.1,true)
  lock(pearl,[[-.075,.094,-.008,.025,.013],[-.135,.041,-.019,.041,.016],
    [-.168,-.037,-.039,.036,.02],[-.232,-.104,-.061,.03,.014],
    [-.31,-.138,-.002,.027,.015],[-.415,-.169,.067,.026,.013],[-.476,-.167,.05,.021,.012],
    [-.497,-.177,.002,.015,.009],[-.474,-.192,-.037,0,0]],.92)
  lock(white,[[-.228,-.109,-.068,.008,.006],[-.335,-.138,.022,.011,.007],
    [-.45,-.149,.073,.009,.006],[-.534,-.18,.028,.006,.005],[-.54,-.2,-.022,0,0]],1.08,true)
  lock(pearl,[[-.036,.129,0,.012,.005],[-.103,.105,.009,.036,.012],
    [-.153,.062,.029,.039,.022],[-.186,-.006,.029,.035,.021],[-.222,-.052,.007,.024,.015],
    [-.279,-.099,-.034,0,0]],.54)
  return {head:node,hair:locks.finish()}
}
