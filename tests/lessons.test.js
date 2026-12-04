/* tests/lessons.test.js · Checks, without a browser, every lesson registered in COACH.LESSONS.
   Usage (from the project folder):   node tests/lessons.test.js
   When you add a new lesson this file doesn't need to change: it goes through every lesson that exists.

   For each lesson, 300 exercises solved from start to finish, choosing at random between the main plan and the
   equivalent routes (alt) of each step. It requires that:
     · the generated exercise is at the stage before the lesson and the lesson has something to do;
     · each step (main or alternative) leaves every already-placed piece of the lesson in its place;
     · the lesson ends (it never loops, and never says "broken");
     · when it ends, the lesson's stage is complete;
     · if its steps say which stage they work on (full solve), that stage never goes back.
   Now and then the whole cube is turned during an exercise (the centers move): the coach works against the centers,
   so the lesson must go on the same.
   Loop lessons (repeat until it comes back): the cube must come back after exactly the algorithm's repetitions, and a
   fresh coach (the app opened again) must find which algorithm the cube is on.
   Quiz lessons (recognize the case): the answer is one of the options and the case is really on the cube. */
const fs=require('fs'),path=require('path');
const dir=path.join(__dirname,'..');
const src=['cube_logic.js','algorithms.js','methods.js','search.js','coach.js'].map(f=>fs.readFileSync(path.join(dir,f),'utf8')).join('\n');
// (fresh: another copy of the modules, as when the app is opened again)
const fresh=()=>new Function(src+';return {CUBE,COACH,ALGORITHMS,METHODS};')();
const {CUBE,COACH,ALGORITHMS,METHODS}=fresh();
// Every case of every lesson has its message: "msg.<lesson>.<case>" in the reference language (the panel looks it up so)
const EN=JSON.parse(fs.readFileSync(path.join(dir,'locales','en.json'),'utf8'));
const missingMsg=new Set();
function msgCheck(lesson,kind){const k='msg.'+lesson+'.'+kind;if(!(k in EN)&&!missingMsg.has(k)){missingMsg.add(k);fail(lesson,'case '+kind+' has no message '+k+' in locales/en.json');}}
// Where the panel splits a plan into groups of turns: inside the plan, in order; the algorithms the guides split
// (second layer and last layer) must be recognized from any side
const GROUPED=/^(second(Right|Left|Take)|yCross|yEdges(Swap|Opposite)|yCorners)/;
// The yellow shape on top, read straight from the stickers (without the coach): only the center, a line or an L
// (on a copy turned as a whole until the centers are where they belong, so it works however the cube is held)
function yellowShape(){
  return CUBE.withSnapshot(()=>{
    const F=CUBE.frame();CUBE.apply(COACH.HOLDS.find(h=>h.F.every((c,i)=>c.every((v,j)=>v===F[j][i]))).seq);
    const at=CUBE.cube.filter(k=>CUBE.nz(k.p)===2&&k.c==='D'&&k.n[1]===-1).map(k=>k.p);
    if(!at.length)return 'yCrossDot';
    return at.length===2&&at[0][0]===-at[1][0]&&at[0][2]===-at[1][2]?'yCrossLine':'yCrossL';
  });
}
function shapeCheck(name,kind){
  if(/^yCross/.test(kind)&&yellowShape()!==kind)fail(name,'says '+kind+' and the cube shows '+yellowShape());
}
function groupCheck(name,kind,plan){
  const g=COACH.groupStarts(plan);
  if(g.some((v,i)=>v<=0||v>=plan.length||(i&&v<=g[i-1])))fail(name,'wrong groups '+JSON.stringify(g)+' for '+CUBE.seqText(plan));
  if(GROUPED.test(kind)&&plan.length>1&&!g.length)fail(name,'case '+kind+': the plan is not split into groups: '+CUBE.seqText(plan));
}
const rand=n=>Math.floor(Math.random()*n);
const N=300;
let errors=0;
const fail=(lesson,msg)=>{errors++;if(errors<=15)console.log('  ✗ ['+lesson+'] '+msg);};

function loopLesson(name,L){
  const used={};
  for(let i=0;i<N;i++){
    L.generate();
    let away=false,steps=0,total=null;
    for(;;){
      const e=L.step();
      if(e.broken){fail(name,'says "broken" while following the steps');break;}
      if(away&&CUBE.isSolved())break;
      if(total==null)total=e.total;
      if(e.reps!==steps){fail(name,'counts '+e.reps+' repetitions and they are '+steps);break;}
      if(++steps>total){fail(name,e.alg+' does not come back in '+total+' repetitions');break;}
      COACH.apply(e.plan);away=away||!CUBE.isSolved();
      // in the middle of a repetition it knows where you are
      const mid=L.step();
      if(mid.broken||mid.reps!==steps%total)fail(name,'lost after a whole repetition of '+e.alg);
    }
    if(steps!==total)fail(name,'came back after '+steps+' repetitions instead of '+total);
    used[L.step().alg]=total;
  }
  // half a repetition: the plan is the rest of it
  L.generate();const first=L.step();COACH.apply(first.plan.slice(0,2));
  const half=L.step();
  if(half.broken||half.plan.length!==first.plan.length-2)fail(name,'does not follow half a repetition');
  // the app opened again (a fresh coach), for each algorithm with a whole repetition and two turns of the next one done:
  // told which one it was (the save), it goes on with it; not told (a save from before), it finds one whose
  // repetitions the cube is on (two can share a cube) and its steps bring the cube back
  const algs=new Set();
  for(let i=0;i<N*10&&algs.size<Object.keys(used).length;i++){
    L.generate();const e=L.step();if(algs.has(e.alg))continue;algs.add(e.alg);
    COACH.apply(e.plan);COACH.apply(L.step().plan.slice(0,2));
    const snap=CUBE.snapshot(),was=L.step();
    {const o=fresh(),L2=o.COACH.LESSONS[name];o.CUBE.applySnap(snap);L2.resume(was.alg);const now=L2.step();
     if(now.broken||now.alg!==was.alg||now.reps!==was.reps||now.plan.length!==was.plan.length)fail(name,'opened again in the middle of '+was.alg+', it says '+(now.broken?'"broken"':now.alg+' '+now.reps));}
    {const o=fresh(),L2=o.COACH.LESSONS[name];o.CUBE.applySnap(snap);let now=L2.step(),k=0;const alg=now.alg;
     for(;!now.broken&&k<=now.total;k++){o.COACH.apply(now.plan);if(o.CUBE.isSolved())break;now=L2.step();}
     if(!o.CUBE.isSolved()||now.alg!==alg)fail(name,'opened again in the middle of '+was.alg+' with no saved algorithm, its steps do not bring the cube back');}
  }
  if(algs.size<Object.keys(used).length)fail(name,'opened again: only '+algs.size+' algorithms checked');
  console.log((errors?'✗':'✓')+' '+name+': '+N+' exercises; algorithms and repetitions '+JSON.stringify(used));
}

function quizLesson(name,L){
  const seen={};
  for(let i=0;i<N;i++){
    if(!L.generate()){fail(name,'could not generate a case');continue;}
    const q=L.step();
    if(!q.options||!q.options.includes(q.answer)){fail(name,'the answer is not among the options');continue;}
    const again=COACH.LESSONS[q.lesson].step(q.id);
    if(again.kind!==q.answer)fail(name,'the cube shows '+again.kind+' and the answer is '+q.answer);
    shapeCheck(name,q.answer);msgCheck(q.lesson,q.answer);
    seen[q.answer]=(seen[q.answer]||0)+1;
  }
  console.log((errors?'✗':'✓')+' '+name+': '+N+' cases '+JSON.stringify(seen));
}

// The referee: when you leave the plan of a guided step, the coach looks at the cube (COACH.mark and judge).
// From the cube where step «e» starts, it requires that:
//   · following the plan, the referee says you are on it, at that turn (or, at its end, that the step is done);
//   · the same turn made another way (three quarter turns the other way, two opposite faces in the other order, the two
//     layers that equal it) or by another amount (a half turn instead of a quarter, or the other way): the referee gives
//     a way on, and following it ends the step;
//   · a few turns before the end of a step that places a piece or takes one down, makes the CFOP cross or puts an F2L
//     pair in (found by trying every turn; in F2L, every turn but the white face's):
//       - every face turn that brings the goal closer gets a way on that ends the step, with no more turns than the
//         plan's (in F2L the way a person would take may have a turn or two more);
//       - a face turn that doesn't is never "another way" of yours (the recipes put back what their first turn moved
//         even when nothing there is in place, so a turn that does nothing could still fit in the plan's turns);
//   · after leaving the plan with a few turns of any kind, if the last one puts the piece in its place (or takes it
//     down) without losing anything that was in place, the step is done.
// Now and then the exercise goes on from one of those cubes: the lesson must end all the same (returns true).
const FACE_TURNS=['U','D','R','L','F','B'].flatMap(f=>[1,-1,2].map(n=>({f,n})));
const isInverse=(a,b)=>a.f===b.f&&(b.n===2?a.n===2:a.n===-b.n);
// The goal of a step, by its case (written here again, as the guides say it): a piece goes in → that piece in its place;
// a piece goes down → that piece in the yellow layer (the layer of the yellow center); both without losing anything
// that was in place. CFOP: the cross → its four edges in place; an F2L pair → the cross, the pair (the corner and its
// edge, the one lit) and the pairs that were in. null for the other cases.
const PUT_IN=/^(crossUp|crossFlipped|cornerRight|cornerFront|cornerOut|secondRight|secondLeft)$/,TAKE_DOWN=/^(crossTake|crossMiddle|take|secondTake)$/;
function goalOf(e,held){
  const keep=()=>held.every(CUBE.pieceSolved);
  const down=id=>{const y=CUBE.byId['0,-1,0'][0].p,p=CUBE.byId[id][0].p;return p[0]*y[0]+p[1]*y[1]+p[2]*y[2]===1;};
  const cross=()=>COACH.CROSS_EDGES.every(CUBE.pieceSolved);
  if(e.kind==='crossPlan')return cross;
  if(!e.id)return null;
  if(e.kind==='f2lPair')return ()=>cross()&&keep()&&CUBE.pieceSolved(e.id)&&CUBE.pieceSolved(e.focus[0]);
  if(PUT_IN.test(e.kind))return ()=>keep()&&CUBE.pieceSolved(e.id);
  if(TAKE_DOWN.test(e.kind))return ()=>keep()&&down(e.id);
  return null;
}
// Can goal be reached in d face turns or fewer (of «turns»), without starting with face «last»?
function reach(goal,d,last,turns=FACE_TURNS){
  if(goal())return true;
  if(!d)return false;
  for(const t of turns){if(t.f===last)continue;if(CUBE.withSnapshot(()=>{COACH.apply([t]);return reach(goal,d-1,t.f,turns);}))return true;}
  return false;
}
// The face where the white center is now (the cube may have been turned whole)
const whiteFace=()=>CUBE.FACE_OF[CUBE.key(CUBE.byId['0,1,0'][0].p)];
// Follows the way the referee gave (r) after «used» turns: true if the referee then says the step is done
function follow(mk,r,used){
  if(!r)return false;
  if(r.done)return true;
  const rest=r.plan.slice(r.i);
  if(!rest.length)return false;
  COACH.apply(rest);
  const z=COACH.judge(mk,used+rest.length,rest[rest.length-1]);
  return !!z&&!!z.done;
}
function otherWay(name,L,e,current,stats){
  const P=e.plan,mk=COACH.mark(name,e),start=CUBE.snapshot();
  const back=()=>CUBE.applySnap(start),txt=CUBE.seqText,say=m=>fail(name,'case "'+e.kind+'" ('+txt(P)+'): '+m);
  for(let j=0;j<=P.length;j++){
    back();COACH.apply(P.slice(0,j));
    const r=COACH.judge(mk,j,P[j-1]);
    const ok=!!r&&(r.done?j>0:r.i===j&&txt(r.plan)===txt(P));
    if(!ok){say('after '+j+' of its turns the referee says '+JSON.stringify(r&&{i:r.i,plan:r.plan&&txt(r.plan),done:r.done}));break;}
  }
  // the same turn made another way, or by another amount: the referee must give a way on that ends the step
  const sameTurn=(i,turns,what)=>{
    back();COACH.apply([...P.slice(0,i),...turns]);
    const used=i+turns.length,r=COACH.judge(mk,used,turns[turns.length-1]);
    if(!follow(mk,r,used))say(what+' ('+txt(turns)+' instead of '+txt([P[i]])+') gets no way on');
    stats.same++;
  };
  const quarters=P.map((m,i)=>i).filter(i=>P[i].n!==2);
  if(quarters.length){
    const i=quarters[rand(quarters.length)],m={f:P[i].f,n:-P[i].n};
    sameTurn(i,[m,m,m],'three quarter turns the other way');
    sameTurn(i,[rand(2)?m:{f:P[i].f,n:2}],'another amount');
  }
  const pairs=P.map((m,i)=>i).filter(i=>i+1<P.length&&CUBE.OPP[P[i].f]===P[i+1].f);
  if(pairs.length){
    const i=pairs[rand(pairs.length)];
    back();COACH.apply([...P.slice(0,i),P[i+1],P[i]]);
    const r=COACH.judge(mk,i+2,P[i]);
    if(!follow(mk,r,i+2))say(txt([P[i+1],P[i]])+' instead of '+txt([P[i],P[i+1]])+' gets no way on');
    stats.same++;
  }
  // (two layers: r turns like R, and against the centers it is L with the whole cube turned)
  {const i=rand(P.length);sameTurn(i,[{f:CUBE.OPP[P[i].f].toLowerCase(),n:P[i].n}],'two layers');}
  // a few turns before its end (in one step out of ten, four), every face turn: closer to the goal or not
  const goal=goalOf(e,mk.held);
  if(goal){
    const near=P.map((m,i)=>i).filter(i=>P.length-i<=(Math.random()<0.1?4:3));
    if(near.length){
      const i=near[rand(near.length)],left=P.length-i-1,f2l=e.kind==='f2lPair';
      back();COACH.apply(P.slice(0,i));
      const turns=f2l?FACE_TURNS.filter(t=>t.f!==whiteFace()):FACE_TURNS;
      // how far the goal is from here (the plan's turns at most)
      let d0=0;while(d0<P.length-i&&!reach(goal,d0,null,turns))d0++;
      for(const t of turns){
        // (the plan's turn, a half turn made as two quarters and a step back are followed by their letters)
        if(t.f===P[i].f&&(t.n===P[i].n||P[i].n===2)||i>0&&isInverse(t,P[i-1]))continue;
        const bad=CUBE.withSnapshot(()=>{
          COACH.apply([t]);
          const r=COACH.judge(mk,i+1,t);
          if(!(d0>0&&reach(goal,d0-1,t.f,turns))){
            stats.notCloser++;
            return r&&(r.how==='own'||r.done)?'it does not bring the goal closer and it is taken as another way':null;
          }
          stats.good++;
          if(!r)return 'it brings the goal closer and it asks to undo';
          if(!r.done&&!f2l&&r.plan.length-r.i>left)return 'its way on has '+(r.plan.length-r.i)+' turns and '+left+' are enough';
          return follow(mk,r,i+1)?null:'its way on does not end the step';
        });
        if(bad){say('after '+i+' turns, '+txt([t])+': '+bad);break;}
      }
    }
  }
  // leaving the plan: when your last turn puts the piece where the step wants it, the step is done
  let stay=false;
  for(let t=0;t<4&&!stay;t++){
    back();const pre=P.slice(0,rand(P.length));COACH.apply(pre);
    const extra=[];for(let k=1+rand(3);k>0;k--)extra.push(FACE_TURNS[rand(FACE_TURNS.length)]);
    const was=goal&&CUBE.withSnapshot(()=>{COACH.apply(extra.slice(0,-1));return goal();});
    COACH.apply(extra);
    stats.left++;
    if(!goal||was||!goal())continue;
    const r=COACH.judge(mk,pre.length+extra.length,extra[extra.length-1]);
    if(!r||!r.done){say('another way puts the piece where the step wants it ('+txt(extra)+') and the step is not done');continue;}
    stats.accepted++;stay=Math.random()<0.25;
  }
  if(!stay)back();
  return stay;
}

for(const name of Object.keys(COACH.LESSONS)){
  const L=COACH.LESSONS[name];
  if(L.loop){loopLesson(name,L);continue;}
  if(L.quiz){quizLesson(name,L);continue;}
  const MAX_STEPS=L.maxSteps||80;
  const stats={steps:0,withAlt:0,altUsed:0,turned:0,same:0,good:0,notCloser:0,left:0,accepted:0,kinds:{}};
  for(let i=0;i<N;i++){
    if(!L.generate()){fail(name,'could not generate an exercise');continue;}
    if(METHODS.stage(L.method)!==L.stage)fail(name,'the exercise starts at stage '+METHODS.stage(L.method)+' and it should be '+L.stage);
    if(!L.step().plan)fail(name,'the generated exercise is already solved');
    let current=null,n=0,lastStage=-1;
    for(;;){
      // now and then the whole cube is turned (the centers move): the lesson must go on as if nothing happened
      if(Math.random()<0.15){CUBE.apply(COACH.HOLDS[1+rand(COACH.HOLDS.length-1)].seq);stats.turned++;}
      const e=L.step(current);
      if(e.broken){fail(name,'says "broken" in an exercise that followed the steps');break;}
      if(e.done)break;
      if(!e.plan||!e.plan.length){fail(name,'step without turns: '+JSON.stringify(e));break;}
      if(++n>MAX_STEPS){fail(name,'does not end in '+MAX_STEPS+' steps');break;}
      if(e.stage!=null){if(e.stage<lastStage)fail(name,'went back from stage '+lastStage+' to '+e.stage);lastStage=e.stage;}
      stats.steps++;stats.kinds[e.kind]=(stats.kinds[e.kind]||0)+1;msgCheck(e.lesson||name,e.kind);
      shapeCheck(name,e.kind);
      // (in one step out of four; in a whole solve, with its many steps, one out of twenty)
      if(Math.random()<(L.solve?0.05:0.25)&&otherWay(name,L,e,current,stats))continue;
      const routes=[e.plan,...(e.alt||[])];
      if(e.alt&&e.alt.length)stats.withAlt++;
      // each route, on its own, must keep the invariant starting from this same cube
      const snap=CUBE.snapshot(),before=L.pieces().filter(CUBE.pieceSolved);
      routes.forEach((r,k)=>{
        groupCheck(name,e.kind,r);
        COACH.apply(r);
        for(const id of before)if(!CUBE.pieceSolved(id)){fail(name,(k?'alternative route':'plan')+' of case "'+e.kind+'" takes piece '+id+' out of its place: '+CUBE.seqText(r));break;}
        CUBE.applySnap(snap);
      });
      const k=rand(routes.length);if(k>0)stats.altUsed++;
      COACH.apply(routes[k]);current=e.id;
    }
    if(METHODS.stage(L.method)<=L.stage)fail(name,'when finished, stage '+(L.stage+1)+' is not complete');
  }
  console.log((errors?'✗':'✓')+' '+name+': '+N+' exercises, '+(stats.steps/N).toFixed(1)+' steps each; whole cube turned '+stats.turned+' times; steps with alternative routes: '+stats.withAlt+', alternatives used: '+stats.altUsed+'; referee: '+stats.same+' same turns made another way, '+stats.good+' turns closer to the goal, '+stats.notCloser+' not closer, left the plan '+stats.left+' times, done '+stats.accepted+'; cases '+JSON.stringify(stats.kinds));
}
// The groups of turns of each algorithm add up to its length
for(const [n,A] of Object.entries(ALGORITHMS.layers))
  if(A.groups&&A.groups.reduce((a,b)=>a+b,0)!==CUBE.parseSeq(A.seq).length)fail('algorithms',n+': its groups do not add up to its turns');
// The methods the app offers: always the default one, and never a draft (the tests still go through every lesson)
if(!METHODS.OPEN.includes(METHODS.DEFAULT))fail('methods','the default method is not offered');
for(const id of METHODS.OPEN)if(METHODS.ALL[id].draft)fail('methods',id+' is a draft and the app offers it');
console.log(errors?'\n'+errors+' errors':'\nAll good');
process.exit(errors?1:0);
