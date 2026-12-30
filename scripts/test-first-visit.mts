import assert from 'node:assert/strict'
import {chromium, expect} from '@playwright/test'
import {buildFirstPlan,firstThemes,type FirstFocus} from '../lib/onboarding/first-plan.ts'
import {visitSchema,progress} from '../lib/onboarding/first-visit.ts'

for(const key of Object.keys(firstThemes) as FirstFocus['key'][]){
  const plan=buildFirstPlan({key,detail:key==='custom'?'Practice patience':undefined})
  assert.ok(plan.action)
  assert.notEqual(buildFirstPlan(plan.focus,undefined,1).action,plan.action)
  const visit=visitSchema.parse({plan,name:'June',added:true,completed:false,year:2027,date:'2026-12-18',startedAt:new Date().toISOString(),revision:0,sky:{},approximate:false})
  assert.deepEqual(progress.parse({plan:visit.plan,previewLine:'private',completed:true}),{completed:true})
}
const port=Number(process.argv[2]||3721)
const browser=await chromium.launch({channel:'chrome'})
try{
  await Promise.all([375,1280].map(async width=>{
    const page=await browser.newPage({viewport:{width,height:800}})
    const writes:string[]=[]
    page.on('request',req=>{if(req.method()==='POST' || req.method()==='PATCH')writes.push(new URL(req.url()).pathname)})
    await page.goto('http://127.0.0.1:'+port+'/first-visit-demo',{waitUntil:'domcontentloaded',timeout:90000})
    const click=async(name:RegExp)=>{
      await page.getByRole('button',{name}).click({timeout:8000})
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'overflow '+width+' after '+name)
    }
    if(width===375){
      await click(/^I don’t know$/)
      await click(/Show me my chart/)
      await expect(page.getByText(/estimated for noon/)).toBeVisible()
      await click(/See my year ahead/)
      await click(/^Continue$/)
      for(let i=0;i<3;i++) await click(/^Skip for now$/)
      await click(/Just look at Today/)
      await click(/^Add to Today$/)
    }else{
      await click(/Show me my chart/)
      await click(/Moon\s*Gemini/)
      await click(/That feels true/)
      await click(/See my year ahead/)
      await click(/^Continue$/)
      await click(/Creative Projects/)
      await page.getByLabel('A goal for Creative Projects').fill('Finish my short story')
      await click(/^Continue$/)
      await click(/Add a sample forecast/)
      await click(/^Continue$/)
      await click(/Finish my short story/)
      await click(/Follow this question/)
      await page.getByText('Why this step?').click()
      await expect(page.getByText(/You connected with/)).toContainText('Gemini Moon')
      await click(/^Try another$/)
      await click(/^Edit$/)
      await page.getByLabel('Your first step').fill('Write a paragraph about the ocean.')
      await click(/Explore my Blueprint/)
      await click(/Add this to Today/)
      await expect(page.getByText(/Write a paragraph/)).toBeVisible()
    }
    await page.getByRole('checkbox').check()
    await click(/^Energizing$/)
    await page.getByRole('textbox').fill('The first five minutes helped.')
    await click(/Save in preview/)
    await expect(page.getByText('Your first journal memory')).toBeVisible()
    await click(/Revisit my Blueprint/)
    await expect(page.getByText(/First step complete/)).toContainText('Energizing')
    await click(/Return to Today/)
    await expect(page.getByText('The first five minutes helped.')).toBeVisible()
    assert.deepEqual(writes.filter(p=>p.startsWith('/api/')||p==='/first-visit-demo'),[])
    console.log(width+'px journey passed')
  }))
}finally{await browser.close()}
