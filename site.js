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

  const host=document.getElementById('schedule-calendar');
  const status=document.getElementById('schedule-status');
  if(!host)return;
  const section=document.getElementById('schedule');
  const todayPanel=document.getElementById('today-clinic');
  const todayStatus=document.getElementById('today-status');
  const todayTitle=document.getElementById('today-clinic-title');
  const todayDesc=document.getElementById('today-description');
  const todayDoctors=document.getElementById('today-doctors');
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
  // Independent of the visitor's device timezone.
  const nowKST=new Date(Date.now()+9*60*60*1000);
  const todayKST=nowKST.toISOString().slice(0,10);
  const thisMonth=todayKST.slice(0,7);
  const weekday=nowKST.getUTCDay();
  const monthLabel=Number(thisMonth.slice(5))+'월';
  const shortDate=Number(todayKST.slice(5,7))+'/'+Number(todayKST.slice(8))+'('+['일','월','화','수','목','금','토'][weekday]+')';
  const basicHours=weekday===0?'09:30–15:00 · 접수 14:30까지':weekday===6?'09:30–16:00 · 접수 15:30까지 · 점심 13–14시':'09:30–20:00 · 접수 19:30까지 · 점심 13–14시';
  const validDoctors=(doctors,names)=>Array.isArray(doctors)&&doctors.every(n=>names.includes(n))&&new Set(doctors).size===doctors.length;
  const validDate=date=>/^\d{4}-\d{2}-\d{2}$/.test(date)&&!Number.isNaN(Date.parse(date+'T00:00:00Z'))&&new Date(date+'T00:00:00Z').toISOString().slice(0,10)===date;
  const stale=message=>{
    setMode('stale');
    if(status)status.innerHTML='<strong>최신 진료 일정 확인이 필요합니다</strong><p>'+escape(message)+' 아래 기본 요일표는 변동될 수 있습니다. <a href="tel:03180033653">전화 031-8003-3653</a></p>';
    host.hidden=false;
    host.innerHTML='<p class="calendar-empty">확정된 최신 월별 일정만 표시합니다. 방문 전 전화로 확인해 주세요.</p>';
    setToday('stale','일정 확인 필요',shortDate+' 진료 안내','기본 진료시간 '+basicHours+'. 오늘 원장별 일정 및 공휴일 변경 여부는 전화로 확인해 주세요.');
  };
  fetch('schedule.json',{cache:'no-cache'})
    .then(response=>{if(!response.ok)throw Error('fetch failed');return response.json()})
    .then(d=>{
      const names=['김성수','박세운','최영재'];
      if(!d||!d.weekly||![0,1,2,3,4,5,6].every(i=>validDoctors(d.weekly[i],names)))throw Error('invalid weekly schedule');
      // Never interpret a previous month's schedule as confirmed current availability.
      if(d.month!==thisMonth||d.confirmed!==true){
        stale(monthLabel+' 확정 일정이 아직 등록되지 않았습니다.');
        return;
      }
      const entries=Object.entries(d.overrides||{});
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
      const changes=entries.filter(([day])=>day>=todayKST&&day.startsWith(thisMonth+'-')).sort(([a],[b])=>a.localeCompare(b));
      if(status)status.innerHTML='<strong>'+escape(monthLabel)+' 확인된 진료 일정</strong><p>'+(changes.length?'예정된 휴진·대진 등 변경 일정을 확인해 주세요.':'이번 달 등록된 예정 변경 일정이 없습니다. 방문 전 전화로 확인하실 수 있습니다.')+'</p>';
      host.hidden=!changes.length;
      host.innerHTML=changes.length?'<div class="calendar-changes"><strong>예정된 변경 일정</strong>'+changes.map(([day,entry])=>'<p><b>'+escape(day.slice(0,4)+'년 '+Number(day.slice(5,7))+'월 '+Number(day.slice(8,10))+'일')+'</b> · '+colorNames(entry.note||(Array.isArray(entry.doctors)?entry.doctors.join(', ')||'휴진':'일정 변경'))+(entry.hours?' · '+escape(entry.hours):'')+'</p>').join('')+'</div>':'';
      const entry=d.overrides&&d.overrides[todayKST];
      // A note alone may describe an unstructured change, so don't infer today's doctor.
      const doctors=entry&&entry.doctors===undefined?null:(entry?entry.doctors:d.weekly[weekday]);
      if(doctors&&doctors.length===0){setToday('confirmed','휴진 안내',shortDate+' 휴진',entry&&entry.note?entry.note:'등록된 일정상 오늘은 휴진입니다.');return}
      const message=entry&&entry.hours?'등록 진료시간: '+entry.hours:'기본 진료시간 '+basicHours+'. 공휴일·임시 변경은 방문 전 확인해 주세요.';
      setToday(doctors?'confirmed':'stale',doctors?'일정 확인됨':'변경 확인 필요',shortDate+' 진료 안내',message+(entry&&entry.note?' · '+entry.note:''),doctors?doctors.join(' · '):null);
    })
    .catch(()=>stale('월별 일정을 불러오지 못했거나 자료 확인이 필요합니다.'));

})();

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
    try{const u=new URL(url);return u.protocol==='https:'&&u.hostname==='booking.naver.com'&&/^\/booking\/13\/bizes\/280075\/items\/\d+$/.test(u.pathname)&&!u.username&&!u.password&&!u.hash}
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
