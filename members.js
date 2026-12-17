/* Members: list/grid toggle + member profile */
(function(){
  function init(){
    var search=document.getElementById('hrSearchInput');
    var body=document.getElementById('hrTableBody');
    if(!search||!body||document.getElementById('hrViewToggle'))return;
    var wrap=document.createElement('div');wrap.id='hrViewToggle';
    wrap.style.cssText='display:flex;gap:6px';
    wrap.innerHTML='<button type="button" data-v="list" style="min-height:44px;padding:0 14px;border-radius:10px;border:1px solid var(--line);background:var(--acc);color:var(--on);font-weight:700;cursor:pointer">قائمة</button><button type="button" data-v="grid" style="min-height:44px;padding:0 14px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--fg);font-weight:700;cursor:pointer">مربعات</button>';
    search.parentNode.appendChild(wrap);
    var saved=localStorage.getItem('qol_hr_view');
    function setView(v){
      document.getElementById('supHR').classList.toggle('qol-grid-view',v==='grid');
      localStorage.setItem('qol_hr_view',v);
      wrap.querySelectorAll('button').forEach(function(b){
        var on=b.dataset.v===v;
        b.style.background=on?'var(--acc)':'var(--card)';b.style.color=on?'var(--on)':'var(--fg)';
      });
    }
    wrap.querySelectorAll('button').forEach(function(b){b.onclick=function(){setView(b.dataset.v)};});
    if(saved)setView(saved);
    body.addEventListener('click',function(e){
      if(e.target.closest('button,select,input,a'))return;
      var tr=e.target.closest('tr');if(!tr)return;
      var cells=[].map.call(tr.querySelectorAll('td'),function(td){var sel=td.querySelector('select');return sel?sel.value:td.textContent.trim();});
      var name=cells[0]||'عضو';
      if(window.QOLCard&&window.QOLCard.openByName(name))return; // بطاقة العضوية بدل النافذة القديمة
      var ov=document.createElement('div');
      ov.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:9998;display:flex;align-items:flex-end;justify-content:center';
      var dk=document.querySelector('.qol.dark');
      ov.innerHTML='<div style="background:'+(dk?'#131916':'#fff')+';color:'+(dk?'#EDF3EF':'#111')+';border-radius:20px 20px 0 0;padding:22px;width:100%;max-width:480px;max-height:85vh;overflow:auto">'
        +'<div style="width:64px;height:64px;border-radius:50%;background:var(--soft,#e2f1e8);color:var(--acc,#13744A);display:flex;align-items:center;justify-content:center;font-size:26px;font-weight:800;margin-bottom:10px">'+name.charAt(0)+'</div>'
        +'<h3 style="margin:0 0 12px">'+name+'</h3><div id="mpBody" style="line-height:2">جارٍ تحميل ملف العضو…</div>'
        +'<button id="mpClose" style="width:100%;padding:13px;margin-top:16px;border:0;border-radius:12px;background:#0a7d4f;color:#fff;font-weight:700;cursor:pointer">إغلاق</button></div>';
      document.body.appendChild(ov);
      ov.querySelector('#mpClose').onclick=function(){ov.remove();};
      ov.onclick=function(ev){if(ev.target===ov)ov.remove();};
      var labels=['العضو','اللجنة الفرعية','الدور','الحالة','النقاط'];
      var html=cells.slice(1,5).map(function(c,i){return c?'<div style="display:inline-block;margin:4px;padding:8px 12px;border-radius:12px;background:rgba(128,128,128,.14)"><b>'+labels[i+1]+':</b> '+c+'</div>':'';}).join('');
      ov.querySelector('#mpBody').innerHTML=html||'لا توجد بيانات';
      if(window.QOL&&QOL.directory){QOL.directory().then(function(r){
        if(!r||!r.data)return;
        var m=r.data.find(function(x){return x.name===name;});
        if(m)ov.querySelector('#mpBody').innerHTML+='<div><b>من السيرفر:</b> '+(m.title||'')+(m.committee_name?' · '+m.committee_name:'')+'</div>';
      });}
    });
  }
  if(document.readyState!=='loading')init();else document.addEventListener('DOMContentLoaded',init);
  setTimeout(init,1000);
})();

/* Confirm delete/freeze + member counter + empty state */
(function(){
  document.addEventListener('click',function(e){
    var del=e.target.closest('.hr-del-btn');
    if(del&&!del.dataset.confirmed){e.preventDefault();e.stopImmediatePropagation();
      qolConfirm('حذف هذا العضو؟','سيُنقل إلى المحذوفين ويمكن استرجاعه خلال 30 يومًا.','حذف').then(function(ok){if(ok){del.dataset.confirmed='1';del.click();setTimeout(function(){delete del.dataset.confirmed;},500);}});
      return;}
    var tog=e.target.closest('.hr-toggle-btn');
    if(tog&&/تجميد/.test(tog.textContent)&&!tog.dataset.confirmed){e.preventDefault();e.stopImmediatePropagation();
      qolConfirm('تجميد العضو؟','لن يستطيع التصويت أو إضافة مقترحات حتى يُفعَّل من جديد.','تجميد').then(function(ok){if(ok){tog.dataset.confirmed='1';tog.click();setTimeout(function(){delete tog.dataset.confirmed;},500);}});}
  },true);
  function counter(){
    var body=document.getElementById('hrTableBody');if(!body)return;
    var n=body.querySelectorAll('tr').length;
    var el=document.getElementById('hrCounter');
    if(!el){el=document.createElement('div');el.id='hrCounter';el.style.cssText='font-size:13px;opacity:.75';
      var s=document.getElementById('hrSearchInput');if(s)s.parentNode.appendChild(el);}
    el.textContent=n?('العدد: '+n+' عضوًا'):'لا نتائج مطابقة لبحثك — جرّب اسمًا آخر.';
  }
  setInterval(counter,1500);
})();

