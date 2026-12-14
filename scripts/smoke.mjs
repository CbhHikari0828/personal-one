import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Group, PerspectiveCamera } from 'three'
import { routeLength, path, bank, height, follow } from '../src/meadow.js'

for(let x=-20; x<70; x+=.13){
  assert.ok(Math.abs(path(x)-path(x+routeLength))<1e-10)
  for(const side of [-1,1]){
    const width=bank(x,side)
    assert.ok(width>.6 && width<1.65)
    assert.ok(Math.abs(width-bank(x+routeLength,side))<1e-10)
    const z=path(x)+side*(width+2)
    assert.ok(Math.abs(height(x,z)-height(x+routeLength,z))<1e-10)
  }
}
// Check both ends of the circuit without relying on a timeline control.
for(const aspect of [1366/768,390/844])for(const zoom of [0,4.35]){
  const pose=s=>{
    const camera=new PerspectiveCamera(),runner=new Group()
    follow(camera,runner,24.48,s,aspect,0,zoom)
    return {camera,runner}
  }
  const a=pose(0),b=pose(routeLength)
  assert.ok(a.camera.position.distanceTo(b.camera.position)<1e-9)
  assert.ok(a.camera.quaternion.angleTo(b.camera.quaternion)<1e-6)
  assert.ok(a.runner.quaternion.angleTo(b.runner.quaternion)<1e-6)
}
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try {
  const p=await browser.newPage({viewport:{width:1366,height:768},hasTouch:true})
  const errors=[]
  p.on('pageerror',error=>errors.push(error.message))
  p.on('console',e=>{if(['error','warning'].includes(e.type()))errors.push(e.text())})
  p.on('request',r=>{if(r.url().startsWith('http'))errors.push('Unexpected network request '+r.url())})
  const demo=pathToFileURL(resolve('demo/Haru.html')).href
  const frame=()=>p.screenshot({type:'jpeg',quality:72,clip:{x:80,y:140,width:230,height:290}})
  async function open(query){
    await p.goto(demo+query)
    await p.waitForSelector('canvas#scene')
    await p.waitForSelector('#weather')
    await p.waitForFunction(()=>document.querySelector('#scene').width>300)
    assert.equal(await p.locator('h1,h2,h3,h4,h5,h6,[role="heading"],.title,.subtitle,.hint,.brand,.transport').count(),0)
    assert.deepEqual(await p.locator('button,input,select,textarea,a[href],[role="button"],[role="slider"]')
      .evaluateAll(els=>els.map(el=>el.id).sort()),['next','prev'])
    assert.equal((await p.locator('body').innerText()).trim(),'晴昼')
    assert.equal(await p.textContent('.preset span'),'晴昼')
    await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
  }
  const checkGL=async()=>assert.equal(await p.evaluate(()=>document.querySelector('#scene').getContext('webgl2').getError()),0)
  await open('?still=24.40')
  const initial=await frame()
  await p.mouse.move(400,500)
  await p.mouse.down()
  await p.mouse.move(850,340,{steps:20})
  await p.mouse.up()
  await p.mouse.wheel(0,-320)
  await p.dblclick('#scene',{position:{x:670,y:325}})
  await p.waitForTimeout(680)
  assert.ok(!initial.equals(await frame()),'Camera should move when dragging or zooming')
  await p.dblclick('#scene',{position:{x:670,y:325}})
  await p.waitForTimeout(280)
  const icons=new Set()
  for (const name of ['暮色','月夜','晴昼']){
    await p.click('#next')
    assert.equal(await p.textContent('.preset span'),name)
    icons.add(await p.innerHTML('#weather'))
    await p.waitForTimeout(460)
  }
  assert.equal(icons.size,3)
  await p.click('#prev')
  assert.equal(await p.textContent('.preset span'),'月夜')
  await p.keyboard.press('ArrowLeft')
  assert.equal(await p.textContent('.preset span'),'暮色')
  await p.keyboard.press('ArrowRight')
  assert.equal(await p.textContent('.preset span'),'月夜')
  await checkGL()
  // Compare the lower meadow with the same seed. A block or lap boundary
  // should be invisible, while a whole lap should change the ground cover.
  await p.setViewportSize({width:800,height:450})
  async function groundAt(time){
    await open('?seed=711&still='+time)
    return (await p.screenshot({clip:{x:140,y:346,width:452,height:102}})).toString('base64')
  }
  async function difference(a,b){
    return p.evaluate(async frames=>{
      const read=async frame=>{
        const img=new Image()
        img.src='data:image/png;base64,'+frame
        await img.decode()
        const ctx=new OffscreenCanvas(img.width,img.height).getContext('2d')
        ctx.drawImage(img,0,0)
        return ctx.getImageData(0,0,img.width,img.height).data
      }
      const [first,second]=await Promise.all(frames.map(read))
      return first.reduce((sum,c,i)=>sum+Math.abs(c-second[i]),0)/first.length
    },[a,b])
  }
  const eps=.00001, lap=routeLength/3.8
  const before=await groundAt(lap-eps), after=await groundAt(lap+eps)
  assert.ok(await difference(before,after)<1,'Ground jumped on the new lap')
  assert.ok(await difference(after,await groundAt(eps))>5,'Ground repeated on the new lap')
  assert.ok(await difference(await groundAt(32/3.8-eps),await groundAt(32/3.8+eps))<1,'Ground jumped at a texture boundary')
  await p.setViewportSize({width:390,height:844})
  await open('?close')
  const moving=await frame()
  await p.waitForTimeout(620)
  assert.ok(!moving.equals(await frame()),'The close view should animate automatically')
  await p.touchscreen.tap(150,490)
  await p.tap('#next')
  assert.equal(await p.textContent('.preset span'),'暮色')
  await p.tap('#prev')
  assert.equal(await p.textContent('.preset span'),'晴昼')
  await p.waitForTimeout(620)
  await checkGL()
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),390)
  assert.deepEqual(errors,[])
  console.log('Offline WebGL, loop boundary, terrain continuity and variation, camera, minimal UI, lighting, keyboard and mobile checks passed.')
} finally {
  await browser.close()
}
