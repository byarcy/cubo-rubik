/* tests/sw.test.js · Checks, without a browser, how the service worker (sw.js) chooses between the network and the cache.
   Usage (from the project folder):   node tests/sw.test.js
   It runs sw.js with a fake network, cache and clock, and requires that:
     · the page comes from the network when it answers in time, and is kept for offline use;
     · when the network doesn't answer in WAIT, fails, or answers with an error, the saved page is given, and the rest of
       that load comes from the cache too (no waiting file by file, no mixing two versions); a page from the network ends
       that, and so does the time CACHE_FOR;
     · an answer that arrives after the saved page was given is not kept;
     · with nothing saved, it waits for the network, and gives what it says;
     · a file is taken from the network, or from the cache when the network fails or answers with an error. */
const fs=require('fs'),path=require('path');
let errors=0,checks=0;
const fail=msg=>{errors++;if(errors<=30)console.log('  ✗ '+msg);};
const check=(ok,msg)=>{checks++;if(!ok)fail(msg);};

const SCOPE='https://byarcy.github.io/cubo-rubik/';
const src=fs.readFileSync(path.join(__dirname,'..','sw.js'),'utf8');

// A fresh service worker with its fake world: cache, network, clock and timers
function world(){
  const listeners={},store=new Map(),timers=[];let clock=1e6;
  const strip=u=>{const x=new URL(u,SCOPE);x.search='';return x.href;};
  const caches={
    open:async()=>({put:async(req,res)=>{store.set(strip(req.url||req),res);},addAll:async()=>{}}),
    match:async(req,opts)=>{
      const u=new URL(req.url||req,SCOPE);if(opts&&opts.ignoreSearch)u.search='';
      const r=store.get(u.href);return r?r.clone():undefined;
    },
    keys:async()=>[],delete:async()=>true,
  };
  // the network: each request waits until the test answers it (answer / failWith), or never
  const pending=[];
  const fetch=req=>new Promise((resolve,reject)=>pending.push({url:req.url,resolve,reject}));
  const self={addEventListener:(t,f)=>{listeners[t]=f;},skipWaiting:()=>{},clients:{claim:()=>{}}};
  const setTimeout=(f,ms)=>{const t={at:clock+ms,f};timers.push(t);return t;};
  const clearTimeout=t=>{const i=timers.indexOf(t);if(i>=0)timers.splice(i,1);};
  new Function('self','caches','fetch','location','setTimeout','clearTimeout','Date',src)
    (self,caches,fetch,{origin:new URL(SCOPE).origin},setTimeout,clearTimeout,{now:()=>clock});
  const W={
    store,pending,
    save:(p,body)=>store.set(strip(p),new Response(body,{status:200})),
    // a request to the service worker: its answer (a promise), or null if it lets the browser handle it
    ask:(p,{page=false,method='GET'}={})=>{
      const e={request:{url:new URL(p,SCOPE).href,method,mode:page?'navigate':'no-cors'},answer:null,respondWith(x){this.answer=x;}};
      listeners.fetch(e);return e.answer;
    },
    answer:(i,body,status=200)=>pending[i].resolve(new Response(body,{status})),
    failWith:i=>pending[i].reject(new TypeError('network down')),
    // time passes: due timers run
    wait:async ms=>{clock+=ms;for(const t of timers.filter(t=>t.at<=clock)){clearTimeout(t);t.f();}await settle();},
    kept:async p=>{const r=store.get(strip(p));return r?r.clone().text():null;},
  };
  return W;
}
const settle=async()=>{for(let i=0;i<20;i++)await new Promise(r=>setImmediate(r));};
// What a promise has given so far: {value}, {error} or null (still waiting)
function watch(p){const s={now:null};p.then(v=>{s.now={value:v};},e=>{s.now={error:e};});return s;}
const text=async s=>s.now&&s.now.value?s.now.value.clone().text():null;

(async()=>{
  let W,p,s;

  // The network answers in time: its page, kept for offline use; the files of that load go to the network
  W=world();W.save('./','old page');
  s=watch(W.ask('./',{page:true}));await settle();
  check(W.pending.length===1,'the page should be asked to the network');
  W.answer(0,'new page');await settle();
  check(await text(s)==='new page','a page from the network in time should be given: '+(await text(s)));
  check(await W.kept('./')==='new page','the page from the network should be kept for offline use');
  s=watch(W.ask('./game_controller.js'));await settle();
  check(W.pending.length===2,'after a page from the network, its files should be asked to the network too');

  // The network doesn't answer: the saved page after WAIT, and the rest of the load from the cache, without waiting
  W=world();W.save('./','old page');W.save('./game_controller.js','old code');
  s=watch(W.ask('./',{page:true}));await W.wait(2900);
  check(s.now===null,'before WAIT the page should still wait for the network');
  await W.wait(100);
  check(await text(s)==='old page','after WAIT the saved page should be given: '+JSON.stringify(s.now));
  s=watch(W.ask('./game_controller.js'));await settle();
  check(await text(s)==='old code'&&W.pending.length===1,'the files of a page from the cache should come from the cache, without asking the network');
  W.answer(0,'new page');await settle();
  check(await W.kept('./')==='old page','a page that arrives after the saved one was given should not be kept');
  // the cache keeps giving the files for CACHE_FOR; after that, the network is asked again
  await W.wait(16000);
  s=watch(W.ask('./game_controller.js'));await settle();
  check(W.pending.length===2,'after CACHE_FOR the files should be asked to the network again');

  // A page from the network ends the time of the cache at once
  W=world();W.save('./','old page');W.save('./i18n.js','old code');
  s=watch(W.ask('./',{page:true}));await W.wait(3000);
  s=watch(W.ask('./',{page:true}));await settle();W.answer(1,'new page');await settle();
  check(await text(s)==='new page','a page reloaded with the network back should come from the network');
  s=watch(W.ask('./i18n.js'));await settle();
  check(W.pending.length===3,'after a page from the network, its files should not come from the cache any more');

  // The network fails or answers with an error: the saved page at once; with a query (?lab) or another path, the app's page
  for(const [what,go] of [['fails',W=>W.failWith(0)],['answers 503',W=>W.answer(0,'down',503)]]){
    W=world();W.save('./','old page');W.save('./methods.js','old code');
    s=watch(W.ask('./?lab',{page:true}));await settle();go(W);await settle();
    check(await text(s)==='old page','when the network '+what+', the saved page should be given at once: '+JSON.stringify(s.now));
    s=watch(W.ask('./methods.js'));await settle();
    check(await text(s)==='old code'&&W.pending.length===1,'when the network '+what+', the rest of the load should come from the cache');
  }
  W=world();W.save('./index.html','old page');
  s=watch(W.ask('./elsewhere',{page:true}));await settle();W.failWith(0);await settle();
  check(await text(s)==='old page','offline, a page that was never saved should give the app\'s page');

  // Nothing saved (the first visit): it waits for the network, as long as it takes, and gives what it says
  W=world();
  s=watch(W.ask('./',{page:true}));await W.wait(10000);
  check(s.now===null,'with nothing saved, the page should wait for the network past WAIT');
  W.answer(0,'new page');await settle();
  check(await text(s)==='new page','with nothing saved, the network\'s page should be given when it comes');
  W=world();s=watch(W.ask('./',{page:true}));await settle();W.answer(0,'not found',404);await settle();
  check(s.now&&s.now.value&&s.now.value.status===404&&!W.store.size,'with nothing saved, an error page should be given as it is, and not kept');
  W=world();s=watch(W.ask('./',{page:true}));await settle();W.failWith(0);await settle();
  check(s.now&&s.now.error,'with nothing saved and no network, the page should fail');

  // The files (not the page): network first; the cache when it fails or answers with an error
  W=world();W.save('./coach.js','old code');
  s=watch(W.ask('./coach.js'));await settle();W.answer(0,'new code');await settle();
  check(await text(s)==='new code'&&await W.kept('./coach.js')==='new code','a file from the network should be given and kept');
  s=watch(W.ask('./coach.js'));await settle();W.answer(1,'gone',404);await settle();
  check(await text(s)==='new code','a file the network answers with an error should come from the cache');
  s=watch(W.ask('./search.js'));await settle();W.answer(2,'gone',404);await settle();
  check(s.now&&s.now.value&&s.now.value.status===404,'a file never saved and answered with an error should be given as it is');
  s=watch(W.ask('./coach.js'));await settle();W.failWith(3);await settle();
  check(await text(s)==='new code','offline, a saved file should come from the cache');
  s=watch(W.ask('./search.js'));await settle();W.failWith(4);await settle();
  check(s.now&&s.now.value&&s.now.value.type==='error','offline, a file never saved should give a network error');

  // What it leaves to the browser: other methods, and other sites (the visit counter's Worker)
  W=world();
  check(W.ask('./',{method:'POST'})===null,'a POST should be left to the browser');
  check(W.ask('https://cubo.example.workers.dev/p')===null,'another site should be left to the browser');

  console.log((errors?'✗':'✓')+' service worker: '+checks+' checks');
  console.log(errors?'\n'+errors+' errors':'\nAll good');
  process.exit(errors?1:0);
})().catch(e=>{console.log('  ✗ the test failed: '+e.message);process.exit(1);});
