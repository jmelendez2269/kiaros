import {test} from 'node:test'
import assert from 'node:assert/strict'
import {chartFor,type Capture} from '../map-history'
import {around,bridgesFor,findStars,route,shared,matchesFor,contextFor,nameOf} from '../map-explorer'
const period={start:'2026-12-01',end:'2026-12-16'}
const rows:Capture[]=[['work','boundaries','rest','art'],['boundaries','relationships'],['work','work']].map((topics,i)=>({id:String(i),day:'2026-12-1'+i,topics:topics.map(label=>({kind:'theme',label}))}))
const data=chartFor(rows,period)
const w='theme:work',b='theme:boundaries',r='theme:relationships'
test('intersection requires a single save with every tag',()=>{
assert.deepEqual(shared(data,[w,b,'theme:rest','theme:art']),['0'])
assert.deepEqual(shared(data,[w,b,r]),[])
assert.deepEqual(shared(data,[w]),['0','2'])
assert.deepEqual(shared(data,[w,'missing']),[])
})
test('bridges retain evidence on each leg and never imply direct overlap',()=>{
assert.deepEqual(route(data.edges,w,r),[w,b,r])
assert.deepEqual(route(data.edges,w,'absent'),[])
assert.ok(bridgesFor(data).some(t=>t.ids.includes(w)&&t.ids.includes(r)))
assert.ok(bridgesFor(data).every(t=>!shared(data,[t.ids[0],t.ids[2]]).length))
})
test('equal periods exclude event and future',()=>{
assert.deepEqual(around('2026-12-14',period.end),{previous:{start:'2026-12-12',end:'2026-12-13'},current:{start:'2026-12-15',end:'2026-12-16'}})
assert.equal(around(period.end,period.end),null)
})
test('search accepts theme questions and readable transits',()=>{
assert.deepEqual(findStars(data.nodes,'What about work and boundaries?').map(n=>n.id).sort(),[b,w])
assert.equal(nameOf({kind:'transit_aspect',label:'Sun:square:Jupiter'}),'Sun square your Jupiter')
})
test('forecast title and same day alone cannot create a link',()=>{
const items=['forecast:f','entry:e','topic:'+w].map(key=>({key,label:'Work',day:'2026-12-10',detail:null}))
const matches=(link:boolean)=>matchesFor(contextFor(items,link?[{id:'1',a:'forecast:f',b:'topic:'+w}]:[],rows),[w],shared(data,[w]),new Map(rows.map(c=>[c.id,c.day])),period)
assert.deepEqual(matches(false).map(m=>m.reason),['Same day'])
assert.equal(matches(true)[0].layer,'Forecasts')
})
