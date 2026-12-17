/* Simulation environment for test0001 only */
(function(){
  var done=false;
  setInterval(function(){
    if(done||!window.QOL_PROFILE||QOL_PROFILE.username!=='test0001')return;
    var shell=document.getElementById('dashboardShell');if(!shell)return;
    done=true;
    ['pulse','bronze','silver','gold','secret','plat'].forEach(function(k){shell.classList.add('fx-'+k);});
    var main=shell.querySelector('.ipad-main');if(!main)return;
    var card=document.createElement('section');
    card.className='m-card';card.id='simFeed';
    card.style.cssText='display:flex;flex-direction:column;gap:12px';
    card.innerHTML='<div style="background:rgba(220,60,60,.14);border:1px solid rgba(220,60,60,.5);border-radius:12px;padding:10px 12px;font-weight:700">⚠️ رسالة هامة: تأكيد حضور فعالية الغد قبل الساعة ٩ مساءً</div><h2 class="m-h2">بيئة المحاكاة</h2>'
      +'<div style="display:flex;flex-direction:column;gap:8px">'
      +'<div>📣 <b>اللجنة الإعلامية:</b> اجتماعنا بكرة الساعة ٤، لا تنسون التصاميم.</div>'
      +'<div>🔬 <b>اللجنة العلمية:</b> فتحنا باب المشاركة في ورشة الإسعافات.</div>'
      +'<div>🤝 <b>العلاقات العامة:</b> شكرًا لكل من شارك في فعالية اليوم.</div>'
      +'<div>✉️ <b>رسالة لك:</b> أحسنت في مهمة أمس، كمل كذا!</div>'
      +'<div>🏆 <b>إعلان:</b> فازت اللجنة العلمية بتحدي الأسبوع.</div>'
      +'<div>📅 <b>فرصة جديدة:</b> تنظيم ركن التعريف باللجنة، +٢٥ نقطة.</div>'
      +'<div>🎯 <b>تحدي اليوم:</b> شارك مقترحًا واحدًا واكسب ١٠ نقاط.</div></div>'
      +'<div style="border-top:1px solid var(--line);padding-top:10px"><b>تصويت: موعد الاجتماع القادم؟</b>'
      +'<div id="simPoll" style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">'
      +['الأحد ٤م','الاثنين ٥م','الأربعاء ٣م'].map(function(o,i){return '<button type="button" data-simvote="'+i+'" style="padding:10px 14px;border-radius:12px;border:1px solid var(--acc);background:var(--soft);cursor:pointer;font-weight:700">'+o+'</button>';}).join('')
      +'</div><div id="simPollRes" style="margin-top:8px;opacity:.85"></div></div>';
    main.insertBefore(card,main.children[1]||null);
    var votes=[12,8,5];
    card.querySelectorAll('[data-simvote]').forEach(function(b){
      b.onclick=function(){
        votes[+b.dataset.simvote]++;
        var total=votes.reduce(function(a,c){return a+c;},0);
        document.getElementById('simPollRes').textContent='النتائج: '+votes.map(function(v){return Math.round(v/total*100)+'%';}).join(' · ')+' ('+total+' صوت)';
      };
    });
  },1000);
})();

/* Live simulation events for test0001 */
(function(){
  var started=false;
  setInterval(function(){
    if(started||!window.QOL_PROFILE||QOL_PROFILE.username!=='test0001')return;
    var feed=document.getElementById('simFeed');if(!feed)return;
    started=true;
    var live=document.createElement('div');
    live.innerHTML='<b>مباشر الآن</b><div id="simLive" style="display:flex;flex-direction:column;gap:6px;margin-top:6px"></div>';
    feed.appendChild(live);
    var names=['سارة','محمد','نورة','عبدالله','ريم','فيصل','هند','تركي','لمى','يزيد','دانة','سلطان'];
    var acts=['أكمل مهمة التصميم +٢٥ نقطة','سجّل حضوره في الاجتماع','قدّم مقترحًا جديدًا','صوّت في الاستفتاء','انضم لفرصة التنظيم','حصل على كأس برونزي','قيّمته القيادة: ممتاز ⭐','نشر تحديث لجنته','أنهى ورشة الإسعافات +٤٠ نقطة','شارك في تحدي اليوم'];
    var box=live.querySelector('#simLive');
    function tick(){
      var item=document.createElement('div');
      item.textContent='• '+names[Math.floor(Math.random()*names.length)]+' '+acts[Math.floor(Math.random()*acts.length)];
      item.style.animation='qFadeUp .4s ease';
      box.insertBefore(item,box.firstChild);
      while(box.children.length>6)box.removeChild(box.lastChild);
    }
    tick();tick();tick();
    setInterval(tick,3500);
    var lb=document.createElement('div');
    lb.innerHTML='<b>ترتيب الأعضاء (٤٠ عضوًا)</b><div style="margin-top:6px;display:flex;flex-direction:column;gap:4px">'
      +names.slice(0,5).map(function(n,i){return '<div>'+(i+1)+'. '+n+' — '+(980-i*70)+' نقطة</div>';}).join('')
      +'<div>…</div><div>٤٠. آخر عضو — ١٢٠ نقطة</div></div>';
    feed.appendChild(lb);
  },1000);
})();

/* test0001: all looks unlocked in UI */
setInterval(function(){
  if(!window.QOL_PROFILE||QOL_PROFILE.username!=='test0001')return;
  var shell=document.getElementById('dashboardShell');
  if(shell)['pulse','bronze','silver','gold','secret','plat'].forEach(function(k){shell.classList.add('fx-'+k);});
  var cnt=document.getElementById('looksCount');if(cnt)cnt.textContent='6 من 6 مفتوحة';
  document.querySelectorAll('#looksList .look-row.locked').forEach(function(row){
    row.classList.remove('locked');
    var sub=row.querySelector('.m-mut13');if(sub)sub.textContent='مفتوح في المحاكاة';
    if(!row.querySelector('.look-tg')){
      var b=document.createElement('button');b.type='button';b.className='look-tg';b.setAttribute('aria-pressed','true');
      b.innerHTML='<span></span>';row.appendChild(b);
    }
  });
},1200);
