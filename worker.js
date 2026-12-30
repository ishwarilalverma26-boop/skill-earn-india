/* SKILL EARN INDIA — Cloudflare Worker API
 * Secrets required: JWT_SECRET, ADMIN_PHONE, MSG91_AUTHKEY, MSG91_TEMPLATE_ID,
 * RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET.
 * Never expose secrets in frontend code or commit them to Git.
 */
const json=(data,status=200,extra={})=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store',...extra}});
const enc=new TextEncoder();
const b64u=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
const unb64u=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
async function hmac(secret,data){const k=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);return new Uint8Array(await crypto.subtle.sign('HMAC',k,enc.encode(data)));}
async function tokenSign(payload,secret){const head=b64u(enc.encode(JSON.stringify({alg:'HS256',typ:'JWT'})));const body=b64u(enc.encode(JSON.stringify(payload)));const input=head+'.'+body;return input+'.'+b64u(await hmac(secret,input));}
async function tokenRead(token,secret){try{const p=token.split('.');if(p.length!==3)return null;const input=p[0]+'.'+p[1],sig=unb64u(p[2]);const k=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);if(!await crypto.subtle.verify('HMAC',k,sig,enc.encode(input)))return null;const v=JSON.parse(new TextDecoder().decode(unb64u(p[1])));return v.exp>Date.now()/1000?v:null}catch{return null}}
async function sha256hex(s){const h=await crypto.subtle.digest('SHA-256',enc.encode(s));return [...new Uint8Array(h)].map(x=>x.toString(16).padStart(2,'0')).join('')}
async function verifyHmac(secret,body,sig){const expected=[...await hmac(secret,body)].map(x=>x.toString(16).padStart(2,'0')).join('');if(!/^[a-f0-9]{64}$/i.test(sig))return false;let diff=0;for(let i=0;i<64;i++)diff|=expected.charCodeAt(i)^sig.toLowerCase().charCodeAt(i);return diff===0}
function cookie(token,maxAge=604800){return `sei_session=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`}
function getCookie(req){return (req.headers.get('Cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('sei_session='))?.slice(12)||''}
function phoneOk(p){return /^91[6-9]\d{9}$/.test(p)}
async function auth(req,env){const t=await tokenRead(getCookie(req),env.JWT_SECRET||'');return t?{id:t.sub,phone:t.phone,role:t.role}:null}
async function requireAuth(req,env,role){const u=await auth(req,env);if(!u)return {error:json({error:'Login required'},401)};if(role&&u.role!==role)return {error:json({error:'Admin access required'},403)};return {user:u}}
async function body(req){try{return await req.json()}catch{return {}}}
async function rateLimit(env,key,limit=5,windowSec=600){const now=Math.floor(Date.now()/1000);await env.DB.prepare('DELETE FROM rate_limits WHERE window_start < ?').bind(now-86400).run();const row=await env.DB.prepare('SELECT count,window_start FROM rate_limits WHERE key=?').bind(key).first();if(!row||now-row.window_start>=windowSec){await env.DB.prepare('INSERT OR REPLACE INTO rate_limits(key,count,window_start) VALUES(?,1,?)').bind(key,now).run();return true}if(row.count>=limit)return false;await env.DB.prepare('UPDATE rate_limits SET count=count+1 WHERE key=?').bind(key).run();return true}
async function api(req,env,url){
 const path=url.pathname,method=req.method;
 if(method==='GET'&&path==='/api/health')return json({ok:true,service:'skill-earn-india',auth:'otp',database:'d1',payments:env.RAZORPAY_KEY_ID?'configured':'awaiting-merchant-setup'});
 if(method==='GET'&&path==='/api/plans'){const r=await env.DB.prepare('SELECT id,name,price_paise,duration_days FROM plans WHERE active=1 ORDER BY price_paise').all();return json({plans:r.results||[]})}
 if(method==='POST'&&path==='/api/auth/send-otp'){
  const x=await body(req);let phone=String(x.phone||'').replace(/\D/g,'');if(/^([6-9]\d{9})$/.test(phone))phone='91'+phone;if(!phoneOk(phone))return json({error:'10 digit Indian mobile number required'},400);
  if(!await rateLimit(env,'otp:'+phone,3,600))return json({error:'OTP limit reached. Please try after 10 minutes.'},429);
  if(!env.MSG91_AUTHKEY||!env.MSG91_TEMPLATE_ID)return json({error:'OTP provider setup pending. Configure MSG91 secrets.'},503);
  const q=new URLSearchParams({template_id:env.MSG91_TEMPLATE_ID,mobile:phone,otp_length:'6',otp_expiry:'5'});
  const r=await fetch('https://control.msg91.com/api/v5/otp?'+q,{method:'POST',headers:{authkey:env.MSG91_AUTHKEY,'content-type':'application/json'},body:'{}'});const d=await r.json().catch(()=>({}));
  if(!r.ok||d.type!=='success')return json({error:'OTP could not be sent. Check MSG91 template and balance.'},502);
  return json({ok:true,message:'OTP sent',request_id:d.request_id||null});
 }
 if(method==='POST'&&path==='/api/auth/verify-otp'){
  const x=await body(req);let phone=String(x.phone||'').replace(/\D/g,'');if(/^([6-9]\d{9})$/.test(phone))phone='91'+phone;const otp=String(x.otp||'').trim();if(!phoneOk(phone)||!/^\d{4,9}$/.test(otp))return json({error:'Valid mobile and OTP required'},400);
  if(!env.MSG91_AUTHKEY)return json({error:'OTP provider setup pending. Configure MSG91_AUTHKEY.'},503);if(!await rateLimit(env,'verify:'+phone,6,600))return json({error:'Too many attempts. Try later.'},429);
  const q=new URLSearchParams({mobile:phone,otp});const r=await fetch('https://control.msg91.com/api/v5/otp/verify?'+q,{headers:{authkey:env.MSG91_AUTHKEY}});const d=await r.json().catch(()=>({}));if(!r.ok||d.type!=='success')return json({error:'OTP invalid or expired'},401);
  if(!env.JWT_SECRET)return json({error:'JWT_SECRET is not configured'},503);let u=await env.DB.prepare('SELECT id,phone,display_name,role FROM users WHERE phone=?').bind(phone).first();
  let adminPhone=String(env.ADMIN_PHONE||'').replace(/\D/g,'');if(/^([6-9]\d{9})$/.test(adminPhone))adminPhone='91'+adminPhone;if(!u){const id=crypto.randomUUID(),role=(adminPhone&&phone===adminPhone)?'admin':'student';await env.DB.prepare('INSERT INTO users(id,phone,role) VALUES(?,?,?)').bind(id,phone,role).run();u={id,phone,role,display_name:null}}else if(adminPhone&&phone===adminPhone&&u.role!=='admin'){await env.DB.prepare("UPDATE users SET role='admin' WHERE id=?").bind(u.id).run();u.role='admin'}
  const t=await tokenSign({sub:u.id,phone:u.phone,role:u.role,exp:Math.floor(Date.now()/1000)+604800},env.JWT_SECRET);
  return json({ok:true,user:{id:u.id,phone:u.phone,display_name:u.display_name,role:u.role}},200,{'set-cookie':cookie(t)});
 }
 if(method==='POST'&&path==='/api/auth/logout')return json({ok:true},200,{'set-cookie':cookie('',0)});
 if(method==='GET'&&path==='/api/me'){
  const a=await requireAuth(req,env);if(a.error)return a.error;const s=await env.DB.prepare("SELECT plan_id,status,current_period_end FROM subscriptions WHERE user_id=? AND status IN ('active','authenticated') ORDER BY created_at DESC LIMIT 1").bind(a.user.id).first();return json({user:a.user,subscription:s||null});
 }
 if(method==='POST'&&path==='/api/subscription/create'){
  const a=await requireAuth(req,env);if(a.error)return a.error;const x=await body(req),plan=String(x.plan||'');if(!['starter','pro'].includes(plan))return json({error:'Choose starter or pro'},400);
  const planId=plan==='starter'?env.RAZORPAY_PLAN_STARTER:env.RAZORPAY_PLAN_PRO;if(!env.RAZORPAY_KEY_ID||!env.RAZORPAY_KEY_SECRET||!planId)return json({error:'Razorpay merchant setup pending. Add API keys and plan IDs.'},503);
  const r=await fetch('https://api.razorpay.com/v1/subscriptions',{method:'POST',headers:{Authorization:'Basic '+btoa(env.RAZORPAY_KEY_ID+':'+env.RAZORPAY_KEY_SECRET),'content-type':'application/json'},body:JSON.stringify({plan_id:planId,total_count:120,quantity:1,customer_notify:1,notes:{user_id:a.user.id,plan_id:plan}})});const d=await r.json().catch(()=>({}));if(!r.ok||!d.id)return json({error:'Could not create subscription',detail:d.error?.description||'Gateway error'},502);
  await env.DB.prepare("INSERT INTO subscriptions(id,user_id,plan_id,gateway,gateway_subscription_id,status) VALUES(?,?,?,'razorpay',?,'created')").bind(crypto.randomUUID(),a.user.id,plan,d.id).run();return json({ok:true,subscription_id:d.id,short_url:d.short_url||null,key_id:env.RAZORPAY_KEY_ID});
 }
 if(method==='POST'&&path==='/api/subscription/cancel'){
  const a=await requireAuth(req,env);if(a.error)return a.error;if(!env.RAZORPAY_KEY_ID||!env.RAZORPAY_KEY_SECRET)return json({error:'Razorpay setup pending'},503);const x=await body(req);const sub=await env.DB.prepare("SELECT gateway_subscription_id FROM subscriptions WHERE user_id=? AND status IN ('active','authenticated','created') ORDER BY created_at DESC LIMIT 1").bind(a.user.id).first();if(!sub?.gateway_subscription_id)return json({error:'No cancellable subscription found'},404);const r=await fetch('https://api.razorpay.com/v1/subscriptions/'+encodeURIComponent(sub.gateway_subscription_id)+'/cancel',{method:'POST',headers:{Authorization:'Basic '+btoa(env.RAZORPAY_KEY_ID+':'+env.RAZORPAY_KEY_SECRET),'content-type':'application/json'},body:JSON.stringify({cancel_at_cycle_end:x.at_cycle_end===false?0:1})});const d=await r.json().catch(()=>({}));if(!r.ok)return json({error:d.error?.description||'Cancellation request failed'},502);return json({ok:true,message:'Cancellation requested; final status will update from Razorpay webhook.'});
 }
 if(method==='POST'&&path==='/api/webhooks/razorpay'){
  const raw=await req.text(),sig=req.headers.get('X-Razorpay-Signature')||'',eventId=req.headers.get('x-razorpay-event-id')||'';if(!env.RAZORPAY_WEBHOOK_SECRET||!eventId||!await verifyHmac(env.RAZORPAY_WEBHOOK_SECRET,raw,sig))return json({error:'Invalid webhook signature'},400);
  const exists=await env.DB.prepare('SELECT event_id FROM payment_events WHERE event_id=?').bind(eventId).first();if(exists)return json({ok:true,duplicate:true});
  const ev=JSON.parse(raw),type=ev.event||'unknown',sub=ev.payload?.subscription?.entity; if(sub?.id){const userId=sub.notes?.user_id;const plan=sub.notes?.plan_id;if(userId){let status=sub.status||'pending';if(type==='subscription.activated'||type==='subscription.charged')status='active';if(type==='subscription.halted')status='halted';if(type==='subscription.cancelled')status='cancelled';if(type==='subscription.completed')status='completed';await env.DB.prepare('UPDATE subscriptions SET status=?,current_period_end=? WHERE gateway_subscription_id=? AND user_id=?').bind(status,sub.current_end?new Date(sub.current_end*1000).toISOString():null,sub.id,userId).run();}}
  await env.DB.prepare('INSERT INTO payment_events(event_id,gateway,event_type) VALUES(?,?,?)').bind(eventId,'razorpay',type).run();return json({ok:true});
 }
 if(method==='GET'&&path==='/api/lessons'){
  const a=await requireAuth(req,env);if(a.error)return a.error;const active=await env.DB.prepare("SELECT 1 ok FROM subscriptions WHERE user_id=? AND status='active' AND (current_period_end IS NULL OR julianday(current_period_end)>julianday('now')) LIMIT 1").bind(a.user.id).first();const isAdmin=a.user.role==='admin';const r=await env.DB.prepare('SELECT id,track_id,title,level,theory,practical,task,is_paid FROM lessons WHERE published=1 AND (is_paid=0 OR ?=1 OR ?=1) ORDER BY track_id,title').bind(isAdmin?1:0,active?1:0).all();return json({lessons:r.results||[]});
 }
 if(method==='GET'&&path==='/api/admin/overview'){
  const a=await requireAuth(req,env,'admin');if(a.error)return a.error;const [users,subs,payments]=await Promise.all([env.DB.prepare('SELECT COUNT(*) n FROM users').first(),env.DB.prepare("SELECT status,COUNT(*) n FROM subscriptions GROUP BY status").all(),env.DB.prepare('SELECT COUNT(*) n FROM payment_events').first()]);return json({users:users?.n||0,subscriptions:subs.results||[],verified_webhook_events:payments?.n||0});
 }
 if(method==='GET'&&path==='/api/admin/users'){
  const a=await requireAuth(req,env,'admin');if(a.error)return a.error;const r=await env.DB.prepare('SELECT id,phone,display_name,role,created_at FROM users ORDER BY created_at DESC LIMIT 200').all();return json({users:r.results||[]});
 }
 if(method==='POST'&&path==='/api/admin/lessons'){
  const a=await requireAuth(req,env,'admin');if(a.error)return a.error;const x=await body(req);if(!x.id||!x.track_id||!x.title)return json({error:'id, track_id and title required'},400);await env.DB.prepare('INSERT INTO lessons(id,track_id,title,level,theory,practical,task,is_paid,published) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,level=excluded.level,theory=excluded.theory,practical=excluded.practical,task=excluded.task,is_paid=excluded.is_paid,published=excluded.published,updated_at=CURRENT_TIMESTAMP').bind(String(x.id),String(x.track_id),String(x.title),String(x.level||''),String(x.theory||''),String(x.practical||''),String(x.task||''),x.is_paid?1:0,x.published?1:0).run();return json({ok:true});
 }
 return json({error:'Not found'},404);
}
export default {async fetch(req,env){const url=new URL(req.url);if(url.pathname.startsWith('/api/')){try{return await api(req,env,url)}catch(e){return json({error:'Server error',message:env.ENVIRONMENT==='development'?String(e):'Please try again later'},500)}}if(env.ASSETS)return env.ASSETS.fetch(req);return new Response('SKILL EARN INDIA API is running. Configure static assets.',{status:200})}};
