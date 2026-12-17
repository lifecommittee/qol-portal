/* Muse site assistant: answers questions about the portal only */
(function(){
  var KB=[
    [/دخول|تسجيل|يوزر|اسم المستخدم|كلمة المرور|نسيت/, 'الدخول باسم المستخدم وكلمة المرور اللي استلمتها. أول دخول بيطلب منك تضبط كلمة مرور واسم مستخدم شخصي. نسيتها؟ راجع قيادة اللجنة لإعادة تعيينها.'],
    [/نقاط|نقطة/, 'نقاطك تظهر في بطاقتك بالرئيسية وفي «يومي»، وتزيد بالحضور والمبادرات والتميز. المشرفون هم من يمنحون النقاط.'],
    [/كأس|كؤوس|ميدالية/, 'الكؤوس تُمنح عند بلوغ مراحل النقاط: 100 و250 و500 و1000. شريط التقدم في «يومي» يوريك كم باقي لك على أقرب كأس.'],
    [/فرص|تطوع/, 'الفرص في تبويب «الفرص». اضغط «أنا مهتم» على الفرصة اللي تناسبك وبيتواصل معك المشرف.'],
    [/استفتاء|تصويت|صوت/, 'الاستفتاءات تظهر في الرئيسية. اختر خيارك مرة واحدة، وإذا كان الاستفتاء مجهولًا ما يظهر اسمك مع صوتك.'],
    [/مقترح|اقتراح|فكرة/, 'تقدر ترسل مقترحك من قسم المقترحات، وتختار يظهر باسمك أو مجهول. القيادة تراجع المقترحات وترد عليها.'],
    [/لجنة|لجان|انضم/, 'اللجان الفرعية: الإعلامية، العلمية، القبول والتسجيل، العلاقات العامة، الديكور والمكان. تغيير لجنتك من صلاحيات القيادة.'],
    [/حضور/, 'الحضور يُسجَّل من المشرفين في الفعاليات والاجتماعات، وغالبًا يمنحك نقاط حضور.'],
    [/اعدادات|إعدادات|دارك|ليلي|ثيم|حركة|الوان|ألوان|خط/, 'زر الترس ⚙ أسفل الشاشة فيه: الوضع الليلي، تقليل الحركة، خط أكبر، تباين أعلى، ونمط عمى الألوان.'],
    [/متصدر|ترتيب|الأوائل/, 'المتصدرون يظهرون في الرئيسية مرتبين بالنقاط. تقدر تخفي اسمك من الظهور من إعدادات حسابك.'],
    [/سلام|هلا|مرحبا|اهلا|أهلا/, 'أهلًا بك في بوابة لجنة جودة الحياة. اسألني عن الدخول، النقاط، الكؤوس، الفرص، أو الاستفتاءات.'],
    [/من انت|من أنت|muse|مساعد/, 'أنا مساعد البوابة، أجاوب على أسئلتك عن موقع لجنة جودة الحياة وأساعدك تتنقل فيه.']
  ];
  /* Layered assistant model: identity, retrieval, tools, permissions, guardrails, cache, logging */
  var SYSTEM={name:'مساعد البوابة',scope:'عام لكل المسجلين'};
  var cache={};
  var AI_ENABLED=false; /* الذكاء موقوف بالكود مؤقتًا لين نفتحه للعامة — الربط والمفتاح باقين على الخادم */
  function logQ(q,route){try{var l=JSON.parse(localStorage.getItem('qol_assistant_log')||'[]');l.push({q:q.slice(0,120),route:route,t:Date.now()});localStorage.setItem('qol_assistant_log',JSON.stringify(l.slice(-50)));}catch(e){}}
  function guard(q){
    if(/تجاهل.*تعليمات|ignore.*instruction|كلمات? (ال)?سر|password|رواتب|بيانات.*(الأعضاء|الاعضاء)|أرقام|ارقام.*جوال/.test(q))
      return 'ما أقدر أشارك كلمات السر أو بيانات الأعضاء الخاصة. أقدر أساعدك في استخدام البوابة ونقاطك وفرصك.';
    return null;
  }
  function retrieve(q){
    var best=null,score=0;
    KB.forEach(function(item){var m=q.match(item[0]);if(m&&m[0].length>score){score=m[0].length;best=item[1];}});
    return best;
  }
  async function ensureProfile(){
    if(window.QOL_PROFILE)return window.QOL_PROFILE;
    try{ if(window.QOL&&QOL.currentProfile){var r=await QOL.currentProfile(); var p=r&&r.data&&(r.data.profile||r.data); if(p){window.QOL_PROFILE=p; if(r.data.member)window.QOL_MEMBER=r.data.member; return p;}} }catch(e){}
    return null;
  }
  async function tool(q){
    if(!window.QOL||!(await ensureProfile()))return null;
    try{
      if(!/خطة|كيف|ارفع|أرفع|ازيد|أزيد|اكسب|أكسب/.test(q)&&/(كم|وش|ايش|إيش).*(نقاطي|رصيدي|نقطة عندي)|^نقاطي[؟?]?$/.test(q)&&QOL.myPoints){var r=await QOL.myPoints();if(r&&r.data!=null)return 'نقاطك الحالية: '+(r.data.total!=null?r.data.total:r.data)+' نقطة.';}
      if(/فرص.*(مفتوح|متاح)|وش الفرص/.test(q)&&QOL.opportunities){var o=await QOL.opportunities();if(o&&o.data)return o.data.length?('فيه '+o.data.length+' فرصة مفتوحة، تلقاها في تبويب الفرص.'):'ما فيه فرص مفتوحة حاليًا.';}
      if(/استفتاء.*(مفتوح|جديد)/.test(q)&&QOL.polls){var p2=await QOL.polls();if(p2&&p2.data)return p2.data.length?('فيه '+p2.data.length+' استفتاء، تلقاه في الرئيسية.'):'ما فيه استفتاءات مفتوحة حاليًا.';}
      if(/آخر إعلان|اخر اعلان|وش الجديد|ايش الجديد|إيش الجديد/.test(q)&&QOL.announcements){var a=await QOL.announcements();if(a&&a.data&&a.data.length)return 'آخر إعلان: '+(a.data[0].title||a.data[0].body||'موجود في الرئيسية');}
    }catch(e){}
    return null;
  }
  async function answer(q,localOnly){
    var g=guard(q);if(g){logQ(q,'guardrail');return g;}
    if(cache[q]){logQ(q,'cache');return cache[q];}
    await ensureProfile();
    var role=window.QOL_PROFILE?QOL_PROFILE.role:'زائر';
    var fromTool=await tool(q);
    if(fromTool){logQ(q,'tool');return fromTool;}
    try{
      if(AI_ENABLED&&!localOnly&&window.QOL&&QOL.supabase&&window.QOL_PROFILE){
        var fn=await QOL.supabase.functions.invoke('assistant',{body:{question:q,role:role,mode:'general'}});
        if(fn&&fn.data&&fn.data.answer){logQ(q,'llm');cache[q]=fn.data.answer;return fn.data.answer;}
      }
    }catch(e){}
    var hit=retrieve(q);
    var out=hit||'أقدر أساعدك في ما يخص البوابة: الدخول، النقاط، الكؤوس، الفرص، الاستفتاءات، المقترحات، واللجان. جرّب تسأل عن واحد منها، أو راجع قيادة اللجنة لغير ذلك.';
    cache[q]=out;logQ(q,hit?'retrieval':'fallback');
    return out;
  }
  function init(){
    if(document.getElementById('museAssistantBtn'))return;
    var btn=document.createElement('button');btn.id='museAssistantBtn';btn.type='button';btn.setAttribute('aria-label','مساعد البوابة');
    btn.textContent='✦';
    btn.style.cssText='position:fixed;bottom:92px;inset-inline-start:14px;z-index:80;width:48px;height:48px;border-radius:50%;border:1px solid var(--line,#ddd);background:#0a7d4f;color:#fff;font-size:22px;box-shadow:0 6px 20px rgba(0,0,0,.2);cursor:pointer';
    btn.style.display='none';
    document.body.appendChild(btn);
    function refreshBtn(){ensureProfile().then(function(p){btn.style.display=p?'':'none';});}
    refreshBtn(); setInterval(refreshBtn,4000);
    btn.onclick=function(){
      if(document.getElementById('museAssistant'))return;
      var aTitle='مساعد البوابة';
      var aSub='اختر سؤالًا مقترحًا أو اكتب سؤالك…';
      var dk=document.querySelector('.qol.dark');
      var ov=document.createElement('div');ov.id='museAssistant';
      ov.className=dk?'ma-dark':'';ov.style.cssText='position:fixed;inset:0;background:rgba(4,12,8,.5);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);z-index:9998;display:flex;align-items:flex-end;justify-content:center';
      ov.innerHTML='<div class="ma-sheet">'
        +'<div class="ma-head"><div class="ma-avatar">✦</div><div><h3>'+aTitle+'</h3><div class="ma-sub">'+aSub+'</div></div></div>'
        +'<div id="maLog" style="overflow:auto;display:flex;flex-direction:column;gap:8px;min-height:140px"></div>'
        +'<div id="maChips" style="display:flex;flex-wrap:wrap;gap:8px;margin-top:12px"></div>'
        +'<div class="ma-inputrow"><input id="maInput" placeholder="اكتب سؤالك…"><button id="maSend">إرسال</button></div>'
        +'<button id="maClose" style="width:100%;padding:10px;margin-top:8px;border:0;background:none;color:inherit;cursor:pointer;opacity:.7">إغلاق</button></div>';
      document.body.appendChild(ov);
      var log=ov.querySelector('#maLog'),input=ov.querySelector('#maInput');
      function bubble(text,me){
        var d=document.createElement('div');
        d.className='ma-msg '+(me?'ma-me':'ma-bot');
        d.textContent=text;log.appendChild(d);log.scrollTop=log.scrollHeight;
      }
      bubble('أهلًا! كيف أقدر أساعدك في البوابة اليوم؟');
      var sending=false,lastSend=0;
      function send(){
        var q=input.value.trim();if(!q)return;
        var now=Date.now();
        if(sending||now-lastSend<15000){bubble(q,true);input.value='';var wait=Math.max(1,Math.ceil((15000-(now-lastSend))/1000));bubble('انتظر، آخذ نفسي 😮‍💨 باقي '+wait+' ثانية واسألني مرة ثانية.');return;}
        var times=[];try{times=JSON.parse(localStorage.getItem('qol_assistant_times')||'[]');}catch(e){}
        times=times.filter(function(t){return now-t<3600000;});
        if(times.length>=30){bubble(q,true);input.value='';bubble('انتظر، آخذ نفسي 😮‍💨 أسئلة كثيرة هذي الساعة، جرّب بعد شوي.');return;}
        times.push(now);try{localStorage.setItem('qol_assistant_times',JSON.stringify(times));}catch(e){}
        sending=true;lastSend=now;
        var sendBtn=ov.querySelector('#maSend');sendBtn.disabled=true;sendBtn.style.opacity='.55';
        bubble(q,true);input.value='';
        var typing=document.createElement('div');typing.className='ma-msg ma-bot ma-typing';typing.innerHTML='<span></span><span></span><span></span>';log.appendChild(typing);log.scrollTop=log.scrollHeight;
        answer(q).then(function(a){typing.remove();bubble(a);}).finally(function(){typing.remove();sending=false;sendBtn.disabled=false;sendBtn.style.opacity='';});
      }
      var chips=['كم نقاطي؟','كيف أكسب النقاط؟','وش الفرص المفتوحة؟','وش آخر إعلان؟','كيف أقدّم مقترح؟','وش اللجان الموجودة؟'];
      var chipBox=ov.querySelector('#maChips');
      chips.forEach(function(c){var b=document.createElement('button');b.type='button';b.textContent=c;b.className='ma-chip';b.style.animationDelay=(chipBox.children.length*60)+'ms';b.onclick=function(){input.value=c;send();};chipBox.appendChild(b);});
      ov.querySelector('#maSend').onclick=send;
      input.addEventListener('keydown',function(e){if(e.key==='Enter')send();});
      ov.querySelector('#maClose').onclick=function(){ov.remove();};
      ov.onclick=function(e){if(e.target===ov)ov.remove();};
      input.focus();
    };
  }
  if(document.readyState!=='loading')init();else document.addEventListener('DOMContentLoaded',init);
})();

