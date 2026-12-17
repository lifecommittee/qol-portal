/* Settings panel: theme, reduced motion, text size, contrast */
(function(){
  var KEY='qol_settings', s={};
  try{s=JSON.parse(localStorage.getItem(KEY)||'{}')}catch(e){}
  function apply(){
    var root=document.querySelector('.qol')||document.body;
    root.classList.toggle('qol-reduced-motion',!!s.motion);
    root.classList.toggle('qol-large-text',!!s.large);
    root.classList.toggle('qol-high-contrast',!!s.contrast);
    root.classList.toggle('qol-colorblind',!!s.colorblind);
    if(s.theme==='dark'){root.classList.add('dark');root.classList.remove('light');}
    if(s.theme==='light'){root.classList.remove('dark');root.classList.add('light');}
  }
  function save(){try{localStorage.setItem(KEY,JSON.stringify(s))}catch(e){}apply();}
  (function ready(fn){if(document.readyState!=='loading')fn();else document.addEventListener('DOMContentLoaded',fn)})(function(){
    apply();
    var btn=document.createElement('button');btn.id='qolSettingsBtn';btn.type='button';btn.setAttribute('aria-label','الإعدادات');btn.innerHTML='<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/></svg>';
    btn.style.display='none';
    document.body.appendChild(btn);
    function refreshBtn(){
      if(window.QOL_PROFILE){btn.style.display='';return;}
      if(window.QOL&&QOL.currentProfile){QOL.currentProfile().then(function(r){btn.style.display=(r&&r.data&&r.data.profile)?'':'none';}).catch(function(){});}
    }
    refreshBtn(); setInterval(refreshBtn,4000);
    btn.onclick=function(){
      var ov=document.createElement('div');
      ov.className=document.querySelector('.qol.dark')?'ma-dark':'';ov.style.cssText='position:fixed;inset:0;background:rgba(4,12,8,.5);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);z-index:9998;display:flex;align-items:flex-end;justify-content:center';
      function row(id,label,checked){return '<label style="display:flex;justify-content:space-between;align-items:center;padding:14px 2px;border-bottom:1px solid rgba(128,128,128,.25);font-size:16px">'+label+'<input type="checkbox" id="'+id+'" '+(checked?'checked':'')+' style="width:24px;height:24px"></label>'}
      var dk=document.querySelector('.qol.dark');ov.innerHTML='<div style="background:'+(dk?'#131916':'#fff')+';color:'+(dk?'#EDF3EF':'#111')+';border-radius:20px 20px 0 0;padding:20px;width:100%;max-width:460px"><h3 style="margin:0 0 8px">الإعدادات</h3>'
        +row('setDark','الوضع الليلي',s.theme==='dark'||document.querySelector('.qol.dark'))
        +row('setMotion','تقليل الحركة',s.motion)
        +row('setLarge','خط أكبر',s.large)
        +row('setContrast','تباين أعلى',s.contrast)
        +row('setColorblind','نمط عمى الألوان',s.colorblind)
        +'<button id="setClose" style="width:100%;padding:13px;margin-top:16px;border:0;border-radius:12px;background:#0a7d4f;color:#fff;font-weight:700;cursor:pointer">تم</button></div>';
      document.body.appendChild(ov);
      ov.querySelector('#setDark').onchange=function(e){s.theme=e.target.checked?'dark':'light';save();};
      ov.querySelector('#setMotion').onchange=function(e){s.motion=e.target.checked;save();};
      ov.querySelector('#setLarge').onchange=function(e){s.large=e.target.checked;save();};
      ov.querySelector('#setContrast').onchange=function(e){s.contrast=e.target.checked;save();};
      ov.querySelector('#setColorblind').onchange=function(e){s.colorblind=e.target.checked;save();};
      ov.querySelector('#setClose').onclick=function(){ov.remove();};
      ov.onclick=function(e){if(e.target===ov)ov.remove();};
    };
  });
})();

