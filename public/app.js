{
// 만리장성 QR 주문 (Firebase 버전)
// 주소: /#table-3 → 3번 테이블 손님 화면, /#counter → 카운터(구글 로그인), / → 안내 화면
const M={};MENU.forEach(c=>c[1].forEach(m=>{M[m.id]=m;m.ca=c[0]}));
const $=i=>document.getElementById(i),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),won=n=>n.toLocaleString('ko-KR')+'원';
const ST={new:'접수 대기',cook:'조리 중',done:'나옴'},OPEN=['new','cook','done'];
const hm=t=>{const d=new Date(t);return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')},ago=t=>{const m=Math.max(0,Math.floor((Date.now()-t)/6e4));return m<60?m+'분':Math.floor(m/60)+'시간 '+m%60+'분'};
const rid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,10);

// ── 계산: 금액은 항상 메뉴표에서 다시 계산 (손님이 보낸 금액은 쓰지 않음)
const ok=l=>l&&Object.hasOwn(M,l.id)&&Number.isInteger(l.n)&&l.n>0&&l.n<100&&(!M[l.id].o||!!M[l.id].o[l.o])&&(l.p===undefined||(Number.isInteger(l.p)&&l.p>=0&&l.p<1e7));
const opt=l=>M[l.id].o?M[l.id].o[l.o][0]:'',big=l=>!!(l.b&&M[l.id].big);
// 접수할 때 카운터가 메뉴 이름(nm), 옵션(op), 분류(ca), 단가(p)를 주문에 새겨 둔다. 나중에 메뉴표가 바뀌어도 과거 기록은 그대로다
const unit=l=>l.p!==undefined?l.p:(M[l.id].o?M[l.id].o[l.o][1]:M[l.id].p)+(big(l)?BIG:0);
const stamp=l=>l.p!==undefined?l:{...l,nm:M[l.id].n,op:opt(l),ca:M[l.id].ca,p:unit(l)};
// 주문 내역·주문표·출력 순서: 코스 > 요리류 > 면류 > 밥 > 주류. [메뉴, 원래 위치]를 돌려준다
const rank=l=>ORDER_OF_CATEGORIES.indexOf(M[l.id].ca),sorted=ls=>ls.map((l,i)=>[l,i]).sort((a,b)=>rank(a[0])-rank(b[0])||a[1]-b[1]);
const sum=ls=>ls.reduce((a,l)=>a+unit(l)*l.n,0);
const course=l=>{const j=Math.min(l.n,Math.max(0,l.j|0));return'짜장 '+j+', 기스면 '+(l.n-j)};
const lname=l=>{const n=String(l.nm||M[l.id].n),o=String(l.op??opt(l));return M[l.id].min?n+' ('+course(l)+')':n+(o?' '+o:'')+(big(l)?' 곱빼기':'')};

// ── Firebase
const auth=firebase.auth(),db=firebase.firestore();
// 내 컴퓨터에서 시험할 때는 에뮬레이터에 연결한다
if(['localhost','127.0.0.1'].includes(location.hostname)){auth.useEmulator('http://127.0.0.1:9099',{disableWarnings:true});db.useEmulator('127.0.0.1',8080)}
let O=[],C=[],S={},B={},Z={},ready=false,zready=false;
const norm=(id,d)=>({...d,id,t:d.t|0,at:+d.at||0,items:(Array.isArray(d.items)?d.items:[]).filter(ok).map(l=>d.st==='new'?{id:l.id,o:l.o,b:l.b,n:l.n,j:l.j}:l),cx:Array.isArray(d.cx)?d.cx:[]});
// 자리(seats): {t, on, code(입장번호), sid(이번 손님 구분값)}. 계산하면 닫히고 다음 손님은 새 번호를 받는다
// keys/{테이블-번호}: 손님이 번호를 확인하는 문서. open/t{n}: 자리가 열렸는지만 공개
const setZ=a=>{Z={};a.forEach(z=>{if(z&&z.on&&/^\d{4}$/.test(z.code))Z[z.t|0]=z})};
const put=(c,id,d)=>db.doc(c+'/'+id).set(d),upd=(c,id,d)=>db.doc(c+'/'+id).update(d);
async function act(f){try{await f();return true}catch(e){console.error(e);toast(e&&e.code==='permission-denied'?'권한이 없어 저장하지 못했습니다.':'저장하지 못했습니다. 연결을 확인하고 다시 눌러 주세요.');return false}}
async function setSeat(t,code,sid,g,at){const b=db.batch(),old=Z[t];if(old&&old.code&&old.code!==code)b.delete(db.doc('keys/'+t+'-'+old.code));
 b.set(db.doc('seats/t'+t),{t,on:true,code,sid,g:g|0,at:at||Date.now()},{merge:true});b.set(db.doc('keys/'+t+'-'+code),{t,sid});b.set(db.doc('open/t'+t),{t,on:true});await b.commit()}
async function offSeat(t){const b=db.batch(),old=Z[t];if(old&&old.code)b.delete(db.doc('keys/'+t+'-'+old.code));
 b.set(db.doc('seats/t'+t),{t,on:false,code:'',sid:'',g:0,pays:[],at:Date.now()});b.set(db.doc('open/t'+t),{t,on:false});await b.commit()}
const dayStart=()=>{const d=new Date();if(d.getHours()<5)d.setDate(d.getDate()-1);d.setHours(5,0,0,0);return d.getTime()};
let P=[],PL=[],offL=null;
let off=null,day=0,timer=0,authed=false,checking=true,lmsg='';
const net=s=>{$('net').hidden=!s;$('net').textContent=s||''};
const dead=e=>{console.error(e);clearTimeout(timer);ready=false;net('연결이 끊겼습니다. 페이지를 새로 열어 주세요.');draw()};
const live=()=>{clearTimeout(timer);ready=true;net('')};

// 카운터: 등록된 구글 계정만. 권한이 없으면 규칙이 읽기를 막는다
const denied=e=>{if(e&&e.code==='permission-denied'){clearTimeout(timer);net('');authed=false;checking=false;lmsg='이 계정('+(auth.currentUser?.email||'')+')은 카운터 권한이 없습니다. 등록된 계정으로 로그인해 주세요.';draw()}else dead(e)};
function subOrders(){if(off)off();if(offL)offL();day=dayStart();offL=db.collection('plog').where('at','>=',day).onSnapshot(s=>{PL=s.docs.map(d=>d.data());draw()},denied);off=db.collection('orders').where('at','>=',day).orderBy('at').onSnapshot(s=>{O=s.docs.map(d=>norm(d.id,d.data()));if(!s.metadata.fromCache)live();draw()},denied)}
function staffSubs(){
 db.collection('seats').onSnapshot(s=>{setZ(s.docs.map(d=>d.data()));if(!s.metadata.fromCache){zready=true;authed=true;checking=false}draw()},denied);
 subOrders();
 db.collection('calls').onSnapshot(s=>{C=s.docs.map(d=>d.data()).filter(c=>c.on);draw()},denied);
 db.doc('settings/sold').onSnapshot(s=>{S=s.data()||{};draw()},denied);
 db.doc('settings/tags').onSnapshot(s=>{B=s.data()||{};draw()},denied);
 db.collection('prepaid').onSnapshot(s=>{P=s.docs.map(d=>({...d.data(),id:d.id,bal:+d.data().bal||0}));draw()},denied);
}

// 손님: 익명 로그인 → 입장번호를 맞히면 members/{uid}에 등록 → 자기 자리 주문만 본다
let me=null,alive=false,openT=false,keyOff=null,ordOff=null,callOff=null;
const syncZ=()=>{Z={};if(openT)Z[T]={t:T,on:true,code:'',sid:alive&&me?me.sid:'-'}};
function join(m){me=m;pass=m.sid;keep('mem',JSON.stringify(m));
 if(keyOff)keyOff();keyOff=db.doc('keys/'+m.key).onSnapshot(s=>{alive=s.exists&&s.data().sid===m.sid;syncZ();draw()},dead);
 if(ordOff)ordOff();ordOff=db.collection('orders').where('sid','==',m.sid).onSnapshot(s=>{O=s.docs.map(d=>norm(d.id,d.data())).sort((a,b)=>a.at-b.at);draw()},dead);
 if(callOff)callOff();callOff=db.doc('calls/t'+T).onSnapshot(s=>{const d=s.data();C=d&&d.on?[d]:[];draw()},()=>{C=[]});
}
function guestSubs(){
 db.doc('settings/sold').onSnapshot(s=>{S=s.data()||{};draw()},dead);
 db.doc('settings/tags').onSnapshot(s=>{B=s.data()||{};draw()},dead);
 db.doc('open/t'+T).onSnapshot(s=>{const d=s.data();openT=!!(d&&d.on);if(!s.metadata.fromCache){zready=true;live()}syncZ();draw()},dead);
 try{const m=JSON.parse(localStorage.getItem('mem'));if(m&&m.t===T&&m.sid&&m.key){alive=true;join(m)}}catch(e){}
}

let started=false;
function boot(){
 if(mode==='home')return draw();
 net('주문 서버에 연결하는 중입니다.');timer=setTimeout(()=>net('연결이 늦어지고 있습니다. 화면의 주문이 최신이 아닐 수 있습니다.'),1e4);
 auth.onAuthStateChanged(u=>{
  if(mode==='cust'){if(!u){auth.signInAnonymously().catch(dead);return}if(!started){started=true;guestSubs()}}
  else{if(!u||u.isAnonymous){clearTimeout(timer);net('');checking=false;authed=false;lmsg='';draw();return}if(!started){started=true;checking=true;staffSubs()}}
  draw()});
}

// ── 화면 상태
let mode='home',view='cust',T=1,staff=false,tab='tables',cart=[],note='',oid=rid(),sending=false,dlg=null,sound=false,ac=null,split=1,tt;
const open=t=>O.filter(o=>o.t===t&&OPEN.includes(o.st)&&o.items.length);
let pass='',bad={n:0,until:0};
try{bad=JSON.parse(localStorage.getItem('bad'))||bad}catch(e){}
const keep=(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}};
const allowed=()=>staff||!!(Z[T]&&Z[T].sid===pass);
const newCode=()=>String(crypto.getRandomValues(new Uint32Array(1))[0]%10000).padStart(4,'0');
const tsum=t=>open(t).reduce((a,o)=>a+sum(o.items),0);
const toast=s=>{$('toast').textContent=s;$('toast').hidden=false;($('dlg').open?$('dlg'):document.body).append($('toast'));clearTimeout(tt);tt=setTimeout(()=>$('toast').hidden=true,3200)};
const saveDraft=()=>{try{localStorage.setItem('cart-'+T,JSON.stringify({cart,note,oid}))}catch(e){}};
const loadDraft=()=>{G={v:'',e:''};cart=[];note='';oid=rid();try{const d=JSON.parse(localStorage.getItem('cart-'+T));if(d){cart=(d.cart||[]).filter(ok);note=String(d.note||'');oid=d.oid||oid}}catch(e){}};
const setT=t=>{saveDraft();T=t;loadDraft()};
{const h=location.hash.slice(1),m=/^table-(\d+)$/.exec(h);
 if(m&&+m[1]>=1&&+m[1]<=TABLES){mode='cust';view='cust';T=+m[1]}else if(h==='counter'){mode='counter';view='counter'}else mode='home'}
addEventListener('hashchange',()=>location.reload());

function draw(){
 const counterOK=mode==='counter'&&authed;
 $('home').hidden=mode!=='home';$('login').hidden=!(mode==='counter'&&!authed);$('bar').hidden=!counterOK;
 $('cust').hidden=!(mode==='cust'||counterOK&&view==='cust');$('counter').hidden=!(counterOK&&view==='counter');$('qr').hidden=!(counterOK&&view==='qr');
 if(mode==='counter'&&!authed){const u=auth.currentUser,signed=u&&!u.isAnonymous;$('lmsg').textContent=checking&&signed?'권한을 확인하는 중입니다.':lmsg||'등록된 구글 계정으로 로그인해 주세요.';$('lin').hidden=!!signed;$('lout').hidden=!signed||checking}
 document.querySelectorAll('#bar button[data-v]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===view));
 const nn=O.filter(o=>o.st==='new').length+C.length;$('nb').hidden=!nn;$('nb').textContent=nn;
 if(mode==='cust'||counterOK)drawCust();if(counterOK){drawCounter();if(view==='qr')drawQR()}
 if(dlg&&['table','hist','pp'].includes(dlg.k)&&!$('db').contains(document.activeElement?.closest('select,input')))paint();
}
let menuKey='';
function drawCust(){
 $('staff').hidden=!staff;$('tname').textContent=T+'번 테이블';
 $('cbtn').textContent=C.some(c=>c.t===T)?'호출됨':'직원 호출';const k=open(T).length;const al=allowed();$('tmsg').textContent=al?'메뉴를 골라 주문하고 계산은 카운터에서 해 주세요.':Z[T]?'입장번호를 입력하면 메뉴판이 열립니다.':'직원이 자리를 열어 드리면 주문할 수 있습니다.';$('cats').hidden=$('menu').hidden=!al;drawGate(al);$('hbtn').hidden=!al;$('cbtn').hidden=!al||staff;$('hbtn').textContent='주문 내역'+(k?' '+k:'');
 const key=JSON.stringify([S,B]);
 if(key!==menuKey||!$('menu').children.length){menuKey=key;
  $('menu').innerHTML=MENU.map((c,i)=>`<h2 id="c${i}">${c[0]}</h2>`+(c[0]==='주류·음료'?'<p class="mute" style="margin:0">주류는 직원이 신분증을 확인한 뒤 드립니다.</p>':'')+c[1].map(m=>`<button class="m" data-a="item" data-id="${m.id}" ${S[m.id]?'disabled':''}><span><strong>${badges(m.id)}${m.n}</strong><small>${m.d||''}${m.min?' · '+m.min+'인 이상':''}</small></span><span class="num">${S[m.id]?'품절':m.o&&m.o[0][1]!==m.o[m.o.length-1][1]?m.o.map(o=>o[0]+' '+won(o[1])).join('<br>'):won(m.o?m.o[0][1]:m.p)+(m.min?'<br>1인':'')}</span></button>`).join('')).join('')}
 $('cartbar').hidden=!al||!cart.length;$('cn').textContent='담은 메뉴 '+cart.reduce((a,l)=>a+l.n,0)+'개 보기';$('cs').textContent=won(sum(cart));
}
let G={v:'',e:''},gateKey='',checkingCode=false;
function drawGate(al){const z=Z[T],w=Math.ceil((bad.until-Date.now())/6e4),key=al?'':JSON.stringify([T,!!z,w>0?w:0,G.e,zready,checkingCode]);$('gate').hidden=al;if(key===gateKey)return;gateKey=key;if(al){$('gate').innerHTML='';return}
 $('gate').innerHTML=!zready?'<p>자리 정보를 불러오는 중입니다.</p>':!z?'<h2>아직 열리지 않은 자리입니다</h2><p>직원에게 말씀해 주시면 자리를 열고 입장번호 4자리를 알려드립니다.</p>':w>0?`<p>번호를 5번 틀려 잠시 막았습니다. ${w}분 뒤에 다시 하거나 직원에게 말씀해 주세요.</p>`:`<h2>입장번호 입력</h2><label for="gcode">직원이 알려드린 숫자 4자리를 입력하면 메뉴판이 열립니다.</label><input id="gcode" inputmode="numeric" autocomplete="off" maxlength="4" value="${esc(G.v)}">${G.e?`<p role="alert"><b>${esc(G.e)}</b></p>`:''}<button class="p wide" data-a="enter" ${checkingCode?'disabled':''}>${checkingCode?'확인하는 중':'확인'}</button>`}
const TAGS=[['new','NEW'],['hot','HOT'],['event','EVENT']],tagsOf=id=>Array.isArray(B[id])?B[id]:[],badges=id=>TAGS.filter(t=>tagsOf(id).includes(t[0])).map(t=>`<span class="tag ${t[0]}">${t[1]}</span>`).join('');
const ticket=(o,full)=>`<article class="tk ${o.st}"><div class="row sp"><h3>${o.t}번 테이블</h3><span class="mute">${hm(o.at)} · ${ago(o.at)} 전 · ${ST[o.st]}${o.by==='staff'?' · 직원 입력':''}</span></div><ul>${sorted(o.items).map(([l,i])=>`<li><span>${esc(lname(l))}</span>${full?`<span class="row"><b>${l.n}개</b><button data-a="minus" data-id="${esc(o.id)}" data-i="${i}" aria-label="${esc(lname(l))} 1개 취소">1개 취소</button></span>`:`<b class="num">${l.n}개</b>`}</li>`).join('')}</ul>${o.st==='new'&&zready&&!(Z[o.t]&&Z[o.t].sid===o.sid)?'<p class="note warn"><b>입장번호가 맞지 않는 주문입니다. 테이블에서 확인하세요.</b></p>':''}${o.note?`<p class="note">요청: ${esc(o.note)}</p>`:''}${o.items.some(l=>M[l.id].al)&&o.st==='new'?'<p class="note"><b>주류 포함: 신분증을 확인하세요</b></p>':''}<div class="row">${o.st==='new'?`<button class="y" data-a="st" data-s="cook" data-id="${esc(o.id)}">접수하기</button><button data-a="cancel" data-id="${esc(o.id)}">주문 취소</button>`:o.st==='cook'?`<button class="p" data-a="st" data-s="done" data-id="${esc(o.id)}">음식 나감</button>`:full?`<button data-a="st" data-s="cook" data-id="${esc(o.id)}">조리 중으로 되돌리기</button>`:''}</div></article>`;
function drawCounter(){
 const nw=O.filter(o=>o.st==='new'&&o.items.length),ck=O.filter(o=>o.st==='cook'&&o.items.length);
 $('tabs').innerHTML=[['tables','테이블'],['kitchen','주문·주방 '+(nw.length+ck.length)],['sold','품절'],['tags','메뉴 표시'],['prepaid','선결제'],['sales','오늘 매출']].map(t=>`<button data-a="tab" data-v="${t[0]}" aria-pressed="${t[0]===tab}">${t[1]}</button>`).join('');
 $('snd').textContent=sound?'알림음 켜짐':'알림음 켜기';$('snd').setAttribute('aria-pressed',sound);
 let h=C.length?`<div class="calls row">${C.map(c=>c.t|0).sort((a,b)=>a-b).map(t=>`<span class="row"><b>${t}번 직원 호출</b><button data-a="callok" data-t="${t}">확인</button></span>`).join('')}</div>`:'';
 if(tab==='tables'){
  h+='<div id="tiles">'+Array.from({length:TABLES},(_,i)=>{const t=i+1,os=open(t),s=os.some(o=>o.st==='new')?'new':os.some(o=>o.st==='cook')?'cook':os.length?'done':Z[t]?'seat':'empty';
   return`<button class="${s}" data-a="table" data-t="${t}"><span class="row sp"><h2>${t}번</h2><span style="font-size:14px">${os.length?ago(os[0].at):Z[t]?ago(Z[t].at):''}</span></span><span><span>${{new:'새 주문',cook:'조리 중',done:'식사 중',seat:'주문 전',empty:'빈 자리'}[s]}</span>${Z[t]?`<br><span class="num">입장번호 <b>${esc(Z[t].code)}</b></span>`:''}${os.length?`<br><span class="tot num">${won(tsum(t))}</span>`:''}</span></button>`}).join('')+'</div>';
  if(nw.length)h+='<h2 style="font-size:24px">접수를 기다리는 주문</h2><div class="tks">'+nw.map(o=>ticket(o)).join('')+'</div>';
 }else if(tab==='kitchen')h+=nw.length+ck.length?'<div class="tks">'+nw.concat(ck).map(o=>ticket(o)).join('')+'</div>':'<p>조리할 주문이 없습니다. 손님이 주문하면 여기에 바로 표시됩니다.</p>';
 else if(tab==='sold')h+='<p style="margin:0">누르면 손님 화면에서 바로 품절로 바뀝니다. 다시 누르면 판매로 돌아갑니다.</p>'+MENU.map(c=>`<div><h2 style="font-size:22px;margin-bottom:8px">${c[0]}</h2><div class="sold">${c[1].map(m=>`<button data-a="sold" data-id="${m.id}" aria-pressed="${!!S[m.id]}"><span>${m.n}</span><span>${S[m.id]?'품절':'판매 중'}</span></button>`).join('')}</div></div>`).join('');
 else if(tab==='tags')h+='<p style="margin:0">누르면 손님 메뉴판에서 메뉴 이름 앞에 바로 표시됩니다. 다시 누르면 없어집니다. 한 메뉴에 여러 개를 함께 붙일 수 있습니다.</p>'+MENU.map(c=>`<div class="tk"><h2 style="font-size:22px;margin-bottom:4px">${c[0]}</h2>${c[1].map(m=>`<div class="tagrow"><span>${badges(m.id)}${m.n}</span><span class="row">${TAGS.map(t=>`<button data-a="tag" data-id="${m.id}" data-g="${t[0]}" aria-pressed="${tagsOf(m.id).includes(t[0])}">${t[1]}</button>`).join('')}</span></div>`).join('')}</div>`).join('');
 else if(tab==='prepaid'){const ac=P.filter(a=>a.on!==false).sort((a,b)=>String(a.nm).localeCompare(String(b.nm),'ko')),tot=ac.reduce((n,a)=>n+a.bal,0);
  h+=`<div class="row sp"><span>남은 선결제 합계 <b class="num">${won(tot)}</b> · ${ac.length}곳</span><button class="p" data-a="ppnewopen">새 선결제 등록</button></div>`+(ac.length?`<div class="tks">${ac.map(a=>`<button class="tk" style="text-align:left;display:grid;gap:4px" data-a="ppopen" data-id="${esc(a.id)}"><b style="font-size:19px">${esc(a.nm)}</b>${a.memo?`<span class="mute">${esc(a.memo)}</span>`:''}<span>잔액 <b class="num" style="font-size:22px">${won(a.bal)}</b></span></button>`).join('')}</div>`:'<p>등록된 선결제가 없습니다. 회사·단체 예약금이나 단골 손님이 미리 낸 돈을 여기에 등록하면, 계산할 때 잔액에서 차감할 수 있습니다.</p>')}
 else{const g={};O.filter(o=>o.st==='paid').forEach(o=>{const k=o.pid||o.id;(g[k]=g[k]||{k,t:o.t,m:o.pm,pays:Array.isArray(o.pays)?o.pays:null,at:+o.pat||0,g:o.g|0,s:0}).s+=sum(o.items)});const r=Object.values(g).sort((a,b)=>b.at-a.at),tot=r.reduce((a,x)=>a+x.s,0);
  h+=`<div class="tk"><div>오늘 계산 완료 (새벽 5시 기준)</div><div class="big num">${won(tot)}</div><div><b>오늘 ${r.length}팀</b>${r.some(x=>x.g)?' · 손님 '+r.reduce((n,x)=>n+x.g,0)+'명':''}</div><div class="mute">${PMX.map(m=>m+' '+won(r.reduce((a,x)=>a+byMethod(x)[m],0))).join(' · ')}</div>${PL.length?`<div class="mute">선결제 충전 ${PM.map(m=>m+' '+won(PL.filter(x=>x.type==='charge'&&x.m===m).reduce((a,x)=>a+(+x.a||0),0))).join(' · ')}${PL.some(x=>x.type==='refund')?' · 환불 '+won(PL.filter(x=>x.type==='refund').reduce((a,x)=>a+(+x.a||0),0)):''} <span>(매출과 별도로 받은 돈)</span></div>`:''}<button class="p" data-a="exp" style="margin:12px 0 4px">엑셀 내려받기</button>${r.map((x,i)=>`<div class="sale"><span><b>${r.length-i}번째</b> · ${hm(x.at)} · ${x.t}번${x.g?' · '+x.g+'명':''} · ${esc(x.m)}<br><b class="num">${won(x.s)}</b>${x.pays&&x.pays.length>1?`<br><span class="mute">${x.pays.map(q=>esc(q.m)+' '+won(+q.a||0)).join(' + ')}</span>`:''}</span><button data-a="unpay" data-id="${esc(x.k)}">계산 되돌리기</button></div>`).join('')}</div>`}
 $('cbody').innerHTML=h;
}
let qrDone=false;
function drawQR(){if(qrDone)return;if(!window.qrcode){$('qrs').textContent='QR을 만들지 못했습니다. 인터넷 연결을 확인하고 다시 열어 주세요.';return}qrDone=true;
 $('qrs').innerHTML=Array.from({length:TABLES},(_,i)=>{const q=qrcode(0,'M');q.addData(location.origin+'/#table-'+(i+1));q.make();return`<figure>${q.createSvgTag({cellSize:4,margin:8,scalable:true})}<figcaption>${i+1}번 테이블</figcaption></figure>`}).join('')}

// ── 팝업
function show(d){dlg=d;paint();if(!$('dlg').open)$('dlg').showModal();$('db').scrollTop=0}
const hide=()=>$('dlg').close();
$('dlg').addEventListener('close',()=>{dlg=null;document.body.append($('toast'))});
const step=(a,n,x='')=>`<span class="st"><button data-a="${a}" data-d="-1" ${x} aria-label="줄이기">−</button><b>${n}</b><button data-a="${a}" data-d="1" ${x} aria-label="늘리기">+</button></span>`;
function payBox(d,s,z){const ps=paysOf(d.t),paid=ps.reduce((a,q)=>a+q.a,0),rem=Math.max(0,s-paid),v=d.amt===undefined?rem:Math.min(amt(d.amt),rem),per=Math.ceil(s/split);
 return`<div class="tk" style="display:grid;gap:10px">${ps.length?`<div><b>받은 금액</b>${ps.map((q,i)=>`<div class="sale"><span>${esc(q.m)}${q.nm?' ('+esc(q.nm)+')':''} <b class="num">${won(q.a)}</b> · ${hm(q.at)}</span><button data-a="punpay" data-i="${i}">취소</button></div>`).join('')}</div><div class="row sp"><b>남은 금액</b><b class="big num">${won(rem)}</b></div>`:''}
 ${z?`<label for="pamt"><b>이번에 받을 금액</b> <span class="mute">나눠서 결제할 때만 바꾸세요</span></label><input id="pamt" inputmode="numeric" autocomplete="off" value="${v?v.toLocaleString('ko-KR'):''}" style="font-size:22px;text-align:right"><div class="row"><button data-a="pq" data-v="${rem}">남은 금액 전부</button>${split>1&&per<rem?`<button data-a="pq" data-v="${per}">1인분 ${won(per)}</button>`:''}</div>`:''}
 <p class="mute">카드 승인은 단말기에서 먼저 한 뒤 받은 방법을 누르세요. 남은 금액이 0원이 되면 계산이 끝나고 자리가 비워집니다.</p>
 <div class="opt">${PM.map(m=>`<button class="p" data-a="pay" data-m="${m}" ${v>0?'':'disabled'}>${v>=rem?m+' 결제 완료':m+'로 '+won(v)+' 받기'}</button>`).join('')}</div>${z&&P.some(a=>a.on!==false&&a.bal>0)?`<button class="wide" data-a="ppick" ${v>0?'':'disabled'}>선결제 잔액에서 차감</button>`:''}</div>`}
function paint(){
 const d=dlg;let t='',h='';
 if(d.k==='item'){const l=d.l,m=M[l.id];t=m.n;
  h=(m.d?`<p>${m.d}</p>`:'')+(m.o?`<div class="opt">${m.o.map((o,i)=>`<button data-a="opt" data-i="${i}" aria-pressed="${l.o===i}">${o[0]}<br><span class="num">${won(o[1])}</span></button>`).join('')}</div>`:'')
  +(m.big?`<div class="opt"><button data-a="big" data-i="0" aria-pressed="${!l.b}">보통<br>${won(m.p)}</button><button data-a="big" data-i="1" aria-pressed="${!!l.b}">곱빼기<br>${won(m.p+BIG)}</button></div>`:'')
  +`<div class="row sp"><b>${m.min?'인원 ('+m.min+'인 이상)':'수량'}</b>${step('qty',l.n)}</div>`+(m.min?`<div class="row sp"><span><b>식사 선택: 짜장</b><br><span class="mute">나머지 ${l.n-l.j}명은 기스면</span></span>${step('ja',l.j)}</div>`:'')
  +`<button class="p wide" data-a="add">${won(unit(l)*l.n)} 담기</button>`}
 else if(d.k==='cart'){t=T+'번 테이블 주문';h=sorted(cart).map(([l,i])=>`<div class="ln"><span><b>${lname(l)}</b><br><span class="num">${won(unit(l)*l.n)}</span>${S[l.id]?' · <b>품절, 빼 주세요</b>':''}</span><span class="row">${M[l.id].min?`<button data-a="del" data-i="${i}">빼기</button>`:step('cq',l.n,`data-i="${i}"`)}</span></div>`).join('')
  +(cart.length?`<label for="note">요청사항</label><textarea id="note" rows="2" maxlength="100" placeholder="예: 단무지 많이 주세요">${esc(note)}</textarea><div class="row sp"><b>합계</b><b class="num" style="font-size:22px">${won(sum(cart))}</b></div><button class="p wide" data-a="send" ${!ready||sending||cart.some(l=>S[l.id])?'disabled':''}>${sending?'보내는 중':ready?'주문하기':'연결을 기다리는 중'}</button>`:'<p>담은 메뉴가 없습니다.</p>')}
 else if(d.k==='hist'){const os=open(T);t=T+'번 주문 내역';h=os.length?os.map(o=>`<div class="tk"><div class="row sp"><b>${{new:'주문 확인 중',cook:'조리 중',done:'음식이 나왔습니다'}[o.st]}</b><span class="mute">${hm(o.at)}</span></div><ul>${sorted(o.items).map(([l])=>`<li><span>${esc(lname(l))} ${l.n}개</span><span class="num">${won(unit(l)*l.n)}</span></li>`).join('')}</ul></div>`).join('')+`<div class="row sp"><b>계산할 금액</b><b class="num" style="font-size:24px">${won(tsum(T))}</b></div>`:allowed()?'<p>아직 주문한 메뉴가 없습니다.</p>':'<p>계산이 끝난 자리입니다. 이용해 주셔서 감사합니다.</p>'}
 else if(d.k==='table'){const os=open(d.t),s=tsum(d.t),wait=os.some(o=>o.st==='new');t=d.t+'번 테이블';
  const z=Z[d.t];
  h=z?`<div class="tk"><div>손님에게 알려드릴 입장번호</div><div class="big num" style="font-size:56px;letter-spacing:.12em">${esc(z.code)}</div><div class="row sp" style="margin:8px 0"><span>손님 수${z.g?'':' <b>(입력해 주세요)</b>'}</span>${step('gq',z.g|0,`data-t="${d.t}"`)}</div><div class="row"><button data-a="recode" data-t="${d.t}">번호 바꾸기</button>${os.length?'':`<button data-a="shut" data-t="${d.t}">자리 닫기</button>`}</div></div>`:`<p>${os.length?'자리가 닫혀 있어 손님이 추가 주문을 할 수 없습니다.':'빈 자리입니다. 손님이 앉으면 자리를 열고 입장번호를 알려주세요.'}</p><div class="row sp"><b>손님 수</b>${step('g0',d.g||2)}</div><button class="p wide" data-a="openseat" data-t="${d.t}" ${zready?'':'disabled'}>자리 열기</button>`;
  h+=`<button data-a="staff" data-t="${d.t}">직원이 주문 추가</button>`;
  const mv=`<button class="wide" data-a="mvopen" data-t="${d.t}">테이블 옮기기</button>`;
  h+=os.length?os.map(o=>ticket(o,1)).join('')+`<div class="row sp"><b>합계</b><b class="big num">${won(s)}</b></div><div class="row sp"><span>나눠 내기${split>1?`<br><b class="num">1인 ${won(Math.ceil(s/split))}</b>`:''}</span>${step('split',split)}</div>${mv}`
   +(wait?'<p>접수하지 않은 주문이 있습니다. 먼저 접수하거나 취소해 주세요.</p>':payBox(d,s,z))
   :z?mv:''}
 else if(d.k==='mv'){const os=open(d.t);if(!d.sel)d.sel=Object.fromEntries(os.map(o=>[o.id,o.items.map(l=>l.n)]));const all=mvAll(d,os),cnt=os.reduce((a,o)=>a+o.items.reduce((b,l,i)=>b+mq(d,o,i),0),0),tot=os.reduce((a,o)=>a+o.items.reduce((b,l,i)=>b+unit(l)*mq(d,o,i),0),0);t=d.t+'번 테이블 옮기기';
  h=(os.length?`<p>옮길 음식과 수량을 고른 뒤 아래에서 테이블을 누르세요.</p><div class="row"><button data-a="mvall" data-v="1">전체 선택</button><button data-a="mvall" data-v="0">전체 해제</button></div>`+os.map(o=>sorted(o.items).map(([l,i])=>`<div class="ln"><span><b>${esc(lname(l))}</b><br><span class="mute num">${l.n}개 주문 · 1개 ${won(unit(l))}</span></span>${step('mq',mq(d,o,i),`data-o="${esc(o.id)}" data-i="${i}"`)}</div>`).join('')).join('')+`<div class="row sp"><b>옮길 금액</b><b class="num" style="font-size:22px">${won(tot)}</b></div><p class="mute">${all?'전부 옮기면 입장번호도 함께 옮겨지고 이 자리는 비워집니다.':'일부만 옮기면 나머지 음식과 입장번호는 이 테이블에 그대로 남습니다.'}</p>`:'<p>주문은 없고 자리와 입장번호만 옮겨집니다.</p>')+`<h3>옮길 테이블</h3><div class="opt">${Array.from({length:TABLES},(_,i)=>i+1).filter(x=>x!==d.t).map(x=>`<button data-a="move" data-to="${x}" ${os.length&&!cnt?'disabled':''}>${x}번${open(x).length||Z[x]?'<br><span class="mute">합석</span>':''}</button>`).join('')}</div><button data-a="table" data-t="${d.t}">옮기지 않기</button>`}
 else if(d.k==='why'){t=d.t;h=`<p>${esc(d.m)} 사유를 누르면 바로 취소됩니다.</p><div class="opt">${WHY.map(w=>`<button data-a="why" data-w="${w}">${w}</button>`).join('')}</div><button data-a="close">취소하지 않기</button>`}
 else if(d.k==='exp'){t='엑셀 내려받기';h=`<div class="opt"><button data-a="pre" data-v="day">오늘</button><button data-a="pre" data-v="month">이번 달</button><button data-a="pre" data-v="last">지난달</button></div><div class="opt"><label>시작일<br><input type="date" id="exa" value="${d.a}" style="width:100%"></label><label>종료일<br><input type="date" id="exb" value="${d.b}" style="width:100%"></label></div><p class="mute">일별 매출, 메뉴별 판매, 주문 상세, 결제 내역, 취소 내역이 시트 5장으로 나뉘어 담깁니다. 매출 합계에는 결제가 끝난 주문만 들어갑니다.</p><button class="p wide" data-a="xls">엑셀 내려받기</button>`}
 else if(d.k==='ppnew'){t='새 선결제 등록';h=`<label>이름 (회사·단체·손님)<br><input data-k="nm" maxlength="30" value="${esc(d.nm||'')}" style="width:100%"></label><label>연락처·메모<br><input data-k="memo" maxlength="60" value="${esc(d.memo||'')}" placeholder="예: 010-1234-5678, 1월 10일 단체 예약" style="width:100%"></label><label>받은 금액<br><input data-k="a" inputmode="numeric" value="${esc(d.a||'')}" style="width:100%;font-size:22px;text-align:right"></label><p class="mute">받은 방법을 누르면 등록됩니다. 카드는 단말기에서 먼저 승인해 주세요.</p><div class="opt">${PM.map(m=>`<button class="p" data-a="ppnew" data-m="${m}">${m}로 받고 등록</button>`).join('')}</div>`}
 else if(d.k==='pp'){const a=P.find(x=>x.id===d.id);if(!a){t='선결제';h='<p>찾을 수 없습니다.</p>'}else{t=a.nm;const lg=(d.log||[]).slice().sort((x,y)=>y.at-x.at),L={charge:'충전',use:'사용',cancel:'사용 취소',refund:'환불'};
  h=`<div class="tk"><div>남은 잔액</div><div class="big num">${won(a.bal)}</div>${a.memo?`<div class="mute">${esc(a.memo)}</div>`:''}</div>
  <label>추가로 받은 금액<br><input data-k="a" inputmode="numeric" value="${esc(d.a||'')}" style="width:100%;font-size:20px;text-align:right"></label><div class="opt">${PM.map(m=>`<button class="p" data-a="ppcharge" data-m="${m}">${m}로 충전</button>`).join('')}</div>
  <details><summary>잔액 돌려주기</summary><p class="mute">남은 잔액을 손님께 돌려드릴 때 씁니다. 카드라면 단말기에서 따로 취소해 주세요.</p><div class="opt">${PM.map(m=>`<button data-a="pprefund" data-m="${m}" ${a.bal>0?'':'disabled'}>${m}로 ${won(a.bal)} 환불</button>`).join('')}</div></details>
  <label>메모 고치기<br><input data-k="memo" maxlength="60" value="${esc(d.memo??a.memo??'')}" style="width:100%"></label><button data-a="ppmemo">메모 저장</button>
  <div><b>이용 내역</b>${d.log?lg.length?lg.map(x=>`<div class="sale"><span>${new Date(x.at).toLocaleDateString('ko-KR')} ${hm(x.at)} · ${L[x.type]||''}${x.m?' · '+esc(x.m):''}${x.t?' · '+x.t+'번':''}</span><b class="num">${x.type==='charge'||x.type==='cancel'?'+':'−'}${won(+x.a||0)}</b></div>`).join(''):'<p class="mute">내역이 없습니다.</p>':'<p class="mute">불러오는 중</p>'}</div>
  ${a.bal===0?'<button data-a="ppclose">목록에서 숨기기 (잔액 0원)</button>':''}`}}
 else if(d.k==='ppsel'){const q=String(d.q||'').trim(),ac=P.filter(a=>a.on!==false&&a.bal>0&&(!q||String(a.nm).includes(q)||String(a.memo||'').includes(q)));t='선결제에서 차감';
  h=`<p>${won(d.v)}을 차감할 선결제를 고르세요. 잔액이 모자라면 잔액만큼만 차감되고 나머지는 다른 방법으로 받으면 됩니다.</p><input data-k="q" placeholder="이름으로 찾기" value="${esc(d.q||'')}">${ac.map(a=>`<button class="wide" style="display:flex;justify-content:space-between" data-a="ppuse" data-id="${esc(a.id)}"><span>${esc(a.nm)}</span><b class="num">잔액 ${won(a.bal)}</b></button>`).join('')||'<p class="mute">맞는 선결제가 없습니다.</p>'}<button data-a="table" data-t="${d.t}">돌아가기</button>`}
 else if(d.k==='ask'){t=d.t;h=`<p>${esc(d.m)}</p><div class="opt"><button data-a="close">아니요</button><button class="p" data-a="yes">${esc(d.y)}</button></div>`}
 $('dt').textContent=t;$('db').innerHTML=h;
}

const mq=(d,o,i)=>Math.min(d.sel?.[o.id]?.[i]??o.items[i].n,o.items[i].n),mvAll=(d,os)=>os.every(o=>o.items.every((l,i)=>mq(d,o,i)===l.n));
// 나눠 결제: 결제 한 건이 [{m:수단, a:금액, at:시각}] 여러 개로 이루어질 수 있다
const PM=['카드','현금','계좌이체','제로페이'],PMX=PM.concat('선결제'),paysOf=t=>Array.isArray(Z[t]?.pays)?Z[t].pays.filter(x=>x&&PMX.includes(x.m)&&x.a>0):[],byMethod=x=>{const r=Object.fromEntries(PMX.map(m=>[m,0]));(x.pays&&x.pays.length?x.pays:[{m:x.m,a:x.s}]).forEach(q=>{if(q.m in r)r[q.m]+=+q.a||0});return r},pmName=ps=>[...new Set(ps.map(q=>q.m))].join('+'),amt=v=>+String(v||'').replace(/\D/g,'');
const FVI=n=>firebase.firestore.FieldValue.increment(n);
async function loadLog(id){try{const s=await db.collection('plog').where('acct','==',id).get();if(dlg&&dlg.k==='pp'&&dlg.id===id){dlg.log=s.docs.map(d=>d.data());paint()}}catch(e){console.error(e)}}
async function finish(t,all){const os=open(t),s=tsum(t),p={st:'paid',pid:rid(),pm:pmName(all),pays:all,pat:Date.now(),g:Z[t]?.g|0,sat:Z[t]?.at||0};
 const ok=await act(async()=>{const w=db.batch();for(const o of os)w.update(db.doc('orders/'+o.id),p);await w.commit();await offSeat(t)});if(ok){hide();toast(t+'번 '+won(s)+' '+p.pm+' 계산을 마쳤습니다.')}return ok}
const WHY=['손님 변심','주문 실수','품절','음식 문제','장난 주문','기타'];
const void_=(o,l,n,w)=>{const x=stamp(l);return{id:x.id,nm:x.nm,op:x.op,ca:x.ca,b:x.b|0,p:x.p,n,why:w,ph:{new:'접수 전',cook:'조리 중',done:'나간 뒤'}[o.st]||'',at:Date.now()}};

// ── 엑셀: 하루는 새벽 5시에 시작한다
const ymd=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'),at5=s=>{const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d,5)};
const range=k=>{const d=new Date(dayStart()),y=d.getFullYear(),m=d.getMonth();return k==='day'?[ymd(d),ymd(d)]:k==='last'?[ymd(new Date(y,m-1,1)),ymd(new Date(y,m,0))]:[ymd(new Date(y,m,1)),ymd(d)]};
async function fetchOrders(a,b){
 const s=await db.collection('orders').where('at','>=',a).where('at','<',b).orderBy('at').limit(1000).get();
 if(s.docs.length<1000||b-a<2)return s.docs.map(d=>norm(d.id,d.data()));
 const m=Math.floor((a+b)/2);return(await fetchOrders(a,m)).concat(await fetchOrders(m,b));
}
const serial=t=>(t-new Date(t).getTimezoneOffset()*6e4)/864e5+25569,DT='yyyy-mm-dd hh:mm',D1='yyyy-mm-dd';
const dt=t=>t>0?{t:'n',v:serial(t),z:DT}:'',biz=t=>{const d=new Date(t-5*36e5);return{k:ymd(d),c:{t:'n',v:Math.floor(serial(d.getTime())),z:D1},w:'일월화수목금토'[d.getDay()]}};
function sheets(os,pl=[]){
 const stn={new:'접수 대기',cook:'조리 중',done:'결제 전',paid:'결제 완료'},live=os.filter(o=>o.items.length&&stn[o.st]),paid=live.filter(o=>o.st==='paid');
 const items=[['영업일','요일','주문번호','결제번호','테이블','분류','메뉴','옵션','곱빼기','수량','단가','금액','단가 기준','주문 시각','접수 시각','음식 나간 시각','결제 시각','결제수단','상태','주문 경로','코스 식사','요청사항']];
 live.forEach(o=>{const z=biz(o.at);sorted(o.items).forEach(([l])=>{const x=stamp(l);items.push([z.c,z.w,o.id,o.pid||'',o.t,x.ca,x.nm,x.op,big(x)?'예':'',x.n,x.p,x.p*x.n,l.p!==undefined?'주문 당시':'현재 메뉴표',dt(o.at),dt(o.acc),dt(o.out),dt(o.st==='paid'&&+o.pat),o.pm||'',stn[o.st],o.by==='staff'?'직원':'손님',M[x.id].min?course(x):'',String(o.note||'')])})});
 const g={};paid.forEach(o=>{const k=o.pid||o.id,x=g[k]=g[k]||{k,t:o.t,at:o.at,g:0,sat:+o.sat||0,pat:+o.pat||0,m:o.pm||'',pays:Array.isArray(o.pays)?o.pays:null,s:0};x.s+=sum(o.items);x.g=Math.max(x.g,o.g|0);x.at=Math.min(x.at,o.at)});
 const gs=Object.values(g).sort((a,b)=>a.pat-b.pat),pays=[['영업일','요일','결제번호','테이블','손님 수','결제금액','결제수단',...PMX,'자리 연 시각','첫 주문 시각','결제 시각']].concat(gs.map(x=>{const z=biz(x.at),y=byMethod(x);return[z.c,z.w,x.k,x.t,x.g||'',x.s,x.m,...PMX.map(m=>y[m]),dt(x.sat),dt(x.at),dt(x.pat)]}));
 const mm={};paid.forEach(o=>o.items.forEach(l=>{const x=stamp(l),k=[x.ca,x.nm,x.op,big(x)?'예':''].join('|'),y=mm[k]=mm[k]||{a:[x.ca,x.nm,x.op,big(x)?'예':''],n:0,s:0};y.n+=x.n;y.s+=x.p*x.n}));
 const menu=[['분류','메뉴','옵션','곱빼기','판매 수량','매출']].concat(Object.values(mm).sort((a,b)=>b.n-a.n).map(y=>[...y.a,y.n,y.s]));
 const dd={};gs.forEach(x=>{const z=biz(x.at),y=dd[z.k]=dd[z.k]||{z,c:0,g:0,s:0,...Object.fromEntries(PMX.map(m=>[m,0]))};y.c++;y.g+=x.g;y.s+=x.s;const q=byMethod(x);PMX.forEach(m=>y[m]+=q[m])});
 const days=[['영업일','요일','결제 건수','손님 수','매출',...PMX]].concat(Object.keys(dd).sort().map(k=>{const y=dd[k];return[y.z.c,y.z.w,y.c,y.g||'',y.s,...PMX.map(m=>y[m])]}));
 const cx=[['영업일','요일','주문번호','테이블','분류','메뉴','옵션','곱빼기','취소 수량','단가','금액','취소 단계','취소 사유','취소 시각']];
 os.forEach(o=>{const z=biz(o.at);o.cx.forEach(c=>{if(c&&c.nm)cx.push([z.c,z.w,o.id,o.t,String(c.ca||''),String(c.nm),String(c.op||''),c.b?'예':'',+c.n||0,+c.p||0,(+c.n||0)*(+c.p||0),String(c.ph||''),String(c.why||''),dt(+c.at)])})});
 const L={charge:'충전',use:'사용',cancel:'사용 취소',refund:'환불'},pp=[['영업일','요일','시각','이름','구분','금액','받은 방법','테이블']].concat(pl.slice().sort((a,b)=>a.at-b.at).map(x=>{const z=biz(x.at);return[z.c,z.w,dt(x.at),String(x.nm||''),L[x.type]||'',+x.a||0,String(x.m||''),x.t||'']}));
 return{'일별 매출':days,'메뉴별 판매':menu,'주문 상세':items,'결제 내역':pays,'취소 내역':cx,'선결제 내역':pp};
}
const lib=()=>window.XLSX?Promise.resolve():new Promise((ok,no)=>{const e=document.createElement('script');e.src='https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';e.onload=ok;e.onerror=()=>{e.remove();no(new Error('lib'))};document.head.append(e)});
async function exportXlsx(a,b){
 const end=at5(b);end.setDate(end.getDate()+1);
 const [os,pl]=await Promise.all([fetchOrders(at5(a).getTime(),end.getTime()),db.collection('plog').where('at','>=',at5(a).getTime()).where('at','<',end.getTime()).get().then(s=>s.docs.map(d=>d.data())),lib()]);
 if(!os.length&&!pl.length)return'이 기간에는 주문 기록이 없습니다.';
 const wb=XLSX.utils.book_new(),sh=sheets(os,pl);
 for(const n in sh){const ws=XLSX.utils.aoa_to_sheet(sh[n]),h=sh[n][0];
  ws['!cols']=h.map(x=>({wch:/시각/.test(x)?17:/번호|요청|코스/.test(x)?20:/메뉴|영업일/.test(x)?15:Math.max(9,x.length*2+1)}));ws['!autofilter']={ref:ws['!ref']};
  h.forEach((x,c)=>{if(/금액|단가$|매출|카드|현금|계좌이체|제로페이|선결제/.test(x))for(let i=1;i<sh[n].length;i++){const q=ws[XLSX.utils.encode_cell({r:i,c})];if(q&&q.t==='n')q.z='#,##0'}});
  XLSX.utils.book_append_sheet(wb,ws,n)}
 const url=URL.createObjectURL(new Blob([XLSX.write(wb,{bookType:'xlsx',type:'array'})],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})),el=document.createElement('a');
 el.href=url;el.download='주문기록_'+a+'_'+b+'.xlsx';document.body.append(el);el.click();el.remove();setTimeout(()=>URL.revokeObjectURL(url),1e4);
 return'엑셀 파일을 내려받았습니다.';
}

// ── 동작
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),find=id=>O.find(o=>o.id===id);
const A={
 view(b){view=b.dataset.v;staff=false;draw()},tab(b){tab=b.dataset.v;draw()},close:hide,print(){print()},
 login(){auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()).catch(e=>{if(e&&e.code!=='auth/popup-closed-by-user'&&e.code!=='auth/cancelled-popup-request')toast('로그인하지 못했습니다. 다시 눌러 주세요.')})},
 logout(){auth.signOut().then(()=>location.reload())},
 cat(b){$('c'+b.dataset.i).scrollIntoView({block:'start'})},
 item(b){const m=M[b.dataset.id];show({k:'item',l:{id:m.id,o:0,b:0,n:m.min||1,j:m.min||0}})},
 opt(b){dlg.l.o=+b.dataset.i;paint()},big(b){dlg.l.b=+b.dataset.i;paint()},
 qty(b){const l=dlg.l,all=l.j===l.n;l.n=clamp(l.n+ +b.dataset.d,M[l.id].min||1,50);if(all)l.j=M[l.id].min?l.n:0;l.j=Math.min(l.j,l.n);paint()},
 ja(b){dlg.l.j=clamp(dlg.l.j+ +b.dataset.d,0,dlg.l.n);paint()},
 add(){const l=dlg.l,e=cart.find(x=>!M[l.id].min&&x.id===l.id&&x.o===l.o&&x.b===l.b);if(e)e.n=Math.min(99,e.n+l.n);else cart.push(l);saveDraft();hide();draw();toast('담았습니다.')},
 cart(){show({k:'cart'})},del(b){cart.splice(+b.dataset.i,1);saveDraft();paint();draw()},
 cq(b){const l=cart[+b.dataset.i];l.n=Math.min(99,l.n+ +b.dataset.d);if(l.n<1)cart.splice(+b.dataset.i,1);saveDraft();paint();draw()},
 // 입장번호 확인: keys/{테이블-번호} 문서가 있으면 맞는 번호다
 async enter(){if(checkingCode)return;const d=G,re=()=>{gateKey='';drawGate(false);$('gcode')?.focus()},v=($('gcode')?.value||'').trim();if(!Z[T]||bad.until>Date.now())return re();
  if(!/^\d{4}$/.test(v)){d.e='숫자 4자리를 입력해 주세요.';return re()}
  checkingCode=true;re();let k;
  try{k=await db.doc('keys/'+T+'-'+v).get()}catch(e){checkingCode=false;d.e='확인하지 못했습니다. 연결을 확인하고 다시 눌러 주세요.';return re()}
  if(!k.exists){checkingCode=false;bad.n++;const lock=bad.n>=5;if(lock)bad={n:0,until:Date.now()+3*6e4};keep('bad',JSON.stringify(bad));d.v='';d.e=lock?'':'번호가 맞지 않습니다. '+(5-bad.n)+'번 더 입력할 수 있습니다.';return re()}
  const m={t:T,sid:k.data().sid,key:T+'-'+v};
  try{await db.doc('members/'+auth.currentUser.uid).set(m)}catch(e){checkingCode=false;d.e='확인하지 못했습니다. 다시 눌러 주세요.';return re()}
  checkingCode=false;alive=true;join(m);syncZ();bad={n:0,until:0};keep('bad',JSON.stringify(bad));G={v:'',e:''};draw();
  $('cust').scrollTop=0;toast('메뉴판이 열렸습니다. 메뉴를 골라 주세요.')},
 openseat(b){const t=+b.dataset.t;b.disabled=true;if(!Z[t])act(()=>setSeat(t,newCode(),open(t)[0]?.sid||rid(),dlg.g||2))},
 g0(b){dlg.g=clamp((dlg.g||2)+ +b.dataset.d,1,50);paint()},
 gq(b){const t=+b.dataset.t,z=Z[t];if(z)act(()=>upd('seats','t'+t,{g:clamp((z.g|0)+ +b.dataset.d,1,50)}))},
 recode(b){const t=+b.dataset.t;show({k:'ask',t:'번호 바꾸기',m:'새 번호를 발급할까요? 이 자리 손님들은 새 번호를 다시 입력해야 합니다.',y:'새 번호 발급',back:{k:'table',t},f:()=>setSeat(t,newCode(),rid(),Z[t]?.g,Z[t]?.at)})},
 async shut(b){const t=+b.dataset.t;if(open(t).length)return;if(await act(()=>offSeat(t))){hide();toast(t+'번 자리를 닫았습니다.')}},
 async send(){if(sending||!cart.length)return;if(!zready)return toast('연결을 기다리는 중입니다.');if(!allowed()){hide();return toast('입장번호를 먼저 입력해 주세요.')}
  sending=true;paint();const t=T,st=staff;let sid=st?Z[t]?.sid:me?.sid;
  const good=await act(async()=>{if(st&&!sid){sid=open(t)[0]?.sid||rid();await setSeat(t,newCode(),sid)}await put('orders',oid,{t,items:cart.map(({id,o,b,n,j})=>{const l={id,o:o|0,b:b|0,n,j:j|0};return st?stamp(l):l}),acc:st?Date.now():0,note:note.trim().slice(0,100),st:st?'cook':'new',by:st?'staff':'guest',sid,at:Date.now()})});
  sending=false;if(!good){oid=rid();saveDraft();return dlg&&paint()}
  cart=[];note='';oid=rid();saveDraft();hide();if(st){A.staffend();toast(t+'번 주문을 넣었습니다.')}else{draw();show({k:'hist'});toast('주문이 전달되었습니다.')}},
 hist(){show({k:'hist'})},
 async call(){if(C.some(c=>c.t===T))return toast('직원이 곧 갑니다.');if(!ready)return toast('연결을 기다리는 중입니다.');if(await act(()=>put('calls','t'+T,{t:T,on:true,at:Date.now()})))toast('직원을 불렀습니다.')},
 callok(b){const t=+b.dataset.t;act(()=>put('calls','t'+t,{t,on:false,at:Date.now()}))},
 sound(){sound=!sound;if(sound){ac=ac||new(window.AudioContext||window.webkitAudioContext)();ac.resume();beep('order');beep('call',.9)}draw()},
 table(b){split=1;show({k:'table',t:+b.dataset.t})},
 st(b){const o=find(b.dataset.id),s=b.dataset.s;act(()=>upd('orders',o.id,s==='done'?{st:s,out:Date.now()}:o.st==='new'?{st:s,acc:Date.now(),items:o.items.map(stamp)}:{st:s,out:0}))},
 cancel(b){const id=b.dataset.id,o=find(id);show({k:'why',t:'주문 취소',m:o.t+'번 테이블의 이 주문을 모두 취소합니다.',f:w=>{const c=find(id);return upd('orders',id,{st:'cancel',items:[],cx:c.cx.concat(c.items.map(l=>void_(c,l,l.n,w)))})}})},
 minus(b){const o=find(b.dataset.id),i=+b.dataset.i,l=o.items[i];
  show({k:'why',t:'메뉴 취소',m:lname(l)+' 1개를 취소합니다.',back:{k:'table',t:o.t},f:w=>{const c=find(o.id),v=c.items[i],x=c.items.map((y,k)=>k===i?{...y,n:y.n-1,j:Math.min(y.j|0,y.n-1)}:y).filter(y=>y.n>0),cx=c.cx.concat(void_(c,v,1,w));return upd('orders',o.id,x.length?{items:x,cx}:{st:'cancel',items:[],cx})}})},
 async why(b){const d=dlg;document.querySelectorAll('[data-a=why]').forEach(x=>x.disabled=true);if(await act(()=>d.f(b.dataset.w))){if(d.back)show(d.back);else hide()}else if(dlg)paint()},
 exp(){const [a,b]=range('month');show({k:'exp',a,b})},
 pre(b){const [x,y]=range(b.dataset.v);$('exa').value=dlg.a=x;$('exb').value=dlg.b=y},
 async xls(b){const a=$('exa').value,z=$('exb').value;if(!a||!z||a>z)return toast('시작일과 종료일을 확인해 주세요.');b.disabled=true;b.textContent='파일을 만드는 중';
  try{toast(await exportXlsx(a,z))}catch(e){console.error(e);toast('파일을 만들지 못했습니다. 연결을 확인하고 다시 눌러 주세요.')}
  b.disabled=false;b.textContent='엑셀 내려받기'},
 async yes(){const d=dlg;if(await act(d.f)){if(d.back)show(d.back);else hide()}},
 split(b){split=clamp(split+ +b.dataset.d,1,20);paint()},
 async pay(b){if(b.disabled)return;const d=dlg,t=d.t,os=open(t),s=tsum(t),ps=paysOf(t),rem=Math.max(0,s-ps.reduce((a,q)=>a+q.a,0)),inp=$('pamt'),v=inp?Math.min(amt(inp.value),rem):rem,m=b.dataset.m;if(!(v>0))return toast('받을 금액을 입력해 주세요.');
  document.querySelectorAll('[data-a=pay]').forEach(x=>x.disabled=true);const all=ps.concat({m,a:v,at:Date.now()});
  if(v<rem){if(await act(()=>upd('seats','t'+t,{pays:all}))){d.amt=undefined;toast(m+' '+won(v)+' 받았습니다. 남은 금액 '+won(rem-v)+'.')}if(dlg)paint();return}
  if(!await finish(t,all)&&dlg)paint()},
 // 선결제
 ppnewopen(){show({k:'ppnew'})},
 async ppnew(b){const d=dlg,nm=String(d.nm||'').trim(),a=amt(d.a),m=b.dataset.m;if(!nm)return toast('이름을 적어 주세요.');if(!(a>0))return toast('받은 금액을 적어 주세요.');
  const id=rid();if(await act(()=>{const w=db.batch();w.set(db.doc('prepaid/'+id),{nm,memo:String(d.memo||'').trim(),bal:a,on:true,at:Date.now()});w.set(db.doc('plog/'+rid()),{acct:id,nm,type:'charge',a,m,at:Date.now()});return w.commit()})){hide();toast(nm+' '+won(a)+' 선결제를 등록했습니다.')}},
 async ppopen(b){const id=b.dataset.id;show({k:'pp',id});loadLog(id)},
 async ppcharge(b){const d=dlg,a=amt(d.a),acc=P.find(x=>x.id===d.id),m=b.dataset.m;if(!acc)return;if(!(a>0))return toast('받은 금액을 적어 주세요.');
  if(await act(()=>{const w=db.batch();w.update(db.doc('prepaid/'+acc.id),{bal:FVI(a),on:true});w.set(db.doc('plog/'+rid()),{acct:acc.id,nm:acc.nm,type:'charge',a,m,at:Date.now()});return w.commit()})){d.a='';toast(won(a)+' 충전했습니다.');loadLog(acc.id)}},
 pprefund(b){const d=dlg,acc=P.find(x=>x.id===d.id),m=b.dataset.m;if(!acc||!(acc.bal>0))return;const a=acc.bal;
  show({k:'ask',t:'잔액 환불',m:acc.nm+'의 잔액 '+won(a)+'을 '+m+'로 돌려드릴까요?',y:'환불',back:{k:'pp',id:acc.id},f:async()=>{const w=db.batch();w.update(db.doc('prepaid/'+acc.id),{bal:FVI(-a)});w.set(db.doc('plog/'+rid()),{acct:acc.id,nm:acc.nm,type:'refund',a,m,at:Date.now()});await w.commit();setTimeout(()=>loadLog(acc.id),300)}})},
 async ppmemo(){const d=dlg;if(await act(()=>upd('prepaid',d.id,{memo:String(d.memo||'').trim().slice(0,60)})))toast('메모를 저장했습니다.')},
 async ppclose(){const d=dlg;if(await act(()=>upd('prepaid',d.id,{on:false}))){hide();toast('목록에서 숨겼습니다.')}},
 ppick(){const d=dlg,t=d.t,ps=paysOf(t),rem=Math.max(0,tsum(t)-ps.reduce((a,q)=>a+q.a,0)),inp=$('pamt'),v=inp?Math.min(amt(inp.value),rem):rem;if(!(v>0))return toast('받을 금액을 입력해 주세요.');show({k:'ppsel',t,v})},
 async ppuse(b){const d=dlg,t=d.t,acc=P.find(x=>x.id===b.dataset.id);if(!acc||!Z[t])return;document.querySelectorAll('[data-a=ppuse]').forEach(x=>x.disabled=true);
  const ps=paysOf(t),rem=Math.max(0,tsum(t)-ps.reduce((a,q)=>a+q.a,0)),a=Math.min(d.v,acc.bal,rem);if(!(a>0))return show({k:'table',t});
  const all=ps.concat({m:'선결제',a,at:Date.now(),acct:acc.id,nm:acc.nm});
  const ok=await act(()=>{const w=db.batch();w.update(db.doc('prepaid/'+acc.id),{bal:FVI(-a)});w.set(db.doc('plog/'+rid()),{acct:acc.id,nm:acc.nm,type:'use',a,t,at:Date.now()});w.update(db.doc('seats/t'+t),{pays:all});return w.commit()});
  if(!ok)return show({k:'table',t});
  if(a>=rem){if(!await finish(t,all))show({k:'table',t})}else{split=1;show({k:'table',t});toast(acc.nm+' 선결제에서 '+won(a)+' 차감했습니다. 남은 금액 '+won(rem-a)+'.')}},
 pq(b){dlg.amt=+b.dataset.v;paint()},
 punpay(b){const t=dlg.t,ps=paysOf(t),i=+b.dataset.i,q=ps[i];if(!q)return;show({k:'ask',t:'받은 금액 취소',m:q.m+' '+won(q.a)+'을 받은 금액에서 뺄까요? '+(q.m==='선결제'?'선결제 잔액으로 돌려놓습니다.':'카드라면 단말기에서도 따로 취소해야 합니다.'),y:'빼기',back:{k:'table',t},f:()=>{const w=db.batch();w.update(db.doc('seats/t'+t),{pays:ps.filter((_,k)=>k!==i)});if(q.m==='선결제'&&q.acct){w.update(db.doc('prepaid/'+q.acct),{bal:FVI(q.a)});w.set(db.doc('plog/'+rid()),{acct:q.acct,nm:q.nm||'',type:'cancel',a:q.a,t,at:Date.now()})}return w.commit()}})},
 unpay(b){const k=b.dataset.id,os=O.filter(o=>o.st==='paid'&&(o.pid||o.id)===k),t=os[0].t;if(Z[t]||open(t).length)return toast(t+'번에 지금 다른 손님이 있어 되돌릴 수 없습니다.');show({k:'ask',t:'계산 되돌리기',m:os[0].t+'번 테이블을 계산 전으로 되돌릴까요? 카드 취소는 단말기에서 따로 해야 합니다. 선결제로 차감한 금액은 잔액으로 돌려놓습니다.',y:'되돌리기',f:async()=>{for(const q of (Array.isArray(os[0].pays)?os[0].pays:[]))if(q.m==='선결제'&&q.acct){const w=db.batch();w.update(db.doc('prepaid/'+q.acct),{bal:FVI(+q.a||0)});w.set(db.doc('plog/'+rid()),{acct:q.acct,nm:q.nm||'',type:'cancel',a:+q.a||0,t,at:Date.now()});await w.commit()}for(const o of os)await upd('orders',o.id,{st:'done',pid:'',pm:'',pays:[],pat:0});await setSeat(t,newCode(),os[0].sid||rid(),os[0].g)}})},
 mvopen(b){const t=+b.dataset.t;if(paysOf(t).length)return toast('먼저 받은 금액이 있어 옮길 수 없습니다. 계산을 마치거나 받은 금액을 취소해 주세요.');show({k:'mv',t})},
 mq(b){const ord=find(b.dataset.o),i=+b.dataset.i;if(!ord||!ord.items[i])return;dlg.sel[ord.id]=ord.items.map((l,k)=>mq(dlg,ord,k));dlg.sel[ord.id][i]=clamp(dlg.sel[ord.id][i]+ +b.dataset.d,0,ord.items[i].n);paint()},
 mvall(b){dlg.sel=Object.fromEntries(open(dlg.t).map(o=>[o.id,o.items.map(l=>+b.dataset.v?l.n:0)]));paint()},
 // 일부만 옮기기: 고른 음식은 옮길 테이블에 새 주문으로 만들고, 원래 주문에서는 뺀다
 async part(to){const d=dlg,from=d.t,os=open(from);let sid=Z[to]?.sid||open(to)[0]?.sid;
  if(await act(async()=>{if(!sid){sid=rid();if(!Z[to])await setSeat(to,newCode(),sid,0)}
   const w=db.batch();
   for(const o of os){const mv=[],rest=[];o.items.forEach((l,i)=>{const k=mq(d,o,i);if(!k)return rest.push(l);const j=Math.min(l.j|0,k);mv.push({...l,n:k,j});if(l.n>k)rest.push({...l,n:l.n-k,j:Math.max(0,Math.min((l.j|0)-j,l.n-k))})});if(!mv.length)continue;
    w.set(db.doc('orders/'+rid()),{t:to,items:mv.map(x=>o.st==='new'?{id:x.id,o:x.o|0,b:x.b|0,n:x.n,j:x.j|0}:stamp(x)),acc:o.acc||0,out:o.out||0,note:'',st:o.st,by:o.by||'guest',sid,at:o.at,from});
    w.update(db.doc('orders/'+o.id),rest.length?{items:rest}:{st:'moved',items:[]})}
   await w.commit()})){show({k:'table',t:to});toast(from+'번 음식 일부를 '+to+'번으로 옮겼습니다. '+to+'번에서 계산하면 됩니다.')}else if(dlg)paint()},
 async move(b){document.querySelectorAll('[data-a=move]').forEach(x=>x.disabled=true);const to=+b.dataset.to,from=dlg.t,os=open(from),z=Z[from],busy=!!Z[to];if(!mvAll(dlg,os))return A.part(to);if(await act(async()=>{if(z&&!busy)await setSeat(to,z.code,z.sid,z.g,z.at);else if(z&&z.g)await upd('seats','t'+to,{g:(Z[to].g|0)+z.g});const w=db.batch();for(const o of os)w.update(db.doc('orders/'+o.id),{t:to,sid:(busy?Z[to].sid:z?.sid)||''});await w.commit();if(z)await offSeat(from)})){show({k:'table',t:to});toast(from+'번에서 '+to+'번으로 옮겼습니다. '+(busy?to+'번 입장번호를 알려주세요.':'손님은 '+to+'번 QR을 찍고 같은 번호를 넣으면 됩니다.'))}else if(dlg)paint()},
 staff(b){hide();setT(+b.dataset.t);staff=true;view='cust';draw();$('cust').scrollTop=0},
 staffend(){staff=false;view='counter';draw()},
 tag(b){const id=b.dataset.id,g=b.dataset.g,a=tagsOf(id),x=a.includes(g)?a.filter(v=>v!==g):a.concat(g),n={...B,[id]:TAGS.map(t=>t[0]).filter(v=>x.includes(v))};act(()=>put('settings','tags',n))},
 sold(b){const id=b.dataset.id,n={...S,[id]:!S[id]};act(()=>put('settings','sold',n))}
};
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(b&&!b.disabled&&A[b.dataset.a])A[b.dataset.a](b);else if(e.target===$('dlg'))hide()});
document.addEventListener('keydown',e=>{if(e.target.id==='gcode'&&e.key==='Enter')A.enter()});
document.addEventListener('input',e=>{if(e.target.dataset&&e.target.dataset.k&&dlg){dlg[e.target.dataset.k]=e.target.value;if(dlg.k==='ppsel'&&e.target.dataset.k==='q'){const c=e.target.selectionStart;paint();const n=document.querySelector('#db [data-k=q]');n.focus();n.setSelectionRange(c,c)}}if(e.target.id==='gcode')G.v=e.target.value;if(e.target.id==='pamt'&&dlg){const n=amt(e.target.value);dlg.amt=n;e.target.value=n?n.toLocaleString('ko-KR'):'';const ps=paysOf(dlg.t),rem=Math.max(0,tsum(dlg.t)-ps.reduce((a,q)=>a+q.a,0)),v=Math.min(n,rem);document.querySelectorAll('[data-a=pay]').forEach(x=>{x.disabled=!(v>0);x.textContent=v>=rem?x.dataset.m+' 결제 완료':x.dataset.m+'로 '+won(v)+' 받기'})}if(e.target.id==='note'){note=e.target.value;saveDraft()}});
$('cats').innerHTML=MENU.map((c,i)=>`<button data-a="cat" data-i="${i}" aria-pressed="${!i}">${c[0]}</button>`).join('');
$('cust').addEventListener('scroll',()=>{const top=$('cust').getBoundingClientRect().top+70;let k=0;MENU.forEach((_,i)=>{if($('c'+i).getBoundingClientRect().top<=top)k=i});[...$('cats').children].forEach((b,i)=>b.setAttribute('aria-pressed',i===k))},{passive:true});
// 주문: "띵동" 두 음. 직원 호출: 높고 짧은 "삐삐삐" 세 번
function tone(f,at,len,type='sine',vol=.25){const o=ac.createOscillator(),g=ac.createGain();o.type=type;o.frequency.value=f;g.gain.setValueAtTime(vol,ac.currentTime+at);g.gain.exponentialRampToValueAtTime(.001,ac.currentTime+at+len);o.connect(g).connect(ac.destination);o.start(ac.currentTime+at);o.stop(ac.currentTime+at+len+.01)}
function beep(kind='order',at=0){if(!sound||!ac)return;if(kind==='call')[0,.18,.36].forEach(d=>tone(1320,at+d,.12,'square',.12));else{tone(880,at,.2);tone(660,at+.22,.2)}}
setInterval(()=>{if(mode!=='counter')return;const n=O.some(o=>o.st==='new'),c=C.length>0;if(n)beep('order');if(c)beep('call',n?.7:0)},4000);
setInterval(()=>{if(mode==='counter'&&off&&dayStart()!==day)subOrders();if(!$('counter').hidden)drawCounter();if(!$('cust').hidden)drawCust()},30000);
loadDraft();boot();draw();
}
