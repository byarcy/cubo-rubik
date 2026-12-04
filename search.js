/* search.js · Finds short turn sequences for the intuitive steps, the ones no recipe covers: the CFOP cross and the F2L
   pairs. It only follows the pieces that matter (each one as a small number: where it is and how it is turned), knows
   for every face turn where each of those numbers goes, and keeps tables of distances: how many turns, at least, bring
   the cross (or a pair) home. With them the search only goes down paths that can still end in time (iterative
   deepening). The tables are built the first time they are needed, in a fraction of a second.
   Model faces (white = U): in CFOP the cross is white (U) and the free layer is yellow (D). Uses CUBE. Exposes SEARCH. */
const SEARCH=(function(){
const {key}=CUBE;
// The 18 face turns: 6 faces × (clockwise, counter-clockwise, half)
const FACES=['U','D','R','L','F','B'],TURN_LIST=[];
for(const f of FACES)for(const n of [1,-1,2])TURN_LIST.push({f,n});
const NT=TURN_LIST.length;
// A quarter turn of vector v about axis a (s > 0: one way, s < 0: the other), as in cube_logic.js
function rot(v,a,s){
  const b=(a+1)%3,c=(a+2)%3,w=[v[0],v[1],v[2]];
  if(s>0){w[b]=-v[c];w[c]=v[b];}else{w[b]=v[c];w[c]=-v[b];}
  return w;
}
const I3=[[1,0,0],[0,1,0],[0,0,1]];
const stateKey=(p,R)=>key(p)+'|'+key(R[0])+'|'+key(R[1])+'|'+key(R[2]);

// ---- One piece: every state it can reach (0 = solved) and, for each turn, where each state goes ----
const pieceCache={};
function piece(id){
  if(pieceCache[id])return pieceCache[id];
  const states=[{p:id.split(',').map(Number),R:I3}],index={[stateKey(states[0].p,I3)]:0},quarter={};
  for(const f of FACES)quarter[f]=[];
  for(let i=0;i<states.length;i++){
    const {p,R}=states[i];
    for(const f of FACES){
      const [a,l,s]=CUBE.MOVES[f];
      let np=p,nR=R;
      if(p[a]===l){np=rot(p,a,s);nR=R.map(c=>rot(c,a,s));}
      const k=stateKey(np,nR);
      if(!(k in index)){index[k]=states.length;states.push({p:np,R:nR});}
      quarter[f][i]=index[k];
    }
  }
  // the 18 turns from the quarter turns (counter-clockwise = three quarters, half = two)
  const n=states.length,next=new Int16Array(n*NT);
  TURN_LIST.forEach((t,m)=>{
    for(let i=0;i<n;i++){
      const q=x=>quarter[t.f][x];
      next[i*NT+m]=t.n===1?q(i):t.n===2?q(q(i)):q(q(q(i)));
    }
  });
  return pieceCache[id]={id,n,states,index,next};
}
// The state number of a piece in the real cube now
function stateOf(id){const pc=piece(id),fr=CUBE.frameOf(id);return pc.index[stateKey(fr.p,fr.R)];}

// ---- Distance tables: for a group of pieces, how many turns (with these turns) bring all of them home ----
// The group is encoded as one number (each piece in base «its number of states»: stride[i] is what one state of piece i
// is worth). Built by a breadth-first walk.
function distTable(ids,turns){
  const P=ids.map(piece),L=P.length,size=P.reduce((a,p)=>a*p.n,1),dist=new Int8Array(size).fill(-1);
  const stride=new Array(L);
  for(let i=L-1,w=1;i>=0;i--){stride[i]=w;w*=P[i].n;}
  const encode=st=>{let x=0;for(let i=0;i<L;i++)x+=st[i]*stride[i];return x;};
  const st=new Array(L);
  let frontier=[0];dist[0]=0;
  for(let d=0;frontier.length;d++){
    const nextF=[];
    for(const x of frontier){
      for(let i=0,r=x;i<L;i++){st[i]=Math.floor(r/stride[i]);r%=stride[i];}
      for(const m of turns){
        let y=0;
        for(let i=0;i<L;i++)y+=P[i].next[st[i]*NT+m]*stride[i];
        if(dist[y]<0){dist[y]=d+1;nextF.push(y);}
      }
    }
    frontier=nextF;
  }
  return {ids,P,dist,encode};
}
const ALL_TURNS=TURN_LIST.map((t,i)=>i);
// In F2L the cross face (white, U) is not turned: only the yellow layer and the four sides
const F2L_TURNS=TURN_LIST.map((t,i)=>i).filter(i=>TURN_LIST[i].f!=='U');
const tables={};
const table=(name,ids,turns)=>tables[name]||(tables[name]=distTable(ids,turns));
const CROSS=['0,1,1','-1,1,0','0,1,-1','1,1,0'];
const crossTable=()=>table('cross',CROSS,ALL_TURNS);
// the same, without turning the cross face (as in F2L): a cross only turned a bit (its face moved) is far from home
const crossTableF2L=()=>table('crossF2L',CROSS,F2L_TURNS);
// The four F2L slots: a white corner and the middle edge under it
const PAIRS=['1,1,1','-1,1,1','-1,1,-1','1,1,-1'].map(c=>{const p=c.split(',');return [c,p[0]+',0,'+p[2]];});
// A pair as one number (corner state × its edge's number of states + edge state; 0 = in its slot), with a table of
// where each turn takes it, and its distances with a given set of turns (only the pair: a few hundred states, so a set
// of turns of its own costs nothing and makes a much closer guess than the table with every turn)
const pairMv={};
function pairMoves(k){
  if(pairMv[k])return pairMv[k];
  const [a,b]=PAIRS[k].map(piece),mv=new Int16Array(a.n*b.n*NT);
  for(let x=0;x<a.n;x++)for(let y=0;y<b.n;y++)for(let m=0;m<NT;m++)mv[(x*b.n+y)*NT+m]=a.next[x*NT+m]*b.n+b.next[y*NT+m];
  return pairMv[k]={mv,size:a.n*b.n,now:()=>stateOf(PAIRS[k][0])*b.n+stateOf(PAIRS[k][1])};
}
function pairDist(k,turns){
  const name='pair'+k+':'+turns.join(',');
  if(tables[name])return tables[name];
  const {mv,size}=pairMoves(k),dist=new Int8Array(size).fill(-1);
  let frontier=[0];dist[0]=0;
  for(let d=0;frontier.length;d++){
    const nextF=[];
    for(const x of frontier)for(const m of turns){const y=mv[x*NT+m];if(dist[y]<0){dist[y]=d+1;nextF.push(y);}}
    frontier=nextF;
  }
  return tables[name]=dist;
}

// Two turns in a row on the same face are one turn; opposite faces are tried in one order only
const OPP={U:'D',D:'U',R:'L',L:'R',F:'B',B:'F'};
const allowedAfter=(last,f)=>last==null||(f!==last&&!(OPP[f]===last&&'DLB'.includes(f)));

// ---- The cross: the table is exact, so the shortest ways are found by always taking a turn that brings it closer ----
// Returns the shortest routes (each a list of turns), one per first turn that starts one, or [] if it is done
function crossRoutes(){
  const T=crossTable();
  let st=CROSS.map(stateOf);
  const dist=s=>T.dist[T.encode(s)];
  const d0=dist(st);
  if(d0<=0)return [];
  const routes=[];
  for(const m of ALL_TURNS){
    const s1=st.map((v,i)=>T.P[i].next[v*NT+m]);
    if(dist(s1)!==d0-1)continue;
    const route=[m];let s=s1;
    while(dist(s)>0){
      const last=TURN_LIST[route[route.length-1]].f;
      const mm=ALL_TURNS.find(x=>TURN_LIST[x].f!==last&&dist(s.map((v,i)=>T.P[i].next[v*NT+x]))===dist(s)-1);
      route.push(mm);s=s.map((v,i)=>T.P[i].next[v*NT+mm]);
    }
    routes.push(route.map(x=>({...TURN_LIST[x]})));
  }
  return routes;
}
// How many turns bring the cross home (f2l: without turning its face)
const crossDistance=f2l=>{const T=f2l?crossTableF2L():crossTable();return T.dist[T.encode(CROSS.map(stateOf))];};

// ---- F2L: the shortest way to put pair k in, keeping the cross and the pairs «keep» (slot numbers) ----
// Iterative deepening over the cross, the pairs kept and the one being placed; a path is dropped as soon as the tables
// say it can't end in the turns left. «turns»: the turns it may use (indexes of TURN_LIST; all but the cross face, or
// fewer). Returns the route (a list of turns, [] if the pair is already in with everything kept), or null if there is
// none in maxDepth turns or fewer (or none found in «work» positions looked at).
function pairRoute(k,keep,maxDepth=14,turns=F2L_TURNS,work=Infinity){
  const C=crossTableF2L(),ks=[k,...keep.filter(j=>j!==k)];
  const mvs=ks.map(j=>pairMoves(j).mv),ds=ks.map(j=>pairDist(j,turns));
  const crossSt=CROSS.map(stateOf),pairSt=ks.map(j=>pairMoves(j).now());
  // (a pair that can't get home with these turns: no way)
  const h=(cs,ps)=>{let v=C.dist[C.encode(cs)];for(let i=0;i<ps.length;i++){const d=ds[i][ps[i]];if(d<0)return 99;if(d>v)v=d;}return v;};
  const path=[];
  const dfs=(cs,ps,g,bound,last)=>{
    if(--work<0)return false;
    const hv=h(cs,ps);
    if(hv===0)return true;
    if(g+hv>bound)return false;
    for(const m of turns){
      const f=TURN_LIST[m].f;
      if(!allowedAfter(last,f))continue;
      const cs2=cs.map((v,i)=>C.P[i].next[v*NT+m]);
      const ps2=ps.map((x,j)=>mvs[j][x*NT+m]);
      path.push(m);
      if(dfs(cs2,ps2,g+1,bound,f))return true;
      path.pop();
    }
    return false;
  };
  for(let bound=h(crossSt,pairSt);bound<=maxDepth&&work>0;bound++)if(dfs(crossSt,pairSt,0,bound,null))return path.map(x=>({...TURN_LIST[x]}));
  return null;
}
// ---- F2L · the way a person would put pair k in ----
// The shortest way may turn any side (L2 F2 L2 F2). A person turns the free layer (yellow) and the two faces of the
// slot, a quarter at a time, plus the faces of the slot where a piece of the pair is stuck (to take it out) and the
// side of an edge of the cross that is out (to put it back). That way is used if it is at most two turns longer than
// the shortest; if not, the same faces with half turns too; if not, the shortest. (Each of those two searches gives up
// after WORK positions, so a way is always found at once: the shortest is the fallback.)
const sideFaces=p=>[0,2].filter(a=>p[a]).map(a=>CUBE.FACE_OF[key(a?[0,0,p[2]]:[p[0],0,0])]);
const WORK=40000;
function f2lRoute(k,keep){
  const S=pairRoute(k,keep);
  if(!S||!S.length)return S;
  const faces=new Set(sideFaces(PAIRS[k][0].split(',').map(Number)));
  for(const id of PAIRS[k]){const p=CUBE.frameOf(id).p;if(p[1]!==-1&&p[0]&&p[2])sideFaces(p).forEach(f=>faces.add(f));}
  for(const id of CROSS)if(stateOf(id))sideFaces(CUBE.frameOf(id).p).forEach(f=>faces.add(f));
  for(const amounts of [[1,-1],[1,-1,2]]){
    const turns=ALL_TURNS.filter(i=>TURN_LIST[i].f==='D'||faces.has(TURN_LIST[i].f)&&amounts.includes(TURN_LIST[i].n));
    const r=pairRoute(k,keep,S.length+2,turns,WORK);
    if(r)return r;
  }
  return S;
}
// The pairs in their slots now (slot numbers)
const pairsIn=()=>PAIRS.map((pr,k)=>k).filter(k=>PAIRS[k].every(id=>stateOf(id)===0));
// The pair that goes in with the fewest turns, keeping the cross and the pairs already in: {slot, route}, or null if
// they are all in
function f2lNext(maxDepth=14){
  const done=pairsIn(),todo=PAIRS.map((pr,k)=>k).filter(k=>!done.includes(k));
  let best=null;
  for(const k of todo){
    const route=pairRoute(k,done,best?best.route.length-1:maxDepth);
    if(route)best={slot:k,route};
  }
  return best;
}

return {crossRoutes,crossDistance,f2lNext,pairRoute,f2lRoute,pairsIn,PAIRS,CROSS,TURN_LIST,piece,stateOf};
})();
