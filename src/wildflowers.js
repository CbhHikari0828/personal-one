import { Group } from 'three'

const tau = Math.PI * 2
const daisy = 0, buttercup = 1, sage = 2

// The third coordinate tags each vertex for the shared plant shader.
// Stems and leaves use height fractions, petals use a local flower plane.
function flowerGeometry(kind) {
  const vertices = [
    -.066, 0, -1,   .066, 0, -1,   -.038, 1, -1,   .038, 1, -1,
    0, .19, 0,  -1.25, .49, .6,  -.41, .24, .22,
    0, .35, 0,   1.04, .66, .6,   .51, .43, .17
  ]
  const indices = [0, 1, 2, 1, 3, 2, 4, 5, 6, 7, 8, 9]
  if (kind === sage) {
    // The whorls narrow towards a single pale tip.
    for (let i = 0; i < 5; i++) {
      const offset = vertices.length / 3
      const y = .56 + i * .084
      const r = 1 - .145 * i
      const tilt = i % 2 ? 1 : -1
      vertices.push(
        0, y - .024, 1,  -r, y + .067, 1.42,
        -.27 * r, y + .116 + .022 * tilt, 1.82,
        .34 * r, y + .1 - .023 * tilt, 1.6,
        .86 * r, y + .045, 1.24
      )
      indices.push(offset, offset+1, offset+2, offset, offset+2, offset+3, offset, offset+3, offset+4)
    }
  } else {
    const count = kind === daisy ? 8 : 5
    const width = kind === daisy ? .27 : .46
    for (let i = 0; i < count; i++) {
      const a = i * tau / count
      const offset = vertices.length / 3
      const length = .95 + .05 * Math.cos(i * 4)
      for (const [x, y] of [[0, .06], [-width, .66], [-width*.53, length], [width*.56, length], [width, .66]]) {
        vertices.push(x*Math.cos(a) + y*Math.sin(a), y*Math.cos(a) - x*Math.sin(a), 1 + .74*y)
      }
      indices.push(offset, offset+1, offset+4, offset+1, offset+2, offset+4, offset+2, offset+3, offset+4)
    }
    const disk = vertices.length / 3
    vertices.push(0, 0, 2.4)
    for (let i = 0; i < 6; i++) {
      const a = i * tau / 6
      vertices.push(.332*Math.cos(a), .332*Math.sin(a), 2)
      indices.push(disk, disk + 1 + i, disk + 1 + (i+1)%6)
    }
  }
  return { vertices, indices, roots: [], shapes: [] }
}

function flowerShader(kind) {
  const isSpike = kind === sage
  const head = isSpike ? `
    p.z += position.x * radius;
    p.x -= radius * (.43 + position.x * .3);
    vec3 violet = mix(vec3(.31,.32,.68), vec3(.59,.39,.74), shape.y);
    vec3 lilac = mix(vec3(.58,.71,1.), vec3(.84,.73,1.), shape.y);
    c = mix(violet, lilac, smoothstep(1., 1.87, tag) * (.57 + .43*s));
  ` : `
    float angle = shape.z * 6.283185;
    vec2 petal = mat2(cos(angle),sin(angle),-sin(angle),cos(angle)) * position.xy;
    float tilt = .45 + .47*shape.y;
    float cup = tag >= 2. ? .24 + .21*(tag-2.) : .23*dot(petal,petal);
    p += radius*vec3(petal.y*cos(tilt)-cup*sin(tilt), petal.y*sin(tilt)+cup*cos(tilt), petal.x);
    vec3 outer = ${kind === daisy ? 'vec3(1.,.998,.935)' : 'vec3(1.,.89,.265)'};
    vec3 inner = ${kind === daisy ? 'vec3(.84,.755,.64)' : 'vec3(.96,.51,.046)'};
    c = mix(inner, outer, smoothstep(1.,1.63,tag));
    c *= .96 + .065*petal.y;
    if(tag>=2.) c = mix(vec3(.96,.534,.036), vec3(1.,.787,.105), (tag-2.)*2.5);
  `
  return `
    float tag = position.z;
    float s = ${isSpike ? 'position.y' : 'tag < .9 ? position.y : 1.'};
    float radius = root.w * fade;
    float bend = (shape.x-.5)*.56 + .143*gust + 1.85*wind.x;
    p.y += h*s*(1.+s*(.33*wind.y-.029*abs(gust)));
    p.z += h*s*s*bend;
    p.x += h*s*(.32*shape.z-.18);
    if(tag < .9) {
      p.z += position.x*radius*1.58;
      p.x += position.x*radius*(shape.x-.5);
      c = mix(vec3(.08,.345,.22), vec3(.51,.73,.218), .26*light + .34*s + .66*max(tag,0.));
    } else {
      ${head}
      c *= .89 + .085*light + .108*shape.w;
      c = mix(c,vec3(.71,.85,.48),.38*smoothstep(7.,27.,x));
    }
  `
}

export function wildflowers(u, plants, land) {
  const {path, plantingLength, random, bank, patch} = land
  const rand = random(35721^land.seed)
  const data = [daisy, buttercup, sage].map(flowerGeometry)
  const wrap = s => s - Math.floor(s / plantingLength) * plantingLength
  const jitter = () => rand() + rand() - 1

  // A clump shares a hue and a growth habit. Its tallest blooms form a
  // loose centre, with shorter stems fading into the grass around it.
  function clump(side, s, gap, type, spread, count, scale) {
    const tuft = data[type]
    const colour = rand()
    const tilt = jitter() * .6
    const size = scale * (.8 + .39 * rand())
    const z = path(s) + side * (bank(s, side) + gap)
    const fertile = .55 + .79 * patch(s, z)
    const n = Math.round(count * fertile)
    for (let i = 0; i < n; i++) {
      const angle = rand() * tau
      const distance = Math.sqrt(rand())
      const ds = distance * Math.cos(angle) * spread
      const dz = distance * Math.sin(angle) * spread * .66 + tilt * ds
      const px = wrap(s + ds)
      const bankDistance = gap + dz
      if (bankDistance < .095) continue
      const vigour = size * (1.14 - .31*distance + .17*jitter())
      const height = (type === sage ? .61 : type === daisy ? .414 : .366) * vigour
      const radius = (type === sage ? .065 : type === daisy ? .077 : .063) * vigour * (.81 + rand()*.38)
      tuft.roots.push(px, side*(1+bankDistance), height, radius)
      tuft.shapes.push(rand(), .71*colour + .29*rand(), rand(), rand())
    }
  }

  // Follow the arc of the bank and let a few pockets drift across it.
  // Changing the secondary species by pocket keeps the colours grouped.
  function drift(side, start, length, near, far, bow, width, count, main, accent) {
    const sway = rand() * tau
    for (let j = 0; j < count; j++) {
      const q = (j + rand()) / count
      const envelope = Math.sin(q*Math.PI)
      const gap = near + (far-near)*q + bow*envelope
        + width*(.32*Math.sin(11*q+sway)+jitter()*(.26+.65*envelope))
      const s = wrap(start + length*q + jitter()*.75)
      const spread = (.31 + .52*rand()) * (.69 + .45*envelope)
      const secondary = Math.sin(q*14+sway) + .69*jitter() > .67
      const kind = secondary ? accent : main
      const blooms = (7 + 13*rand()) * (.48 + .63*envelope)
      clump(side,s,gap,kind,spread,blooms, .95 + .094*envelope)
      if (rand() < .26) {
        clump(side,wrap(s+jitter()*1.43),gap+.82+jitter(),accent,.32,5,.82)
      }
    }
  }

  // The first bend opens between a cream bank and a looser golden drift.
  drift(-1,-5.2,7.7,.94,4.62,-.55,1.13,32,daisy,buttercup)
  drift(-1,-3.7,4.4,2.87,5.35,-.32,.63,10,sage,daisy)
  drift(1,-4.4,8.1,4.38,.89,-.92,.76,25,buttercup,sage)
  drift(1,-1.9,5.6,5.78,3.48,-.24,.88,12,daisy,buttercup)
  drift(-1,5.6,8.8,2.15,.48,1.01,1.12,20,buttercup,daisy)
  drift(1,8.3,9.3,1.58,6.15,-.58,1.43,19,daisy,sage)

  for (const side of [-1,1]) {
    // Meadows separated by several metres of uninterrupted green.
    let s = side < 0 ? 17.9 : 22.3
    while (s < plantingLength-11) {
      const length = 5 + rand()*5.9
      const main = rand()<.44 ? buttercup : daisy
      const accent = rand()<.55 ? sage : 1-main
      const a = .59 + rand()*1.9, b = 3.3 + rand()*3.2
      const reverse = rand()<.5
      drift(side,s,length,reverse?b:a,reverse?a:b,jitter()*1.72,1.23,17+Math.floor(rand()*11),main,accent)
      s += length + 3.6 + rand()*4.9
    }
    // Smaller groups at the verge and broader ribbons high on the slopes.
    for (let j = 0; j < 20; j++) {
      const px = rand()*plantingLength
      const kind = rand()<.28 ? sage : rand()<.47 ? daisy : buttercup
      for (let k=0; k<3; k++) {
        clump(side,wrap(px+k*.39),.27+rand()*.63,kind,.25+.17*rand(),3+rand()*5,.86)
      }
    }
    for (let j=0; j<4; j++) {
      drift(side,plantingLength*j/4+rand()*9-5,11+rand()*6,7.5,11.2,jitter()*2.3,1.8,14,
        j%2===0 ? buttercup : daisy, sage)
    }
  }

  const group = new Group()
  group.name = 'Wildflowers'
  data.forEach(({vertices,indices,roots,shapes},type)=>{
    const mesh = plants(u,vertices,indices,roots,shapes,flowerShader(type))
    mesh.name = ['Daisies','Buttercups','Meadow sage'][type]
    group.add(mesh)
  })
  return group
}
