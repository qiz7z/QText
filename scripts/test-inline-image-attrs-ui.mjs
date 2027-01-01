import assert from 'node:assert/strict'
import {mkdtemp,writeFile,readFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {launchBuiltElectron,stopBuiltElectron,enableHiddenFrames} from './lib/electron-test-app.mjs'
import {sleep} from './lib/cdp.mjs'
import {waitFor,pm} from './lib/multi-window.mjs'
import {typeTextLikeUser} from './lib/human-input.mjs'
const root=await mkdtemp(join(tmpdir(),'qtext-inline-image-attrs-'))
const file=join(root,'images.md')
const source='before\n\nab ![i](image.svg) cd 中文 ef\n\n- lead ![](image.svg) list\n\n| A | B |\n| --- | --- |\n| with ![alt](image.svg "title") | keep |\n\nafter\n'
await writeFile(join(root,'image.svg'),'<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="blue"/></svg>')
await writeFile(file,source)
const port=28700+process.pid%80
let app
const launch=async name=>{
  const a=await launchBuiltElectron({profileDir:join(root,name),port,appArgs:[file]})
  await enableHiddenFrames(a)
  await waitFor(()=>a.evaluate(`(${pm})?.querySelectorAll('img').length >= 3`),'three inline images mounted')
  await waitFor(()=>a.evaluate(`globalThis.__hmSourceReprintHarness?.view()?.dom === (${pm})`),'active image editor harness')
  return a
}
try{
  app=await launch('edit')
  const check=async()=>{
    const data=await app.evaluate(`(() => {
      const h=globalThis.__hmSourceReprintHarness,doc=h.liveDoc(),images=[]
      doc.descendants(n=>{if(n.type.name==='image') images.push(n.attrs)})
      const markdown=h.serialize(doc)
      return {images,valid:h.equivalentForReprint(markdown,doc)}
    })()`)
    assert.equal(data.images.length,3,'the real parser must not drop missing-title images')
    assert.deepEqual(data.images.map(n=>n.title),['','','title'])
    assert.deepEqual(data.images.map(n=>n.alt),['i','','alt'])
    assert.equal(data.valid,true)
  }
  await check()
  const point=await app.evaluate(`(() => {
    const walk=document.createTreeWalker(${pm},NodeFilter.SHOW_TEXT)
    while(walk.nextNode()){
      const n=walk.currentNode,at=n.data.indexOf(' cd 中文')
      if(at<0)continue
      const r=document.createRange();r.setStart(n,at+1);r.collapse(true)
      const b=r.getClientRects()[0];return {x:b.left,y:b.top+b.height/2}
    }
  })()`)
  assert.ok(point)
  for(const type of ['mouseMoved','mousePressed','mouseReleased'])await app.send('Input.dispatchMouseEvent',{type,...point,button:'left',clickCount:1})
  await typeTextLikeUser(app.send,'XYZ',{delayMs:70})
  await sleep(800)
  await app.evaluate("document.querySelector('.hm-save-fab')?.click()")
  const expected=source.replace(' cd 中文',' XYZcd 中文')
  await waitFor(async()=>await readFile(file,'utf8')===expected,'byte-exact save retains all image syntax')
  await check()
  assert.deepEqual(await app.evaluate('(globalThis.__hmSourceReprintTrace || []).filter(e=>e.phase === "declined")'),[])
  await stopBuiltElectron(app,{removeProfile:true});app=null
  app=await launch('reopen');await check()
  assert.equal(await readFile(file,'utf8'),expected)
  console.log('PASS inline image attrs: absent/empty/explicit title, alt, paragraph/list/table, per-character edit, exact save and cold reopen')
}finally{if(app)await stopBuiltElectron(app,{removeProfile:true})}
