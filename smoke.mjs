import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
const browser=await chromium.launch({channel:process.env.BROWSER||'msedge',headless:true})
const server=await preview({preview:{host:'127.0.0.1',port:0}})
const page=await browser.newPage({viewport:{width:1440,height:960}})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
page.on('console',e=>{if(e.type()==='error')console.log(e.text())})
page.setDefaultTimeout(15000)
const b=name=>page.getByRole('button',{name,exact:true}).first()
const click=name=>b(name).click()
const shot=name=>page.screenshot({path:'screens/'+name+'.png'})
const field=async(label,v)=>{let input=page.getByRole('spinbutton',{name:label,exact:true});await input.fill(String(v));await input.press('Enter')}
const solve=async()=>{await click('Optimize');await page.waitForSelector('footer:has-text("Best layout applied")')}
const save=async()=>{await click('File');const [d]=await Promise.all([page.waitForEvent('download'),click('Save project')]);return JSON.parse(await fs.readFile(await d.path(),'utf8'))}
try{
await page.goto(server.resolvedUrls.local[0])
await page.getByText('Saved locally').waitFor()
await shot('start')
assert.equal(await page.locator('[data-frame]').count(),74)
await page.locator('#layer1 button').first().click({modifiers:['Shift']})
await page.locator('#layer2 button').first().click({modifiers:['Shift']})
await field('W',300);await field('H',300)
await solve()
const p=await save()
assert.ok(p.fs.slice(0,3).every(f=>f.w===300&&f.h===300))
await shot('packed')
await click('Search Graph')
await page.locator('#node1').click()
await shot('graph')
await click('Restore')
await click('File');await click('New project')
await field('Frames',3);await click('Create')
const buf=await page.evaluate(()=>{let c=document.createElement('canvas');c.width=50;c.height=30;let ctx=c.getContext('2d');ctx.fillStyle='red';ctx.fillRect(0,0,50,30);return c.toDataURL().split(',')[1]})
await page.locator('input[multiple]').setInputFiles([1,2,3].map(i=>({name:i+'.png',mimeType:'image/png',buffer:Buffer.from(buf,'base64')})))
await page.locator('.film img').first().waitFor()
await shot('photos')
const [d]=await Promise.all([page.waitForEvent('download'),click('Export')])
let png=await fs.readFile(await d.path())
assert.equal(png.readUInt32BE(16),1080);assert.equal(png.readUInt32BE(20),1920)
await page.getByText('Saved locally').waitFor()
await page.reload()
await page.getByText('Recovered local project').waitFor()
assert.equal((await save()).pics.length,3)
assert.deepEqual(errors,[])
console.log('Browser checks passed')
}finally{
console.log(await page.locator('footer').innerText({timeout:1000}).catch(()=>''),errors)
await shot('end');await browser.close();server.httpServer.close()
}
