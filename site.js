/* Identify KakaoTalk webview without changing browser zoom. */
if (/KAKAOTALK/i.test(navigator.userAgent || '')) document.documentElement.classList.add('kakao-inapp');
(()=>{
  'use strict';
  const toggle=document.querySelector('.menu-button');
  const nav=document.getElementById('primary-nav');
  if(toggle&&nav){
    const close=()=>{
      toggle.setAttribute('aria-expanded','false');
      toggle.setAttribute('aria-label','메뉴 열기');
      const symbol=toggle.querySelector('span');
      if(symbol)symbol.textContent='☰';
      nav.classList.remove('open');
    };
    toggle.addEventListener('click',()=>{
      const open=toggle.getAttribute('aria-expanded')!=='true';
      toggle.setAttribute('aria-expanded',String(open));
      toggle.setAttribute('aria-label',open?'메뉴 닫기':'메뉴 열기');
      const symbol=toggle.querySelector('span');
      if(symbol)symbol.textContent=open?'✕':'☰';
      nav.classList.toggle('open',open);
    });
    nav.querySelectorAll('a').forEach(a=>a.addEventListener('click',close));
    document.addEventListener('keydown',e=>{if(e.key==='Escape')close()});
    document.addEventListener('click',e=>{if(!nav.contains(e.target)&&!toggle.contains(e.target))close()});
  }

})();

(function watchClinicDate(loadSchedule){
  'use strict';
  if(!document.getElementById('schedule-calendar'))return;
  // One request per Korean calendar day, including suspended and restored tabs.
  let activeDay, midnight;
  function refresh(){
    const nowKST=new Date(Date.now()+9*60*60*1000);
    const day=nowKST.toISOString().slice(0,10);
    clearTimeout(midnight);
    midnight=setTimeout(refresh,86400000-nowKST.getTime()%86400000);
    if(day===activeDay)return;
    activeDay=day;
    loadSchedule(nowKST,()=>activeDay===day);
  }
  window.addEventListener('pageshow',refresh);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
  refresh();
})(function loadSchedule(nowKST,isCurrent){
  'use strict';
  const host=document.getElementById('schedule-calendar');
  const status=document.getElementById('schedule-status');
  const section=document.getElementById('schedule');
  const todayPanel=document.getElementById('today-clinic');
  const todayStatus=document.getElementById('today-status');
  const todayTitle=document.getElementById('today-clinic-title');
  const todayDesc=document.getElementById('today-description');
  const todayDoctors=document.getElementById('today-doctors');
  const nextChange=document.getElementById('next-clinic-change');
  const setMode=mode=>section&&section.setAttribute('data-schedule-validation',mode);
  const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const colorNames=s=>escape(s).replace(/김성수|박세운|최영재/g,n=>'<span style="color:'+({'김성수':'#9D174D','박세운':'#3F6212','최영재':'#111111'}[n])+';font-weight:700">'+n+'</span>');
  const setToday=(mode,badge,title,message,doctors)=>{
    if(!todayPanel)return;
    todayPanel.dataset.state=mode;
    if(todayStatus)todayStatus.textContent=badge;
    if(todayTitle)todayTitle.textContent=title;
    if(todayDesc)todayDesc.textContent=message;
    if(todayDoctors){
      todayDoctors.hidden=!doctors;
      todayDoctors.textContent=doctors?'오늘 진료 의료진: '+doctors:'';
    }
  };
  const todayKST=nowKST.toISOString().slice(0,10);
  const thisMonth=todayKST.slice(0,7);
  const weekday=nowKST.getUTCDay();
  const monthLabel=Number(thisMonth.slice(5))+'월';
  const shortDate=Number(todayKST.slice(5,7))+'/'+Number(todayKST.slice(8))+'('+['일','월','화','수','목','금','토'][weekday]+')';
  // Confirmed South Korean holidays for 2026–2027 (KASA/KASI calendar).
  // Temporary public holidays intentionally follow the normal weekday schedule.
  // Review the calendar each year; do not infer future lunar/substitute holidays.
  const regularHolidays={
    "2026": {
      "01-01": "신정",
      "02-16": "설 연휴",
      "02-17": "설날",
      "02-18": "설 연휴",
      "03-01": "삼일절",
      "03-02": "삼일절 대체공휴일",
      "05-01": "노동절",
      "05-05": "어린이날",
      "05-24": "부처님오신날",
      "05-25": "부처님오신날 대체공휴일",
      "06-03": "전국동시지방선거일",
      "06-06": "현충일",
      "07-17": "제헌절",
      "08-15": "광복절",
      "08-17": "광복절 대체공휴일",
      "09-24": "추석 연휴",
      "09-25": "추석",
      "09-26": "추석 연휴",
      "10-03": "개천절",
      "10-05": "개천절 대체공휴일",
      "10-09": "한글날",
      "12-25": "성탄절"
    },
    "2027": {
      "01-01": "신정",
      "02-06": "설 연휴",
      "02-07": "설날",
      "02-08": "설 연휴",
      "02-09": "설날 대체공휴일",
      "03-01": "삼일절",
      "05-01": "노동절",
      "05-03": "노동절 대체공휴일",
      "05-05": "어린이날",
      "05-13": "부처님오신날",
      "06-06": "현충일",
      "07-17": "제헌절",
      "07-19": "제헌절 대체공휴일",
      "08-15": "광복절",
      "08-16": "광복절 대체공휴일",
      "09-14": "추석 연휴",
      "09-15": "추석",
      "09-16": "추석 연휴",
      "10-03": "개천절",
      "10-04": "개천절 대체공휴일",
      "10-09": "한글날",
      "10-11": "한글날 대체공휴일",
      "12-25": "성탄절",
      "12-27": "성탄절 대체공휴일"
    }
  };
  const annualClosures={'05-05':'어린이날','12-25':'성탄절'};
  const closedNames=new Set(['설날','추석','어린이날','성탄절']);
  const holidayHours='09:30–15:00 · 접수 14:30까지 · 점심시간 없음';
  const datePolicy=date=>{
    const year=date.slice(0,4),md=date.slice(5);
    const calendar=regularHolidays[year];
    const name=calendar?.[md]||annualClosures[md]||null;
    const day=new Date(date+'T00:00:00Z').getUTCDay();
    const closed=closedNames.has(name);
    const substitute=!!name&&name.includes('대체공휴일')&&day!==0&&day!==6;
    const hours=substitute?'09:30–20:00 · 접수 19:30까지 · 점심 13–14시':day===0||name?holidayHours:day===6?'09:30–16:00 · 접수 15:30까지 · 점심 13–14시':'09:30–20:00 · 접수 19:30까지 · 점심 13–14시';
    return {name,closed,hours,verified:!!calendar||!!annualClosures[md]};
  };
  const todayPolicy=datePolicy(todayKST);
  const showRegularClosure=()=>setToday('confirmed','정기 휴진',shortDate+' 휴진',todayPolicy.name+' 당일은 정기 휴진일입니다.');
  const formatHours=policy=>!policy.verified?'기본 요일별 진료시간 '+policy.hours+'. 공휴일 여부 및 변경 시간은 전화로 확인해 주세요.':(policy.name?policy.name+' 진료시간 ':'진료시간 ')+policy.hours;
  // Near the end of a month, also announce next month's holidays up to 7 days ahead (e.g. 1/1).
  const weekAheadKST=new Date(nowKST.getTime()+7*24*60*60*1000).toISOString().slice(0,10);
  const isUpcoming=day=>day>=todayKST&&(day.startsWith(thisMonth+'-')||day<=weekAheadKST);
  const renderChanges=entries=>{
    const map=new Map(entries.filter(([day])=>day>=todayKST&&day.startsWith(thisMonth+'-')));
    for(const year of new Set([thisMonth.slice(0,4),weekAheadKST.slice(0,4)])){
      for(const md of Object.keys(regularHolidays[year]||annualClosures)){
        const day=year+'-'+md;
        if(isUpcoming(day)&&!map.has(day))map.set(day,null);
      }
    }
    if(nextChange){
      const next=[...map].filter(([day])=>day>todayKST).sort(([a],[b])=>a.localeCompare(b))[0];
      nextChange.hidden=!next;
      if(next){const [day,entry]=next;const policy=datePolicy(day);const note=policy.closed?policy.name+' 정기 휴진':entry?.note||(entry?.doctors?.length===0?'휴진':entry?.doctors?.join(' · ')||policy.name||'진료시간 변경')+(policy.name&&!policy.closed&&entry?.doctors?.length!==0?' '+(entry?.hours||policy.hours.split(' · ')[0])+' 진료':'');nextChange.textContent='다음 변경 일정: '+Number(day.slice(5,7))+'/'+Number(day.slice(8))+' · '+note;}
    }
    const rows=[...map].sort(([a],[b])=>a.localeCompare(b)).map(([day,entry])=>{
      const policy=datePolicy(day);
      const note=policy.closed?policy.name+' 정기 휴진':entry?.doctors?.length===0?(entry.note||'휴진'):entry?.note||(entry?.doctors?entry.doctors.join(', '):policy.name||'일정 변경');
      const hours=policy.closed||entry?.doctors?.length===0?'':entry?.hours|| (policy.name?policy.hours:'');
      const label=day.slice(0,4)+'년 '+Number(day.slice(5,7))+'월 '+Number(day.slice(8,10))+'일';
      return '<p><b>'+escape(label)+'</b> · '+colorNames(note)+(hours?' · '+escape(hours):'')+'</p>';
    });
    host.hidden=!rows.length;
    host.innerHTML=rows.length?'<div class="calendar-changes"><strong>예정된 휴진·공휴일·변경 일정</strong>'+rows.join('')+'</div>':'';
    return rows.length;
  };
  const validDoctors=(doctors,names)=>Array.isArray(doctors)&&doctors.every(n=>names.includes(n))&&new Set(doctors).size===doctors.length;
  const validDate=date=>/^\d{4}-\d{2}-\d{2}$/.test(date)&&!Number.isNaN(Date.parse(date+'T00:00:00Z'))&&new Date(date+'T00:00:00Z').toISOString().slice(0,10)===date;
  const stale=message=>{
    setMode('stale');
    if(status)status.innerHTML='<strong>최신 진료 일정 확인이 필요합니다</strong><p>'+escape(message)+' 원장별 진료 요일은 전화로 확인해 주세요. <a href="tel:03180033653">전화 031-8003-3653</a></p>';
    const changeCount=renderChanges([]);
    if(!changeCount){
      host.hidden=false;
      host.innerHTML='<p class="calendar-empty">원장별 진료 일정은 방문 전 전화로 확인해 주세요.</p>';
    }
    if(todayPolicy.closed){showRegularClosure();return;}
    setToday('stale','원장 일정 확인 필요',shortDate+' 진료 안내',formatHours(todayPolicy)+' · 오늘 진료 의료진은 전화로 확인해 주세요.');
  };
  // Do not leave yesterday's doctors visible during the midnight request.
  setMode('pending');
  if(status)status.textContent=monthLabel+' 진료 일정을 확인하고 있습니다.';
  host.hidden=true;
  if(nextChange)nextChange.hidden=true;
  setToday('pending','일정 확인 중',shortDate+' 진료 안내','진료 일정을 확인하고 있습니다.');
  fetch('schedule.json',{cache:'no-cache'})
    .then(response=>{if(!response.ok)throw Error('fetch failed');return response.json()})
    .then(d=>{
      if(!isCurrent())return;
      const names=['김성수','박세운','최영재'];
      if(!d||!d.weekly||![0,1,2,3,4,5,6].every(i=>validDoctors(d.weekly[i],names)))throw Error('invalid weekly schedule');
      // month records the last publication. Weekly hours recur until edited.
      if(d.confirmed!==true){
        stale('진료 일정이 아직 확정되지 않았습니다.');
        return;
      }
      if(!d.overrides||typeof d.overrides!=='object'||Array.isArray(d.overrides))throw Error('invalid overrides');
      const entries=Object.entries(d.overrides);
      if(entries.some(([day,entry])=>!validDate(day)||!entry||typeof entry!=='object'||Array.isArray(entry)||
        (entry.doctors!==undefined&&!validDoctors(entry.doctors,names))||
        (entry.note!==undefined&&typeof entry.note!=='string')||
        (entry.hours!==undefined&&typeof entry.hours!=='string')||
        (entry.doctors===undefined&&entry.note===undefined&&entry.hours===undefined)))throw Error('invalid override');
      const days=[1,2,3,4,5,6,0];
      const cells=section.querySelectorAll('.weekly-table tbody td');
      const mobile=section.querySelectorAll('.weekly-mobile div span');
      days.forEach((day,i)=>{
        const doctors=d.weekly[day];
        if(cells[i])cells[i].innerHTML=doctors.length?doctors.map(colorNames).join('<br>'):'휴진';
        if(mobile[i])mobile[i].innerHTML=doctors.map(colorNames).join(' · ')||'휴진';
      });
      setMode('loaded');
      const changeCount=renderChanges(entries);
      if(status)status.innerHTML='<strong>'+escape(monthLabel)+' 확인된 진료 일정</strong><p>'+(changeCount?'예정된 휴진·공휴일·대진 등 변경 일정을 확인해 주세요.':'등록된 예정 변경 일정이 없습니다. 방문 전 전화로 확인하실 수 있습니다.')+'</p>';
      if(todayPolicy.closed){showRegularClosure();return;}
      const entry=d.overrides&&d.overrides[todayKST];
      // A note alone may describe an unstructured change, so don't infer today's doctor.
      const doctors=entry&&entry.doctors===undefined?null:(entry?entry.doctors:d.weekly[weekday]);
      if(doctors&&doctors.length===0){setToday('confirmed','휴진 안내',shortDate+' 휴진',entry&&entry.note?entry.note:'등록된 일정상 오늘은 휴진입니다.');return}
      const message=entry&&entry.hours?'등록 진료시간: '+entry.hours:formatHours(todayPolicy);
      setToday(doctors&&todayPolicy.verified?'confirmed':'stale',doctors&&todayPolicy.verified?'일정 확인됨':'변경 확인 필요',shortDate+' 진료 안내',message+(entry&&entry.note?' · '+entry.note:'')+(!doctors?' · 오늘 진료 의료진은 전화로 확인해 주세요.':''),doctors?doctors.join(' · '):null);
    })
    .catch(()=>{if(isCurrent())stale('진료 일정을 불러오지 못했거나 자료 확인이 필요합니다.');});
});

/* FAQ: keep every question in the HTML, reveal the first five initially. */
(()=>{
  const init=()=>{
    document.querySelectorAll('.detail-faq').forEach((faq,index)=>{
      if(faq.querySelector('.faq-more-toggle'))return;
      const questions=Array.from(faq.children).filter(el=>el.tagName==='DETAILS');
      const limit=5;
      if(questions.length<=limit)return;
      const remaining=questions.slice(limit);
      const group=document.createElement('div');
      let id='faq-extra-'+(index+1);
      while(document.getElementById(id))id+='-more';
      group.id=id;
      group.className='faq-extra';
      group.hidden=true;
      const button=document.createElement('button');
      button.type='button';
      button.className='faq-more-toggle';
      button.setAttribute('aria-controls',id);
      button.setAttribute('aria-expanded','false');
      const label=document.createElement('span');
      label.textContent='질문 더 보기 ('+remaining.length+'개)';
      const arrow=document.createElement('span');
      arrow.className='faq-more-arrow';
      arrow.setAttribute('aria-hidden','true');
      button.append(label,arrow);
      faq.append(button,group);
      remaining.forEach(question=>group.appendChild(question));
      button.addEventListener('click',()=>{
        const expand=group.hidden;
        group.hidden=!expand;
        button.setAttribute('aria-expanded',String(expand));
        label.textContent=expand?'질문 접기':'질문 더 보기 ('+remaining.length+'개)';
        if(!expand){
          const rect=button.getBoundingClientRect();
          if(rect.top<0||rect.bottom>window.innerHeight)button.scrollIntoView({block:'nearest'});
        }
      });
    });
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});
  else init();
})();


/* Booking routes: always use verified existing href as fallback. Optional distinct item URLs are configured only after confirmation. */
(()=>{
  const links=Array.from(document.querySelectorAll('a[data-booking-category]'));
  if(!links.length)return;
  const valid=url=>{
    try{const u=new URL(url);return u.protocol==='https:'&&u.hostname==='booking.naver.com'&&/^\/booking\/13\/bizes\/280075(?:\/items\/\d+)?\/?$/.test(u.pathname)&&!u.username&&!u.password&&!u.hash}
    catch(_){return false}
  };
  fetch('booking-routes.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null).then(config=>{
    if(!config||!config.routes)return;
    for(const a of links){
      const v=config.routes[a.dataset.bookingCategory];
      if(typeof v==='string'&&valid(v))a.href=v;
    }
  }).catch(()=>{});
})();

/* Aggregate click hooks; no analytics tag is installed, and no patient details / URL / query string are sent. */
(()=>{
  document.addEventListener('click',e=>{
    const a=e.target.closest&&e.target.closest('a[href]');
    if(!a)return;
    const href=a.getAttribute('href')||'';
    const action=/^tel:/.test(href)?'phone':/^https:\/\/booking\.naver\.com\//.test(href)?'reservation':null;
    if(!action)return;
    // Optional local-only event for a separately approved privacy-preserving analytics integration.
    document.dispatchEvent(new CustomEvent('haenamu:visit-click',{detail:{action}}));
  },{capture:true,passive:true});
})();
