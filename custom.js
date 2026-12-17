/* =====================================================================
   QOL Portal — Supabase linking layer (custom.js)
   لوحة أعضاء لجنة جودة الحياة

   How to include (in index.html, before </body>, in this order):
     <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
     <script src="custom.js"></script>

   The first tag exposes the global `supabase` object; this file then
   exposes `window.QOL`. No build step, works on GitHub Pages.

   Error convention: EVERY QOL function resolves to { data, error }.
   - data: the result (or null on failure)
   - error: null on success, otherwise an Arabic message string
     ready to show in the UI (e.g. in #loginError or a toast).
   Nothing throws. Check `if (error) showToast(error)`.

   SECURITY: SUPABASE_ANON_KEY below is the public "anon" key. It is
   safe to ship in the page because Row Level Security decides what
   each signed-in user may read/write. NEVER put the service_role
   key here — it bypasses RLS completely.
   ===================================================================== */
(function () {
  'use strict';

  var SUPABASE_URL = 'https://ipondoqbrhobwqquvzfn.supabase.co';

  // ⚠️ الصق هنا مفتاح anon العام من:
  // Supabase Dashboard > Project Settings > API Keys > anon public
  var SUPABASE_ANON_KEY = 'sb_publishable_0PS7c3_Qo-gLDwbTt1InZA_VLdZLaXf';

  // Login form usernames map to synthetic emails: username@qol.example
  // (accounts are created manually by leadership with that email).
  var EMAIL_DOMAIN = 'qol.example';

  if (!window.supabase || !window.supabase.createClient) {
    console.error('[QOL] مكتبة Supabase غير محمّلة. أضف وسم السكربت قبل custom.js');
    window.QOL = {
    supabase: supabase, ready: false };
    return;
  }
  if (SUPABASE_ANON_KEY === 'PASTE_ANON_KEY_HERE') {
    console.warn('[QOL] لم يُلصق مفتاح anon بعد — عدّل SUPABASE_ANON_KEY في custom.js');
  }

  var supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

  /* ---------- Arabic error mapping ---------- */
  function arabicError(err) {
    if (!err) return null;
    var msg = String(err.message || err || '');
    var code = String(err.code || '');

    if (/invalid login credentials/i.test(msg)) return 'اسم المستخدم أو كلمة المرور غير صحيحة';
    if (/email not confirmed/i.test(msg)) return 'الحساب غير مفعّل بعد — راجع القيادة';
    if (/user not found/i.test(msg)) return 'لا يوجد حساب بهذا الاسم';
    if (/rate limit|too many requests|over_request_rate_limit/i.test(msg) || code === 'over_request_rate_limit')
      return 'محاولات كثيرة — انتظر قليلًا ثم حاول مرة أخرى';
    if (/points rate limit/i.test(msg)) return 'وصلت حد منح النقاط لهذه الساعة (60 عملية)';
    if (/cannot award points to yourself/i.test(msg)) return 'لا يمكنك منح نقاط لنفسك';
    if (/poll is closed/i.test(msg)) return 'هذا الاستفتاء مغلق';
    if (/option_index out of range/i.test(msg)) return 'خيار غير صالح في الاستفتاء';
    if (/leadership only/i.test(msg)) return 'هذه الصلاحية للقيادة فقط';
    if (/only leadership can change/i.test(msg)) return 'تغيير الدور أو اللجنة من صلاحيات القيادة فقط';
    if (/members can only change/i.test(msg)) return 'يمكنك تعديل خيارات الظهور فقط';
    if (code === '23505' || /duplicate key|already exists/i.test(msg)) return 'هذا العنصر موجود مسبقًا';
    if (code === '23503' || /foreign key/i.test(msg)) return 'العنصر المرتبط غير موجود';
    if (code === '23514' || /check constraint/i.test(msg)) return 'قيمة غير صالحة — راجع الحقول';
    if (code === '42501' || /row-level security|permission denied/i.test(msg))
      return 'ليس لديك صلاحية لهذا الإجراء';
    if (/failed to fetch|networkerror|load failed/i.test(msg)) return 'تعذّر الاتصال بالخادم — تحقق من الإنترنت';
    if (/jwt|session/i.test(msg)) return 'انتهت الجلسة — سجّل الدخول مرة أخرى';
    return 'حدث خطأ غير متوقع، حاول مرة أخرى';
  }

  function ok(data) { return { data: data, error: null }; }
  function fail(err) { return { data: null, error: arabicError(err) }; }

  function usernameToEmail(username) {
    var u = String(username || '').trim().toLowerCase();
    if (u.indexOf('@') !== -1) return u; // already an email
    return u + '@' + EMAIL_DOMAIN;
  }

  /* ---------- Session / profile ---------- */

  // Returns { profile, member, role } or { data: null, error }.
  async function fetchProfileAndMember(userId) {
    var p = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
    if (p.error) return fail(p.error);
    if (!p.data) return { data: null, error: 'لا يوجد ملف لهذا الحساب — راجع القيادة' };
    if (!p.data.is_active) {
      await supabase.auth.signOut();
      return { data: null, error: 'هذا الحساب موقوف — راجع القيادة' };
    }
    var m = await supabase.from('members').select('*').eq('profile_id', userId).maybeSingle();
    if (m.error) return fail(m.error);
    return ok({ profile: p.data, member: m.data || null, role: p.data.role });
  }

  async function login(username, password) {
    try {
      var email = usernameToEmail(username);
      try { var r = await supabase.rpc('login_email', { p_username: String(username||'').trim().toLowerCase() }); if (r && r.data) email = r.data; } catch (e) {}
      var res = await supabase.auth.signInWithPassword({
        email: email,
        password: String(password || '')
      });
      if (res.error) return fail(res.error);
      return await fetchProfileAndMember(res.data.user.id);
    } catch (e) { return fail(e); }
  }


  // First-login setup: set own password + personal username.
  async function setupAccount(newPassword, newUsername) {
    try {
      var s = await supabase.auth.getSession();
      if (!s.data.session) return { data: null, error: 'انتهت الجلسة — سجّل الدخول مرة أخرى' };
      var uid = s.data.session.user.id;
      var uname = String(newUsername || '').trim().toLowerCase();
      if (uname && !/^[a-z0-9_.]{3,24}$/.test(uname)) return { data: null, error: 'اسم المستخدم: حروف إنجليزية وأرقام و . _ فقط، من 3 إلى 24' };
      if (newPassword && String(newPassword).length < 8) return { data: null, error: 'كلمة المرور 8 أحرف على الأقل' };
      if (newPassword) { var u = await supabase.auth.updateUser({ password: newPassword }); if (u.error) return fail(u.error); }
      var patch = { must_change_password: false };
      if (uname) patch.username = uname;
      var res = await supabase.from('profiles').update(patch).eq('id', uid).select().single();
      if (res.error) return fail(res.error);
      return ok(res.data);
    } catch (e) { return fail(e); }
  }

  async function logout() {
    try {
      var res = await supabase.auth.signOut();
      return res.error ? fail(res.error) : ok(true);
    } catch (e) { return fail(e); }
  }

  // Current signed-in profile+member, or data:null if signed out.
  async function currentProfile() {
    try {
      var s = await supabase.auth.getSession();
      if (s.error) return fail(s.error);
      if (!s.data.session) return ok(null);
      return await fetchProfileAndMember(s.data.session.user.id);
    } catch (e) { return fail(e); }
  }

  async function myMember() {
    var cur = await currentProfile();
    if (cur.error) return cur;
    return ok(cur.data ? cur.data.member : null);
  }

  /* ---------- Reads ---------- */

  // Sum of my points_ledger rows. data = number.
  async function myPoints() {
    try {
      var me = await myMember();
      if (me.error) return me;
      if (!me.data) return { data: null, error: 'لا يوجد سجل عضو مرتبط بحسابك' };
      var res = await supabase.from('points_ledger').select('delta').eq('member_id', me.data.id);
      if (res.error) return fail(res.error);
      var total = res.data.reduce(function (sum, r) { return sum + r.delta; }, 0);
      return ok(total);
    } catch (e) { return fail(e); }
  }


  // Sum of my points_ledger rows from the last 7 days. data = number.
  async function myPointsThisWeek() {
    try {
      var me = await myMember();
      if (me.error) return me;
      if (!me.data) return { data: null, error: 'لا يوجد سجل عضو مرتبط بحسابك' };
      var since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
      var res = await supabase.from('points_ledger').select('delta')
        .eq('member_id', me.data.id).gte('created_at', since);
      if (res.error) return fail(res.error);
      var total = res.data.reduce(function (sum, r) { return sum + r.delta; }, 0);
      return ok(total);
    } catch (e) { return fail(e); }
  }

  // data = [{ member_id, name, committee_id, total_points }] sorted desc.
  async function leaderboard(limit) {
    try {
      var res = await supabase.from('leaderboard').select('*')
        .order('total_points', { ascending: false })
        .limit(limit || 100);
      return res.error ? fail(res.error) : ok(res.data);
    } catch (e) { return fail(e); }
  }

  // data = [{ id, name, title, committee_id }] (opt-in members only).
  async function directory() {
    try {
      var res = await supabase.from('member_directory').select('*').order('name');
      return res.error ? fail(res.error) : ok(res.data);
    } catch (e) { return fail(e); }
  }

  // RLS already filters: general + my committee (staff see all).
  async function announcements() {
    try {
      var res = await supabase.from('announcements').select('*')
        .order('created_at', { ascending: false }).limit(50);
      return res.error ? fail(res.error) : ok(res.data);
    } catch (e) { return fail(e); }
  }

  async function polls() {
    try {
      var res = await supabase.from('polls').select('*')
        .order('created_at', { ascending: false }).limit(50);
      return res.error ? fail(res.error) : ok(res.data);
    } catch (e) { return fail(e); }
  }

  async function opportunities() {
    try {
      var res = await supabase.from('opportunities').select('*')
        .eq('closed', false)
        .order('created_at', { ascending: false }).limit(50);
      return res.error ? fail(res.error) : ok(res.data);
    } catch (e) { return fail(e); }
  }

  /* ---------- Writes (RLS enforces who may do what) ---------- */

  // Staff only, member must be in scope, no self-awards, 300/hour cap.
  async function awardPoints(memberId, delta, reason) {
    try {
      var d = parseInt(delta, 10);
      if (!memberId || !d || d < -500 || d > 500)
        return { data: null, error: 'النقاط يجب أن تكون بين -500 و500 ولا تساوي صفرًا' };
      var res = await supabase.from('points_ledger')
        .insert({ member_id: memberId, delta: d, reason: String(reason || '').trim() })
        .select().single();
      return res.error ? fail(res.error) : ok(res.data);
    } catch (e) { return fail(e); }
  }

  async function awardTrophy(memberId, trophyId, season) {
    try {
      var res = await supabase.from('trophy_awards')
        .insert({ member_id: memberId, trophy_id: trophyId, season: String(season || '').trim() })
        .select().single();
      return res.error ? fail(res.error) : ok(res.data);
    } catch (e) { return fail(e); }
  }

  // submitSuggestion({ title, description, anonymous })
  async function submitSuggestion(input) {
    try {
      input = input || {};
      var row = {
        title: String(input.title || '').trim(),
        description: String(input.description || '').trim(),
        anonymous: !!input.anonymous
      };
      // Anonymous rows store no author (server trigger), so the read
      // policy would block RETURNING — insert without .select().
      var res = row.anonymous
        ? await supabase.from('suggestions').insert(row)
        : await supabase.from('suggestions').insert(row).select().single();
      return res.error ? fail(res.error) : ok(res.data);
    } catch (e) { return fail(e); }
  }

  // Public visitor box. NOTE: no .select() after insert — anon has no
  // read policy on guest_suggestions, so returning the row would fail.
  // Add CAPTCHA (Turnstile) before advertising this form.
  async function submitGuestSuggestion(body, contact) {
    try {
      var res = await supabase.from('guest_suggestions').insert({
        body: String(body || '').trim(),
        contact: contact ? String(contact).trim() : null
      });
      return res.error ? fail(res.error) : ok(true);
    } catch (e) { return fail(e); }
  }

  // One vote per member; voting again changes the choice (upsert).
  async function vote(pollId, optionIndex) {
    try {
      var s = await supabase.auth.getSession();
      if (s.error) return fail(s.error);
      if (!s.data.session) return { data: null, error: 'سجّل الدخول أولًا للتصويت' };
      var res = await supabase.from('poll_votes').upsert(
        { poll_id: pollId, voter_id: s.data.session.user.id, option_index: optionIndex },
        { onConflict: 'poll_id,voter_id' }
      ).select().single();
      return res.error ? fail(res.error) : ok(res.data);
    } catch (e) { return fail(e); }
  }

  async function expressInterest(opportunityId) {
    try {
      var me = await myMember();
      if (me.error) return me;
      if (!me.data) return { data: null, error: 'لا يوجد سجل عضو مرتبط بحسابك' };
      var res = await supabase.from('opportunity_interest')
        .insert({ opportunity_id: opportunityId, member_id: me.data.id })
        .select().single();
      if (res.error && res.error.code === '23505') return ok(true); // already interested
      return res.error ? fail(res.error) : ok(res.data);
    } catch (e) { return fail(e); }
  }

  window.QOL = {
    ready: true,
    supabase: supabase,
    login: login,
    logout: logout,
    setupAccount: setupAccount,
    currentProfile: currentProfile,
    myMember: myMember,
    myPoints: myPoints,
    myPointsThisWeek: myPointsThisWeek,
    leaderboard: leaderboard,
    directory: directory,
    announcements: announcements,
    polls: polls,
    opportunities: opportunities,
    awardPoints: awardPoints,
    awardTrophy: awardTrophy,
    submitSuggestion: submitSuggestion,
    submitGuestSuggestion: submitGuestSuggestion,
    vote: vote,
    expressInterest: expressInterest
  };
})();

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
    if(s.theme==='dark')root.classList.add('dark');
    if(s.theme==='light')root.classList.remove('dark');
  }
  function save(){try{localStorage.setItem(KEY,JSON.stringify(s))}catch(e){}apply();}
  (function ready(fn){if(document.readyState!=='loading')fn();else document.addEventListener('DOMContentLoaded',fn)})(function(){
    apply();
    var btn=document.createElement('button');btn.id='qolSettingsBtn';btn.type='button';btn.setAttribute('aria-label','الإعدادات');btn.innerHTML='<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/></svg>';
    btn.style.display='none';
    document.body.appendChild(btn);
    function refreshBtn(){ensureProfile().then(function(p){btn.style.display=p?'':'none';});}
    refreshBtn(); setInterval(refreshBtn,4000);
    btn.onclick=function(){
      var ov=document.createElement('div');
      ov.className=dk?'ma-dark':'';ov.style.cssText='position:fixed;inset:0;background:rgba(4,12,8,.5);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);z-index:9998;display:flex;align-items:flex-end;justify-content:center';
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

/* ECG line on the login screen */
(function(){
  function add(){
    var form=document.getElementById('loginForm');
    if(!form||document.querySelector('.qol-ecg'))return;
    var pts='0,27 60,27 78,27 90,10 104,44 116,27 170,27 188,27 200,8 214,46 226,27 280,27 298,27 310,10 324,44 336,27 400,27';
    var div=document.createElement('div');
    div.innerHTML='<svg class="qol-ecg" viewBox="0 0 400 54" preserveAspectRatio="none" aria-hidden="true"><polyline class="base" points="'+pts+'"/><polyline points="'+pts+'"/></svg>';
    form.parentNode.insertBefore(div.firstChild,form);
  }
  if(document.readyState!=='loading')add();else document.addEventListener('DOMContentLoaded',add);
})();

/* Welcome animation from original portal: ECG trace draws into a heart */
(function(){
  function hook(){
    var form=document.getElementById('loginForm');
    if(!form||form.dataset.animHook)return; form.dataset.animHook='1';
    var loadersLoading=false;
    function ensureLoaders(){
      if(window.QOL_LOADERS||loadersLoading)return; loadersLoading=true;
      var sc=document.createElement('script');sc.src='loaders.js?v=1797466113';document.head.appendChild(sc);
    }
    form.addEventListener('focusin',ensureLoaders);
    form.addEventListener('submit',function(){
      ensureLoaders();
      var ov=document.getElementById('ecgLoader')||document.createElement('div');ov.id='ecgLoader';ov.className='ecg-loader active';ov.style.display='flex';
      if(window.QOL_LOADERS){
        var dark=document.querySelector('.qol.dark');
        var arr=window.QOL_LOADERS[dark?'dark':'light'];
        var src=arr[Math.floor(Math.random()*arr.length)];
        ov.innerHTML='<img src="'+src+'" alt="" style="width:100vw;height:100dvh;object-fit:cover;display:block">';
        ov.style.cssText='position:fixed;inset:0;z-index:9998;background:'+(dark?'#0B100D':'#F2F0E9');
        document.body.appendChild(ov);
        var start2=Date.now();
        var iv2=setInterval(function(){
          var err=document.getElementById('loginError');
          var scr=document.getElementById('loginScreen');
          var failed=err&&err.style.display!=='none'&&err.textContent;
          var done=scr&&(scr.style.display==='none'||!scr.offsetParent);
          if((failed||done)&&Date.now()-start2>2600){clearInterval(iv2);ov.style.display='none';ov.innerHTML='';}
          if(Date.now()-start2>12000){clearInterval(iv2);ov.style.display='none';ov.innerHTML='';}
        },200);
        return;
      }
      ov.innerHTML='<div class="ecg-svg-wrap"><svg viewBox="0 0 340 110" width="100%" height="110" fill="none" style="overflow:visible">'
        +'<path class="ecg-trace" d="M 10,58 L 58,58 L 68,46 L 78,72 L 90,14 L 104,96 L 116,42 L 126,66 L 134,58 L 166,58 L 176,46 L 186,72 L 198,14 L 212,96 L 224,42 L 234,66 L 242,58 L 260,58" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>'
        +'</svg>'
        +'<div style="font-size:15px;font-weight:600;opacity:.75">جاري تحضير لوحتك...</div></div>';
      document.body.appendChild(ov);
      requestAnimationFrame(function(){requestAnimationFrame(function(){ov.classList.add('animate');});});
      var start=Date.now();
      var iv=setInterval(function(){
        var err=document.getElementById('loginError');
        var scr=document.getElementById('loginScreen');
        var failed=err&&err.style.display!=='none'&&err.textContent;
        var done=scr&&(scr.style.display==='none'||!scr.offsetParent);
        if((failed||done)&&Date.now()-start>2300){clearInterval(iv);ov.remove();}
        if(Date.now()-start>12000){clearInterval(iv);ov.remove();}
      },200);
    },true);
  }
  if(document.readyState!=='loading')hook();else document.addEventListener('DOMContentLoaded',hook);
})();

/* Dark-mode logo in brand colors (white ECG, green runner), no text */
(function(){var src='data:image/png;base64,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';
function apply(){document.querySelectorAll('img.logo-dark').forEach(function(i){i.src=src;});}
if(document.readyState!=='loading')apply();else document.addEventListener('DOMContentLoaded',apply);
setTimeout(apply,800);})();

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
