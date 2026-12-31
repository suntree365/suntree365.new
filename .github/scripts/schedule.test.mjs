// Run with node --test .github/scripts/schedule.test.mjs
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
const source=readFileSync(new URL('../../site.js',import.meta.url),'utf8');
const sample={
  confirmed:true,month:'2026-12',
  weekly:{0:['최영재'],1:['김성수'],2:['박세운'],3:['김성수','최영재'],4:['최영재'],5:['김성수'],6:['김성수']},
  overrides:{
    '2026-12-25':{doctors:[],note:'한의원 전체 휴진'},
    '2027-01-20':{doctors:['김성수'],note:'최영재 원장 휴진'},
    '2027-02-03':{doctors:['박세운'],note:'박세운 원장 진료'}
  }
};

function page(iso,data=sample){
  const events={},nodes={};
  let now=Date.parse(iso),timer,delay,calls=0;
  class Clock extends Date {static now(){return now}}
  const doc={
    querySelector(){return null},querySelectorAll(){return []},
    getElementById(id){
      return nodes[id]??={dataset:{},querySelectorAll(){return []},setAttribute(k,v){this[k]=v}};
    },
    addEventListener(k,fn){events[k]=fn}
  };
  const fetch=async()=>{calls++;return {ok:true,json:()=>data}};
  const run=new Function('document','window','navigator','fetch','Date','setTimeout','clearTimeout',source);
  run(doc,doc,{},fetch,Clock,(fn,ms)=>{timer=fn;delay=ms},()=>{});
  return {
    nodes,step(iso,event){now=Date.parse(iso);(event?events[event]:timer)()},
    get delay(){return delay},get calls(){return calls},
    get status(){return nodes['schedule-status'].innerHTML},
    get changes(){return nodes['schedule-calendar'].innerHTML},
    get doctors(){return nodes['today-doctors'].textContent}
  };
}
const settled=()=>new Promise(resolve=>setTimeout(resolve,0));

test('Korean midnight refreshes a page left open in December',async()=>{
  const p=page('2026-12-31T14:59:59Z');
  await settled();
  assert.equal(p.delay,1000);
  assert.match(p.status,/12월/);
  assert.doesNotMatch(p.changes,/1월 20일/);
  p.step('2026-12-31T15:00:00Z');
  await settled();
  assert.match(p.status,/1월 확인된 진료 일정/);
  assert.match(p.changes,/1월 20일/);
  assert.doesNotMatch(p.changes,/12월 25일|2월 3일/);
  assert.match(p.nodes['today-description'].textContent,/신정.*09:30–15:00/);
  assert.match(p.doctors,/김성수/);
  p.step('2026-12-31T15:00:01Z','pageshow');
  assert.equal(p.calls,2);
});

test('restored tabs apply only the matching date and revert to weekly doctors',async()=>{
  const p=page('2027-01-20T00:00:00Z');
  await settled();
  assert.equal(p.doctors,'오늘 진료 의료진: 김성수');
  assert.match(p.nodes['today-description'].textContent,/최영재 원장 휴진/);
  p.step('2027-01-27T00:00:00Z','visibilitychange');
  await settled();
  assert.equal(p.doctors,'오늘 진료 의료진: 김성수 · 최영재');
  p.step('2027-02-03T00:00:00Z','pageshow');
  await settled();
  assert.match(p.status,/2월 확인된 진료 일정/);
  assert.equal(p.doctors,'오늘 진료 의료진: 박세운');
  p.step('2027-02-07T00:00:00Z');
  await settled();
  assert.equal(p.nodes['today-status'].textContent,'정기 휴진');
  assert.equal(p.doctors,'');
});

test('recurring schedule works without edits and invalid data stays unconfirmed',async()=>{
  const p=page('2027-03-03T00:00:00Z',{...sample,overrides:{}});
  await settled();
  assert.match(p.status,/3월 확인된 진료 일정/);
  assert.match(p.doctors,/김성수 · 최영재/);
  for(const bad of [{confirmed:false},{weekly:{}},{overrides:null},{overrides:{'2027-02-30':{doctors:[]}}}]){
    const q=page('2027-01-04T00:00:00Z',{...sample,...bad});
    await settled();
    assert.match(q.status,/최신 진료 일정 확인이 필요합니다/);
    assert.equal(q.doctors,'');
  }
});

test('an explicit clinic closure hides regular doctors',async()=>{
  const p=page('2027-01-04T00:00:00Z',{...sample,overrides:{'2027-01-04':{doctors:[],note:'한의원 전체 휴진'}}});
  await settled();
  assert.equal(p.nodes['today-status'].textContent,'휴진 안내');
  assert.equal(p.doctors,'');
});
