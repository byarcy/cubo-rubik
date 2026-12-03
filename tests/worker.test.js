/* tests/worker.test.js · Checks, without Cloudflare, the Worker that sends the app's visits on to GoatCounter (worker/index.js).
   Usage (from the project folder):   node tests/worker.test.js
   It runs the Worker against a fake GoatCounter and requires that:
     · it only answers at /p, and only to the app's own sites (the Origin header, or the Referer when there is none);
     · a visit reaches GoatCounter's API with the key, as the script sent it, and with the visitor's browser, language
       and IP address (also in the headers GoatCounter reads the address from, for its limit per address);
     · when GoatCounter doesn't take a visit, doesn't answer, or the key is missing, it says why (X-Goatcounter). */
const fs=require('fs'),path=require('path');
let errors=0,checks=0;
const fail=msg=>{errors++;if(errors<=30)console.log('  ✗ '+msg);};
const check=(ok,msg)=>{checks++;if(!ok)fail(msg);};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

(async()=>{
  const src=fs.readFileSync(path.join(__dirname,'..','worker','index.js'),'utf8');
  const worker=(await import('data:text/javascript,'+encodeURIComponent(src))).default;

  // The fake GoatCounter: keeps what it was sent and answers what the test says
  let sent=[],answer=()=>new Response('{}',{status:202});
  globalThis.fetch=async(url,init)=>{sent.push({url,init});return answer();};
  const env={GOATCOUNTER_TOKEN:'test-key'};
  const run=async(url,init={},e=env)=>{sent=[];return worker.fetch(new Request(url,init),e);};

  const W='https://cubo.example.workers.dev';
  const visit=W+'/p?p=%2Fcubo-rubik%2F&r=https%3A%2F%2Fwww.google.com%2F&t=Rubik%27s%20Cube%20%C2%B7%20byarcy&s=390&b=0&q=&rnd=k3x9a';
  const visitor={'User-Agent':'Mozilla/5.0 (Linux; Android 14) Chrome/131.0 Mobile','Accept-Language':'es-MX,es;q=0.9,en;q=0.8','CF-Connecting-IP':'203.0.113.7'};
  const site={...visitor,'Origin':'https://byarcy.github.io'};

  // A visit sent with navigator.sendBeacon (POST, with Origin)
  let r=await run(visit,{method:'POST',headers:site});
  check(r.status===200,'a visit should answer 200, not '+r.status);
  check(r.headers.get('Content-Type')==='image/gif','the answer should be a GIF');
  check(r.headers.get('Access-Control-Allow-Origin')==='https://byarcy.github.io','the answer should allow the app\'s site');
  check(sent.length===1,'a visit should be sent to GoatCounter once, not '+sent.length+' times');
  const s=sent[0]||{url:'',init:{headers:{},body:'{}'}},h=new Headers(s.init.headers),body=JSON.parse(s.init.body);
  check(s.url==='https://cubo-rubik-byarcy.goatcounter.com/api/v0/count','it should go to GoatCounter\'s API, not '+s.url);
  check(s.init.method==='POST','the API takes a POST');
  check(h.get('Authorization')==='Bearer test-key','the API key should go in Authorization');
  check(h.get('Content-Type')==='application/json','the API takes JSON');
  check(h.get('CF-Connecting-IP')==='203.0.113.7'&&h.get('X-Real-IP')==='203.0.113.7','the visitor\'s address should go in CF-Connecting-IP and X-Real-IP');
  check(body.no_sessions===true&&Array.isArray(body.hits)&&body.hits.length===1,'one visit, with no_sessions');
  const want={path:'/cubo-rubik/',title:'Rubik\'s Cube · byarcy',ref:'https://www.google.com/',event:false,size:'390',query:'',bot:0,
    user_agent:visitor['User-Agent'],language:'es-MX',ip:'203.0.113.7'};
  check(same(body.hits&&body.hits[0],want),'the visit sent differs:\n      '+JSON.stringify(body.hits&&body.hits[0])+'\n    expected\n      '+JSON.stringify(want));

  // An event, a query and a headless browser keep what the script said; no screen width and no language are left out
  r=await run(W+'/p?p=solved&e=true&b=153&q=%3Fdebug%3Dtrue',{method:'POST',headers:{'Origin':'https://byarcy.github.io','CF-Connecting-IP':'2001:db8::1'}});
  const ev=sent[0]?JSON.parse(sent[0].init.body).hits[0]:{};
  check(ev.event===true&&ev.path==='solved'&&ev.bot===153&&ev.query==='?debug=true','an event, its bot hint and its query should be kept: '+JSON.stringify(ev));
  check(!('size' in ev)&&ev.language===''&&ev.title===''&&ev.user_agent==='','what the visit lacks should be empty: '+JSON.stringify(ev));

  // The image fallback (GET, no Origin, the Referer gives the site), and the other site of the app
  r=await run(visit,{headers:{...visitor,'Referer':'https://byarcy.github.io/'}});
  check(r.status===200&&sent.length===1,'a visit sent as an image (Referer, no Origin) should be counted');
  r=await run(visit,{method:'POST',headers:{...visitor,'Origin':'https://rubikarcy.netlify.app'}});
  check(r.status===200&&sent.length===1,'a visit from rubikarcy.netlify.app should be counted');

  // What it refuses, without bothering GoatCounter
  for(const [what,url,init,status] of [
    ['another site',visit,{method:'POST',headers:{...visitor,'Origin':'https://example.com'}},403],
    ['another site in the Referer',visit,{headers:{...visitor,'Referer':'https://example.com/byarcy.github.io'}},403],
    ['no Origin and no Referer',visit,{headers:visitor},403],
    ['a site that only looks like it',visit,{method:'POST',headers:{...visitor,'Origin':'https://byarcy.github.io.example.com'}},403],
    ['another path',W+'/count?p=%2F',{method:'POST',headers:site},404],
    ['another method',visit,{method:'PUT',headers:site},405],
  ]){
    r=await run(url,init);
    check(r.status===status&&sent.length===0,what+' should answer '+status+' and send nothing (answered '+r.status+', sent '+sent.length+')');
  }
  r=await run(visit,{method:'OPTIONS',headers:site});
  check(r.status===204&&r.headers.get('Access-Control-Allow-Origin')==='https://byarcy.github.io'&&sent.length===0,'a CORS preflight should answer 204 with the site allowed');

  // When the visit isn't taken, it says why
  answer=()=>new Response('{"errors":{"0":"session or browser/IP not set"}}',{status:400});
  r=await run(visit,{method:'POST',headers:site});
  check(r.status===502&&/^400 .*session or browser/.test(r.headers.get('X-Goatcounter')||''),'a refused visit should answer 502 and say why: '+r.headers.get('X-Goatcounter'));
  answer=()=>{throw new TypeError('network down');};
  r=await run(visit,{method:'POST',headers:site});
  check(r.status===502&&/did not answer: network down/.test(r.headers.get('X-Goatcounter')||''),'GoatCounter not answering should be said: '+r.headers.get('X-Goatcounter'));
  answer=()=>new Response('{}',{status:202});
  r=await run(visit,{method:'POST',headers:site},{});
  check(r.status===502&&/GOATCOUNTER_TOKEN/.test(r.headers.get('X-Goatcounter')||'')&&sent.length===0,'a missing key should be said, without sending anything');

  console.log((errors?'✗':'✓')+' visit Worker: '+checks+' checks');
  console.log(errors?'\n'+errors+' errors':'\nAll good');
  process.exit(errors?1:0);
})().catch(e=>{console.log('  ✗ the test failed: '+e.message);process.exit(1);});
