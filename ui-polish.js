/* Confirm logout */
(function(){
  document.addEventListener('click',function(e){
    var b=e.target.closest('#supLogoutBtn,#logoutBtn,[id*=Logout]');
    if(b&&!b.dataset.confirmed){e.preventDefault();e.stopImmediatePropagation();
      qolConfirm('تسجيل الخروج من البوابة؟','','خروج').then(function(ok){if(ok){b.dataset.confirmed='1';b.click();setTimeout(function(){delete b.dataset.confirmed;},500);}});}
  },true);
})();

/* Styled glass confirm dialog */
window.qolConfirm=function(title,msg,okLabel){
  return new Promise(function(resolve){
    var dk=document.querySelector('.qol.dark');
    var ov=document.createElement('div');
    ov.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:10001;display:flex;align-items:center;justify-content:center;padding:20px';
    ov.innerHTML='<div style="width:100%;max-width:340px;border-radius:24px;padding:22px;text-align:center;color:'+(dk?'#E8F0EA':'#102018')+';background:'+(dk?'rgba(30,42,35,.72)':'rgba(255,255,255,.72)')+';-webkit-backdrop-filter:blur(22px) saturate(170%);backdrop-filter:blur(22px) saturate(170%);border:1px solid '+(dk?'rgba(255,255,255,.16)':'rgba(255,255,255,.8)')+';box-shadow:0 18px 50px rgba(0,0,0,.35),inset 0 1px 0 rgba(255,255,255,.35)">'
      +'<div style="font-size:18px;font-weight:800;margin-bottom:6px">'+title+'</div>'
      +(msg?'<div style="font-size:14px;opacity:.8;line-height:1.7;margin-bottom:16px">'+msg+'</div>':'<div style="margin-bottom:16px"></div>')
      +'<div style="display:flex;gap:10px"><button id="qcOk" style="flex:1;padding:13px;border:0;border-radius:14px;background:rgba(47,191,113,.85);color:#04120A;font-weight:800;cursor:pointer">'+(okLabel||'تأكيد')+'</button>'
      +'<button id="qcCancel" style="flex:1;padding:13px;border:1px solid rgba(128,128,128,.35);border-radius:14px;background:transparent;color:inherit;font-weight:700;cursor:pointer">إلغاء</button></div></div>';
    document.body.appendChild(ov);
    ov.querySelector('#qcOk').onclick=function(){ov.remove();resolve(true);};
    ov.querySelector('#qcCancel').onclick=function(){ov.remove();resolve(false);};
    ov.onclick=function(e){if(e.target===ov){ov.remove();resolve(false);}};
  });
};

/* UX/security polish: inactivity logout, live counters */
(function(){
  var last=Date.now();
  ['click','keydown','touchstart'].forEach(function(ev){document.addEventListener(ev,function(){last=Date.now();},{passive:true});});
  setInterval(function(){
    if(window.QOL_PROFILE && Date.now()-last>30*60*1000){
      if(window.QOL&&QOL.logout)QOL.logout();
      location.reload();
    }
  },60000);
  function counters(){
    if(!window.QOL||!QOL.directory||!window.QOL_PROFILE)return;
    QOL.directory().then(function(r){
      if(r&&r.data){var el=document.getElementById('supKpiMembers');if(el)el.textContent=r.data.length;
        var act=document.getElementById('supKpiActive');if(act)act.textContent=r.data.length+' نشط';}
    });
    if(QOL.leaderboard)QOL.leaderboard().then(function(r){
      if(r&&r.data){var total=r.data.reduce(function(s,x){return s+(x.points||x.total_points||0);},0);
        var el=document.getElementById('supKpiPoints');if(el&&total)el.textContent=total;}
    });
    if(QOL.announcements)QOL.announcements().then(function(r){
      if(r&&r.data){var el=document.getElementById('supKpiAnn');if(el)el.textContent=r.data.length;}
    });
    if(QOL.opportunities)QOL.opportunities().then(function(r){
      if(r&&r.data){var el=document.getElementById('supKpiOpps');if(el)el.textContent=r.data.length;}
    });
  }
  setInterval(counters,20000);setTimeout(counters,3000);
})();

/* Interactive tilt on trophy cards (touch + mouse) */
(function(){
  function bind(){
    document.querySelectorAll('.ach-card').forEach(function(card){
      if(card.dataset.tilt)return;card.dataset.tilt='1';
      function move(e){
        var r=card.getBoundingClientRect();
        var x=((e.touches?e.touches[0].clientX:e.clientX)-r.left)/r.width;
        var y=((e.touches?e.touches[0].clientY:e.clientY)-r.top)/r.height;
        card.classList.add('tilting');
        card.style.setProperty('--mx',(x*100)+'%');
        card.style.setProperty('--my',(y*100)+'%');
        card.style.transform='perspective(700px) rotateY('+((x-.5)*10)+'deg) rotateX('+((.5-y)*10)+'deg)';
      }
      function end(){card.classList.remove('tilting');card.style.transform='';}
      card.addEventListener('pointermove',move);
      card.addEventListener('pointerleave',end);
      card.addEventListener('pointerup',end);
    });
  }
  setInterval(bind,1500);
})();

