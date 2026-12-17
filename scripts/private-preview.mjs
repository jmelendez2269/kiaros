// One-way local preview. The hosted client only supports scoped reads.
// No personal data or credentials are written to the working tree.
import {basename,join,resolve} from 'node:path'
import { readFileSync,writeFileSync,mkdirSync,lstatSync,cpSync,symlinkSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { randomBytes, randomUUID, createHmac } from 'node:crypto'
import { spawnSync, spawn } from 'node:child_process'
import { createServer,request } from 'node:http'

const env=parseEnv(readFileSync('.env.local','utf8'))
const email=process.env.KAIROS_COPY_EMAIL?.trim().toLowerCase()
const mode=process.argv[2]
const ref=['copy','plan'].includes(mode)?readFileSync('supabase/.temp/project-ref','utf8').trim():''
const guard=(condition,message)=>{if(!condition)throw Error(message)}
if(['copy','plan'].includes(mode)) guard(/^[a-z0-9.+'-]+@gmail\.com$/.test(email??''),'Provide the exact account via KAIROS_COPY_EMAIL')
guard(env.CLERK_SECRET_KEY?.startsWith('sk_test_')&&env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.startsWith('pk_test_'),'Development Clerk only')
if(['copy','plan'].includes(mode))guard(/^[a-z0-9]+$/.test(ref)&&env.NEXT_PUBLIC_SUPABASE_URL==='https://'+ref+'.supabase.co','Hosted project mismatch')

async function get(url,headers){
 try{return await fetch(url,{method:'GET',headers,redirect:'error',signal:AbortSignal.timeout(40000)})}
 catch(e){throw Error('Read failed: '+(e.cause?.code??e.name))}
}
async function clerk(){
 const res=await get('https://api.clerk.com/v1/users?email_address='+encodeURIComponent(email),{Authorization:'Bearer '+env.CLERK_SECRET_KEY})
 guard(res.ok,'Development Clerk lookup '+res.status)
 const matches=(await res.json()).filter(u=>u.email_addresses.some(e=>e.id===u.primary_email_address_id&&e.email_address.toLowerCase()===email&&e.verification?.status==='verified'))
 guard(matches.length<=1,'Ambiguous development identity')
 return matches[0]?.id
}
async function hosted(table,params){
 guard(['copy','plan'].includes(mode),'Hosted reads disabled in preview mode')
 const key=env.SUPABASE_SERVICE_ROLE_KEY
 const res=await get(env.NEXT_PUBLIC_SUPABASE_URL+'/rest/v1/'+table+'?'+new URLSearchParams(params),{apikey:key,Authorization:'Bearer '+key})
 if(!res.ok){
 const code=await res.json().then(e=>e.code).catch(()=>null)
 if(res.status===404&&code==='PGRST205'&&table!=='user_profiles')return null
 throw Error(table+' lookup '+res.status+' '+(code??''))
 }
 return res.json()
}
async function profile(localId){
 let rows=await hosted('user_profiles',{email:'ilike.'+email,select:'id,email,clerk_user_id,onboarding_completed_at,plan_year,created_at,last_seen_at',limit:'10'})
 guard(rows.length<10,'Ambiguous hosted accounts')
 rows=rows.filter(r=>r.clerk_user_id!==localId&&r.email.toLowerCase()===email)
 guard(rows.length===1&&rows[0].email.toLowerCase()===email,'Expected exactly one matching hosted profile. Found '+rows.length)
 return rows[0]
}

const db='kairos-private-db'
const net='kairos-private-net'
const api='kairos-private-rest'
const rand=()=>randomBytes(32).toString('hex')
function docker(args,input='',extra={},optional=false){
 const p=spawnSync('docker',args,{input,env:{...process.env,...extra},maxBuffer:128*1024*1024,encoding:'utf8',windowsHide:true})
 if(p.status!==0){
 if(optional)return null
 const detail=p.stderr.match(/(?:ERROR:|FATAL:)\s+([^\n]+)/)?.[1]??''
 throw Error('Local '+args[0]+' failed '+detail.split('DETAIL:')[0].replace(/'.*?'/g,'[value]').slice(0,120))
 }
 return p.stdout.trim()
}
function sql(query,container=db){
 return docker(['exec','-i',container,'psql','-X','-qAt','-v','ON_ERROR_STOP=1','-U','postgres','-d','postgres'],query)
}
function inspect(name){
 const raw=docker(['inspect',name],'',{},true)
 if(!raw)return null
 const container=JSON.parse(raw)[0]
 guard(container.Config.Labels?.['kairos.private']==='1','Unexpected local container')
 return container
}
function dbEnv(key){
 const value=inspect(db)?.Config.Env.find(e=>e.startsWith(key+'='))?.slice(key.length+1)
 guard(value&&/^[a-f0-9]{64}$/.test(value),'Missing local database secret')
 return value
}
async function setup(){
 if(!inspect(db)){
 docker(['network','create','--label','kairos.private=1',net])
 docker(['run','--pull=never','-d','--name',db,'--label','kairos.private=1','--network',net,'-e','POSTGRES_PASSWORD','-e','PRIVATE_API_KEY','-e','PRIVATE_DB_KEY','-v','kairos-private-store:/var/lib/postgresql/data','postgres:17','-c','log_min_error_statement=panic','-c','log_error_verbosity=terse','-c','shared_buffers=32MB'],'',{POSTGRES_PASSWORD:rand(),PRIVATE_API_KEY:rand(),PRIVATE_DB_KEY:rand()})
 }
 if(!inspect(db).State.Running)docker(['start',db])
 guard(!Object.keys(inspect(db).HostConfig.PortBindings??{}).length,'Database must not publish any port')
 for(let i=0;i<90;i++){
 if(docker(['exec',db,'pg_isready','-h','127.0.0.1','-U','postgres'],'',{},true)!==null)break
 await new Promise(r=>setTimeout(r,500))
 }
 if(sql("select to_regclass('public.user_profiles') is not null;")==='t')return
 const schema=docker(['exec','supabase_db_Kiaros','pg_dump','--schema-only','--no-owner','--schema=public','-U','postgres','postgres']).replace('CREATE SCHEMA public;','')
 const auth=sql("select pg_get_functiondef(oid)||';' from pg_proc where pronamespace='auth'::regnamespace and proname in ('jwt','uid')","supabase_db_Kiaros")
 sql(`begin;
 create role supabase_admin;
 create role anon;
 create role authenticated;
 create role service_role bypassrls;
 create role authenticator login noinherit password '${dbEnv('PRIVATE_DB_KEY')}';
 grant anon,authenticated,service_role to authenticator;
 create schema extensions;
 create extension pgcrypto schema extensions;
 create extension "uuid-ossp" schema extensions;
 create schema auth;
 ${auth}
 grant usage on schema auth,extensions to authenticated,service_role,anon;
 ${schema}
 grant usage on schema public to authenticated,service_role;
 grant all on all tables in schema public to service_role;
 grant all on all sequences in schema public to service_role;
 commit;`)
 console.log('Empty local schema ready, no published database port')
}

const tables=['goal_categories','tracker_metrics','area_goals','goal_year_choices','blueprints','month_briefs','week_previews','daily_logs','plan_items','cycle_entries','quarterly_reviews','period_reviews','sky_cycle_reviews','year_thresholds','curriculum_plans','curriculum_sessions','curriculum_session_content','curriculum_session_progress','user_settings','journal_entries','journal_entry_sky','journal_entry_aspects','user_pattern_insights','oracle_captures','capture_topics','reflection_reports','reflection_report_versions','reflection_feedback','reflection_intentions','reflection_goal_events','reflection_preferences','forecast_channels','forecasts','forecast_reviews','forecast_passage_reviews','personal_moments','personal_studies','study_observations','personal_connections','discovery_preferences']
const dataSQL=data=>"convert_from(decode('"+Buffer.from(JSON.stringify(data)).toString('base64')+"','base64'),'UTF8')::jsonb"
async function copy(){
 const localId=await clerk()
 guard(/^user_[a-zA-Z0-9]+$/.test(localId??''),'Verified local sign-in required')
 const source=await profile(localId)
 guard(source.onboarding_completed_at,'Source not onboarded')
 await setup()
 guard(sql('select count(*) from public.user_profiles;')==='0','Private database already populated. No overwrite.')
 const columns=JSON.parse(sql("select json_agg(json_build_array(table_name,column_name)) from information_schema.columns where table_schema='public' and is_generated='NEVER';"))
 const order=JSON.parse(sql("select json_object_agg(name,cols) from (select c.relname name,string_agg(a.attname,',' order by k.ord) cols from pg_index i join pg_class c on i.indrelid=c.oid cross join lateral unnest(i.indkey) with ordinality k(num,ord) join pg_attribute a on a.attrelid=c.oid and a.attnum=k.num where i.indisprimary and c.relnamespace='public'::regnamespace group by 1) t;"))
 order.personal_connections='id' // Unique ID remains after the legacy composite PK was dropped.
 const id=randomUUID()
 const results=new Map()
 const pending=[...tables]
 async function worker(){
 while(pending.length){
 const table=pending.shift()
 guard(order[table]&&columns.some(([t,c])=>t===table&&c==='user_id'),'Missing owner column on '+table)
 const rows=[]
 for(;;){
 const batch=await hosted(table,{user_id:'eq.'+source.id,select:'*',order:order[table],limit:'100',offset:String(rows.length)})
 if(batch===null){results.set(table,null);break}
 guard(batch.every(r=>r.user_id===source.id),'Unexpected owner on '+table)
 for(const row of batch){
 row.user_id=id
 if(table==='user_settings')row.sky_cycle_emails=false
 if(table==='reflection_preferences')row.automatic=false
 rows.push(row)
 }
 if(!batch.length||batch.length<100){results.set(table,rows);break}
 }
 }
 }
 await Promise.all(Array.from({length:4},worker))
 const profiles=await hosted('user_profiles',{id:'eq.'+source.id,select:'*',limit:'1'})
 const r=profiles[0]
 guard(r?.email.toLowerCase()===email&&r.clerk_user_id===source.clerk_user_id,'Source profile changed')
 results.set('user_profiles',[{...r,id,clerk_user_id:localId,marketing_consent:false,marketing_consent_at:null}])
 const year=new Date().getUTCFullYear()
 const years=[...new Set([year,r.plan_year])].filter(Boolean)
 results.set('product_entitlements',years.map(y=>({user_id:id,source:'comp',product_tier:'planner_oracle',planner_year:y,oracle_enabled:true,starts_at:y+'-01-01',ends_at:(y+1)+'-01-01',access_plan:'yearly',status:'active'})))
 const statements=['begin;','lock table public.user_profiles in access exclusive mode;', "do $$ begin if exists(select 1 from public.user_profiles) then raise exception 'Existing private copy'; end if; end $$;", "set local session_replication_role='replica';"]
 for(const t of ['user_profiles',...tables,'product_entitlements']){
 const rows=results.get(t)
 if(!rows?.length)continue
 const keys=columns.filter(([table,k])=>table===t&&Object.hasOwn(rows[0],k)).map(([,k])=>'"'+k+'"').join(',')
 guard(keys,'Missing local columns: '+t)
 for(let i=0;i<rows.length;i+=50){
 statements.push('insert into public.'+t+' ('+keys+') select '+keys+' from jsonb_populate_recordset(null::public.'+t+','+dataSQL(rows.slice(i,i+50))+');')
 }
 }
 statements.push("set local session_replication_role='origin';")
 // Validate every application foreign key after loading the snapshot without generating new audit events.
 statements.push(`do $$ declare f record; bad boolean;
 begin for f in select conname,conrelid::regclass as child,confrelid::regclass as parent,
 (select string_agg(format('x.%I is not null',a.attname),' and ') from unnest(conkey) k join pg_attribute a on a.attnum=k and a.attrelid=conrelid) as present,
 (select string_agg(format('x.%I=y.%I',a.attname,b.attname),' and ') from unnest(conkey,confkey) k(n,m) join pg_attribute a on a.attnum=n and a.attrelid=conrelid join pg_attribute b on b.attnum=m and b.attrelid=confrelid) as matches
 from pg_constraint where contype='f' and connamespace='public'::regnamespace loop
 execute format('select exists(select from %s x where %s and not exists(select from %s y where %s))',f.child,f.present,f.parent,f.matches) into bad;
 if bad then raise exception 'Missing local reference %', f.conname; end if;
 end loop; end $$;`)
 for(const [t,rows] of results)if(rows)statements.push("do $$ begin if (select count(*) from public."+t+")<>"+rows.length+" then raise exception 'Count mismatch "+t+"';end if;end $$;")
 statements.push('commit;')
 console.log('Available rows',Object.fromEntries([...results].filter(([,r])=>r?.length).map(([t,r])=>[t,r.length])))
 console.log('Not on hosted schema',tables.filter(t=>results.get(t)===null))
 if(mode==='copy'){
 sql(statements.join('\n'))
 console.log('Private snapshot committed and checked.')
 }
}

function jwt(secret,role){
 const enc=o=>Buffer.from(JSON.stringify(o)).toString('base64url')
 const data=enc({alg:'HS256',typ:'JWT',kid:'private'})+'.'+enc({role,exp:Math.floor(Date.now()/1000)+86400*30})
 return data+'.'+createHmac('sha256',secret).update(data).digest('base64url')
}
async function startApi(){
 await setup()
 const local=sql('select clerk_user_id from public.user_profiles;')
 guard(/^user_[A-Za-z0-9]+$/.test(local),'Private snapshot required')
 const secret=dbEnv('PRIVATE_API_KEY')
 const keys=JSON.parse(JSON.parse(docker(['inspect','supabase_rest_Kiaros']))[0].Config.Env.find(s=>s.startsWith('PGRST_JWT_SECRET=')).slice(17)).keys.filter(k=>k.kty==='RSA'&&k.alg==='RS256').map(({kid,kty,n,e,alg})=>({kid,kty,n,e,alg}))
 guard(keys.length,'Missing development public key')
 keys.push({kid:'private',kty:'oct',alg:'HS256',k:Buffer.from(secret).toString('base64url')})
 sql(`create or replace function auth.preview_owner() returns void language plpgsql as $body$
 begin
 if current_user <> 'service_role' and (current_user <> 'authenticated' or auth.jwt()->>'sub' is distinct from '${local}') then
 raise insufficient_privilege using message='Private preview owner only';
 end if;
 end $body$;
 grant usage on schema auth to anon;
 grant execute on function auth.preview_owner() to authenticated,anon,service_role;`)
 if(!inspect(api)){
 const config={PGRST_DB_URI:'postgres://authenticator:'+dbEnv('PRIVATE_DB_KEY')+'@'+db+':5432/postgres',PGRST_DB_SCHEMAS:'public',PGRST_DB_EXTRA_SEARCH_PATH:'public,extensions',PGRST_DB_PRE_REQUEST:'auth.preview_owner',PGRST_DB_ANON_ROLE:'anon',PGRST_JWT_SECRET:JSON.stringify({keys}),PGRST_LOG_LEVEL:'error',PGRST_DB_MAX_ROWS:'1000'}
 const image=JSON.parse(docker(['inspect','supabase_rest_Kiaros']))[0].Config.Image
 guard(/^public\.ecr\.aws\/supabase\/postgrest:v[\d.]+$/.test(image),'Unexpected PostgREST image')
 docker(['run','--pull=never','-d','--name',api,'--network',net,'--label','kairos.private=1','-p','127.0.0.1:55441:3000',...Object.keys(config).flatMap(k=>['-e',k]),image],'',config)
 }
 if(!inspect(api).State.Running)docker(['start',api])
 const port=inspect(api).NetworkSettings.Ports['3000/tcp']
 guard(port?.length===1&&port[0].HostIp==='127.0.0.1'&&port[0].HostPort==='55441','REST binding mismatch')
 const service=jwt(secret,'service_role'),anon=jwt(secret,'anon')
 for(let i=0;i<20;i++){
 const res=await get('http://127.0.0.1:55441/user_profiles?select=id',{Authorization:'Bearer '+service}).catch(()=>null)
 if(res?.ok&&(await res.json()).length===1)break
 guard(i<19,'Local API not ready '+res?.status)
 await new Promise(r=>setTimeout(r,600))
 }
 const test=await get('http://127.0.0.1:55441/journal_entries?select=id',{Authorization:'Bearer '+anon})
 guard([401,403].includes(test.status),'Anonymous access check failed')
 console.log('Private API verified. Anonymous access denied.')
 return {local,service,anon}
}

async function serve(){
 const {local,service,anon}=await startApi()
 const root=resolve('..','KairosPrivate','app-'+randomUUID())
 mkdirSync(root,{recursive:true})
 console.log('Preparing isolated local app files')
 for(const path of ['app','components','content','lib','types','public','next.config.js','middleware.ts','package.json','tsconfig.json','tailwind.config.ts','postcss.config.js','next-env.d.ts']){
 cpSync(path,join(root,path),{recursive:true,filter:file=>!basename(file).startsWith('.env')&&!lstatSync(file).isSymbolicLink()})
 }
 symlinkSync(resolve('node_modules'),join(root,'node_modules'),'junction')
 const cfg=join(root,'next.config.js')
 writeFileSync(cfg,readFileSync(cfg,'utf8').replace('reactStrictMode: true,','reactStrictMode: true, skipMiddlewareUrlNormalize: true,'))
 const middleware=join(root,'middleware.ts')
 const gate='const { userId, redirectToSignIn } = await auth();'
 const src=readFileSync(middleware,'utf8')
 guard(src.includes(gate),'App auth gate changed')
 writeFileSync(middleware,src.replace(gate,()=>gate+`
 if(userId && userId!==process.env.PRIVATE_LOCAL_OWNER) return new NextResponse('Private local copy. Sign in with the matching development account.',{status:403})
 if(/^\\/api\\/(debug|stripe|checkout|cron|webhooks|admin|billing)(\\/|$)/.test(req.nextUrl.pathname))return new NextResponse('Unavailable in a private copy',{status:403})
 `))
 const origin='http://127.0.0.1:3700'
 const proxy=createServer((req,res)=>{
   if(req.headers.host!=='127.0.0.1:55442'||!req.url.startsWith('/rest/v1/')||(req.headers.origin&&req.headers.origin!==origin)){
     res.writeHead(403).end();return
   }
   const upstream=request({host:'127.0.0.1',port:55441,path:req.url.slice(8),method:req.method,headers:{...req.headers,host:'127.0.0.1:55441'}},r=>{
    res.writeHead(r.statusCode,{...r.headers,'cache-control':'no-store'});r.pipe(res)
   })
   upstream.on('error',()=>{if(!res.headersSent)res.writeHead(502);res.end()})
   req.pipe(upstream)
 })
 await new Promise((ok,fail)=>proxy.once('error',fail).listen(55442,'127.0.0.1',ok))
 const base=Object.fromEntries(Object.entries(process.env).filter(([name])=>/^(PATH|PATHEXT|APPDATA|LOCALAPPDATA|TEMP|TMP|USERPROFILE|SYSTEMROOT|WINDIR|COMSPEC|HOMEDRIVE|HOMEPATH|ProgramFiles|NUMBER_OF_PROCESSORS|PROCESSOR_ARCHITECTURE)$/i.test(name)))
 const child=spawn(process.execPath,[resolve('node_modules/next/dist/bin/next'),'dev','--hostname','127.0.0.1','--port','3700'],{cwd:root,env:{...base,PRIVATE_LOCAL_OWNER:local,CLERK_SECRET_KEY:env.CLERK_SECRET_KEY,NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY:env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,NEXT_PUBLIC_APP_URL:origin,NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:55442',NEXT_PUBLIC_SUPABASE_ANON_KEY:anon,SUPABASE_SERVICE_ROLE_KEY:service,NEXT_TELEMETRY_DISABLED:'1'},stdio:'inherit',windowsHide:true})
 child.on('exit',code=>{proxy.close();process.exitCode=code??1})
}

async function main(){
 if(mode==='serve')return serve()
 if(mode==='api')return startApi()
 if(mode==='copy'||mode==='plan')return copy()
 if(mode==='setup')return setup()
 throw Error('Use serve for an existing copy or plan/copy for initial setup')
}
await main().catch(e=>{console.error(e.message);process.exitCode=1})
