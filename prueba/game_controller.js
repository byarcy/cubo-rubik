/* game_controller.js · The bridge: input (pointer, buttons, keyboard), the Challenge clock and counters,
   Practice mode, saving, easter egg and main loop.
   Uses CUBE (cube_logic.js), COACH (coach.js) and GraphicsEngine (graphics_engine.js). */

// Debug mode: scrambling only messes up 1 turn (to quickly test the ending and the easter egg).
// Turn it on here or by opening the page with ?debug=true
const DEBUG_FLAG=false;

(function(){
const $=id=>document.getElementById(id);
// Shows any error on screen, so it can be reported. It is set up before anything else, so it also works
// when the translations can't be loaded (then it uses the module's fallback text, in English).
function showErr(msg){
  let b=document.getElementById('errbar');
  if(!b){b=document.createElement('div');b.id='errbar';b.setAttribute('role','alert');document.body.appendChild(b);}
  b.textContent=msg;
}
window.addEventListener('error',e=>{
  const msg=e.message||'?';
  showErr(I18N.isReady()?I18N.t('err.generic',{msg}):I18N.FALLBACK.generic.replace('{msg}',msg));
});
// Texts: everything the user sees comes from locales/*.json by key. tr = plain text; trh = markup for innerHTML
// (only <b> and <small> survive); esc = escapes a translated piece before putting it inside trh's parameters.
const tr=I18N.t,trh=I18N.html,esc=I18N.escape;
// Nothing is drawn until the texts are loaded
I18N.init().then(start,()=>showErr(I18N.FALLBACK.load));
function start(){
{const t=document.createElement('canvas');if(!(t.getContext('webgl')||t.getContext('experimental-webgl'))){
  showErr(tr('err.webgl'));
  return;
}}
const DEBUG=DEBUG_FLAG||new URLSearchParams(location.search).get('debug')==='true';
const SCR=n=>DEBUG?1:n;
const KEY='cuboRubik.byarcy.v1'+(DEBUG?'.debug':'');
if(DEBUG){const l=document.querySelector('.logo');if(l){const s=document.createElement('span');s.className='debugtag';s.textContent='DEBUG';l.append(' ',s);}}

const {MOVES,FACE_OF,FACE_DIR,OPP,key,nz,isSolved,snapshot}=CUBE;
const LOOK=GraphicsEngine.LOOK,COLHEX=LOOK.faces;
const stage=$('stage');
const G=GraphicsEngine.createScene(stage);
const {canvas,scene,camera,container,camDir,rightW,upT,cubies,stickerMats,STICKER_GLOW,orientFrom,markDirty,normAng,animView,viewStart,viewDrag,viewTwist,turnView,stopSway,resize}=G;
const V=a=>new M3.Vector3(a[0],a[1],a[2]);

// ================= The cube in the scene =================
// 2×2: pieces are 1.5 times bigger, so the cube is the same size as the 3×3
let SC=1,OFF=1;
const piTex=(()=>{
  const c=document.createElement('canvas');c.width=c.height=128;
  const x=c.getContext('2d');x.fillStyle='rgba(10,6,20,1)';
  x.font='bold 92px Georgia, serif';x.textAlign='center';x.textBaseline='middle';x.fillText('π',64,70);
  return new M3.CanvasTexture(c);
})();
const piMats=G.decalMats;
function buildCube(){
  const size=CUBE.size,pieces=[];
  SC=size===2?1.5:1;OFF=size===2?0.75:1;
  CUBE.forEachPiece(p=>pieces.push({p,id:key(p)}));
  G.buildCube({pieces,scale:SC,offset:OFF,
    colorOf:d=>G.faceColors()[FACE_OF[key(d)]],
    // Easter egg: faint π only on the white center
    decalOf:p=>(size===3?nz(p)===1&&p[1]===1:key(p)==='1,1,1')?piTex:null});
  focusId=undefined;focusMats=[];
}
const syncGroup=g=>G.syncGroup(g,CUBE.frameOf(g.userData.id));
function syncFromLogic(){cubies.forEach(syncGroup);G.setCoreFrame(CUBE.frame());markDirty();}
function applySnap(s){CUBE.applySnap(s);syncFromLogic();}

// ================= Animation and queue =================
let queue=[],busy=false,scrambling=false;
function rotateLayer(f,dir,dur,done){
  // any turn of the table: a face, a middle layer, two layers or the whole cube
  const {a,layers,s}=CUBE.TURNS[f];const sg=s*dir;
  CUBE.quarter(f,dir);
  G.animateLayer(a,layers,sg*Math.PI/2,dur,syncGroup,done);
}
function enqueue(f,n,dur){if(exploded)return;(n===2?[1,1]:[n]).forEach(d=>queue.push({f,d,dur}));pump();}
function pump(){
  if(busy)return;
  if(!queue.length){
    if(scrambling){scrambling=false;afterScramble();}
    afterMoves();return;
  }
  busy=true;
  const q=queue.shift();
  rotateLayer(q.f,q.d,q.dur,()=>{busy=false;pump();});
}

// ================= Game state =================
// mode: 'challenge' or 'practice'; each one keeps its own cube in modeStates
let mode='challenge',hist=[];
let modeStates={challenge:null,practice:null};
const challenge={state:'idle',base:0,start:0,moves:0,best:null};
let helpOpen=false,drawerOpen=false,pickerOpen=false;
// The "Drag a face…" hint goes away once you have turned a face and the whole cube
let tipDone=false,tipFace=false,tipView=false,glossTimer=0;

function challengeTime(){return challenge.state==='running'?challenge.base+performance.now()-challenge.start:challenge.base;}
function fmt(ms){
  ms=Math.max(0,ms);
  const m=Math.floor(ms/60000),s=Math.floor(ms/1000)%60,cs=Math.floor(ms/10)%100;
  return String(m).padStart(2,'0')+':'+String(s).padStart(2,'0')+'.'+String(cs).padStart(2,'0');
}
// Which face of the cube each letter is, according to how it looks now (U is always the face you see on top)
function viewMap(){
  const wn={};
  for(const f in FACE_DIR)wn[f]=V(FACE_DIR[f]).applyQuaternion(container.quaternion);
  const pick=(ref,ex)=>{let b=null,bv=-2;for(const f in wn){if(ex.includes(f))continue;const v=wn[f].dot(ref);if(v>bv){bv=v;b=f;}}return b;};
  const F=pick(camDir,[]);
  const U=pick(upT,[F,OPP[F]]);
  const R=pick(rightW,[F,OPP[F],U,OPP[U]]);
  return {F,B:OPP[F],U,D:OPP[U],R,L:OPP[R]};
}
function canInput(){return !helpOpen&&!scrambling&&!exploded&&!resetAnim&&!inside&&!opened&&!calm&&!(mode==='challenge'&&challenge.state==='paused');}

function userTurn(f,n){
  lastTouch=performance.now();
  if(!canInput())return;
  // recognizing a case: the cube stays as it is (you can still look at it from every side)
  if(mode==='practice'&&lessonDef().quiz){showTipFor($('practiceMsg'),tr('quiz.noTurns'));return;}
  if(practiceWait({f,n}))return;
  if(mode==='challenge'){
    if(challenge.state==='ready'){challenge.state='running';challenge.start=performance.now();challenge.base=0;challenge.moves=0;}
    if(challenge.state==='running')challenge.moves++;
  }
  hist.push({f,n});
  if(mode==='practice')practiceMove({f,n});
  if(!tipDone){tipFace=true;tipDone=tipView;}
  enqueue(f,n,200);
  updateUI();
}
// A turn named as you see the cube now (the turns menu), made on the cube's own faces:
//   R…  a face · r…  that face and the middle layer next to it · M E S  a middle layer, turning like L, D and F
//   x y z  the whole cube, like R, U and F: the view turns, not the pieces (so lessons and stages don't notice)
const SLICE_LIKE={M:'L',E:'D',S:'F'};
// the middle layer that turns like each face, and in which direction (M turns like L, E like D, S like F)
const SLICE_OF={L:['M',1],R:['M',-1],D:['E',1],U:['E',-1],F:['S',1],B:['S',-1]};
function userTurnView(letter,n){
  if(G.viewAnim)return;
  if('xyz'.includes(letter))return rotateView(letter,n);
  const vm=viewMap();
  if(SLICE_LIKE[letter]){const [f,s]=SLICE_OF[vm[SLICE_LIKE[letter]]];return userTurn(f,n===2?2:n*s);}
  if(letter!==letter.toUpperCase())return userTurn(vm[letter.toUpperCase()].toLowerCase(),n);
  userTurn(vm[letter],n);
}
// x, y, z: a quarter (or half) turn of the whole cube around the face on your right, on top or in front
function rotateView(letter,n){
  if(!canInput())return;
  const vm=viewMap(),face={x:vm.R,y:vm.U,z:vm.F}[letter];
  const axis=V(FACE_DIR[face]).applyQuaternion(container.quaternion).normalize();
  const w=new M3.Quaternion().setFromAxisAngle(axis,-Math.PI/2*(n===2?2:n));
  userMovedView=true;lookedAround=quizSided();stopSway();
  animView(0,0,w.multiply(container.quaternion.clone()),n===2?420:300);
}
// Practice: a turn or undo that comes while the cube is still turning waits until it is at rest (afterMoves), so the
// coach has read the cube after the turns before it. The turns menu and undo can be tapped faster than a turn lasts;
// dragging a face can't (a drag starts only with the cube at rest).
const waiting=[];
function practiceWait(a){
  if(mode!=='practice'||!(busy||queue.length))return false;
  if(waiting.length<4)waiting.push(a);
  return true;
}
function undo(){
  if(!canInput())return;
  if(practiceWait({undo:true}))return;
  const m=hist.pop();if(!m)return;
  if(mode==='practice')practiceMove({f:m.f,n:m.n===2?2:-m.n});
  enqueue(m.f,m.n===2?2:-m.n,200);
  updateUI();
}
function scramble(n){
  if(scrambling||busy||exploded)return;
  scrambling=true;hist=[];earned=false;armed=true;
  for(const m of CUBE.genScramble(n))(m.n===2?[1,1]:[m.n]).forEach(q=>queue.push({f:m.f,d:q,dur:55}));
  if(mode==='challenge'){challenge.state='scrambling';challenge.base=0;challenge.moves=0;}
  updateUI();pump();
}
function afterScramble(){
  if(mode==='challenge'){challenge.state='ready';challenge.base=0;challenge.moves=0;}
}
function afterMoves(){
  // Easter egg: only when the cube was solved with your own turns
  // Only counts if the cube had been scrambled: that way the message and the easter egg appear once per solve
  const nowSolved=isSolved();let justSolved=false;
  if(armed&&nowSolved&&hist.length>0){armed=false;earned=true;justSolved=true;}
  if(!nowSolved)earned=false;
  let rec=false;
  // (paused too: a turn made just before the pause, for example right before leaving the app, ends after it)
  if(mode==='challenge'&&(challenge.state==='running'||challenge.state==='paused')&&nowSolved){
    challenge.base=challengeTime();challenge.state='done';
    if(challenge.best==null||challenge.base<challenge.best){challenge.best=challenge.base;rec=true;}
  }
  if(justSolved)celebrate(mode==='challenge'&&challenge.state==='done'?fmt(challenge.base)+(rec?' · '+tr('celebrate.record'):''):'');
  if(mode==='practice')practiceAfter();
  updateUI();save();
  // the next turn that waited for the cube to stop (each one starts a turn, and its end comes back here)
  if(mode!=='practice')waiting.length=0;
  while(waiting.length&&!busy&&!queue.length){const a=waiting.shift();if(a.undo)undo();else userTurn(a.f,a.n);}
}

// Message when the cube is completed: neon text and a ring of light
function celebrate(sub){
  const m=$('solvedMsg'),r=$('solvedRing');
  m.innerHTML=trh('celebrate.well')+(sub?'<small></small>':'');if(sub)m.querySelector('small').textContent=sub;
  [m,r].forEach(el=>{el.classList.remove('go');void el.offsetWidth;el.classList.add('go');});
  ensureAudio();
}

// ================= Practice mode =================
function startPractice(){setMode('practice');}
// Switches between Challenge and Practice; each mode keeps its own cube
function setMode(m){
  if(m===mode||helpOpen||busy||queue.length||scrambling||resetAnim)return;
  if(exploded){whenAssembled(()=>setMode(m));return;}
  if(m==='practice'&&CUBE.size!==3){setSize(3);if(CUBE.size!==3)return;}
  modeStates[mode]=snapshot();
  if(challenge.state==='running'){challenge.base=challengeTime();challenge.state='paused';}
  mode=m;openDrawer(false);cancelPress();hist=[];waiting.length=0;earned=false;armed=false;
  if(m==='practice'){
    applySnap(modeStates.practice);
    resetExercise();
    if(practice.resume){if(lessonDef().resume)lessonDef().resume(practice.resume);practice.resume=null;}
    // no saved exercise (or already finished, or a case to recognize, which isn't saved): a new one is prepared
    if(lessonDef().quiz||!modeStates.practice||!lessonDef().step().plan){lessonDef().generate();syncFromLogic();}
    practicePlan();startQuiz();practiceView();
  }else{
    applySnap(modeStates.challenge);armed=!isSolved();
    animView(0,0,new M3.Quaternion(),450);
  }
  updateUI();save();
}

// ---- Lessons (white cross, white corners) ----
// lesson: which one is open · completed: finished exercises of each one
// level: 1 guided (piece, slot, arrow and turns) · 2 piece and slot only · 3 no help
// target: piece to move · plan: turns of this step · i: how many you have done · wrong: extra turns that must be undone
// (judging: they wait for the referee, who looks at the cube when it stops: COACH.judge) · mark, markHist: the cube as
// the step started and how many turns of yours there were then · lastTurn: your last turn, as it was made (an undo too)
// Also, per exercise: stageAt (the stage being worked on, for the bar) · sub (whose case the step is: in Full solve and
// Recognize, one of the seven lessons) · yellowUp (how to show it) · info (repeat: repetitions done and total)
// · okHist (how many turns of yours there were the last time the coach was happy: see holdStep) · away (repeat: the cube
//   left solved)
// · hint, hintKey, hints (Full solve: help asked for the current step, which step, and how many in the exercise)
// · resume (Repeat: the saved algorithm, until Practice is opened)
// · quiz (Recognize: {answer, options, chosen})
// method: the solving method in use (METHODS); completed: exercises done, per method and per lesson
const practice={method:METHODS.DEFAULT,lesson:'cross',level:1,completed:{},target:null,kind:null,face:null,plan:[],alt:[],breaks:[],i:0,wrong:[],judging:false,mark:null,markHist:0,lastTurn:null,finished:false,
  stageAt:0,sub:null,yellowUp:false,info:null,okHist:0,away:false,resume:null,hint:0,hintKey:null,hints:0,quiz:null,score:{right:0,total:0}};
const lessonDef=()=>COACH.LESSONS[practice.lesson];
// The method in use, and the exercises done in each of its lessons
const method=()=>METHODS.get(practice.method);
const methodLessons=m=>[...m.lessons,...m.more];
function doneIn(){
  const c=practice.completed,id=practice.method;
  if(!c[id])c[id]=Object.fromEntries(methodLessons(method()).map(l=>[l,0]));
  return c[id];
}
// The lesson whose case is shown now (for the messages)
const stepLesson=()=>practice.sub||practice.lesson;
// The help shown, as the three levels: 1 guided, 2 piece and slot, 3 nothing. In Full solve it depends on the hints
// asked for (none · which piece · where it goes · the turns); in Recognize, the piece and slot are shown.
function lvl(){
  if(lessonDef().solve)return [3,2,2,1][practice.hint];
  if(lessonDef().quiz)return 2;
  return practice.level;
}
function resetExercise(){
  practice.target=null;practice.finished=false;practice.away=false;practice.okHist=0;
  practice.hint=0;practice.hintKey=null;practice.hints=0;practice.quiz=null;
}
// true if you moved the view yourself (fingers or cube button) during the current step: then the app leaves it alone
// until the step ends
let userMovedView=false;
// The texts of each lesson are in the languages: lesson.<lesson>.title / .done / .complete / .free
function setLesson(l){
  if(l===practice.lesson||!COACH.LESSONS[l]||busy||queue.length||scrambling||resetAnim||exploded)return;
  practice.lesson=l;newExercise();
}
const isInverse=(a,b)=>a.f===b.f&&(b.n===2?a.n===2:a.n===-b.n);
// Is turn m the plan's turn s (a half turn can also be made as two quarter turns)?
const matches=(s,m)=>!!s&&m.f===s.f&&(m.n===s.n||s.n===2);
// Keeps track of the guided step with each turn of yours (and each undo)
function practiceMove(m){
  if(lvl()!==1||practice.finished)return;
  practice.lastTurn=m;
  const D=practice.wrong;
  if(D.length){if(isInverse(m,D[D.length-1]))D.pop();else D.push(m);practice.judging=true;return;}
  // on the first turn any of the equivalent routes is fine; from there that one is followed
  if(practice.i===0&&!matches(practice.plan[0],m)){
    const alternative=practice.alt.find(a=>matches(a[0],m));
    if(alternative){practice.plan=alternative;practice.alt=[];practice.breaks=COACH.groupStarts(alternative);}
  }
  const P=practice.plan,i=practice.i;
  const expected=P[i];
  if(expected&&m.f===expected.f&&m.n===expected.n){practice.i++;return;}
  // a half turn made as two quarter turns, in either direction
  if(expected&&m.f===expected.f&&expected.n===2&&m.n!==2){P.splice(i,1,{f:m.f,n:m.n},{f:m.f,n:m.n});practice.breaks=practice.breaks.map(b=>b>i?b+1:b);practice.i++;return;}
  if(i>0&&isInverse(m,P[i-1])){practice.i--;return;}
  // after finishing the step any turn is fine: the coach looks at the cube again
  if(i>=P.length)return;
  // another turn: the referee judges it when the cube stops (practiceAfter)
  D.push(m);practice.judging=true;
}
// Asks the coach what is next; returns true if the piece changed
function practicePlan(){
  // a new step starts: if you had moved the view, from now on the app may arrange it again if needed
  userMovedView=false;
  let e=lessonDef().step(practice.target);
  const before=practice.target;
  // repeat: the exercise ends when the cube comes back after leaving, at the end of the last repetition (undoing back
  // to the start also leaves it solved, and that is not it)
  if(lessonDef().loop){
    const I=practice.info;
    if(!isSolved())practice.away=true;else if(practice.away&&I&&I.reps===I.total-1)e={done:true};
  }
  practice.plan=e.plan||[];practice.alt=e.alt||[];practice.i=0;practice.wrong=[];
  // where each group of turns starts (the guides teach the algorithms in groups)
  practice.breaks=COACH.groupStarts(practice.plan);
  practice.kind=e.broken?'broken':e.done?'done':e.kind;practice.face=e.face||null;practice.focusIds=e.focus||null;
  // slot: a fixed spot to frame (lesson 7); keepView: the guide says to keep the same side facing you
  practice.slot=e.slot||null;practice.keepView=!!e.keepView;
  practice.stageAt=e.stage!=null?e.stage:lessonDef().stage;practice.sub=e.lesson||null;
  practice.yellowUp='yellowUp' in e?!!e.yellowUp:!!lessonDef().yellowUp;
  practice.info=e.total?{reps:e.reps,total:e.total,alg:e.alg}:practice.info;
  if(!e.broken)practice.okHist=hist.length;
  // the cube as the step starts, to tell later whether another way of yours got there too
  practice.mark=e.plan&&!e.broken?COACH.mark(practice.lesson,e):null;practice.markHist=hist.length;practice.judging=false;
  if(e.id)practice.target=e.id;
  else if(practice.sub)practice.target=null;     // full solve: a last-layer step has no piece
  // full solve: the hints are for one step (the same piece, or the same last-layer stage); a new step starts without help
  if(lessonDef().solve&&!e.done){const k=e.stage+'|'+(e.id||'');if(k!==practice.hintKey){practice.hint=0;practice.hintKey=k;}}
  if(e.done){practice.target=null;if(!practice.finished){practice.finished=true;doneIn()[practice.lesson]++;celebrate(tr('lesson.'+practice.lesson+'.done'));}}
  return !!e.id&&e.id!==before;
}
// With less help, an algorithm takes the solved part apart for a few turns and puts it back. Meanwhile the coach
// keeps the step it had (no "it came apart" message, the stage bar doesn't drop), unless it lasts longer than the
// method's longest algorithm: then it shows what is really there. Turns are counted net since the coach was last happy
// (an undo takes one back); with fewer turns than then, you went back past that point and the coach reads the cube.
function holdStep(){
  const d=hist.length-practice.okHist;
  if(d<0||d>holdLimit())return false;
  const e=lessonDef().step(practice.target);
  return !!e.broken||(e.stage!=null&&e.stage<practice.stageAt);
}
// The longest algorithm of the method in quarter turns (a half turn is two), plus room for a slip; 10 at least
function holdLimit(){
  const C=holdLimit.cache||(holdLimit.cache={}),id=practice.method;
  if(!(id in C)){
    let max=0;
    for(const a of Object.values(ALGORITHMS[id]||{}))max=Math.max(max,CUBE.parseSeq(a.seq).reduce((t,m)=>t+(m.n===2?2:1),0));
    C[id]=Math.max(10,max+2);
  }
  return C[id];
}
// With the cube at rest: if you are not in the middle of a step, the coach looks at the cube again
function practiceAfter(){
  const judging=practice.judging;practice.judging=false;
  if(practice.finished||lessonDef().quiz)return;
  if(lvl()===1&&(practice.wrong.length||(practice.i>0&&practice.i<practice.plan.length))){
    // in the middle of the plan, following it: nothing to look at
    if(!practice.wrong.length||!judging)return;
    // you left the plan: the referee looks at the cube. On the way of one of the step's routes, or a turn that brings
    // the goal closer → the step goes on along it; the step done → the coach looks at the cube again.
    const r=COACH.judge(practice.mark,hist.length-practice.markHist,practice.lastTurn);
    if(r&&r.plan){
      practice.plan=r.plan;practice.i=r.i;practice.breaks=r.breaks;practice.alt=[];practice.wrong=[];
      // (no note in the middle of a turn, D' where it said D goes on with D2, or with more turns in all than the plan's)
      if(r.how==='own'||r.how==='route'&&r.i>0)otherWay();
      return;
    }
    // none of its ways: in the middle of the step, undo (even if nothing was lost: a turn that leads nowhere is not
    // another way); before starting it, the coach looks at the cube again
    if(!r&&practice.i>0)return;
    if(r)otherWay();
  }
  if(lvl()>1&&holdStep())return;
  const changed=practicePlan();
  // the cube turns by itself only if the piece changed or the face to turn is hidden (and you did not move the view)
  if(!practice.finished&&lvl()<3&&!practice.keepView&&(changed||(lvl()===1&&!userMovedView&&!practiceFacesVisible())))practiceView();
}
// A short note: your turns were not the plan's, and they are fine
function otherWay(){showTipFor($('practiceMsg'),tr('msg.otherWay'),2200);}
function newExercise(){
  if(helpOpen||busy||queue.length||scrambling||resetAnim||exploded)return;
  if(!lessonDef().generate())return;
  syncFromLogic();hist=[];waiting.length=0;earned=false;armed=false;
  resetExercise();practicePlan();startQuiz();practiceView();
  updateUI();save();
}
// Recognize: the case to answer, and its option buttons
function startQuiz(){
  const box=$('quizOptions');box.textContent='';
  if(!lessonDef().quiz)return;
  const q=lessonDef().step();
  // (no case: none could be prepared; the button for a new exercise tries again)
  if(!q.options)return;
  practice.quiz={answer:q.answer,options:q.options,chosen:null};
  for(const kind of q.options){
    const b=document.createElement('button');b.dataset.kind=kind;b.textContent=tr('case.'+kind);
    b.onclick=()=>answerQuiz(kind);box.appendChild(b);
  }
  box.style.gridTemplateColumns='repeat('+q.options.length+',minmax(0,1fr))';
}
function answerQuiz(kind){
  const q=practice.quiz;if(!q||q.chosen)return;
  q.chosen=kind;practice.score.total++;
  if(kind===q.answer){practice.score.right++;doneIn()[practice.lesson]++;}
  updateUI();save();
}
// Full solve: each tap shows one more hint for this step (which piece → where it goes → the turns)
function askHint(){
  if(!lessonDef().solve||practice.finished||practice.hint>=3||busy||queue.length||scrambling)return;
  // the step is read again from the cube as it is now (unless you are in the middle of an algorithm)
  if(!holdStep())practicePlan();else{practice.i=0;practice.wrong=[];}
  practice.hint++;practice.hints++;
  practiceView();
  updateUI();save();
}
// Lesson view: white on top (as in the guide), with the faces to turn, the piece and its slot facing you
// The last-layer lessons turn the cube over, as the guide does: yellow on top
const YELLOW_UP=new M3.Quaternion().setFromAxisAngle(new M3.Vector3(0,0,1),Math.PI);
function practiceView(){
  userMovedView=false;
  const axis=new M3.Vector3(0,1,0),q=new M3.Quaternion(),goal=new M3.Vector3(1,0,1),dirs=[];
  const base=practice.yellowUp?YELLOW_UP:new M3.Quaternion();
  for(const m of practice.plan)if(m.f!=='U'&&m.f!=='D')dirs.push([FACE_DIR[m.f],1]);
  if(practice.target)dirs.push([CUBE.byId[practice.target][0].p,1],[practice.target.split(',').map(Number),0.6]);
  if(practice.slot)dirs.push([practice.slot.split(',').map(Number),1]);
  let y=G.yaw,bestScore=-1e9;
  for(let k=0;k<4;k++){
    const a=k*Math.PI/2;q.setFromAxisAngle(axis,a).multiply(base);
    let s=-0.01*Math.abs(normAng(a-G.yaw));
    for(const [d,w] of dirs)s+=w*V(d).applyQuaternion(q).dot(goal);
    if(s>bestScore){bestScore=s;y=a;}
  }
  if(lessonDef().quiz)quizView={y,base:base.clone()};
  animView(y,0,base,500);
}
// Recognize: the answers of some lessons name a side (white to the right, goes up to the left) as the question shows
// the cube. You can turn it to look, and when you let go it comes back to the question's view, so the sides of the
// answers are always the ones on the screen.
const SIDED=['cross','corners','secondLayer'];
let quizView=null,lookedAround=false;
const quizSided=()=>!!(lessonDef().quiz&&practice.quiz&&!practice.quiz.chosen&&SIDED.includes(stepLesson()));
function quizBack(){
  if(!lookedAround)return;
  lookedAround=false;
  if(quizSided()&&quizView)animView(quizView.y,0,quizView.base,450);
}
// Can all the faces to turn in this step be seen now? (the bottom face counts: its arrow sits on the visible sides)
function practiceFacesVisible(){
  const vm=viewMap(),vis=[vm.U,vm.F,vm.R,vm.D];
  return practice.plan.every(m=>vis.includes(m.f));
}

// ---- Aids drawn on the cube: focused piece, slot frame and turn arrow ----
let focusId,focusMats=[];
// Dims all the stickers except those of the pieces "id" (several separated by "|"; null = everything normal)
function setFocus(id){
  if(id===focusId)return;
  const ids=id?id.split('|'):[];
  focusId=id;focusMats=[];
  for(const g of cubies){
    const on=!id||ids.includes(g.userData.id);
    for(const ch of g.children){
      if(!ch.userData.st)continue;
      const mt=ch.material;
      if(mt.userData.hex==null){const c=mt.color;mt.userData.hex=(Math.round(c.r*255)<<16)|(Math.round(c.g*255)<<8)|Math.round(c.b*255);}
      const k=on?1:0.3;
      for(const c of [mt.color,mt.emissive]){c.setHex(mt.userData.hex);c.r*=k;c.g*=k;c.b*=k;}
      if(g.userData.id===ids[0])focusMats.push(mt);
    }
  }
  markDirty();
}
function drawTexture(fn){
  const c=document.createElement('canvas');c.width=c.height=256;
  fn(c.getContext('2d'));return new M3.CanvasTexture(c);
}
// Circular arrow, clockwise (mirrored = counter-clockwise)
const arrowTex=mirrored=>drawTexture(x=>{
  if(mirrored){x.translate(256,0);x.scale(-1,1);}
  x.lineCap='round';x.lineJoin='round';
  const a0=-Math.PI*0.8,a1=Math.PI*0.55,r=82,ex=128+r*Math.cos(a1),ey=128+r*Math.sin(a1);
  const tx=-Math.sin(a1),ty=Math.cos(a1),nx=Math.cos(a1),ny=Math.sin(a1);
  const drawStroke=(w,col,p)=>{
    x.strokeStyle=x.fillStyle=col;x.lineWidth=w;
    x.beginPath();x.arc(128,128,r,a0,a1);x.stroke();
    x.beginPath();x.moveTo(ex+tx*(44+p),ey+ty*(44+p));x.lineTo(ex+nx*(34+p)-tx*4,ey+ny*(34+p)-ty*4);x.lineTo(ex-nx*(34+p)-tx*4,ey-ny*(34+p)-ty*4);x.closePath();x.fill();
  };
  drawStroke(34,'rgba(13,2,33,.92)',10);drawStroke(16,'#00e5ff',0);
});
const frameTex=drawTexture(x=>{
  const rr=(m,w,col)=>{
    const a=m,b=256-m,r=34;
    x.strokeStyle=col;x.lineWidth=w;x.beginPath();
    x.moveTo(a+r,a);x.arcTo(b,a,b,b,r);x.arcTo(b,b,a,b,r);x.arcTo(a,b,a,a,r);x.arcTo(a,a,b,a,r);x.closePath();x.stroke();
  };
  rr(22,30,'rgba(13,2,33,.9)');rr(22,14,'#ff2e97');
});
const ZV=new M3.Vector3(0,0,1);
function makeMark(tex,size){
  const m=new M3.Mesh(new M3.PlaneGeometry(size,size),new M3.MeshBasicMaterial({map:tex,transparent:true,opacity:1,depthWrite:false}));
  m.material.side=2;m.visible=false;m.material.visible=false;m.renderOrder=5;container.add(m);return m;
}
// Straight arrow for the bottom layer (it can't be seen from above): it is stuck on the bottom row of the visible faces
const straightArrowTex=drawTexture(x=>{
  x.lineCap='round';x.lineJoin='round';
  const drawStroke=(w,col,p)=>{
    x.strokeStyle=x.fillStyle=col;x.lineWidth=w;
    x.beginPath();x.moveTo(34,128);x.lineTo(176,128);x.stroke();
    x.beginPath();x.moveTo(226+p,128);x.lineTo(148-p/2,64-p);x.lineTo(148-p/2,192+p);x.closePath();x.fill();
  };
  drawStroke(34,'rgba(13,2,33,.92)',10);drawStroke(16,'#00e5ff',0);
});
const arrows=[makeMark(arrowTex(false),2.5),makeMark(arrowTex(true),2.5)],frames=[0,1,2].map(()=>makeMark(frameTex,1)),arrowsD=[makeMark(straightArrowTex,1.9),makeMark(straightArrowTex,1.9)];
// How much a face of the cube looks at you now (1 head-on; 0.25 or less: you can't really see it)
const facing=f=>V(FACE_DIR[f]).applyQuaternion(container.quaternion).dot(camDir);
// A layer whose face can't be seen (at the bottom of the view, at the back or on the hidden side) gets straight arrows:
// on each visible face around it, along that layer's row, pointing where its pieces move with the turn g.
function arrowD(g){
  let k=0;
  if(g){
    const [a,layer,sign]=MOVES[g.f],s=sign*(g.n===-1?-1:1),ax=[0,0,0];ax[a]=1;
    for(const f in FACE_DIR){
      const n=FACE_DIR[f];
      if(n[a]!==0||facing(f)<0.25||k>=2)continue;
      // the pieces move along s·(axis × n)
      const m=arrowsD[k++],t=new M3.Vector3().crossVectors(V(ax),V(n)).multiplyScalar(s);
      m.quaternion.setFromRotationMatrix(new M3.Matrix4().makeBasis(t,new M3.Vector3().crossVectors(V(n),t),V(n)));
      const out=G.sideOut(layer);m.position.set(n[0]*out+ax[0]*layer,n[1]*out+ax[1]*layer,n[2]*out+ax[2]*layer);
      m.visible=m.material.visible=true;
    }
  }
  for(;k<2;k++)arrowsD[k].visible=arrowsD[k].material.visible=false;
}
// The arrows of turn g (null: none): the round one on its face if you can see it, else the straight ones around it.
// While you turn the cube they are placed again (a face can come into view or go out of it).
let arrowTurnNow=null;
function placeArrows(g){
  arrowTurnNow=g;
  const round=!!g&&facing(g.f)>=0.25;
  arrowD(g&&!round?g:null);
  arrows.forEach((m,i)=>{
    const show=round&&(g.n===-1)===(i===1),d=g?FACE_DIR[g.f]:null;
    placeMark(m,show,d&&d.map(v=>v*G.faceOut()),d);
  });
  markDirty();
}
function placeMark(m,show,pos,dir,scale=1){
  m.visible=m.material.visible=show;
  if(show){m.position.set(pos[0],pos[1],pos[2]);m.quaternion.setFromUnitVectors(ZV,V(dir));m.scale.setScalar(scale);}
}
// The turn due now in the guided step: the plan's next one or, if you went off, the one that undoes it
function practiceNextTurn(){
  const D=practice.wrong;
  // (while the referee hasn't looked yet, no arrow)
  if(D.length){if(practice.judging)return null;const t=D[D.length-1];return {f:t.f,n:t.n===2?2:-t.n};}
  return practice.plan[practice.i]||null;
}
// When the step came apart: the turn that undoes your last one (what the undo button does)
function undoTurn(){
  const m=hist[hist.length-1];
  return m?{f:m.f,n:m.n===2?2:-m.n}:null;
}
// The face that gets the arrow for turn t: a face, or the outer face of two layers (r turns with R); a middle layer
// gets none (its letter is enough)
function arrowTurn(t){
  if(!t)return null;
  if(FACE_DIR[t.f])return t;
  const F=t.f.toUpperCase();
  return t.f!==F&&FACE_DIR[F]?{f:F,n:t.n}:null;
}
function practiceVisuals(on){
  const group=practice.focusIds&&practice.focusIds.length?practice.focusIds:null;
  const assist=!!on&&!practice.finished&&practice.kind!=='broken'&&(!!practice.target||!!group||practice.plan.length>0);
  const focus=assist&&lvl()<3;
  // full solve, first hint ("which piece"): the piece only, without its slot
  const where=!(lessonDef().solve&&practice.hint<2);
  const h=!focus||!where?null:practice.target?practice.target.split(',').map(Number):practice.slot?practice.slot.split(',').map(Number):null;
  // one piece, plus the center it goes to (cross) or the center it has to match (second layer);
  // in the last layer, a group of pieces (the yellow shape, the edges or corners already in place)
  const extra=!h||!practice.target?null:stepLesson()==='cross'?key([h[0],0,h[2]]):practice.face?key(FACE_DIR[practice.face]):null;
  setFocus(!focus?null:practice.target?[practice.target,extra,...(group||[])].filter(Boolean).join('|'):group?group.join('|'):null);
  frames.forEach((m,a)=>{
    const d=[0,0,0];if(h)d[a]=h[a];
    const show=!!h&&h[a]!==0;
    const sp=show&&G.stickerSpot(h,d);
    placeMark(m,show,show&&sp.pos,show&&sp.n);
  });
  // guided: the next turn; if the step came apart, the one that undoes your last turn
  const guided=!!on&&!practice.finished&&lvl()===1;
  const g=arrowTurn(!guided?null:assist?practiceNextTurn():practice.kind==='broken'?undoTurn():null);
  placeArrows(g);
}

// ---- Before and after: what an algorithm does to the layer on top, seen from above (Help · Algorithms) ----
const hexOf=c=>'#'+COLHEX[c].toString(16).padStart(6,'0');
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
// The layer on top with the cube held as vm says ({U,F,R}: model faces), for DIAGRAMS.top: the back at the top of the
// drawing. keep(sticker,onTop) says which stickers keep their color; the rest are gray, as in the guides.
const GRAY='#4a4458';
function topGrid(vm,keep){
  const up=FACE_DIR[vm.U],fr=FACE_DIR[vm.F],rt=FACE_DIR[vm.R],g={top:[],back:[],front:[],left:[],right:[]};
  for(const k of CUBE.cube){
    if(dot(k.p,up)!==1)continue;
    const row=dot(k.p,fr)+1,col=dot(k.p,rt)+1,onTop=dot(k.n,up)===1;
    const c=keep(k,onTop)?hexOf(k.c):GRAY;
    if(onTop)g.top[row*3+col]=c;
    else if(dot(k.n,fr)===1)g.front[col]=c;
    else if(dot(k.n,fr)===-1)g.back[col]=c;
    else if(dot(k.n,rt)===1)g.right[row]=c;
    else g.left[row]=c;
  }
  return g;
}
function picsHTML(before,after){
  const fig=(g,k)=>'<figure>'+DIAGRAMS.top(g)+'<figcaption>'+esc(tr(k))+'</figcaption></figure>';
  return fig(before,'pics.before')+'<span class="pics-arrow" aria-hidden="true">→</span>'+fig(after,'pics.after');
}

// ---- The goal of each lesson, drawn from a solved cube (the method says how: methods.js, pictures) ----
function stagePic(id){
  const C=stagePic.cache||(stagePic.cache={}),k=practice.method+'.'+id;
  if(k in C)return C[k];
  const P=method().pictures[id]||{sign:''};
  if(P.sign!=null)return C[k]='<span class="pk-sign" aria-hidden="true">'+esc(P.sign)+'</span>';
  const g=CUBE.withSnapshot(()=>{CUBE.resetLogic();if(P.turns)CUBE.apply(CUBE.parseSeq(P.turns));return topGrid(P.view,P.keep);});
  return C[k]=DIAGRAMS.top(g);
}

// ---- Lesson panel ----
// Colors, directions and layers are named by key (color.U, dir.D, layer.F…); the last two as the cube looks now
// A turn of the model as you see it now (L: model face → letter in this view; vm: the other way round). Two layers keep
// the lowercase letter; a middle layer is the M, E or S that turns it in this view (they turn like L, D and F, so the
// direction can flip).
function turnText(m,L,vm){
  const end=n=>n===-1?"'":n===2?'2':'';
  if(SLICE_LIKE[m.f]){
    for(const X in SLICE_LIKE){const [ms,s]=SLICE_OF[vm[SLICE_LIKE[X]]];if(ms===m.f)return X+end(m.n===2?2:m.n*s);}
  }
  const F=m.f.toUpperCase();
  return F!==m.f?L[F].toLowerCase()+end(m.n):L[m.f]+end(m.n);
}
function practiceRender(){
  // Stage bar
  const E=method().stages,box=$('stages'),real=METHODS.stage(practice.method);
  const n=!practice.finished&&practice.kind!=='broken'?Math.max(real,practice.stageAt):real;
  if(box.children.length!==E.length){box.textContent='';E.forEach(()=>box.appendChild(document.createElement('i')));box.style.gridTemplateColumns='repeat('+E.length+',1fr)';}
  [...box.children].forEach((el,i)=>{el.className=i<n?'on':i===n?'cur':'';});
  box.setAttribute('aria-label',tr('stage.aria',{n,total:E.length}));
  $('stageText').innerHTML=n<E.length?trh('stage.label',{n:n+1,total:E.length,name:esc(tr('stage.'+E[n].id))}):trh('stage.solved');
  document.querySelectorAll('#levels button').forEach(b=>b.classList.toggle('on',+b.dataset.level===practice.level));
  document.querySelectorAll('[data-lesson]').forEach(b=>b.classList.toggle('on',b.dataset.lesson===practice.lesson));
  document.querySelectorAll('[data-method]').forEach(b=>b.classList.toggle('on',b.dataset.method===practice.method));
  const completed=doneIn()[practice.lesson],solving=!!lessonDef().solve,q=practice.quiz;
  // the lesson line: the picture of its goal, its number (the seven stages) and its name
  {const n=method().lessons.includes(practice.lesson)?lessonDef().stage:-1;$('practiceTitle').textContent=(n>=0?(n+1)+' · ':'')+tr('lesson.'+practice.lesson+'.title');
   $('lessonPic').innerHTML=stagePic(practice.lesson);}
  const count=q&&practice.score.total?tr('quiz.score',{right:practice.score.right,n:practice.score.total})
    :solving&&!practice.finished&&practice.hints?tr('practice.hints',{n:practice.hints})
    :completed?tr('practice.done',{n:completed}):'';
  // the help-level buttons (in the lesson picker) are for the lessons; Full solve has the hint button and Recognize the
  // answers. The lesson line says the level in use, next to the count.
  $('levels').hidden=$('levelsLabel').hidden=solving||!!q;
  $('practiceCount').textContent=[solving||q?'':tr('level.'+practice.level),count].filter(Boolean).join(' · ');
  $('quizOptions').hidden=!q;
  // (a last-layer step has no piece or spot to frame: its second hint says what case it is)
  {const b=$('hintBtn');b.hidden=!solving;b.disabled=practice.finished||practice.hint>=3||practice.kind==='broken';
    b.textContent=practice.hint>=3?tr('hint.all'):practice.hint===1&&!practice.target&&!practice.slot?tr('hint.2case'):tr('hint.'+(practice.hint+1));}
  if(q)$('quizOptions').querySelectorAll('button').forEach(b=>{
    b.disabled=!!q.chosen;b.textContent=tr('case.'+b.dataset.kind);
    b.classList.toggle('right',!!q.chosen&&b.dataset.kind===q.answer);
    b.classList.toggle('wrong',!!q.chosen&&b.dataset.kind===q.chosen&&q.chosen!==q.answer);
  });
  // Letters as the cube looks now: model face → letter
  const vm=viewMap(),L={};for(const l in vm)L[vm[l]]=l;
  let msg='',chips=[];
  const sts=practice.target&&CUBE.byId[practice.target];
  // every translated piece is escaped before it goes inside a message (the messages are markup)
  const first=c=>c==='U'||c===practice.face;
  const colors=sts?'<b>'+sts.map(s=>s.c).sort((a,b)=>first(b)-first(a)).map(c=>esc(tr('color.'+c))).join('-')+'</b>':'';
  const center=sts&&sts.find(s=>s.c!=='U'),faceCode=practice.face||(center&&center.c);
  const face=faceCode?'<b>'+esc(tr('color.'+faceCode))+'</b>':'';
  const sub=stepLesson();
  const piece=trh(sts&&sts.length===3?'piece.corner':'piece.edge',{colors});
  const layer=esc(tr('layer.'+L.D)),dir=esc(tr('dir.'+L.D));
  const info=practice.info,algName=info?'<b>'+esc(tr(I18N.has('alg.'+info.alg)?'alg.'+info.alg:'algs.'+info.alg))+'</b>':'';
  if(practice.finished)msg=solving?(practice.hints?trh('lesson.'+practice.lesson+'.complete',{n:practice.hints}):trh('lesson.'+practice.lesson+'.completeClean'))
    :lessonDef().loop?trh('lesson.'+practice.lesson+'.complete',{name:algName,total:info.total})
    :trh('lesson.'+practice.lesson+'.complete');
  else if(practice.kind==='broken')msg=trh(lessonDef().loop?'msg.repeat.broken':{corners:'msg.broken',secondLayer:'msg.brokenLayer'}[practice.lesson]||'msg.brokenSolved');
  else if(q&&!q.chosen)msg=trh('quiz.q.'+sub);
  else if(lvl()===3)msg=trh('lesson.'+practice.lesson+'.free',info?{name:algName,total:info.total}:undefined);
  else if(solving&&practice.hint===1)msg=trh('msg.hint.piece',{n:practice.stageAt+1,name:esc(tr('stage.'+method().stages[practice.stageAt].id))});
  else if(practice.wrong.length&&!practice.judging)msg=trh('msg.wrong');
  else if(practice.kind==='repeat')msg=trh(lvl()===1?'msg.repeat.guided':'msg.repeat.alone',{name:algName,n:info.reps+1,total:info.total});
  // the case of the step: its message is "msg.<lesson>.<case>", with the same parameters for every case
  else if(practice.kind&&I18N.has('msg.'+sub+'.'+practice.kind)){
    // a white corner in front of its slot: the direction is where its white sticker points (the turn goes that way)
    const white=(practice.kind==='cornerRight'||practice.kind==='cornerFront')&&sts&&sts.find(s=>s.c==='U');
    msg=trh('msg.'+sub+'.'+practice.kind,{piece,layer,face,dir:white?esc(tr('dir.'+L[FACE_OF[key(white.n)]])):dir});
  }
  // recognize, once answered: right or not, then what that case is and its turns
  if(q&&q.chosen)msg=(q.chosen===q.answer?trh('quiz.right'):trh('quiz.wrong',{answer:'<b>'+esc(tr('case.'+q.answer))+'</b>'}))+' '+msg;
  // the turns of the step, as letters; a gap where a new group of turns starts
  const group=i=>practice.breaks.includes(i)?' gs':'';
  const guided=lvl()===1&&!practice.finished&&practice.kind!=='broken',answered=!!(q&&q.chosen);
  if(guided){
    if(practice.wrong.length&&!practice.judging)chips=[['bad',practiceNextTurn()]];
    else chips=practice.plan.map((m,i)=>[(i<practice.i?'done':i===practice.i?'cur':'')+group(i),m]);
  }
  // the step came apart: the turn that undoes your last one
  else if(lvl()===1&&!practice.finished&&practice.kind==='broken'&&hist.length)chips=[['bad',undoTurn()]];
  if(answered)chips=practice.plan.map((m,i)=>[group(i),m]);
  $('practiceMsg').innerHTML=msg;
  const seq=$('practiceSeq');seq.textContent='';seq.hidden=!(lvl()===1||answered);
  for(const [cls,m] of chips){const s=document.createElement('span');s.className=cls;s.textContent=turnText(m,L,vm);seq.appendChild(s);}
  practiceVisuals(true);
}

// ================= Pointer interaction =================
const ray=new M3.Raycaster(),ndc=new M3.Vector2();
let pd=null;
function setNDC(e){const r=canvas.getBoundingClientRect();ndc.x=((e.clientX-r.left)/r.width)*2-1;ndc.y=-((e.clientY-r.top)/r.height)*2+1;}
function groupOf(o){while(o&&!o.userData.id)o=o.parent;return o;}
// The 24 straight orientations of the cube
const SNAPS=[];
{
  const perms=[[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]];
  for(const p of perms)for(const sx of[1,-1])for(const sy of[1,-1])for(const sz of[1,-1]){
    const s=[sx,sy,sz];
    const c=p.map((ax,i)=>{const v=new M3.Vector3();v.setComponent(ax,s[i]);return v;});
    if(new M3.Vector3().crossVectors(c[0],c[1]).dot(c[2])<0.5)continue;
    SNAPS.push(new M3.Quaternion().setFromRotationMatrix(new M3.Matrix4().makeBasis(c[0],c[1],c[2])));
  }
}
function endView(V){
  if(!V||!V.moved)return;
  userMovedView=true;lookedAround=quizSided();
  if(!tipDone){tipView=true;tipDone=tipFace;}
  if(!G.viewEnd(V)){quizBack();updateUI();save();}
}
const ptrs=new Map();
function twoP(){const a=[...ptrs.values()];return {cx:(a[0].x+a[1].x)/2,cy:(a[0].y+a[1].y)/2,ang:Math.atan2(a[1].y-a[0].y,a[1].x-a[0].x),d:Math.hypot(a[1].x-a[0].x,a[1].y-a[0].y)};}
['pointerdown','pointermove','pointerup'].forEach(t=>canvas.addEventListener(t,markDirty));
document.addEventListener('visibilitychange',markDirty);
canvas.addEventListener('pointerdown',e=>{
  if(helpOpen)return;
  ensureAudio();lastTouch=performance.now();stopSway();
  if(exploded)return;
  // The corner box (back view) turns nothing
  const r=canvas.getBoundingClientRect(),lx=e.clientX-r.left,ly=e.clientY-r.top;
  if(ptrs.size===0&&lx>r.width-G.MINI-12&&ly<G.MINI+12){
    return;
  }
  try{canvas.setPointerCapture(e.pointerId);}catch(_){}
  ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(ptrs.size>1)cancelPress();
  if(ptrs.size===1){
    setNDC(e);ray.setFromCamera(ndc,camera);
    const hits=ray.intersectObjects(cubies,true).filter(h=>h.face&&h.object.isMesh);
    if(hits.length&&!calm&&!busy&&canInput()&&!G.viewAnim&&!G.inertia){
      const h=hits[0];const grp=groupOf(h.object);
      const wq=new M3.Quaternion();h.object.getWorldQuaternion(wq);
      const nLoc=(h.object.userData.st||h.object.userData.decal)?new M3.Vector3(0,0,1):h.face.normal.clone();
      // (on the body, the face is the axis its surface mostly points along: on the ball, or on a rounded edge)
      if(!h.object.userData.st&&!h.object.userData.decal){const c=[nLoc.x,nLoc.y,nLoc.z],i=c.map(Math.abs).reduce((b,v,k,a)=>v>a[b]?k:b,0);nLoc.set(0,0,0).setComponent(i,Math.sign(c[i]));}
      const nW=nLoc.applyQuaternion(wq).normalize();
      pd={type:'face',id:e.pointerId,start:h.point.clone(),nW,grp,done:false};
      // the secret: only holding the π itself (the faint mark on the white center) charges it, not any piece
      if(showcase&&h.object.userData.decal)press={id:e.pointerId,x:e.clientX,y:e.clientY,t0:performance.now(),snd:null};
    }else{
      pd={type:'view',id:e.pointerId,x:e.clientX,y:e.clientY,V:viewStart()};
    }
  }else if(ptrs.size===2){
    // Two fingers: the whole cube always moves, as in the hand
    const t=twoP();
    pd={type:'multi',cx:t.cx,cy:t.cy,ang:t.ang,d0:t.d,z0:G.zoom,V:viewStart(),at:[...ptrs.values()].map(q=>({x:q.x,y:q.y}))};
  }
});
canvas.addEventListener('pointermove',e=>{
  if(!ptrs.has(e.pointerId))return;
  ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(press&&press.id===e.pointerId){
    if(Math.hypot(e.clientX-press.x,e.clientY-press.y)>10)cancelPress();
    else return;
  }
  if(!pd)return;
  if(pd.type==='multi'){
    if(ptrs.size<2)return;
    const t=twoP();
    let da=t.ang-pd.ang;
    while(da>Math.PI)da-=2*Math.PI;
    while(da<-Math.PI)da+=2*Math.PI;
    viewDrag(pd.V,t.cx-pd.cx,t.cy-pd.cy);
    viewTwist(pd.V,da);
    pd.cx=t.cx;pd.cy=t.cy;pd.ang=t.ang;
    // spreading the fingers opens the cube (in contemplation, it comes closer)
    if(pd.d0>20){if(calm)G.setZoom(Math.min(CALM_ZOOM[1],Math.max(CALM_ZOOM[0],pd.z0*t.d/pd.d0)));else pinchOpen(t.d/pd.d0,t.ang,pd.at);}
    return;
  }
  if(pd.type==='multiEnd'||e.pointerId!==pd.id)return;
  if(pd.type==='view'){
    viewDrag(pd.V,e.clientX-pd.x,e.clientY-pd.y);
    pd.x=e.clientX;pd.y=e.clientY;
    return;
  }
  if(pd.done)return;
  setNDC(e);ray.setFromCamera(ndc,camera);
  const plane=new M3.Plane().setFromNormalAndCoplanarPoint(pd.nW,pd.start);
  const p=new M3.Vector3();
  if(!ray.ray.intersectPlane(plane,p))return;
  const dW=p.sub(pd.start);
  if(dW.length()<0.3)return;
  pd.done=true;
  const inv=container.quaternion.clone().invert();
  const dL=dW.normalize().applyQuaternion(inv);
  const nL=pd.nW.clone().applyQuaternion(inv).round();
  const ax=new M3.Vector3().crossVectors(nL,dL);
  let best=-1,bv=-1;
  for(let a=0;a<3;a++){
    if(Math.abs(nL.getComponent(a))>0.5)continue;
    // (a middle row or column counts too: it turns that middle layer)
    const v=Math.abs(ax.getComponent(a));
    if(v>bv){bv=v;best=a;}
  }
  if(best<0)return;
  const l=Math.round(pd.grp.position.getComponent(best));
  const sgn=Math.sign(ax.getComponent(best));
  const T=CUBE.TURNS,f=Object.keys(T).find(k=>T[k].a===best&&T[k].layers.length===1&&T[k].layers[0]===l);
  if(!f||!sgn)return;
  userTurn(f,sgn*T[f].s);
});
function endPointer(e){
  ptrs.delete(e.pointerId);
  if(press&&press.id===e.pointerId)cancelPress();
  if(!pd)return;
  if(ptrs.size<2&&opened)opened.hold=false;
  if(ptrs.size===0){
    if(pd.V)endView(pd.V);
    pd=null;
  }else if(pd.type==='multi'){
    // One finger is left: it is ignored until everything is released, so there are no jumps
    pd.type='multiEnd';
  }
}
canvas.addEventListener('pointerup',endPointer);
canvas.addEventListener('pointercancel',endPointer);
// Cube button: 1 tap = straighten without flipping; 2 taps or hold = starting position (white on top)
{
  const b=$('restore');let t=0,long=false,lastTap=0;
  const home=()=>{userMovedView=true;showTipFor(b,tr('view.home'));animView(0,0,new M3.Quaternion(),450);};
  b.addEventListener('pointerdown',()=>{
    long=false;clearTimeout(t);
    t=setTimeout(()=>{long=true;lastTap=0;home();},550);
  });
  ['pointerup','pointerleave','pointercancel'].forEach(ev=>b.addEventListener(ev,()=>clearTimeout(t)));
  b.addEventListener('click',()=>{
    if(long){long=false;return;}
    const now=performance.now();
    if(now-lastTap<400){lastTap=0;home();return;}
    lastTap=now;userMovedView=true;
    // Straighten: turn to the nearest quarter turn and no tilt (or upside down)
    const yaw=G.yaw,pitch=G.pitch;
    const y1=Math.round(yaw/(Math.PI/2))*(Math.PI/2),p1=Math.abs(pitch)>Math.PI/2?Math.PI*Math.sign(pitch):0;
    if(Math.abs(normAng(y1-yaw))<0.01&&Math.abs(normAng(p1-pitch))<0.01&&Math.abs(normAng(G.roll))<0.01)showTipFor(b,tr('view.straight'));
    animView(y1,p1,G.base,380);
  });
}

// ================= Saving =================
let savedOk=true;
function setSaved(ok){savedOk=ok;const e=$('saved');e.setAttribute('aria-label',tr(ok?'saved.yes':'saved.no'));e.style.opacity=ok?'1':'0.3';}
// Each size (3×3 and 2×2) keeps its own cube, step, time and record
const other={2:null,3:null};
// (in the middle of a scramble the cube is saved already scrambled, see snapshotAhead: so it is saved as ready)
function challengeSave(){return {state:challenge.state==='running'?'paused':(challenge.state==='scrambling'?'ready':challenge.state),base:challengeTime(),moves:challenge.moves,best:challenge.best};}
function challengeLoad(r){challenge.state=r&&r.state||'idle';challenge.base=r&&r.base||0;challenge.moves=r&&r.moves||0;challenge.best=r&&r.best!=null?r.best:null;}
// The cube to save: as it will be once the turns still in the queue are made (the turn on screen already counts: each
// quarter turn reaches the cube logic as its animation starts). That way the saved cube always goes with the saved
// history and move count, even when the app is closed in the middle of some turns.
function snapshotAhead(){
  if(!queue.length)return snapshot();
  return CUBE.withSnapshot(()=>{for(const q of queue)CUBE.quarter(q.f,q.d);return snapshot();});
}
// Repeat: which algorithm the exercise is (the saved one until Practice is opened, then the one in use), so that it goes on
// with the same one when the app is opened again
function repeatAlg(){return lessonDef().loop?practice.resume||(practice.info&&practice.info.alg)||undefined:undefined;}
function save(){
  try{
    modeStates[mode]=snapshotAhead();
    const d={v:1,sz:CUBE.size,skin:G.skin,alt:other[CUBE.size===3?2:3],mode,hist:hist.slice(-300),view:G.getView(),tipDone,states:modeStates,challenge:challengeSave(),practice:{method:practice.method,lesson:practice.lesson,level:practice.level,completed:practice.completed,alg:repeatAlg(),score:practice.score}};
    localStorage.setItem(KEY,JSON.stringify(d));setSaved(true);
  }catch(e){setSaved(false);}
}
// Saves from v0.33 and earlier used Spanish names (reto, practica, prac, leccion…). They are upgraded here, so that
// nobody loses progress; new saves are written with the English names. (The storage KEY keeps its old name on purpose.)
const OLD_LESSON={cruz:'cross',esquinas:'corners'},OLD_MODE={reto:'challenge',practica:'practice'};
function upgradeStates(s){
  return s?{challenge:s.challenge||s.reto||null,practice:s.practice||s.practica||null}:s;
}
function upgradeSave(d){
  if(!d||typeof d!=='object')return d;
  d.mode=OLD_MODE[d.mode]||d.mode;
  d.states=upgradeStates(d.states);
  if(!d.challenge&&d.reto)d.challenge=d.reto;
  if(!d.practice&&d.prac){
    const old=d.prac,hh=old.hechos;
    d.practice={lesson:OLD_LESSON[old.leccion]||old.leccion,level:old.nivel,
      completed:hh&&typeof hh==='object'?{cross:hh.cruz,corners:hh.esquinas}:hh};
  }
  if(d.alt&&typeof d.alt==='object'){
    d.alt.states=upgradeStates(d.alt.states);
    if(!d.alt.challenge&&d.alt.reto)d.alt.challenge=d.alt.reto;
  }
  return d;
}
// A saved cube that can't exist (a damaged save) is dropped: that mode starts with a solved cube and the app says so
let badSave=false;
function validStates(s){
  if(!s||typeof s!=='object')return s;
  for(const m of ['challenge','practice'])if(s[m]!=null&&!CUBE.validSnap(s[m])){s[m]=null;badSave=true;}
  return s;
}
function load(){
  try{
    const d=upgradeSave(JSON.parse(localStorage.getItem(KEY)||'null'));
    if(!d||d.v!==1)return false;
    d.states=validStates(d.states);
    if(d.alt&&typeof d.alt==='object')d.alt.states=validStates(d.alt.states);
    CUBE.size=d.sz;other[CUBE.size===3?2:3]=d.alt||null;
    if(G.SKINS.includes(d.skin))G.setSkin(d.skin);
    if(CUBE.size===2||G.skin!=='classic')buildCube();
    tipDone=d.tipDone===true;
    modeStates={challenge:d.states&&d.states.challenge||null,practice:d.states&&d.states.practice||null};
    if(d.practice){
      const num=v=>Math.max(0,Math.floor(+v)||0),hh=d.practice.completed,obj=v=>!!v&&typeof v==='object';
      practice.level=[1,2,3].includes(d.practice.level)?d.practice.level:1;
      // (a method the app doesn't offer now, a draft: back to the default one; its exercises done are kept)
      practice.method=METHODS.OPEN.includes(d.practice.method)?d.practice.method:METHODS.DEFAULT;
      // before, only the corners lesson existed and "completed" was a number
      practice.lesson=COACH.LESSONS[d.practice.lesson]?d.practice.lesson:'corners';
      practice.resume=typeof d.practice.alg==='string'?d.practice.alg:null;
      // Recognize: right answers and answers (saved since v0.56)
      {const sc=d.practice.score,right=num(sc&&sc.right),total=num(sc&&sc.total);practice.score=right<=total?{right,total}:{right:0,total:0};}
      if(!methodLessons(method()).includes(practice.lesson))practice.lesson=method().lessons[0];
      // "completed" is per method since v0.43; before, it was per lesson only (the layer-by-layer method)
      const per=obj(hh)&&Object.keys(METHODS.ALL).some(m=>obj(hh[m]))?hh:{[METHODS.DEFAULT]:obj(hh)?hh:{corners:hh}};
      practice.completed={};
      for(const id in METHODS.ALL){const was=obj(per[id])?per[id]:{};practice.completed[id]=Object.fromEntries(methodLessons(METHODS.ALL[id]).map(l=>[l,num(was[l])]));}
    }
    const okQ=a=>Array.isArray(a)&&a.length===4&&a.every(v=>typeof v==='number'&&isFinite(v));
    if(d.view&&okQ(d.view.base))G.setView(+d.view.yaw||0,+d.view.pitch||0,d.view.base,+d.view.roll||0);
    if(d.challenge)challengeLoad(d.challenge);
    applySnap(modeStates[mode]);
    // the history is only valid if it was saved in this same mode, with that mode's cube
    if(Array.isArray(d.hist)&&d.mode===mode&&modeStates[mode])hist=d.hist.filter(CUBE.isMove).map(m=>({f:m.f,n:m.n}));
    return true;
  }catch(e){return false;}
}
function setSize(n){
  const size=CUBE.size;
  if(n===size||busy||queue.length||scrambling||resetAnim)return;
  if(exploded){whenAssembled(()=>setSize(n));return;}
  modeStates[mode]=snapshot();
  if(challenge.state==='running'){challenge.base=challengeTime();challenge.state='paused';}
  other[size]={states:modeStates,challenge:challengeSave()};
  const o=other[n]||{};other[n]=null;
  CUBE.size=n;cancelPress();buildCube();fillTurns();
  modeStates=o.states||{challenge:null,practice:null};challengeLoad(o.challenge);
  applySnap(modeStates[mode]);hist=[];earned=false;armed=!isSolved();
  updateUI();save();
}

// ================= Interface =================
function updateUI(){
  markDirty();
  const size=CUBE.size;
  const app=$('app'),wasChallenge=app.classList.contains('m-challenge');
  app.classList.toggle('m-challenge',mode==='challenge');
  if(wasChallenge!==(mode==='challenge'))requestAnimationFrame(resize);
  $('tabChallenge').classList.toggle('on',mode==='challenge');
  $('tabPractice').classList.toggle('on',mode==='practice');
  $('sizeBtn').textContent=size+'×'+size;$('sizeBtn').setAttribute('aria-label',tr('size.aria',{size:size+'×'+size,other:size===3?'2×2':'3×3'}));
  $('challengeBar').hidden=mode!=='challenge';
  $('challengePanel').hidden=mode!=='challenge';
  $('practiceBar').hidden=$('practicePanel').hidden=mode!=='practice';
  // in Practice this button is «new exercise»: it lights up when the exercise is done
  {const b=$('bScramble'),txt=tr(mode==='practice'?'btn.newExercise':'btn.scramble');b.dataset.tip=txt;b.setAttribute('aria-label',txt);
   b.classList.toggle('ready',mode==='practice'&&practice.finished);}
  if(mode==='practice')practiceRender();else practiceVisuals(false);
  $('pauseOv').hidden=!(mode==='challenge'&&challenge.state==='paused');
  // Challenge
  $('movesVal').textContent=challenge.moves;
  $('bestVal').textContent=challenge.best==null?'--:--.--':fmt(challenge.best);
  $('challengeMsg').textContent=challenge.state==='done'?tr('challenge.done',{time:fmt(challenge.base),n:challenge.moves}):challenge.state in {idle:1,scrambling:1,ready:1,running:1,paused:1}?tr('challenge.'+challenge.state):'';
  $('pauseIco').innerHTML=challenge.state==='paused'?'<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="#00e5ff" stroke="#00e5ff" stroke-width="2" stroke-linejoin="round"><path d="M8 5l11 7-11 7z"></path></svg>':'<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#00e5ff" stroke-width="2.6" stroke-linecap="round"><path d="M9 5v14M15 5v14"></path></svg>';
  {const txt=tr(challenge.state==='paused'?'challenge.resume':'challenge.pause');$('pauseBtn').setAttribute('aria-label',txt);$('pauseBtn').dataset.tip=txt;}
  $('pauseBtn').disabled=!(challenge.state==='running'||challenge.state==='paused');
}

// Buttons
$('tabPractice').onclick=startPractice;
$('tabChallenge').onclick=()=>{openPicker(false);setMode('challenge');};
// The lesson is chosen in the picker (a drawer like the turns one); the panel only shows one line with the current lesson.
// The picker has the method's lessons, each with the picture of its goal, and then its other practices.
function buildPicker(){
  const fill=(box,ids)=>{
    box.textContent='';
    for(const id of ids){
      const b=document.createElement('button');b.dataset.lesson=id;
      b.innerHTML='<span class="pk-pic">'+stagePic(id)+'</span><span data-i18n="lesson.'+id+'">'+esc(tr('lesson.'+id))+'</span>';
      b.onclick=()=>{openPicker(false);setLesson(id);};
      box.appendChild(b);
    }
  };
  fill($('pickLessons'),method().lessons);fill($('pickMore'),method().more);
  $('pickMore').hidden=$('pickMoreLabel').hidden=!method().more.length;
  // the methods: choosing one starts its first lesson (the list stays open to choose another)
  const tabs=$('methodTabs');tabs.textContent='';
  tabs.hidden=METHODS.OPEN.length<2;
  for(const id of METHODS.OPEN){
    const b=document.createElement('button');b.dataset.method=id;b.dataset.i18n='method.'+id;b.textContent=tr('method.'+id);
    b.classList.toggle('on',id===practice.method);b.onclick=()=>switchMethod(id);tabs.appendChild(b);
  }
}
function switchMethod(id){
  if(id===practice.method||!METHODS.OPEN.includes(id)||busy||queue.length||scrambling||resetAnim||exploded)return;
  practice.method=id;practice.lesson=method().lessons[0];
  buildPicker();algSheet();newExercise();
}
$('lessonPick').onclick=()=>openPicker(!pickerOpen);
$('pClose').onclick=()=>openPicker(false);
$('hintBtn').onclick=askHint;
document.querySelectorAll('#levels button').forEach(b=>b.onclick=()=>{
  practice.level=+b.dataset.level;
  if(!practice.finished&&!busy&&!queue.length){practicePlan();if(lvl()<3)practiceView();}
  updateUI();save();
});
// Holding an icon shows its name (and doesn't activate it)
function showTipFor(el,txt,ms=1600){
  const box=$('gloss');box.textContent=txt;box.hidden=false;
  const ar=$('app').getBoundingClientRect(),br=el.getBoundingClientRect();
  box.style.top=Math.max(8,br.top-ar.top-box.offsetHeight-8)+'px';
  clearTimeout(glossTimer);glossTimer=setTimeout(()=>{box.hidden=true;},ms);
}
function tap(id,fn){
  const b=$(id);let t=0;
  b.addEventListener('pointerdown',()=>{b._tip=false;clearTimeout(t);t=setTimeout(()=>{b._tip=true;showTipFor(b,b.dataset.tip||b.getAttribute('aria-label'));},550);});
  ['pointerup','pointerleave','pointercancel'].forEach(ev=>b.addEventListener(ev,()=>clearTimeout(t)));
  b.addEventListener('click',e=>{if(b._tip){b._tip=false;return;}if(!b.disabled)fn(e);});
}
// Scramble asks for a second tap if the cube already has progress
let scrArm=0,scrTimer=0;
function shuffleTap(){
  if(helpOpen||busy||queue.length||scrambling)return;
  if(mode==='practice'){newExercise();return;}
  if(exploded){rearm();return;}
  const b=$('bScramble');
  if(resetAnim)return;
  if(!isSolved()&&performance.now()>scrArm){
    scrArm=performance.now()+2500;b.classList.add('arm');showTipFor(b,tr('scramble.confirm'));
    clearTimeout(scrTimer);scrTimer=setTimeout(()=>{b.classList.remove('arm');scrArm=0;},2500);
    return;
  }
  scrArm=0;b.classList.remove('arm');clearTimeout(scrTimer);
  // With the cube messed up: it is first reassembled by itself, to see it in order as when opening the app
  if(!isSolved()){resetToSolved();return;}
  scramble(SCR(CUBE.size===2?11:25));
}
tap('bScramble',shuffleTap);
function resetToSolved(){
  if(busy||queue.length||scrambling||resetAnim||exploded)return;
  openDrawer(false);cancelPress();
  const items=cubies.map(g=>{const h=g.userData.id.split(',').map(Number);return {g,p0:g.position.clone(),q0:g.quaternion.clone(),p1:new M3.Vector3(h[0]*OFF,h[1]*OFF,h[2]*OFF),delay:Math.random()*0.22};});
  CUBE.resetLogic();hist=[];earned=false;armed=false;
  if(mode==='challenge'){challenge.state='idle';challenge.base=0;challenge.moves=0;}
  resetAnim={t0:performance.now(),items};
  animView(0,0,new M3.Quaternion(),800);
  updateUI();
}
tap('bUndo',undo);
tap('bTurns',()=>openDrawer(!drawerOpen));
tap('pauseBtn',()=>{
  if(challenge.state==='running'){challenge.base=challengeTime();challenge.state='paused';}
  else if(challenge.state==='paused'){challenge.start=performance.now();challenge.state='running';}
  updateUI();save();
});
tap('sizeBtn',()=>{
  if(mode==='practice'){showTipFor($('sizeBtn'),tr('size.practiceOnly'));return;}
  setSize(CUBE.size===3?2:3);
});

function openDrawer(o){
  if(o)openPicker(false);
  drawerOpen=o;$('drawer').classList.toggle('open',o);$('drawer').setAttribute('aria-hidden',o?'false':'true');
}
function openPicker(o){
  if(o&&drawerOpen)openDrawer(false);
  pickerOpen=o;$('picker').classList.toggle('open',o);$('picker').setAttribute('aria-hidden',o?'false':'true');
  $('lessonPick').setAttribute('aria-expanded',o?'true':'false');
}
$('dClose').onclick=()=>openDrawer(false);
// Skin: the look of the cube, chosen by its picture at the bottom of Help. The pieces are made again in their places.
function skinButtons(){
  document.querySelectorAll('#skins button').forEach(b=>{const on=b.dataset.skin===G.skin;b.classList.toggle('on',on);b.setAttribute('aria-checked',on?'true':'false');});
}
function setSkin(name){
  if(name===G.skin||!G.SKINS.includes(name))return;
  if(exploded){whenAssembled(()=>setSkin(name));return;}
  if(busy||queue.length||scrambling||resetAnim){setTimeout(()=>setSkin(name),150);return;}
  G.setSkin(name);cancelPress();buildCube();syncFromLogic();skinButtons();updateUI();save();
}
document.querySelectorAll('#skins button').forEach((b,i)=>b.onclick=()=>{const before=G.skin;setSkin(b.dataset.skin);calmTap(i+1,before);});
// Back gesture: on phones a swipe from the side of the screen means "back", and with nowhere to go back to the app
// closes, even in the middle of turning the cube. One history entry of our own takes that swipe: it closes whatever is
// open, and over the cube it only warns; a second swipe in a row leaves. The entry is added after a tap or a key (a
// swipe taken by the phone ends in pointercancel, not pointerup), because browsers skip entries added without one.
let backArmed=false;
function armBack(){
  if(backArmed)return;
  try{history.pushState({cubeBack:1},'');backArmed=true;}catch(_){}
}
addEventListener('pointerup',armBack,true);
addEventListener('keydown',armBack,true);
addEventListener('popstate',()=>{
  if(!backArmed)return;
  backArmed=false;
  if(calm){closeCalm();armBack();return;}
  if(helpOpen){$('hClose').click();armBack();return;}
  if(pickerOpen){openPicker(false);armBack();return;}
  if(drawerOpen){openDrawer(false);armBack();return;}
  showTipFor($('stage'),tr('msg.backAgain'),2500);
});
// The turns menu: faces, two layers, and the middle layers with the whole cube (one row per direction).
// The 2×2 has no middle layers: no M, E or S (they would turn nothing), and no "two layers" (here r would only turn R,
// while on a real 2×2 Rw turns both layers, the whole cube); its last tab has only the turns of the whole cube.
const TURN_GROUPS={faces:'RLUDFB',wide:'rludfb',middle:'MESxyz'};
let turnGroup='faces';
function fillTurns(){
  const small=CUBE.size===2;
  if(small&&turnGroup==='wide')turnGroup='faces';
  const letters=[...TURN_GROUPS[turnGroup]].filter(f=>!small||!'MES'.includes(f));
  const mg=$('turnGrid');mg.textContent='';
  mg.style.gridTemplateColumns='repeat('+letters.length+',minmax(0,1fr))';
  [['',1,''],["'",-1,' p'],['2',2,' d']].forEach(([suf,n,cls])=>{
    for(const f of letters){
      const b=document.createElement('button');
      b.className='mv'+cls;b.textContent=f+suf;
      b.onclick=()=>userTurnView(f,n);
      mg.appendChild(b);
    }
  });
  const tabs=$('turnTabs');
  tabs.style.gridTemplateColumns='repeat('+(small?2:3)+',minmax(0,1fr))';
  tabs.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.turns===turnGroup));
  tabs.querySelector('[data-turns="wide"]').hidden=small;
  const mid=tabs.querySelector('[data-turns="middle"]');
  mid.dataset.i18n=small?'turns.cube':'turns.middle';mid.textContent=small?tr('turns.cube'):tr('turns.middle');
}
document.querySelectorAll('#turnTabs button').forEach(b=>b.onclick=()=>{turnGroup=b.dataset.turns;fillTurns();});
// Language selector (in the help): one option per language in locales/languages.json; on change everything is repainted
{
  const sel=$('langSel');
  for(const {code,name} of I18N.list()){const o=document.createElement('option');o.value=code;o.textContent=name;sel.appendChild(o);}
  sel.value=I18N.language();
  sel.onchange=()=>I18N.use(sel.value,true).catch(()=>{sel.value=I18N.language();showTipFor(sel,tr('err.language'));});
  I18N.onChange(code=>{
    sel.value=code;
    document.title=tr('app.title')+' · v'+document.documentElement.dataset.version;
    setSaved(savedOk);updateUI();algSheet();piState();
  });
  document.title=tr('app.title')+' · v'+document.documentElement.dataset.version;
}
$('helpBtn').onclick=()=>{helpOpen=true;$('help').hidden=false;};
// ================= Inside the cube =================
// How a cube is built, drawn on the cube itself: the edges and corners fly out and away, the centers rise a little on
// their arms, and what is left is the core holding the six centers (so they never move relative to each other), as a
// real cube taken apart. On the 2×2, the ball its corners hold on to.
// Only the drawing moves, the cube's logic stays as it is, so it works scrambled, with any skin and in any mode.
// Meanwhile dragging turns the view; its button closes it slowly, and any other button puts it back at once.
let inside=null;   // {k: 0 closed … 1 open, to: 1 opening or 0 closing}
const INSIDE_AWAY=1.6,INSIDE_CENTER=0.24,INSIDE_SHRINK=0.1;
function openInside(){
  if(busy||queue.length||scrambling||resetAnim||press)return;
  if(exploded){whenAssembled(openInside);return;}
  helpOpen=false;$('help').hidden=true;
  if(!inside)inside={k:0};
  inside.to=1;G.showCore(true);
  const c=$('insideCard'),two=CUBE.size===2;
  c.children[0].hidden=two;c.children[1].hidden=!two;c.hidden=false;$('stage').classList.add('inside');
  lastTouch=performance.now();stopSway();markDirty();
}
function closeInside(now){
  if(!inside)return;
  inside.to=0;$('insideCard').hidden=true;$('stage').classList.remove('inside');
  if(now){inside.k=0;insideFrame(0);}
}
function insideFrame(dt){
  const I=inside;
  // (slower when taken apart in contemplation, and the centers go too at the end)
  I.k=I.to?Math.min(1,I.k+dt/(I.bare?1800:650)):Math.max(0,I.k-dt/(I.bare?1300:450));
  const ease=x=>x<.5?2*x*x:1-Math.pow(-2*x+2,2)/2,e=ease(I.k);
  spread(e,INSIDE_AWAY,INSIDE_CENTER,true,I.bare?ease(Math.max(0,I.k-0.55)/0.45):0);
  // (a bit smaller meanwhile, so the open cube still fits on the screen)
  container.scale.setScalar(1-INSIDE_SHRINK*e);
  markDirty();
  if(!I.to&&!I.k){inside=null;container.scale.setScalar(1);syncFromLogic();G.showCore(false);}
}
// The pieces moved out along their places by e (0 … 1): the edges and corners by "away" (and shrunk away to nothing if
// "shrink"), the centers only by "center", since they are held by the core; "bare" (0 … 1) takes the centers off too
function spread(e,away,center,shrink,bare=0){
  for(const g of cubies){
    const p=CUBE.frameOf(g.userData.id).p,isCenter=CUBE.size===3&&nz(p)===1,out=(isCenter?center*e+1.3*bare:away*e)*SC;
    g.position.set(p[0]*(OFF+out),p[1]*(OFF+out),p[2]*(OFF+out));
    if(shrink&&!isCenter)g.scale.setScalar(SC*Math.max(0.001,1-e));
    if(isCenter)g.scale.setScalar(SC*Math.max(0.001,1-bare));
  }
  markDirty();
}
// Opening the cube with two fingers, as you pull a real one apart: each finger holds the layer it is on, and the cube
// comes apart between them, on every axis where the two fingers are on different layers (their springs give, the
// further the harder), so the core's arms and screws show in the gaps. From a corner to the opposite one it opens on
// all three axes, every piece apart; on two layers of one face, along that axis only. Fingers off the cube pull the two
// outer layers along the line between them. Letting go, it snaps back with a small bounce and a click. Only the
// drawing moves.
let opened=null;   // {splits: [{axis, lo, hi}], k: how open now (0 … 1), v: its speed, target: the fingers', hold}
// (OPEN_GAP: the widest gap, in pieces; OPEN_SPREAD: how much further apart the fingers go for most of it). The cube
// keeps its size meanwhile: made smaller, the middle layer looked as if it shrank and the cube as if it went away.
const OPEN_GAP=0.42,OPEN_SPREAD=0.6;
function canOpen(){return !busy&&!queue.length&&!scrambling&&!resetAnim&&!inside&&!exploded&&!rearmAnim&&!showcase;}
// The cube's axis that looks most like the line between the fingers on the screen 
function pullAxis(ang){
  const r=canvas.getBoundingClientRect(),o=container.position.clone().project(camera);let best=0,bs=-1;
  for(let a=0;a<3;a++){
    const d=[0,0,0];d[a]=1;
    const q=container.position.clone().add(V(d).applyQuaternion(container.quaternion)).project(camera);
    const s=Math.abs((q.x-o.x)*r.width/2*Math.cos(ang)-(q.y-o.y)*r.height/2*Math.sin(ang));
    if(s>bs){bs=s;best=a;}
  }
  return best;
}
// The piece under a point of the screen (its place on the grid)
function pieceAt(x,y){
  setNDC({clientX:x,clientY:y});ray.setFromCamera(ndc,camera);
  const h=ray.intersectObjects(cubies,true).find(h=>h.object.isMesh&&h.object.visible&&!h.object.material.transparent);
  return h?{p:CUBE.frameOf(groupOf(h.object).userData.id).p}:null;
}
// Where the cube comes apart: [{axis, lo, hi}], the layers from hi up go one way, from lo down the other
function pullPlan(ang,at){
  const a=at&&pieceAt(at[0].x,at[0].y),b=at&&pieceAt(at[1].x,at[1].y);
  if(a&&b){
    const splits=[0,1,2].filter(i=>a.p[i]!==b.p[i]).map(i=>({axis:i,lo:Math.min(a.p[i],b.p[i]),hi:Math.max(a.p[i],b.p[i])}));
    if(splits.length)return splits;
  }
  return [{axis:pullAxis(ang),lo:-1,hi:1}];
}
function pinchOpen(ratio,ang,at){
  const s=Math.max(0,(ratio-1)/OPEN_SPREAD),target=1-Math.exp(-2.2*s);
  if(!opened){if(target<0.03||!canOpen())return;opened={k:0,v:0,splits:pullPlan(ang,at)};G.showCore(true);stopSway();}
  opened.target=target;opened.hold=true;
}
function openFrame(dt){
  const O=opened;
  if(O.hold){O.k+=(O.target-O.k)*Math.min(1,dt/60);O.v=0;}
  else{
    // a stiff spring pulls it shut; hitting closed, it bounces back a little (and clicks)
    const w=2*Math.PI/220,h=Math.min(dt,32);
    O.v+=(-w*w*O.k-2*0.25*w*O.v)*h;O.k+=O.v*h;
    if(O.k<0){if(O.v<-0.002)snapSound(Math.min(1,-O.v*120));O.k=0;O.v=-O.v*0.3;}
    if(O.k<0.003&&Math.abs(O.v)<0.0004){opened=null;container.scale.setScalar(1);syncFromLogic();G.showCore(false);return;}
  }
  const gap=OPEN_GAP*SC*O.k;
  for(const g of cubies){
    const p=CUBE.frameOf(g.userData.id).p;
    g.position.set(p[0]*OFF,p[1]*OFF,p[2]*OFF);
    // (the layers between the two fingers' stay)
    for(const {axis,lo,hi} of O.splits){const side=p[axis]>=hi?1:p[axis]<=lo?-1:0;g.position.setComponent(axis,p[axis]*OFF+side*gap);}
  }
  markDirty();
}
$('insideBtn').onclick=openInside;
$('insideClose').onclick=()=>closeInside(false);
// (any other button: the cube is put back first, then the button does its own thing; the same if it was opened
// with two fingers)
document.addEventListener('click',e=>{
  if(!e.target.closest('button'))return;
  if(inside&&!e.target.closest('#insideCard,#calmApart,#calmClose'))closeInside(true);
  if(opened){opened=null;container.scale.setScalar(1);syncFromLogic();G.showCore(false);}
},true);
$('hClose').onclick=()=>{helpOpen=false;$('help').hidden=true;};
// Help can be made bigger or smaller by pinching it with two fingers (or with Ctrl and the mouse wheel), for people who
// see little or whose hands are not precise: the text and the drawings grow and rearrange themselves, up to a limit.
// It is saved. Only Help changes (CSS zoom, so the lines wrap again); the cube is not drawn meanwhile.
const HZ_KEY='cuboRubik.byarcy.helpZoom',HZ_MIN=0.85,HZ_MAX=1.8;
let hz=1;
try{hz=Math.min(HZ_MAX,Math.max(HZ_MIN,+localStorage.getItem(HZ_KEY)||1));}catch(_){}
$('help').style.setProperty('--hz',hz);
// (y: where the fingers are, from the top of Help: what is there stays under them)
function setHelpZoom(z,y){
  const h=$('help'),old=hz;hz=Math.min(HZ_MAX,Math.max(HZ_MIN,z));
  if(Math.abs(hz-old)<0.002)return;
  const top=h.scrollTop;h.style.setProperty('--hz',hz);h.scrollTop=(top+y)*hz/old-y;
}
const saveHelpZoom=()=>{try{localStorage.setItem(HZ_KEY,String(hz));}catch(_){}};
// ================= Contemplation =================
// A quiet view of the cube alone: no buttons or panels, it drifts slowly, dragging turns it round, pinching brings it
// closer or further, and a faint button takes it apart down to its skeleton and back. Found again on each visit.
const CALM_KEY='cuboRubik.byarcy.calm',CALM_CODE=[...String(Math.PI).slice(0,5).replace('.','')].map(Number),CALM_ZOOM=[0.8,2.6];
let calm=false,calmStep=0,calmSkin=null,calmOpen=false,calmView=null;
try{localStorage.removeItem(CALM_KEY);}catch(_){}   // (v0.62 kept it found for good)
function piState(){
  const pi=$('piBtn');pi.classList.toggle('lit',calmOpen);
  pi.dataset.step=calmOpen?'':String(calmStep);
  pi.setAttribute('aria-label',calmOpen?tr('calm.open'):'π');
}
function calmTap(digit,before){
  if(calmOpen)return;
  if(digit===CALM_CODE[calmStep]){if(!calmStep)calmSkin=before;calmStep++;}
  else{calmStep=digit===CALM_CODE[0]?1:0;if(calmStep)calmSkin=before;}
  if(calmStep===CALM_CODE.length){
    calmOpen=true;calmStep=0;
    piState();playChime();
    setTimeout(()=>{if(calmSkin)setSkin(calmSkin);openCalm(true);},700);
    return;
  }
  piState();
}
$('piBtn').onclick=()=>{
  if(calmOpen){openCalm(false);return;}
  const pi=$('piBtn');if(pi.dataset.hint)return;
  pi.dataset.hint='1';pi.textContent='3.14159…';
  setTimeout(()=>{pi.textContent='π';delete pi.dataset.hint;},2600);
};
function openCalm(first){
  if(exploded){whenAssembled(()=>openCalm(first));return;}
  if(busy||queue.length||scrambling||resetAnim){setTimeout(()=>openCalm(first),150);return;}
  closeInside(true);
  helpOpen=false;$('help').hidden=true;openDrawer(false);
  calm=true;calmView=G.getView();$('app').classList.add('calm');$('calmClose').hidden=false;$('calmApart').hidden=false;
  G.setMini(false);G.resize();lastTouch=performance.now()-1000;stopSway();
  apartLabel(false);
  showTipFor($('stage'),tr(first?'calm.unlocked':'calm.hint'),first?4500:3000);
}
// Taking it apart: the edges and corners drift away, then the centers lift off their screws, and the bare core is left
// (on the 2×2, the ball and its studs); again, and it is put back together
function calmApart(){
  if(!calm||busy||queue.length||scrambling||resetAnim)return;
  const open=!(inside&&inside.to);
  if(open){if(!inside)inside={k:0};inside.to=1;inside.bare=true;G.showCore(true);stopSway();}
  else inside.to=0;
  apartLabel(open);markDirty();
}
function apartLabel(open){const b=$('calmApart');b.setAttribute('aria-label',tr(open?'calm.together':'calm.apart'));b.classList.toggle('on',open);}
$('calmApart').onclick=calmApart;
function closeCalm(){
  if(!calm)return;
  calm=false;$('app').classList.remove('calm');$('calmClose').hidden=true;$('calmApart').hidden=true;closeInside(false);
  G.setZoom(1);G.setMini(true);G.resize();updateUI();
  // (the cube turns back to how you held it)
  if(calmView){const v=calmView;G.animView(v.yaw,v.pitch,new M3.Quaternion().fromArray(v.base),500,v.roll);}
}
$('calmClose').onclick=closeCalm;
piState();
{
  const h=$('help');let pinch=null,wheelT=0;
  const dist=t=>Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY);
  h.addEventListener('touchstart',e=>{if(e.touches.length===2)pinch={d0:dist(e.touches)||1,z0:hz};},{passive:true});
  h.addEventListener('touchmove',e=>{
    if(!pinch||e.touches.length!==2)return;
    e.preventDefault();
    const y=(e.touches[0].clientY+e.touches[1].clientY)/2-h.getBoundingClientRect().top;
    setHelpZoom(pinch.z0*dist(e.touches)/pinch.d0,y);
  },{passive:false});
  const end=e=>{if(pinch&&e.touches.length<2){pinch=null;saveHelpZoom();}};
  h.addEventListener('touchend',end);h.addEventListener('touchcancel',end);
  // (Safari's own page zoom would take the pinch first)
  h.addEventListener('gesturestart',e=>e.preventDefault());
  h.addEventListener('wheel',e=>{
    if(!e.ctrlKey)return;
    e.preventDefault();
    setHelpZoom(hz*Math.exp(-e.deltaY*0.01),e.clientY-h.getBoundingClientRect().top);
    clearTimeout(wheelT);wheelT=setTimeout(saveHelpZoom,400);
  },{passive:false});
}
// Help: tabs
document.querySelectorAll('.htabs button').forEach(b=>b.onclick=()=>{
  document.querySelectorAll('.htabs button').forEach(x=>x.classList.toggle('on',x===b));
  document.querySelectorAll('[data-help-panel]').forEach(panel=>panel.hidden=panel.dataset.helpPanel!==b.dataset.helpTab);
  $('help').scrollTop=0;
});
// Help · Notation: each letter, its name and its drawing (the same ones as in the Algorithms sheet)
document.querySelectorAll('[data-turn]').forEach(c=>{
  const t=c.dataset.turn;c.insertAdjacentHTML('beforeend',DIAGRAMS.turn(t[0],t[1]==="'"?-1:t[1]==='2'?2:1));
});
// Help · Algorithms: every algorithm of the method, stage by stage, written the way the guide holds the cube (methods.js,
// sheet); a turned-over stage is written with U↔D and R↔L
const TURNED_OVER={U:'D',D:'U',R:'L',L:'R',F:'F',B:'B'};
// (the before → after pictures turn the cube: they are drawn on a copy, and the real cube is left as it was)
function algSheet(){
  $('algList').innerHTML=CUBE.withSnapshot(sheetHTML);
}
function sheetHTML(){
  let h='';
  const M=method(),algs=ALGORITHMS[M.id];
  for(const sec of M.sheet){
    h+='<h3>'+(sec.stage+1)+' · '+esc(tr('stage.'+M.stages[sec.stage].id))+'</h3><p class="ahold">'+esc(tr(sec.yellowUp?'algs.holdYellow':'algs.holdWhite'))+'</p>';
    for(const name of sec.algs){
      const A=algs[name],seq=CUBE.parseSeq(A.seq),starts=[],model=M.guide?COACH.modelSeq(M.id,name):seq;
      let pos=0;for(const g of A.groups||[seq.length]){if(pos)starts.push(pos);pos+=g;}
      let strip='';
      seq.forEach((m,i)=>{
        const t=sec.yellowUp&&!M.guide?TURNED_OVER[m.f]:m.f;
        strip+='<span'+(starts.includes(i)?' class="gs"':'')+'>'+DIAGRAMS.turn(t,m.n)+'<b>'+t+(m.n===-1?"'":m.n===2?'2':'')+'</b></span>';
      });
      for(const [i,m] of (sec.extra||[]).entries()){const t=TURNED_OVER[m.f];strip+='<span'+(i?'':' class="gs"')+'>'+DIAGRAMS.turn(t,m.n)+'<b>'+t+(m.n===-1?"'":m.n===2?'2':'')+'</b></span>';}
      if(sec.times)strip+='<span class="times">×'+sec.times+'</span>';
      let pics='';
      if(sec.keep){
        const all=[];for(let i=0;i<(sec.times||1);i++)all.push(...model);all.push(...(sec.extra||[]));
        CUBE.resetLogic();CUBE.apply(CUBE.invSeq(all));
        const view=METHODS.VIEW.yellow,before=topGrid(view,sec.keep);CUBE.resetLogic();
        pics='<div class="alg-pics">'+picsHTML(before,topGrid(view,sec.keep))+'</div>';
      }
      h+='<div class="acard"><div class="atitle">'+esc(tr('algs.'+name))+'</div><div class="alg-seq">'+strip+'</div>'+pics+'<p>'+trh('algs.'+name+'.when')+'</p></div>';
    }
  }
  return h;
}
document.addEventListener('keydown',e=>{
  if(helpOpen){if(e.key==='Escape')$('hClose').click();return;}
  if(e.key==='Escape'&&drawerOpen)openDrawer(false);
  if(e.key==='Escape'&&pickerOpen)openPicker(false);
});
window.addEventListener('pagehide',save);
// Leaving the app (another app, the screen locked) pauses the Challenge: the clock doesn't count the time away, and on
// coming back the cube waits hidden until you resume
document.addEventListener('visibilitychange',()=>{
  if(!document.hidden)return;
  if(challenge.state==='running'){challenge.base=challengeTime();challenge.state='paused';updateUI();}
  save();
});

// ================= Easter egg =================
let armed=false,earned=false,showcase=false,exploded=false,resetAnim=null,press=null,lastTouch=0,rearmAnim=null,sparks=null,inflow=null;
const PI_MS=Math.PI*1000;
// ---- Sound: bus with compressor and reverb so nothing sounds shrill ----
let actx=null,master=null,verb=null;
function ensureAudio(){
  try{
    if(!actx){const A=window.AudioContext||window.webkitAudioContext;if(A)actx=new A();}
    if(actx&&actx.state==='suspended')actx.resume();
    if(actx&&!master){
      const comp=actx.createDynamicsCompressor();
      comp.threshold.value=-20;comp.knee.value=12;comp.ratio.value=4;comp.attack.value=0.004;comp.release.value=0.25;
      comp.connect(actx.destination);
      master=actx.createGain();master.gain.value=0.6;master.connect(comp);
      const len=Math.floor(actx.sampleRate*2.4),ir=actx.createBuffer(2,len,actx.sampleRate);
      for(let ch=0;ch<2;ch++){const d=ir.getChannelData(ch);for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/len,3.2);}
      verb=actx.createConvolver();verb.buffer=ir;
      const vg=actx.createGain();vg.gain.value=0.45;verb.connect(vg);vg.connect(master);
    }
  }catch(e){actx=null;}
}
function bus(node,wet){
  node.connect(master);
  if(wet){const s=actx.createGain();s.gain.value=wet;node.connect(s);s.connect(verb);}
}
function noiseBuf(sec){
  const len=Math.floor(actx.sampleRate*sec),b=actx.createBuffer(1,len,actx.sampleRate),d=b.getChannelData(0);
  for(let i=0;i<len;i++)d[i]=Math.random()*2-1;return b;
}
// The click of the pieces snapping back together (strength 0 … 1)
function snapSound(k){
  ensureAudio();if(!actx||!master||k<0.05)return;
  try{
    const t=actx.currentTime,n=actx.createBufferSource(),f=actx.createBiquadFilter(),g=actx.createGain();
    n.buffer=noiseBuf(0.06);f.type='bandpass';f.frequency.value=2200;f.Q.value=1.4;
    g.gain.setValueAtTime(0.22*k,t);g.gain.exponentialRampToValueAtTime(0.0001,t+0.05);
    n.connect(f);f.connect(g);bus(g,0.1);n.start(t);n.stop(t+0.06);
  }catch(e){}
}
// Four soft bells (A minor)
function playChime(){
  ensureAudio();if(!actx||!master)return;
  try{
    const t=actx.currentTime,scale=[220,246.94,261.63,293.66,329.63,392,440];
    CALM_CODE.forEach((n,i)=>{
      const o=actx.createOscillator(),g=actx.createGain(),at=t+i*0.16;
      o.type='sine';o.frequency.value=scale[n]*2;
      g.gain.setValueAtTime(0.0001,at);g.gain.exponentialRampToValueAtTime(0.12,at+0.02);g.gain.exponentialRampToValueAtTime(0.0001,at+1.4);
      o.connect(g);bus(g,0.5);o.start(at);o.stop(at+1.5);
    });
  }catch(e){}
}
// Charge: warm chord (A minor) that rises and opens up little by little
function chargeSound(){
  if(!actx||!master)return null;
  try{
    const t=actx.currentTime,T=(PI_MS-500)/1000;
    const lp=actx.createBiquadFilter();lp.type='lowpass';lp.Q.value=4;
    lp.frequency.setValueAtTime(260,t);lp.frequency.exponentialRampToValueAtTime(2800,t+T);
    const g=actx.createGain();g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(0.13,t+T);
    lp.connect(g);bus(g,0.35);
    const os=[];
    [110,164.81,220].forEach(f=>[-6,6].forEach(c=>{
      const o=actx.createOscillator();o.type='sawtooth';o.detune.value=c;
      o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(f*1.5,t+T);
      o.connect(lp);o.start(t);os.push(o);
    }));
    const sub=actx.createOscillator();sub.type='sine';sub.frequency.setValueAtTime(55,t);sub.frequency.exponentialRampToValueAtTime(82.4,t+T);
    const sg=actx.createGain();sg.gain.value=0.5;sub.connect(sg);sg.connect(g);sub.start(t);os.push(sub);
    return {os,g};
  }catch(e){return null;}
}
function stopSound(sn){
  if(!sn||!actx)return;
  try{const t=actx.currentTime;sn.g.gain.cancelScheduledValues(t);sn.g.gain.setValueAtTime(sn.g.gain.value,t);sn.g.gain.exponentialRampToValueAtTime(0.0001,t+0.25);sn.os.forEach(o=>o.stop(t+0.3));}catch(e){}
}
// Explosion: deep thump, echoing burst and a bright chord that fades out
function boomSound(){
  if(!actx||!master)return;
  try{
    const t=actx.currentTime;
    const k=actx.createOscillator();k.type='sine';k.frequency.setValueAtTime(130,t);k.frequency.exponentialRampToValueAtTime(32,t+0.7);
    const kg=actx.createGain();kg.gain.setValueAtTime(0.9,t);kg.gain.exponentialRampToValueAtTime(0.001,t+1.1);
    k.connect(kg);bus(kg,0.15);k.start(t);k.stop(t+1.2);
    const n=actx.createBufferSource();n.buffer=noiseBuf(1.6);
    const nl=actx.createBiquadFilter();nl.type='lowpass';nl.frequency.setValueAtTime(3200,t);nl.frequency.exponentialRampToValueAtTime(140,t+1.4);
    const ng=actx.createGain();ng.gain.setValueAtTime(0.45,t);ng.gain.exponentialRampToValueAtTime(0.001,t+1.5);
    n.connect(nl);nl.connect(ng);bus(ng,0.6);n.start(t);
    const cl=actx.createBiquadFilter();cl.type='lowpass';cl.frequency.setValueAtTime(3000,t);cl.frequency.exponentialRampToValueAtTime(500,t+1.8);
    const cg=actx.createGain();cg.gain.setValueAtTime(0.0001,t);cg.gain.exponentialRampToValueAtTime(0.09,t+0.03);cg.gain.exponentialRampToValueAtTime(0.0001,t+2.2);
    cl.connect(cg);bus(cg,0.7);
    [220,261.63,329.63,493.88].forEach(f=>[-8,8].forEach(c=>{const o=actx.createOscillator();o.type='sawtooth';o.frequency.value=f;o.detune.value=c;o.connect(cl);o.start(t);o.stop(t+2.3);}));
  }catch(e){}
}

// ---- 3D neon rods on the edges of each piece ----
const EDGES=(()=>{
  const h=0.5,sq=y=>[[[-h,y,-h],[h,y,-h]],[[h,y,-h],[h,y,h]],[[h,y,h],[-h,y,h]],[[-h,y,h],[-h,y,-h]]];
  const L=[...sq(-h),[[-h,-h,-h],[-h,h,-h]],[[h,-h,-h],[h,h,-h]],[[h,-h,h],[h,h,h]],[[-h,-h,h],[-h,h,h]],...sq(h)];
  return L.map(([a,b])=>({a:new M3.Vector3(...a),d:new M3.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2])}));
})();
const ROD_N=26*12,rodGeo=new M3.BoxGeometry(1,1,1);
const rodCore=new M3.InstancedMesh(rodGeo,new M3.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:1,blending:M3.AdditiveBlending,depthWrite:false}),ROD_N);
const rodHalo=new M3.InstancedMesh(rodGeo,new M3.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0.3,blending:M3.AdditiveBlending,depthWrite:false}),ROD_N);
{const pal=LOOK.neon,c=new M3.Color();for(let i=0;i<ROD_N;i++){c.setHex(pal[Math.floor(i/12)%3]);rodCore.setColorAt(i,c);rodHalo.setColorAt(i,c);}}
[rodCore,rodHalo].forEach(r=>{r.visible=false;r.frustumCulled=false;r.renderOrder=5;scene.add(r);});
const _m=new M3.Matrix4(),_lm=new M3.Matrix4(),_q=new M3.Quaternion(),_s=new M3.Vector3(),_p=new M3.Vector3(),_X=new M3.Vector3(1,0,0),_dir=new M3.Vector3();
function updateRods(prog,now){
  container.updateMatrixWorld(true);
  let i=0;
  cubies.forEach(g=>{
    const dist=g.position.length()/1.733;
    const pc=Math.max(0,Math.min(1,(prog-dist*0.3)/0.7))*12;
    EDGES.forEach((E,ei)=>{
      const f=Math.max(0,Math.min(1,pc-ei));
      if(f<=0){_m.makeScale(0,0,0);rodCore.setMatrixAt(i,_m);rodHalo.setMatrixAt(i,_m);i++;return;}
      _dir.copy(E.d).normalize();_q.setFromUnitVectors(_X,_dir);
      _p.copy(E.a).addScaledVector(E.d,f/2);
      const len=f;
      _s.set(len,0.045,0.045);_lm.compose(_p,_q,_s);_m.multiplyMatrices(g.matrixWorld,_lm);rodCore.setMatrixAt(i,_m);
      _s.set(len+0.05,0.15,0.15);_lm.compose(_p,_q,_s);_m.multiplyMatrices(g.matrixWorld,_lm);rodHalo.setMatrixAt(i,_m);
      i++;
    });
  });
  _m.makeScale(0,0,0);for(;i<ROD_N;i++){rodCore.setMatrixAt(i,_m);rodHalo.setMatrixAt(i,_m);}
  rodCore.instanceMatrix.needsUpdate=true;rodHalo.instanceMatrix.needsUpdate=true;
  rodCore.visible=rodHalo.visible=true;
  rodCore.material.opacity=0.75+0.25*Math.sin(now/45);
  rodHalo.material.opacity=0.18+0.22*prog;
}
function hideRods(){rodCore.visible=rodHalo.visible=false;container.position.set(0,0,0);}
// Sparks that gather toward the cube at the end of the charge
function inflowStart(){
  const n=160,pos=new Float32Array(n*3),col=new Float32Array(n*3),st=[];
  const pal=[...LOOK.neon,LOOK.faces.U],c=new M3.Color();
  for(let i=0;i<n;i++){
    const v=new M3.Vector3(Math.random()-0.5,Math.random()-0.5,Math.random()-0.5).normalize().multiplyScalar(3.2+Math.random()*1.4);
    st.push(v);pos.set([v.x,v.y,v.z],i*3);c.setHex(pal[i%4]);col.set([c.r,c.g,c.b],i*3);
  }
  const geo=new M3.BufferGeometry();geo.setAttribute('position',new M3.BufferAttribute(pos,3));geo.setAttribute('color',new M3.BufferAttribute(col,3));
  const pts=new M3.Points(geo,new M3.PointsMaterial({size:0.12,vertexColors:true,transparent:true,opacity:0,depthWrite:false,blending:M3.AdditiveBlending}));
  scene.add(pts);inflow={pts,st};
}
function inflowUpdate(s){
  const p=inflow.pts.geometry.attributes.position,e=s*s;
  for(let i=0;i<inflow.st.length;i++){const v=inflow.st[i],k=1-e*0.85;p.array[i*3]=v.x*k;p.array[i*3+1]=v.y*k;p.array[i*3+2]=v.z*k;}
  p.needsUpdate=true;inflow.pts.material.opacity=Math.min(1,s*1.6);
}
function inflowStop(){if(!inflow)return;scene.remove(inflow.pts);inflow.pts.geometry.dispose();inflow.pts.material.dispose();inflow=null;}
function cancelPress(){
  if(!press)return;
  stopSound(press.snd);press=null;hideRods();inflowStop();
}
// Flash of light on explosion
const flashLight=new M3.PointLight(0xffffff,0,14);scene.add(flashLight);
let flashT=0;
const FLOOR=LOOK.floorY;
// The pieces fall onto the drawn floor (low strip of the stage): their footprint on screen is corrected
const HF=new M3.Vector3(camDir.x,0,camDir.z).normalize(),_pv=new M3.Vector3();
const BAND={top:0.80,bottom:0.91,left:0.07,right:0.93};
function keepOnDrawnFloor(g,v){
  for(let it=0;it<14;it++){
    _pv.set(g.position.x,FLOOR+HALF(),g.position.z).project(camera);
    const sx=(_pv.x+1)/2,sy=(1-_pv.y)/2;let moved=false;
    if(sy<BAND.top){g.position.addScaledVector(HF,0.12);moved=true;const d=v.dot(HF);if(d<0)v.addScaledVector(HF,-1.5*d);}
    else if(sy>BAND.bottom){g.position.addScaledVector(HF,-0.12);moved=true;const d=v.dot(HF);if(d>0)v.addScaledVector(HF,-1.5*d);}
    if(sx<BAND.left){g.position.addScaledVector(rightW,0.12);moved=true;const d=v.dot(rightW);if(d<0)v.addScaledVector(rightW,-1.5*d);}
    else if(sx>BAND.right){g.position.addScaledVector(rightW,-0.12);moved=true;const d=v.dot(rightW);if(d>0)v.addScaledVector(rightW,-1.5*d);}
    if(!moved)break;
  }
}
// What flies after the explosion: the loose pieces and the core with its centers
let coreBody=null;
const flying=()=>coreBody?[...cubies,coreBody]:cubies;
// Collisions between pieces: they don't pass through each other; if they don't fit on the floor, they pile up. At rest they "sleep" and stop moving.
const PH=()=>0.98*SC,PW=()=>1.04*SC,HALF=()=>0.5*SC;
function collide(){
  const n=cubies.length,PIECE_H=PH(),PIECE_W=PW();
  for(let i=0;i<n;i++){
    const A=cubies[i],a=A.userData;if(!a.v)continue;
    for(let j=i+1;j<n;j++){
      const B=cubies[j],b=B.userData;if(!b.v||(a.sleep&&b.sleep))continue;
      const dx=B.position.x-A.position.x,dy=B.position.y-A.position.y,dz=B.position.z-A.position.z;
      if(Math.abs(dy)>=PIECE_H)continue;
      let h=Math.hypot(dx,dz);if(h>=PIECE_W)continue;
      const pv=PIECE_H-Math.abs(dy),ph=PIECE_W-h;
      if(pv<ph){
        // one on top of another: the top one rests
        let up=dy>0?B:A,dn=up===A?B:A;
        if(up.userData.sleep){up.userData.sleep=false;up.userData.still=0;}
        up.position.y+=pv;const u=up.userData;
        if(u.v.y<0)u.v.y=0;u.v.x*=0.9;u.v.z*=0.9;u.rest=true;
        // if it ended up on the edge of the one below, it slides outward
        if(h>0.3*SC&&(u.slid=(u.slid||0)+1)<120){const sx=(up.position.x-dn.position.x)/h,sz=(up.position.z-dn.position.z)/h;u.v.x+=sx*0.12;u.v.z+=sz*0.12;}
      }else{
        // side by side: they separate horizontally
        let nx,nz;if(h<1e-4){const t=Math.random()*Math.PI*2;nx=Math.cos(t);nz=Math.sin(t);h=0;}else{nx=dx/h;nz=dz/h;}
        const ka=a.sleep?0:b.sleep?1:0.5,kb=1-ka;
        A.position.x-=nx*ph*ka;A.position.z-=nz*ph*ka;B.position.x+=nx*ph*kb;B.position.z+=nz*ph*kb;
        const vn=(b.v.x-a.v.x)*nx+(b.v.z-a.v.z)*nz;
        if(vn<0){const imp=-vn*1.2;a.v.x-=nx*imp*ka;a.v.z-=nz*imp*ka;b.v.x+=nx*imp*kb;b.v.z+=nz*imp*kb;}
      }
    }
  }
}
// The core with its centers is heavy: a piece that meets one of its parts (a center, or the core between them) is
// pushed away, and the body doesn't move
function collideBody(){
  if(!coreBody)return;
  const B=coreBody.userData,PIECE_H=PH(),PIECE_W=PW(),parts=[coreBody.position];
  for(const c of coreBody.children)if(c!==G.core)parts.push(c.getWorldPosition(new M3.Vector3()));
  for(const A of cubies){
    const a=A.userData;if(!a.v||(a.sleep&&B.sleep))continue;
    for(const P of parts){
      const dx=A.position.x-P.x,dy=A.position.y-P.y,dz=A.position.z-P.z;
      if(Math.abs(dy)>=PIECE_H)continue;
      const h=Math.hypot(dx,dz);if(h>=PIECE_W)continue;
      const pv=PIECE_H-Math.abs(dy),ph=PIECE_W-h;
      if(a.sleep){a.sleep=false;a.still=0;}
      if(pv<ph&&dy>0){
        // on top of it: it rests there (sliding off if it is near the edge)
        A.position.y+=pv;if(a.v.y<0)a.v.y=0;a.v.x*=0.9;a.v.z*=0.9;a.rest=true;
        if(h>0.3*SC){a.v.x+=dx/h*0.12;a.v.z+=dz/h*0.12;}
      }else{
        const nx=h<1e-4?1:dx/h,nzz=h<1e-4?0:dz/h;
        A.position.x+=nx*ph;A.position.z+=nzz*ph;
        const vn=a.v.x*nx+a.v.z*nzz;if(vn<0){a.v.x-=nx*vn*1.2;a.v.z-=nzz*vn*1.2;}
      }
    }
  }
}
function explode(){
  const sn=press&&press.snd;press=null;stopSound(sn);hideRods();inflowStop();
  exploded=true;showcase=false;earned=false;pd=null;ptrs.clear();
  openDrawer(false);
  boomSound();flashT=performance.now();boomT=flashT;
  container.updateMatrixWorld(true);
  // the core and the six centers screwed to it fly as one heavy body (on the 2×2, the core alone): slower, turning less
  coreBody=new M3.Group();scene.add(coreBody);
  coreBody.position.copy(container.position);coreBody.quaternion.copy(container.quaternion);coreBody.updateMatrixWorld(true);
  const held=CUBE.size===3?cubies.filter(g=>nz(g.userData.id.split(',').map(Number))===1):[];
  coreBody.attach(G.core);held.forEach(g=>{coreBody.attach(g);g.userData.v=null;});G.showCore(true);
  Object.assign(coreBody.userData,{v:new M3.Vector3((Math.random()-0.5)*0.8+0.3,3.2+Math.random()*1.4,(Math.random()-0.5)*0.8+0.4),
    w:new M3.Vector3((Math.random()-0.5)*4,(Math.random()-0.5)*4,(Math.random()-0.5)*4),half:(CUBE.size===3?1.5:LOOK.core.ball2)*SC,
    sleep:false,still:0,flat:null,slid:0});
  cubies.forEach(g=>{
    if(held.includes(g))return;
    scene.attach(g);
    const dir=g.position.clone();if(dir.lengthSq()<0.01)dir.set(0,1,0);dir.normalize();
    g.userData.v=dir.multiplyScalar(2.2+Math.random()*2.2).add(new M3.Vector3((Math.random()-0.5)*1.6+0.6,4+Math.random()*3,(Math.random()-0.5)*1.6+1.0));
    g.userData.w=new M3.Vector3((Math.random()-0.5)*12,(Math.random()-0.5)*12,(Math.random()-0.5)*12);
    g.userData.sleep=false;g.userData.still=0;g.userData.flat=null;g.userData.slid=0;
  });
  const n=360,pos=new Float32Array(n*3),col=new Float32Array(n*3),vel=[];
  const pal=[...LOOK.neon,...Object.values(LOOK.faces)];
  const c=new M3.Color();
  for(let i=0;i<n;i++){
    c.setHex(pal[i%pal.length]);col.set([c.r,c.g,c.b],i*3);
    vel.push(new M3.Vector3(Math.random()-0.5,Math.random()-0.3,Math.random()-0.5).normalize().multiplyScalar(4+Math.random()*7));
  }
  const geo=new M3.BufferGeometry();
  geo.setAttribute('position',new M3.BufferAttribute(pos,3));
  geo.setAttribute('color',new M3.BufferAttribute(col,3));
  const mat=new M3.PointsMaterial({size:0.14,vertexColors:true,transparent:true,opacity:1,depthWrite:false,blending:M3.AdditiveBlending});
  sparks={pts:new M3.Points(geo,mat),vel,t0:performance.now()};
  scene.add(sparks.pts);
  setTimeout(()=>{if(exploded&&!rearmAnim)$('rearm').hidden=false;},1300);
  updateUI();
}
let boomT=0;const _qs=new M3.Quaternion(),_ws=new M3.Vector3();
function physics(dt,cubes){
  if(cubes){
    for(const g of flying()){
      const u=g.userData;if(!u.v||u.sleep)continue;
      const hf=u.half||HALF();
      u.v.y-=16*dt;
      g.position.addScaledVector(u.v,dt);
      u.rest=false;
      if(g.position.y<FLOOR+hf){
        g.position.y=FLOOR+hf;
        if(Math.abs(u.v.y)>1.2)u.v.y=-u.v.y*0.35;else u.v.y=0;
        u.v.x*=0.72;u.v.z*=0.72;u.w.multiplyScalar(0.6);
      }
      if(g.position.y<=FLOOR+hf+0.001&&u.v.y===0)u.rest=true;
    }
    // at first the pieces come out together: collisions start once they have separated
    if(performance.now()-boomT>350)for(let k=0;k<3;k++){collide();collideBody();}
    for(const g of flying()){
      const u=g.userData;if(!u.v)continue;
      if(!u.sleep&&g.position.y<FLOOR+2.6)keepOnDrawnFloor(g,u.v);
      if(u.rest&&!u.flat){
        // resting: it lies down on one face, like a real piece
        let best=SNAPS[0],bv=-1;for(const sn of SNAPS){const d=Math.abs(g.quaternion.dot(sn));if(d>bv){bv=d;best=sn;}}
        const r=g.quaternion.clone().multiply(best.clone().invert());const tw=new M3.Quaternion(0,r.y,0,r.w);
        u.flat=tw.lengthSq()>1e-6?tw.normalize().multiply(best):best.clone();
      }
      if(u.flat&&(u.rest||u.sleep))g.quaternion.slerp(u.flat,0.12);
      if(u.sleep)continue;
      if(u.rest){u.v.x*=0.9;u.v.z*=0.9;u.w.multiplyScalar(0.85);}
      const ang=u.w.length()*dt;
      if(ang>1e-5)g.quaternion.premultiply(_qs.setFromAxisAngle(_ws.copy(u.w).normalize(),ang));
      // still for a while: it falls asleep
      if(u.rest&&Math.hypot(u.v.x,u.v.z)<0.2){if(++u.still>24){u.sleep=true;u.v.set(0,0,0);u.w.set(0,0,0);}}else u.still=0;
    }
  }
  if(sparks){
    const p=sparks.pts.geometry.attributes.position,life=(performance.now()-sparks.t0)/1700;
    for(let i=0;i<sparks.vel.length;i++){
      const v=sparks.vel[i];v.y-=6*dt;v.multiplyScalar(0.985);
      p.array[i*3]+=v.x*dt;p.array[i*3+1]+=v.y*dt;p.array[i*3+2]+=v.z*dt;
    }
    p.needsUpdate=true;sparks.pts.material.opacity=Math.max(0,1-life);
    if(life>=1){scene.remove(sparks.pts);sparks.pts.geometry.dispose();sparks.pts.material.dispose();sparks=null;}
  }
}
// Does something when the cube is assembled again (if it exploded, it assembles it first)
let afterRearm=null;
function whenAssembled(fn){if(!exploded){fn();return;}afterRearm=fn;rearm();}
function rearm(){
  if(!exploded||rearmAnim)return;
  ensureAudio();
  $('rearm').hidden=true;
  container.updateMatrixWorld(true);
  rearmAnim={t0:performance.now(),items:cubies.filter(g=>g.parent!==coreBody).map(g=>{
    const fr=CUBE.frameOf(g.userData.id);
    const tp=new M3.Vector3(fr.p[0]*OFF,fr.p[1]*OFF,fr.p[2]*OFF).applyMatrix4(container.matrixWorld);
    const tq=container.quaternion.clone().multiply(orientFrom(fr.R));
    return {g,p0:g.position.clone(),q0:g.quaternion.clone(),tp,tq,delay:Math.random()*0.25};
  })};
  // the core with its centers goes back to where the cube is, and the pieces close around it
  if(coreBody)rearmAnim.items.push({g:coreBody,p0:coreBody.position.clone(),q0:coreBody.quaternion.clone(),tp:container.position.clone(),tq:container.quaternion.clone(),delay:0});
}
$('rearm').onclick=rearm;
// Showcase: slow random turning so the white (and the π) shows up from time to time
const tumble={vy:0.0003,vp:0,ty:0.0003,tp:0,next:0};
function eggFrame(now,dt){
  showcase=earned&&!calm&&!exploded&&!inside&&isSolved()&&!pd&&!busy&&!queue.length&&!G.viewAnim&&!G.inertia&&!helpOpen&&now-lastTouch>900;
  // (contemplation drifts the same way when left alone)
  const drift=showcase||calm&&!pd&&!G.viewAnim&&!G.inertia&&now-lastTouch>1500;
  if(drift&&!press){
    if(now>tumble.next){
      tumble.ty=(0.00016+Math.random()*0.00024)*(Math.random()<0.5?-1:1);
      tumble.tp=(Math.random()-0.5)*0.0005;
      tumble.next=now+3500+Math.random()*3500;
    }
    const a=Math.min(1,dt/1800);
    tumble.vy+=(tumble.ty-tumble.vy)*a;tumble.vp+=(tumble.tp-tumble.vp)*a;
    turnView(tumble.vy*dt,tumble.vp*dt);
  }
  // very faint π that blinks slowly, only with the cube solved by you
  const target=(earned&&isSolved()&&!exploded)?0.15*(0.5-0.5*Math.cos(now*2*Math.PI/6500)):0;
  for(const m of piMats)m.opacity+=(target-m.opacity)*Math.min(1,dt/200);
  // a turn started while holding the π (with another finger, on a button): the charge stops, so the cube never bursts
  // in the middle of a turn
  if(press&&(busy||queue.length||scrambling))cancelPress();
  if(press){
    const el=now-press.t0;
    if(el>500){
      if(!press.snd)press.snd=chargeSound();
      const prog=Math.min(1,(el-500)/(PI_MS-500));
      updateRods(prog,now);
      // the cube shakes more and more and the pieces light up
      const amp=0.05*prog*prog;
      container.position.set((Math.random()-0.5)*amp,(Math.random()-0.5)*amp,(Math.random()-0.5)*amp);
      for(const m of stickerMats){m.emissiveIntensity=(m.userData.glow??STICKER_GLOW)+0.5*prog;}
      if(prog>0.6){if(!inflow)inflowStart();inflowUpdate((prog-0.6)/0.4);}
    }
    if(el>=PI_MS)explode();
  }
  if(flashT){const k=(now-flashT)/600;flashLight.intensity=k<1?4*(1-k)*(1-k):0;if(k>=1)flashT=0;}
  if(exploded||sparks)physics(Math.min(0.033,dt/1000),exploded&&!rearmAnim);
  if(resetAnim){
    const t=(now-resetAnim.t0)/1000;let all=true;const IQ=new M3.Quaternion();
    for(const it of resetAnim.items){
      const k=Math.min(1,Math.max(0,(t-it.delay)/0.8));if(k<1)all=false;
      const e=k<.5?2*k*k:1-Math.pow(-2*k+2,2)/2;
      it.g.position.lerpVectors(it.p0,it.p1,e);
      const lift=Math.sin(Math.PI*k)*0.5;if(lift>0)it.g.position.addScaledVector(it.p1.clone().normalize(),lift);
      it.g.quaternion.copy(it.q0).slerp(IQ,e);
    }
    if(all){resetAnim=null;syncFromLogic();updateUI();save();
      showTipFor($('bScramble'),tr('scramble.start'));}
  }
  if(rearmAnim){
    const t=(now-rearmAnim.t0)/1000;let all=true;
    for(const it of rearmAnim.items){
      const k=Math.min(1,Math.max(0,(t-it.delay)/0.9));if(k<1)all=false;
      const e=1-Math.pow(1-k,3);
      it.g.position.lerpVectors(it.p0,it.tp,e);
      it.g.quaternion.copy(it.q0).slerp(it.tq,e);
    }
    if(all){
      if(coreBody){for(const c of [...coreBody.children])container.attach(c);scene.remove(coreBody);coreBody=null;}
      G.showCore(false);G.setCoreFrame(CUBE.frame());
      cubies.forEach(g=>{container.attach(g);syncGroup(g);Object.assign(g.userData,{v:null,w:null,flat:null,sleep:false,still:0,rest:false,slid:0});});
      rearmAnim=null;exploded=false;lastTouch=now;
      updateUI();
      const f=afterRearm;afterRearm=null;if(f)f();
    }
  }
}

// ================= Main loop =================
window.addEventListener('resize',resize);
let lastFrame=0;
function loopBody(now){
  if(G.stepView(now)){quizBack();updateUI();save();}
  // (each skin has its own glow; the piece to look at glows a little more)
  for(const m of stickerMats)m.emissiveIntensity=m.userData.glow??STICKER_GLOW;
  for(const m of focusMats)m.emissiveIntensity=(m.userData.glow??STICKER_GLOW)+0.25;
  // the arrows follow the cube while you turn it
  if(arrowTurnNow&&(G.viewAnim||G.inertia||pd))placeArrows(arrowTurnNow);
  const dt=Math.min(50,now-(lastFrame||now));lastFrame=now;
  eggFrame(now,dt);
  // After a few seconds without touching the cube, it sways a little
  G.idleSway(now,dt,!pd&&!busy&&!queue.length&&!scrambling&&!G.viewAnim&&!G.inertia&&!exploded&&!rearmAnim&&!resetAnim&&!press&&!showcase&&!calm&&!helpOpen&&now-lastTouch>6000);
  const tip=$('tip');
  const tipTxt=tipDone?'':tr('hint.drag');
  if(tip.textContent!==tipTxt){tip.textContent=tipTxt;tip.hidden=!tipTxt;}
  if(mode==='challenge')setClock(fmt(challengeTime()));
  // Up to 60 frames per second while something moves, 30 in slow animations and none if nothing changes
  const moving=exploded&&!rearmAnim&&flying().some(g=>g.userData.v&&!g.userData.sleep);
  if(inside)insideFrame(dt);
  if(opened)openFrame(dt);
  const fast=busy||queue.length||G.viewAnim||G.inertia||pd||press||moving||sparks||rearmAnim||resetAnim||flashT||inflow||(inside&&inside.k!==inside.to)||opened;
  const slow=G.swayAmp>0||showcase||calm||piMats.some(m=>m.opacity>0.002);
  if(G.isDirty()||now-lastDraw>=(fast?15:slow?32:Infinity)){lastDraw=now;G.render();}
}
let lastDraw=0;
// Challenge clock: one fixed-width cell per character; only the digit that changed is updated
let clockCells=null;
function setClock(s){
  const el=$('timeVal');
  if(!clockCells||clockCells.length!==s.length){
    el.textContent='';el.setAttribute('aria-label',s);
    clockCells=[...s].map(ch=>{const sp=document.createElement('span');if(ch===':'||ch==='.')sp.className='sep';sp.setAttribute('aria-hidden','true');sp.textContent=ch;el.appendChild(sp);return sp;});
    return;
  }
  for(let i=0;i<s.length;i++)if(clockCells[i].textContent!==s[i])clockCells[i].textContent=s[i];
  if(s[s.length-1]==='0')el.setAttribute('aria-label',s);
}
// The cube keeps being drawn even if some other part fails
let errShown=false;
function loop(now){
  try{loopBody(now);}
  catch(err){if(!errShown){errShown=true;showErr(tr('err.runtime',{msg:err&&err.message||err}));}try{G.render();}catch(e){}}
  requestAnimationFrame(loop);
}

// ================= Start =================
try{buildCube();if(!load()){CUBE.resetLogic();syncFromLogic();}armed=!isSolved();skinButtons();}
catch(e){showErr(tr('err.load',{msg:e.message}));try{CUBE.resetLogic();syncFromLogic();}catch(_){}}
// (after loading: the lesson list and the Algorithms sheet are the saved method's, and the turns menu the saved size's)
try{buildPicker();algSheet();fillTurns();}catch(e){showErr(tr('err.runtime',{msg:e.message}));}
try{resize();}catch(e){showErr(tr('err.runtime',{msg:e.message}));}
try{updateUI();}catch(e){showErr(tr('err.runtime',{msg:e.message}));}
if(badSave)setTimeout(()=>showTipFor($('stage'),tr('err.badSave'),5000),400);
requestAnimationFrame(loop);
}
})();
