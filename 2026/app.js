'use strict';
const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const DEMO=new URLSearchParams(location.search).has('demo');
const K=['content','clarity','engagement'];const LABELS=['내용의 정확성·깊이','발표 명료성·구성','청중과의 상호작용'];
const DESC=['핵심 개념과 근거가 정확하고 충분했나요?','설명과 자료의 흐름이 이해하기 쉬웠나요?','질문에 답하고 청중의 이해를 도왔나요?'];
const PK=ClassroomDomain.peerKeys;
const PLABELS=['참여도','실질적 기여도','책임감','협업 및 소통','문제 해결 및 창의성'];
const PDESC=['조별 회의와 활동에 적극적으로 참여했나요?','자료 조사, AI 활용, 발표 준비 등 결과물에 실질적으로 기여했나요?','맡은 역할을 성실하게 수행하고 기한을 지켰나요?','의견을 존중하고 조원들과 원활하게 협력했나요?','아이디어를 제시하거나 문제 해결에 도움을 주었나요?'];
function studentName(st){return st.name?st.name+' · '+st.id:st.id;}
function peerDisplayName(st){return st.name||'이름 미등록';}
let term=window.CLASSROOM_CONFIG.term,config=null,rows=[],student=null,admin=false,tab='overview',busy=false,draft=null,dirty=false,requestSeq=0,apiCall=null,user=null;
const DEMOKEY='ai-class-2026-demo-v3';
function demoSeed(){
 const groupNames=['1조 · Celltrione','2조 · TWOgether','3조 · 겁쟁이 종합병원','4조 · GEN4I',"5조 · 5'end"];
 const groups=groupNames.map((name,i)=>({id:'g'+(i+1),name}));
 const roster=groups.flatMap((g,i)=>Array.from({length:4},(_,j)=>{
  const idx=i*4+j+1,id=String(20260000+idx);
  return {id,group:g.id,name:'가상 학생 '+String(idx).padStart(2,'0'),email:id+'@example.com'};
 }));
 return {config:{title:'AI 세포·유전자 치료',revision:1,groups,roster,sessions:[
  {date:'2026-09-10',label:'2주차 · 줄기세포와 AI',open:true,deadline:null,targets:['g1','g2','g3','g4','g5']},
  {date:'2026-09-17',label:'3주차 · 세포 치료',open:false,deadline:null,targets:['g2','g3']},
  {date:'2026-12-17',label:'마지막 주 · 조원 상호평가',open:true,deadline:null,targets:[],peerEvaluation:true}
 ]},rows:[]};
}
let memoryDemo=null;function demoData(){try{return JSON.parse(localStorage.getItem(DEMOKEY))||demoSeed();}catch{return memoryDemo||demoSeed();}}
function saveDemo(v){memoryDemo=v;try{localStorage.setItem(DEMOKEY,JSON.stringify(v));}catch{}}
async function api(action,input={}){
 if(!DEMO)return liveApi(action,input);
 const d=demoData();
 if(action==='terms')return {terms:['2026-2'],admin};
 if(action==='load')return {admin,config:d.config,student:d.config.roster[0],rows:admin?d.rows:d.rows.filter(r=>r.studentId===d.config.roster[0]?.id)};
 if(action==='saveConfig'){ClassroomDomain.validateConfig(input.config);ClassroomDomain.protectHistory(d.config,input.config,d.rows);d.config={...input.config,revision:(d.config.revision||0)+1};saveDemo(d);return {ok:true};}
 if(action==='submit'){const clean=ClassroomDomain.validateSubmission(d.config,student,input);const id=input.session+'_'+student.id;const prev=d.rows.find(r=>r.id===id);if((prev?.version||0)!==input.version)throw Error('다른 창에서 수정되었습니다. 새로고침하세요.');const row={...clean,id,version:input.version+1,updatedAt:new Date().toISOString()};d.rows=d.rows.filter(r=>r.id!==id);d.rows.push(row);saveDemo(d);return {version:row.version};}
 if(action==='delete'){d.rows=d.rows.filter(r=>r.id!==input.id);saveDemo(d);return {ok:true};}
 if(action==='legacy')return {rows:[]};
}
function notice(msg,error=false){$('message').textContent=msg;$('message').className=error?'error':'';$('message').hidden=!msg;}
function error(e){
 const detail=String(e?.message||'');
 const permission=String(e?.code||'').includes('permission-denied')||/missing or insufficient permissions/i.test(detail);
 if(permission){
  notice('제출 내용이 Firebase에 저장되지 않았습니다. 사이트의 데이터베이스 쓰기 권한(permission-denied)이 거부되었습니다. 교수가 Firestore 규칙을 수정해야 합니다. 입력 내용은 이 화면에 남아 있으니 새로고침하지 마세요.',true);
 }else{
  notice(detail||'요청에 실패했습니다. 연결 상태를 확인하고 다시 시도하세요.',true);
 }
 console.error('Classroom request failed',e?.code||'',e);
 $('retry').hidden=!user&&!DEMO;
}
function gn(id){return config?.groups.find(g=>g.id===id)?.name||id;}
function ss(){return config?.sessions.find(s=>s.date===$('sessionSelect').value);}
function peersFor(st){return st?config.roster.filter(r=>r.group===st.group&&r.id!==st.id):[];}
function opened(s){return !!s?.open&&(!s.deadline||Date.parse(s.deadline)>Date.now());}
function when(s){return s?new Date(s).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}):'—';}
function discard(){if(busy){notice('저장이 끝날 때까지 기다려 주세요.');return false;}return !dirty||confirm('저장하지 않은 입력이 있습니다. 이동하면 사라집니다. 계속할까요?');}
function table(headers,data){return `<div class="scroll"><table><thead><tr>${headers.map(h=>`<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${data.length?data.map(r=>'<tr>'+r.map(v=>`<td>${esc(v)}</td>`).join('')+'</tr>').join(''):`<tr><td colspan="${headers.length}">아직 기록이 없습니다.</td></tr>`}</tbody></table></div>`;}
function defaults(){return {title:'AI 세포·유전자 치료',revision:0,groups:[1,2,3,4,5].map(i=>({id:'g'+i,name:i+'조'})),roster:[],sessions:[]};}
async function load(){
 const seq=++requestSeq;$('workspace').hidden=true;$('retry').hidden=true;notice('수업 정보를 불러오는 중입니다…');
 try{const d=await api('load');if(seq!==requestSeq)return;admin=d.admin;config=d.config;rows=d.rows;student=d.student;dirty=false;
 $('login').hidden=true;$('workspace').hidden=false;$('logout').hidden=DEMO;$('tabs').hidden=!admin;$('termControl').hidden=!admin;$('termLabel').textContent=term;
 $('modeLabel').textContent=admin?'INSTRUCTOR WORKSPACE':'CLASS PARTICIPATION';$('pageTitle').textContent=admin?'수업 대시보드':'오늘의 수업 참여';
 $('identity').textContent=DEMO?(admin?'데모 교수자':'데모 학생'):user?.email||student?.id||'';
 if(admin){const result=await api('terms');if(seq!==requestSeq)return;$('termSelect').innerHTML=[...new Set([...result.terms,term])].sort().reverse().map(t=>`<option ${t===term?'selected':''}>${esc(t)}</option>`).join('');}
 if(!config){if(admin){config=defaults();tab='settings';}else{notice('교수자가 수업을 준비 중입니다. 설정 완료 후 다시 접속해 주세요.');$('content').innerHTML='';$('sessionBar').hidden=true;return;}}
 document.querySelector('.brand strong').textContent=config.title;document.title=config.title+' | 수업 참여';const prev=$('sessionSelect').value;const list=[...config.sessions].sort((a,b)=>a.date.localeCompare(b.date));const today=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Seoul'});
 const preferred=list.find(s=>s.date===today&&opened(s))||[...list].reverse().find(s=>s.date<=today&&opened(s))||list.find(opened)||list.find(s=>s.date>=today)||list.at(-1);
 $('sessionSelect').innerHTML=list.map(s=>`<option value="${s.date}">${s.date} · ${esc(s.label)}</option>`).join('');$('sessionSelect').value=list.some(s=>s.date===prev)?prev:preferred?.date||'';
 lastSession=$('sessionSelect').value;notice('');render();
 }catch(e){if(seq===requestSeq)error(e);}
}
function render(){document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));$('sessionBar').hidden=admin&&(tab==='settings'||tab==='questions');const s=ss();$('sessionStatus').textContent=opened(s)?'제출 가능':'제출 마감';$('sessionStatus').className='badge'+(opened(s)?'':' closed');$('deadline').textContent=s?.deadline?'마감 '+when(s.deadline):s?'교수자가 제출 상태를 관리합니다.':'';
 if(admin){if(tab==='settings')renderSettings();else if(tab==='questions')renderQuestions();else if(tab==='peer')renderPeerAdmin();else renderAdmin();}else renderStudent();}
function renderStudent(){const s=ss();if(!s||!student){$('content').innerHTML='<div class="panel empty">등록된 수업이 없습니다.</div>';return;}
 const prev=rows.find(r=>r.session===s.date&&r.studentId===student.id);draft=structuredClone(prev||{questions:0,ratings:{},version:0});
 const targets=s.targets.filter(g=>g!==student.group);targets.forEach(g=>{draft.ratings[g]??={comment:''};});
 const peers=s.peerEvaluation?peersFor(student):[];
 draft.peerRatings??={};peers.forEach(st=>{draft.peerRatings[st.id]??={comment:''};});
 $('content').innerHTML=`<div class="panel studentInfo"><div><span class="muted">내 정보</span><h3>${esc(student.id)} · ${esc(gn(student.group))}</h3></div><div><span class="badge ${prev?'':'closed'}">${prev?'제출 완료':'미제출'}</span><div class="muted">${prev?'최종 제출 '+esc(when(prev.updatedAt)):'평가 후 아래에서 제출해 주세요.'}</div></div></div>
 <form id="studentForm"><fieldset id="studentFields" style="border:0;padding:0;margin:0" ${!opened(s)?'disabled':''}>${targets.map((g,i)=>`<section class="panel"><span class="eyebrow">PRESENTATION ${String(i+1).padStart(2,'0')}</span><h2>${esc(gn(g))}</h2>${K.map((k,j)=>`<div class="criteria"><div><strong id="label-${g}-${k}">${LABELS[j]}</strong><div class="criterionDesc">${DESC[j]}</div></div><div class="scale" role="group" aria-labelledby="label-${g}-${k}">${[1,2,3,4,5].map(v=>`<button type="button" data-g="${g}" data-k="${k}" data-v="${v}" aria-pressed="${draft.ratings[g][k]===v}" aria-label="${v}점">${v}</button>`).join('')}</div></div>`).join('')}<label>코멘트 <span class="muted">선택 · 최대 1,000자</span><textarea rows="2" maxlength="1000" data-comment="${g}" placeholder="좋았던 점이나 더 궁금한 점을 남겨 주세요.">${esc(draft.ratings[g].comment)}</textarea></label></section>`).join('')||'<div class="panel">오늘 평가할 다른 조가 없습니다. 질문 수만 제출해 주세요.</div>'}
 ${s.peerEvaluation?`<section class="panel"><span class="eyebrow">FINAL WEEK · PEER EVALUATION</span><h2>조원 상호평가</h2><p class="muted">같은 조의 다른 학생만 평가합니다. 1점 매우 미흡 · 3점 보통 · 5점 매우 우수 (각 항목 5점, 총 25점). 학생 화면에는 다른 사람의 평가 내용이 표시되지 않습니다. </p></section>${peers.map((st,i)=>`<section class="panel"><span class="eyebrow">TEAM MEMBER ${String(i+1).padStart(2,'0')}</span><h2>${esc(peerDisplayName(st))}</h2>${PK.map((k,j)=>`<div class="criteria"><div><strong id="peer-label-${i}-${k}">${PLABELS[j]}</strong><div class="criterionDesc">${PDESC[j]}</div></div><div class="scale" role="group" aria-labelledby="peer-label-${i}-${k}">${[1,2,3,4,5].map(v=>`<button type="button" data-peer-index="${i}" data-peer-key="${k}" data-peer-value="${v}" aria-pressed="${draft.peerRatings[st.id][k]===v}" aria-label="${v}점">${v}</button>`).join('')}</div></div>`).join('')}<label>기타 의견 <span class="muted">선택 · 최대 1,000자</span><textarea rows="2" maxlength="1000" data-peer-comment-index="${i}" placeholder="추가로 남기고 싶은 의견이 있다면 작성해 주세요.">${esc(draft.peerRatings[st.id].comment)}</textarea></label></section>`).join('')||'<section class="panel"><p class="muted">평가할 다른 조원이 없습니다.</p></section>'}`:''}
 <section class="panel studentInfo"><div><h2>오늘 질문한 횟수</h2><p class="muted">수업 중 본인이 한 질문 수를 입력하세요. 질문이 없으면 0개입니다.</p></div><div class="qcounter"><button id="minus" type="button" aria-label="질문 수 줄이기">−</button><input id="questions" aria-label="오늘 질문 수" type="number" min="0" max="999" step="1" value="${draft.questions}" required><button id="plus" type="button" aria-label="질문 수 늘리기">+</button></div></section></fieldset>
 <div class="submitbar"><div><strong id="progressText"></strong><progress id="progress" max="${targets.length+peers.length||1}"></progress><span class="muted">1점 매우 미흡 · 3점 보통 · 5점 매우 우수</span></div><button class="primary" id="submit" type="submit">${prev?'수정 제출':'전체 제출'}</button></div></form>`;
 $('content').querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>{draft.ratings[b.dataset.g][b.dataset.k]=Number(b.dataset.v);b.parentElement.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));dirty=true;progress();});
 $('content').querySelectorAll('[data-comment]').forEach(t=>t.oninput=()=>{draft.ratings[t.dataset.comment].comment=t.value;dirty=true;});
 $('content').querySelectorAll('[data-peer-value]').forEach(b=>b.onclick=()=>{draft.peerRatings[peers[Number(b.dataset.peerIndex)].id][b.dataset.peerKey]=Number(b.dataset.peerValue);b.parentElement.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));dirty=true;progress();});
 $('content').querySelectorAll('[data-peer-comment]').forEach(t=>t.oninput=()=>{draft.peerRatings[peers[Number(t.dataset.peerCommentIndex)].id].comment=t.value;dirty=true;});
 $('questions').oninput=()=>{draft.questions=$('questions').value===''?null:Number($('questions').value);dirty=true;progress();};
 for(const [id,n]of [['minus',-1],['plus',1]])$(id).onclick=()=>{$('questions').value=Math.max(0,Math.min(999,Number($('questions').value||0)+n));$('questions').oninput();};
 function progress(){const done=targets.filter(g=>K.every(k=>Number.isInteger(draft.ratings[g][k]))).length;const pdone=peers.filter(st=>PK.every(k=>Number.isInteger(draft.peerRatings[st.id][k]))).length;const total=targets.length+peers.length;$('progressText').textContent=total?`발표 ${done}/${targets.length} · 조원 ${pdone}/${peers.length} 완료`:'질문 수 제출';$('progress').value=total?done+pdone:1;$('submit').disabled=busy||!opened(s)||done!==targets.length||pdone!==peers.length||!Number.isInteger(draft.questions)||draft.questions<0||draft.questions>999;}
 progress();$('studentForm').onsubmit=async e=>{e.preventDefault();if(busy||!opened(s))return;if(prev&&!confirm('이 수업의 기존 제출 내용을 수정할까요?'))return;busy=true;$('studentFields').disabled=true;$('submit').textContent='저장 중…';progress();
 try{await api('submit',{session:s.date,questions:draft.questions,ratings:draft.ratings,peerRatings:draft.peerRatings,version:draft.version});dirty=false;busy=false;await load();notice('제출이 완료되었습니다. 마감 전까지 수정할 수 있습니다.');}catch(e){error(e);$('studentFields').disabled=!opened(s);$('submit').textContent=prev?'수정 제출':'전체 제출';}finally{busy=false;progress();}};
}
function aggregates(rs){return config.groups.map(g=>{const vals=rs.flatMap(r=>r.ratings[g.id]?[r.ratings[g.id]]:[]);return {id:g.id,name:g.name,count:vals.length,avg:vals.length?vals.reduce((a,r)=>a+K.reduce((s,k)=>s+r[k],0)/3,0)/vals.length:null,each:K.map(k=>vals.length?vals.reduce((a,r)=>a+r[k],0)/vals.length:null)};});}
function avg(v){return v==null?'—':v.toFixed(2);}
function renderAdmin(){const s=ss(),rs=rows.filter(r=>r.session===s?.date);if(!s){$('content').innerHTML='<div class="panel empty">수업 설정에서 수업 날짜를 추가하세요.</div>';return;}
 const totalQ=rs.reduce((a,r)=>a+r.questions,0);$('content').innerHTML=`<div class="grid"><div class="metric"><small>제출 학생</small><strong>${rs.length} <span class="muted">/ ${config.roster.length}명</span></strong></div><div class="metric"><small>미제출 학생</small><strong>${config.roster.length-rs.length}<span class="muted">명</span></strong></div><div class="metric"><small>오늘 질문 합계</small><strong>${totalQ}<span class="muted">개</span></strong></div></div>
 <section class="panel"><div class="toolbar"><h2>조별 발표 평가</h2><div class="actions"><select id="sort" aria-label="평가 정렬"><option value="score">종합점수순</option><option value="count">응답수순</option><option value="group">조 순서</option></select><button id="exportRatings">평가 CSV</button></div></div><div id="agg"></div></section>
 <section class="panel"><div class="toolbar"><h2>${tab==='ratings'?'평가 상세·코멘트':'개인별 제출 현황'}</h2><button id="exportSession">이 수업 질문·제출 CSV</button></div><div id="details"></div></section>`;
 const draw=()=>{let a=aggregates(rs).filter(g=>s.targets.includes(g.id));if($('sort').value==='score')a.sort((a,b)=>(b.avg??-1)-(a.avg??-1));if($('sort').value==='count')a.sort((a,b)=>b.count-a.count);$('agg').innerHTML=table(['조','응답 수','종합 평균',...LABELS],a.map(g=>[g.name,g.count,avg(g.avg),...g.each.map(avg)]));};$('sort').onchange=draw;draw();
 if(tab==='ratings'){$('details').innerHTML=table(['학번','평가 조',...LABELS,'코멘트'],rs.flatMap(r=>Object.entries(r.ratings).map(([g,v])=>[r.studentId,gn(g),...K.map(k=>v[k]),v.comment])));$('details').querySelectorAll('tr td:last-child').forEach(td=>td.className='comment');}
 else {$('details').innerHTML=table(['학번','소속 조','제출','질문 수','최종 제출 (한국 시간)','관리'],config.roster.map(st=>{const r=rs.find(x=>x.studentId===st.id);return [st.id,gn(st.group),r?'완료':'미제출',r?r.questions:'—',r?when(r.updatedAt):'—',''];}));$('details').querySelectorAll('tbody tr').forEach((tr,i)=>{const st=config.roster[i],r=rs.find(x=>x.studentId===st?.id);if(!r)return;const b=document.createElement('button');b.textContent='삭제';b.className='danger';b.onclick=async()=>{if(!confirm(`${r.studentId} 학생의 ${r.session} 평가와 질문 기록 전체를 삭제할까요? 복구하려면 백업이 필요합니다.`))return;b.disabled=true;try{await api('delete',{id:r.id,version:r.version});await load();}catch(e){error(e);b.disabled=false;}};tr.lastElementChild.append(b);});}
 $('exportRatings').onclick=()=>download('평가_'+s.date,['수업일','학번','소속조','평가조',...LABELS,'종합','코멘트'],rs.flatMap(r=>Object.entries(r.ratings).map(([g,v])=>[s.date,r.studentId,gn(r.group),gn(g),...K.map(k=>v[k]),avg(K.reduce((a,k)=>a+v[k],0)/3),v.comment])));
 $('exportSession').onclick=()=>download('질문_제출_'+s.date,['학번','소속조','제출','질문수','최종제출'],config.roster.map(st=>{const r=rs.find(x=>x.studentId===st.id);return [st.id,gn(st.group),r?'완료':'미제출',r?r.questions:'',r?when(r.updatedAt):''];}));
}
function renderPeerAdmin(){
 const sessions=config.sessions.filter(s=>s.peerEvaluation);
 $('sessionBar').hidden=true;
 if(!sessions.length){$('content').innerHTML='<section class="panel empty">마지막 수업 설정에서 「조원 상호평가」를 켜 주세요.</section>';return;}
 const s=sessions[0],rs=rows.filter(r=>r.session===s.date),submissions=rs.filter(r=>{
  const st=config.roster.find(x=>x.id===r.studentId);
  return st&&ClassroomDomain.expectedPeers(config,st).length>0&&Object.keys(r.peerRatings||{}).length===ClassroomDomain.expectedPeers(config,st).length;
 });
 const detailed=rs.flatMap(r=>Object.entries(r.peerRatings||{}).map(([id,v])=>{const st=config.roster.find(st=>st.id===id);return [r.studentId,id,studentName(st||{id}),gn(r.group),...PK.map(k=>v[k]),PK.reduce((sum,k)=>sum+(v[k]||0),0),v.comment||''];}));
 const summary=config.roster.map(st=>{const scores=detailed.filter(row=>row[1]===st.id);return [st.id,studentName(st),gn(st.group),scores.length,...PK.map((k,j)=>scores.length?avg(scores.reduce((a,row)=>a+row[4+j],0)/scores.length):'—'),scores.length?avg(scores.reduce((a,row)=>a+row[9],0)/scores.length):'—'];});
 const status=config.roster.map(st=>[studentName(st),gn(st.group),submissions.some(r=>r.studentId===st.id)?'제출':'미제출']);
 $('content').innerHTML=`<section class="panel"><span class="eyebrow">FINAL WEEK</span><h2>조원 상호평가 · ${esc(s.date)}</h2><p class="muted">평가자별 상세 기록은 교수자 화면에서 확인할 수 있습니다. 학번만 입력하면 제출할 수 있으므로 다른 사람의 학번으로 제출하지 않도록 학생들에게 안내해 주세요.</p><div class="grid"><div class="metric"><small>제출 학생</small><strong>${submissions.length} / ${config.roster.length}</strong></div><div class="metric"><small>평가 대상 인원</small><strong>${config.roster.filter(st=>config.roster.some(x=>x.group===st.group&&x.id!==st.id)).length}</strong></div><div class="metric"><small>기록된 조원 평가</small><strong>${detailed.length}</strong></div></div></section>
 <section class="panel"><div class="toolbar"><h2>학생별 평균 점수 (25점 만점)</h2><button id="exportPeerSummary">평균 CSV</button></div>${table(['학번','학생','소속 조','응답 수',...PLABELS,'총점 평균'],summary)}</section>
 <section class="panel"><div class="toolbar"><h2>제출 현황</h2><button id="exportPeerStatus">제출 현황 CSV</button></div>${table(['학생','소속 조','제출 상태'],status)}</section>
 <section class="panel"><div class="toolbar"><h2>평가 상세 및 의견</h2><button id="exportPeerDetail">상세 CSV</button></div>${table(['평가자 학번','평가 대상 학번','평가 대상','소속 조',...PLABELS,'총점','기타 의견'],detailed)}</section>`;
 $('exportPeerSummary').onclick=()=>download('조원상호평가_평균',['학번','학생','소속 조','응답 수',...PLABELS,'총점 평균'],summary);
 $('exportPeerStatus').onclick=()=>download('조원상호평가_제출',['학생','소속 조','제출 상태'],status);
 $('exportPeerDetail').onclick=()=>download('조원상호평가_상세',['평가자 학번','평가 대상 학번','평가 대상','소속 조',...PLABELS,'총점','기타 의견'],detailed);
}
function questionData(){const dates=[...config.sessions].sort((a,b)=>a.date.localeCompare(b.date)).map(s=>s.date);return {dates,data:config.roster.map(st=>[st.id,gn(st.group),...dates.map(date=>rows.find(r=>r.studentId===st.id&&r.session===date)?.questions??'—'),rows.filter(r=>r.studentId===st.id).reduce((a,r)=>a+r.questions,0)])};}
function renderQuestions(){const {dates,data}=questionData();const heads=['학번','소속 조',...dates,'누적 질문'];$('content').innerHTML=`<section class="panel"><div class="toolbar"><div><h2>학기별 질문 현황</h2><p class="muted">0 = 질문 없이 제출 · — = 미제출 · 선택 학기 ${esc(term)}</p></div><button id="exportQuestions">질문 현황 CSV</button></div>${table(heads,data)}</section><section class="panel"><h2>수업별 제출 여부</h2>${table(['학번',...dates],config.roster.map(st=>[st.id,...dates.map(d=>rows.some(r=>r.studentId===st.id&&r.session===d)?'완료':'—')]))}</section><section class="panel"><h2>수업별 조 평균</h2>${table(['조',...dates],config.groups.map(g=>[g.name,...dates.map(d=>avg(aggregates(rows.filter(r=>r.session===d)).find(a=>a.id===g.id)?.avg))]))}</section><section class="panel"><div class="toolbar"><h2>백업</h2><div class="actions"><button id="backup">선택 학기 전체 JSON</button><button id="legacy">이전 버전 원본 JSON</button></div></div><p class="muted">이전 버전 원본은 기존 submissions 자료를 그대로 내려받습니다. 현재 통계에는 합산하지 않습니다.</p></section>`;$('exportQuestions').onclick=()=>download('질문현황',heads,data);$('backup').onclick=()=>file('backup_'+term+'.json',JSON.stringify({term,config,rows},null,2),'application/json');$('legacy').onclick=async()=>{try{const d=await api('legacy');file('legacy_submissions.json',JSON.stringify(d.rows,null,2),'application/json');notice(`${d.rows.length}개 이전 기록을 내보냈습니다.`);}catch(e){error(e);}};}
function csv(headers,data){const cell=v=>{let s=String(v??'');if(/^[\s]*[=+\-@]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};return '\uFEFF'+[headers,...data].map(r=>r.map(cell).join(',')).join('\r\n');}
function file(name,text,type){const url=URL.createObjectURL(new Blob([text],{type}));const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function download(name,h,d){file(term+'_'+name+'.csv',csv(h,d),'text/csv;charset=utf-8');}
function renderSettings(){let edit=structuredClone(config);$('content').innerHTML=`<section class="panel"><div class="toolbar"><h2>학기 설정 · ${esc(term)}</h2><button id="newTerm">새 학기 만들기</button></div><label>과목명<input id="courseTitle" value="${esc(edit.title)}" maxlength="100"></label><p class="muted">학생 명단에는 학번, 조 ID와 이름을 등록하세요. 이름은 상호평가를 사용하는 경우 필수입니다. 표 내용을 Excel에서 복사해 붙여넣을 수 있습니다.</p><div class="formgrid"><label>조 편성 · 한 줄에 조 ID, 조 이름<textarea id="groupsInput" rows="8" placeholder="g1,1조">${esc(edit.groups.map(g=>g.id+'\t'+g.name).join('\n'))}</textarea></label><label>학생 명단 · 한 줄에 학번, 조 ID, 이름(상호평가 시 필수)<textarea id="rosterInput" rows="8" placeholder="20260001,g1,홍길동">${esc(edit.roster.map(r=>[r.id,r.group,...(r.name?[r.name]:[])].join('\t')).join('\n'))}</textarea></label></div>
 <details class="panel" style="margin-top:18px;border-style:dashed">
 <summary><strong>Excel에서 학생 이름 일괄 등록</strong></summary>
 <p class="muted">수강생 명단에서 「아이디(학번)」와 「이름」 2개 열만 복사해 붙여넣으세요. 기존 학생의 조 편성은 변경되지 않습니다. 이메일, 전화번호는 포함하지 마세요.</p>
 <label>학번 + 이름 (탭 또는 쉼표로 구분)<textarea id="namesInput" rows="6" placeholder="20260001,홍길동"></textarea></label>
 <button type="button" id="applyNames">현재 명단에 이름 적용</button>
 <p class="muted">적용 후 하단의 「설정 저장」을 눌러야 실제 반영됩니다.</p>
 </details>
 <div class="panel" style="margin:18px 0;border-style:dashed">
 <h3>실제 상호평가 활성화 · 최종 조 편성 불러오기</h3>
 <p class="muted">교수자 전용 JSON 파일을 선택하면 조 이름과 학생 20명의 학번·소속 조·이름을 일괄 입력하고, 마지막 주 수업의 조원 상호평가를 제출 가능 상태로 설정합니다. 기존 수업 기록은 유지하며, 실제 적용은 맨 아래 「설정 저장」을 눌러야 합니다. 파일은 브라우저에서만 읽고 공개 GitHub에 올리지 않습니다.</p>
 <label>교수자 전용 조 편성 파일 (.json)<input id="classRosterFile" type="file" accept=".json,application/json"></label>
 <p class="muted" id="rosterImportStatus"></p>
 </div>
 <p class="muted">조 ID 예: g1, g2. 명단에는 학번·조·이름만 저장하세요. 조원 상호평가 화면에는 학번 없이 이름만 표시합니다. 제출 기록이 있는 학생의 소속과 수업 평가 대상 변경은 차단됩니다.</p></section><section class="panel"><div class="toolbar"><h2>수업 일정·발표 조</h2><button id="addSession">수업 추가</button></div><div id="sessionEditors"></div><p class="muted">마감 시간은 한국 시간입니다. 발표 조를 선택하지 않으면 질문 수만 받습니다. 제출 가능 체크를 해제하면 즉시 마감됩니다. 조원 상호평가는 마지막 주에 한 번만 사용할 수 있습니다. 학번만 입력하는 기존 방식으로 조원 상호평가를 제출할 수 있습니다.</p></section><button class="primary" id="saveSettings">설정 저장</button>`;
 function groupInput(){return parseLines($('groupsInput').value,2).map(([id,name])=>({id,name}));}
 function dates(){let groups;try{groups=groupInput();}catch{groups=edit.groups;}$('sessionEditors').innerHTML=edit.sessions.map((s,i)=>`<div class="sessionedit" data-i="${i}"><label>수업일<input type="date" data-f="date" value="${s.date}"></label><label>수업 이름<input data-f="label" value="${esc(s.label)}" maxlength="100"></label><label>마감 (선택)<input type="datetime-local" data-f="deadline" value="${s.deadline?new Date(Date.parse(s.deadline)+9*3600000).toISOString().slice(0,16):''}"></label><button data-remove="${i}" class="danger">제거</button><div class="targets"><label><input type="checkbox" data-f="open" ${s.open?'checked':''}> 제출 가능</label><label><input type="checkbox" data-f="peerEvaluation" ${s.peerEvaluation?'checked':''}> 마지막 주 조원 상호평가</label>${groups.map(g=>`<label><input type="checkbox" data-target="${esc(g.id)}" ${s.targets.includes(g.id)?'checked':''}> ${esc(g.name)}</label>`).join('')}</div></div>`).join('')||'<p class="empty">수업 날짜를 추가해 주세요.</p>';
 $('sessionEditors').querySelectorAll('input').forEach(el=>el.onchange=()=>{const s=edit.sessions[Number(el.closest('[data-i]').dataset.i)];if(el.dataset.target){s.targets=Array.from(el.closest('[data-i]').querySelectorAll('[data-target]:checked')).map(x=>x.dataset.target);}else if(el.dataset.f==='deadline')s.deadline=el.value?new Date(el.value+':00+09:00').toISOString():null;else s[el.dataset.f]=el.type==='checkbox'?el.checked:el.value;dirty=true;});
 $('sessionEditors').querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{if(!confirm('이 수업을 설정에서 제거할까요? 제출 기록이 있으면 저장 시 거부됩니다.'))return;edit.sessions.splice(Number(b.dataset.remove),1);dirty=true;dates();});}
 dates();
 $('classRosterFile').onchange=async e=>{
  const selected=e.target.files?.[0];if(!selected)return;
  try{
   if(selected.size>200000)throw Error('조 편성 파일 크기는 200KB 이하여야 합니다.');
   const doc=JSON.parse((await selected.text()).replace(/^\uFEFF/,''));
   if(!doc||!Array.isArray(doc.groups)||!Array.isArray(doc.roster))throw Error('조 편성 파일에 groups와 roster 항목이 필요합니다.');
   const groupRows=doc.groups.map(g=>[String(g.id||'').trim(),String(g.name||'').trim()]);
   const rosterRows=doc.roster.map(r=>[String(r.id||'').trim(),String(r.group||'').trim(),String(r.name||'').trim()]);
   if(!groupRows.length||!rosterRows.length||rosterRows.some(row=>row.some(v=>!v)))throw Error('조 이름과 모든 학생의 학번·조·이름이 필요합니다.');
   const existing=new Map(config.roster.map(st=>[st.id,st]));
   const configuredSessions=edit.sessions.map(x=>({...x,peerEvaluation:false}));
   if(!configuredSessions.length)configuredSessions.push({date:'2026-12-17',label:'마지막 주 · 조원 상호평가',open:true,deadline:null,targets:[],peerEvaluation:true});
   else{
    const latest=[...configuredSessions].sort((a,b)=>a.date.localeCompare(b.date)).at(-1);
    const finalSession=configuredSessions.find(x=>x.date===latest.date);
    finalSession.peerEvaluation=true;
    finalSession.open=true;
    finalSession.deadline=null;
   }
   const candidate={...edit,sessions:configuredSessions,groups:groupRows.map(([id,name])=>({id,name})),roster:rosterRows.map(([id,group,name])=>({id,group,name,email:existing.get(id)?.email||id+'@class.local'}))};
   ClassroomDomain.validateConfig(candidate);
   ClassroomDomain.protectHistory(config,candidate,rows);
   $('groupsInput').value=groupRows.map(r=>r.join('\t')).join('\n');
   $('rosterInput').value=rosterRows.map(r=>r.join('\t')).join('\n');
   edit.groups=candidate.groups;
   edit.sessions=candidate.sessions;
   dirty=true;dates();
   $('rosterImportStatus').textContent=`불러오기 완료: ${groupRows.length}개 조, ${rosterRows.length}명. 마지막 수업에 상호평가를 활성화했습니다. 아래 「설정 저장」을 누르면 실제 반영됩니다.`;
   notice('조 편성과 마지막 주 상호평가 설정을 준비했습니다. 맨 아래 「설정 저장」을 눌러 학생 제출을 활성화하세요.');
  }catch(err){$('rosterImportStatus').textContent='불러오기 실패';error(err);}
  finally{e.target.value='';}
 };
 $('applyNames').onclick=()=>{
  try{
   const additions=new Map();
   parseLines($('namesInput').value,2).forEach(([id,name])=>{if(!/^\d{6,12}$/.test(id))throw Error('아이디(학번)는 6~12자리 숫자여야 합니다.');if(additions.has(id))throw Error('이름 목록에 학번이 중복되었습니다: '+id);additions.set(id,name);});
   if(!additions.size)throw Error('학번과 이름 목록을 입력해 주세요.');
   const rosterLines=parseLines($('rosterInput').value,[2,3]);
   let updated=0;
   const merged=rosterLines.map(([id,group,name])=>{
    const replacement=additions.get(id);
    if(replacement){updated++;return [id,group,replacement].join('\t');}
    return [id,group,...(name?[name]:[])].join('\t');
   });
   $('rosterInput').value=merged.join('\n');
   dirty=true;
   const misses=[...additions.keys()].filter(id=>!rosterLines.some(r=>r[0]===id));
   notice(`${updated}명의 이름을 명단에 반영했습니다. ${misses.length?'기존 조 편성에 없는 학번 '+misses.length+'명은 제외했습니다. ':''}「설정 저장」을 눌러 반영하세요.`);
  }catch(e){error(e);}
 };
 $('groupsInput').oninput=()=>dirty=true;$('groupsInput').onchange=()=>{dirty=true;dates();};$('rosterInput').oninput=$('courseTitle').oninput=()=>dirty=true;
 $('addSession').onclick=()=>{edit.sessions.push({date:'',label:'',open:false,deadline:null,targets:[]});dirty=true;dates();};
 $('newTerm').onclick=()=>{if(!discard())return;const t=prompt('새 학기 ID를 입력하세요. 예: 2027-1');if(!t)return;if(!/^\d{4}-[12]$/.test(t)){notice('예시처럼 입력하세요: 2027-1',true);return;}term=t;dirty=false;load();};
 $('saveSettings').onclick=async()=>{if(busy)return;try{edit.title=$('courseTitle').value.trim();edit.groups=groupInput();edit.roster=parseLines($('rosterInput').value,[2,3]).map(([id,group,name])=>({id,email:config.roster.find(r=>r.id===id)?.email||id+'@class.local',group,...(name?{name}:{})}));if(!edit.title)throw Error('과목명을 입력하세요.');if(edit.sessions.some(s=>!s.date))throw Error('모든 수업 날짜를 입력하세요.');if(!confirm(`${term} 설정을 저장할까요? 제출 가능 상태와 마감 시간이 즉시 적용됩니다.`))return;busy=true;$('saveSettings').disabled=true;await api('saveConfig',{config:edit,revision:config.revision||0});dirty=false;await load();notice('수업 설정을 저장했습니다.');}catch(e){error(e);}finally{busy=false;if($('saveSettings'))$('saveSettings').disabled=false;}};
}
function parseLines(text,n){return text.split(/\r?\n/).map(l=>l.trim()).filter(Boolean).map((l,i)=>{const fields=l.split(l.includes('\t')?'\t':',').map(s=>s.trim());const allowed=Array.isArray(n)?n:[n];if(!allowed.includes(fields.length)||fields.some(v=>!v))throw Error(`${i+1}번째 줄: ${allowed.join(' 또는 ')}개 항목을 탭 또는 쉼표로 구분하세요. 제목 행은 넣지 마세요.`);return fields;});}
$('sessionSelect').onchange=()=>{if(!discard()){$('sessionSelect').value=lastSession;return;}dirty=false;lastSession=$('sessionSelect').value;render();};let lastSession='';$('sessionSelect').onfocus=()=>lastSession=$('sessionSelect').value;
$('termSelect').onchange=()=>{if(!discard()){$('termSelect').value=term;return;}term=$('termSelect').value;load();};
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{if(!discard())return;dirty=false;tab=b.dataset.tab;render();});
$('refresh').onclick=$('retry').onclick=()=>{if(discard())load();};
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
let db=null,studentId='';
async function liveApi(action,input={}){
 const root=db.collection('classroom_free').doc(term), rec=root.collection('records');
 const normalize=d=>({...d.data(),id:d.id,updatedAt:d.data().updatedAt?.toDate?.().toISOString()||null});
 if(action==='terms')return {terms:(await db.collection('classroom_free').get()).docs.map(d=>d.id)};
 if(action==='load'){
  const snap=await root.get(), c=snap.exists?snap.data().config:null;
  const st=c?.roster.find(r=>r.id===studentId)||null;
  if(!admin&&c&&!st)throw Error('등록된 학번이 아닙니다. 학번을 확인하세요.');
  let rs=[];
  if(admin)rs=(await rec.get()).docs.map(normalize);
  else if(st)rs=(await Promise.all(c.sessions.map(s=>rec.doc(s.date+'_'+st.id).get()))).filter(d=>d.exists).map(normalize);
  return {admin,config:c,student:st,rows:rs};
 }
 if(action==='saveConfig'){
  ClassroomDomain.validateConfig(input.config);
  await db.runTransaction(async tx=>{const old=await tx.get(root);if((old.data()?.config.revision||0)!==input.revision)throw Error('설정이 업데이트되었습니다. 새로고침하세요.');ClassroomDomain.protectHistory(old.data()?.config||defaults(),input.config,rows);tx.set(root,{config:{...input.config,revision:input.revision+1}});});return {ok:true};
 }
 if(action==='submit'){
  const ref=rec.doc(input.session+'_'+studentId);
  await db.runTransaction(async tx=>{
   const cs=await tx.get(root),prev=await tx.get(ref),c=cs.data().config;
   const st=c.roster.find(r=>r.id===studentId);
   const clean=ClassroomDomain.validateSubmission(c,st,input);
   if((prev.data()?.version||0)!==input.version)throw Error('다른 창에서 수정되었습니다. 새로고침하세요.');
   tx.set(ref,{...clean,version:input.version+1,updatedAt:firebase.firestore.FieldValue.serverTimestamp()});
  });return {ok:true};
 }
 if(action==='delete'){await rec.doc(input.id).delete();return {ok:true};}
 if(action==='legacy')throw Error('기존 자료는 이전 사이트 또는 Firebase 콘솔에서 확인하세요. 올해 자료와 분리되어 있습니다.');
}
async function sdk(){for(const name of ['app','auth','firestore']){await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=`https://www.gstatic.com/firebasejs/10.14.1/firebase-${name}-compat.js`;script.onload=resolve;script.onerror=()=>reject(Error('연결 모듈을 불러오지 못했습니다. 인터넷 연결을 확인하세요.'));document.head.append(script);});}firebase.initializeApp(window.CLASSROOM_CONFIG.firebase);db=firebase.firestore();}
if(DEMO){$('demoBanner').hidden=false;$('login').hidden=true;admin=false;$('demoStudent').onclick=()=>{if(discard()){admin=false;load();}};$('demoAdmin').onclick=()=>{if(discard()){admin=true;load();}};$('demoReset').onclick=()=>{if(confirm('데모 입력을 초기화할까요?')){saveDemo(demoSeed());load();}};load();}
else{
 $('studentLogin').disabled=$('adminLogin').disabled=true;
 $('studentLogin').onclick=()=>{studentId=$('studentNumber').value.trim();if(!/^\d{6,12}$/.test(studentId)){notice('학번을 정확히 입력하세요.',true);return;}admin=false;load();};
 $('adminLogin').onclick=async()=>{try{await firebase.auth().signInWithEmailAndPassword($('adminEmail').value.trim(),$('adminPassword').value);$('adminPassword').value='';}catch(e){error(e);}};
 $('logout').onclick=async()=>{if(!discard())return;await firebase.auth().signOut();studentId='';user=null;admin=false;requestSeq++;rows=[];student=null;dirty=false;$('workspace').hidden=true;$('login').hidden=false;$('logout').hidden=true;$('identity').textContent='';notice('');};
 sdk().then(()=>{$('studentLogin').disabled=$('adminLogin').disabled=false;firebase.auth().onAuthStateChanged(async u=>{user=u;if(u){admin=true;await load();}});}).catch(error);
}
