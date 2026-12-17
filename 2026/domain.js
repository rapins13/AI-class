'use strict';
const keys=['content','clarity','engagement'];
const peerKeys=['participation','contribution','responsibility','collaboration','creativity'];
function check(ok,msg){if(!ok)throw new Error(msg);}
function token(v){return typeof v==='string'&&/^[a-zA-Z0-9_-]{1,50}$/.test(v);}
function validateConfig(c){
 check(c&&typeof c.title==='string'&&c.title.trim().length>0&&c.title.length<=100,'과목명을 입력하세요.');
 check(Array.isArray(c.groups)&&c.groups.length<=30,'조는 최대 30개입니다.');
 const gs=new Set();c.groups.forEach(g=>{check(token(g.id)&&!gs.has(g.id)&&typeof g.name==='string'&&g.name.trim()&&g.name.length<=80,'조 ID 또는 이름을 확인하세요.');gs.add(g.id);});
 check(Array.isArray(c.roster)&&c.roster.length<=500,'명단은 최대 500명입니다.');
 const ids=new Set(),emails=new Set();c.roster.forEach(r=>{check(/^\d{6,12}$/.test(r.id)&&!ids.has(r.id),'학번 중복 또는 형식을 확인하세요.');check(typeof r.email==='string'&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email)&&r.email===r.email.toLowerCase()&&!emails.has(r.email),'이메일 형식 또는 중복을 확인하세요.');check(gs.has(r.group),'학생 소속 조를 확인하세요.');check(r.name===undefined||(typeof r.name==='string'&&r.name.trim().length>0&&r.name.length<=40),'학생 이름은 최대 40자입니다.');ids.add(r.id);emails.add(r.email);});
 check(Array.isArray(c.sessions)&&c.sessions.length<=60,'수업은 최대 60개입니다.');
 const dates=new Set();c.sessions.forEach(s=>{check(/^\d{4}-\d{2}-\d{2}$/.test(s.date)&&!dates.has(s.date)&&new Date(s.date).toISOString().slice(0,10)===s.date,'수업 날짜 중복 또는 형식을 확인하세요.');check(typeof s.label==='string'&&s.label.length<=100&&typeof s.open==='boolean','수업 이름과 상태를 확인하세요.');check(s.peerEvaluation===undefined||typeof s.peerEvaluation==='boolean','상호평가 설정을 확인하세요.');check(Array.isArray(s.targets)&&new Set(s.targets).size===s.targets.length&&s.targets.every(g=>gs.has(g)),'발표 조를 확인하세요.');check(s.deadline===null||(typeof s.deadline==='string'&&Number.isFinite(Date.parse(s.deadline))),'마감 시간을 확인하세요.');dates.add(s.date);});
 const peerSessions=c.sessions.filter(s=>s.peerEvaluation);
 check(peerSessions.length<=1&&(!peerSessions.length||peerSessions[0].date===c.sessions.map(s=>s.date).sort().at(-1)),'조원 상호평가는 마지막 수업에만 설정할 수 있습니다.');
 if(peerSessions.length){
  check(c.roster.every(r=>typeof r.name==='string'&&r.name.trim().length>0),'조원 상호평가를 사용하려면 학생 명단의 이름을 모두 등록하세요.');
  const labels=new Set();
  c.roster.forEach(r=>{const name=r.name.trim();const key=r.group+'\u0000'+name;check(!labels.has(key),'같은 조에 동명이인이 있습니다. 학생을 구분할 수 있도록 이름 표시를 달리 등록하세요.');labels.add(key);});
 }
 return c;
}
function expectedTargets(c,s,r){return s.targets.filter(g=>g!==r.group);}
function expectedPeers(c,r){return c.roster.filter(st=>st.group===r.group&&st.id!==r.id).map(st=>st.id);}
function validateSubmission(c,r,input,now=Date.now()){
 check(r,'등록된 수강생이 아닙니다.');const s=c.sessions.find(s=>s.date===input.session);check(s,'수업을 찾을 수 없습니다.');check(s.open&&(!s.deadline||Date.parse(s.deadline)>now),'제출이 마감되었습니다.');
 check(Number.isSafeInteger(input.questions)&&input.questions>=0&&input.questions<=999,'질문 수는 0~999 사이 정수입니다.');
 const targets=expectedTargets(c,s,r);check(input.ratings&&typeof input.ratings==='object'&&!Array.isArray(input.ratings),'평가를 확인하세요.');check(Object.keys(input.ratings).length===targets.length&&Object.keys(input.ratings).every(g=>targets.includes(g)),'발표 조 설정이 변경되었습니다. 새로고침 후 확인하세요.');
 const ratings={};targets.forEach(g=>{const v=input.ratings[g];check(v&&keys.every(k=>Number.isInteger(v[k])&&v[k]>=1&&v[k]<=5),'모든 항목을 1~5점으로 평가하세요.');check(typeof v.comment==='string'&&v.comment.length<=1000,'코멘트는 1,000자 이하입니다.');ratings[g]=Object.fromEntries([...keys.map(k=>[k,v[k]]),['comment',v.comment.trim()]]);});
 const peers=s.peerEvaluation?expectedPeers(c,r):[];
 const provided=input.peerRatings??{};
 check(provided&&typeof provided==='object'&&!Array.isArray(provided),'조원 상호평가를 확인하세요.');
 check(Object.keys(provided).length===peers.length&&Object.keys(provided).every(id=>peers.includes(id)),'조원 명단이 변경되었습니다. 새로고침 후 확인하세요.');
 const peerRatings={};
 peers.forEach(id=>{
  const v=provided[id];
  check(v&&peerKeys.every(k=>Number.isInteger(v[k])&&v[k]>=1&&v[k]<=5),'조원별 모든 항목을 1~5점으로 평가하세요.');
  check(typeof v.comment==='string'&&v.comment.length<=1000,'조원별 의견은 1,000자 이하입니다.');
  peerRatings[id]=Object.fromEntries([...peerKeys.map(k=>[k,v[k]]),['comment',v.comment.trim()]]);
 });
 return {session:s.date,studentId:r.id,group:r.group,questions:input.questions,ratings,peerRatings};
}
function protectHistory(old,next,rows){
 for(const r of rows){const a=old.roster.find(x=>x.id===r.studentId),b=next.roster.find(x=>x.id===r.studentId);check(a&&b&&a.email===b.email&&a.group===b.group,'제출 기록이 있는 학생의 학번·이메일·조는 변경할 수 없습니다. 기록을 먼저 백업·삭제하세요.');const s=next.sessions.find(x=>x.date===r.session);check(s,'제출된 수업은 삭제할 수 없습니다.');check(JSON.stringify([...expectedTargets(next,s,b)].sort())===JSON.stringify(Object.keys(r.ratings).sort()),'제출 기록이 있는 수업의 평가 대상 조는 변경할 수 없습니다.');
  const ratedPeers=Object.keys(r.peerRatings||{});
  if(ratedPeers.length)check(s.peerEvaluation&&JSON.stringify(expectedPeers(next,b).sort())===JSON.stringify(ratedPeers.sort()),'조원 상호평가 기록이 있는 수업의 조 편성·평가 설정은 변경할 수 없습니다.');
 }
}
const ClassroomDomain={keys,peerKeys,token,validateConfig,validateSubmission,protectHistory,expectedPeers};
if(typeof module!=='undefined')module.exports=ClassroomDomain;
else window.ClassroomDomain=ClassroomDomain;
