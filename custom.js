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
    window.QOL = { ready: false };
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
    document.body.appendChild(btn);
    btn.onclick=function(){
      var ov=document.createElement('div');
      ov.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:9998;display:flex;align-items:flex-end;justify-content:center';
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
    form.addEventListener('submit',function(){
      if(document.getElementById('ecgLoader'))return;
var shapes=[
        '<path class="ecg-heart-path" d="M 278,42 C 278,34 268,28 260,33 C 252,38 253,50 262,59 L 278,74 L 294,59 C 303,50 304,38 296,33 C 288,28 278,34 278,42 Z" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/>',
        '<path class="ecg-heart-path" d="M 262,72 L 276,32 L 290,72 M 267,58 L 285,58 M 298,44 L 298,60 M 290,52 L 306,52" fill="none" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>',
        '<circle class="ecg-heart-path" cx="292" cy="30" r="7" fill="none" stroke-width="3.8"/><path class="ecg-heart-path" d="M 288,40 L 276,54 L 262,50 M 276,54 L 284,66 L 278,80 M 284,66 L 298,72 L 306,64 M 282,46 L 296,52 L 304,46" fill="none" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/>',
        '<circle class="ecg-heart-path" cx="278" cy="52" r="24" fill="none" stroke-width="3.8"/><path class="ecg-heart-path" d="M 266,62 C 272,70 284,70 290,62 M 268,46 L 268,48 M 288,46 L 288,48" fill="none" stroke-width="3.8" stroke-linecap="round"/>'
      ];
      var shape=shapes[Math.floor(Math.random()*shapes.length)];
      var ov=document.createElement('div');ov.id='ecgLoader';ov.className='ecg-loader active';
      ov.innerHTML='<div class="ecg-svg-wrap"><svg viewBox="0 0 340 110" width="100%" height="110" fill="none" style="overflow:visible">'
        +'<path class="ecg-trace" d="M 10,58 L 58,58 L 68,46 L 78,72 L 90,14 L 104,96 L 116,42 L 126,66 L 134,58 L 166,58 L 176,46 L 186,72 L 198,14 L 212,96 L 224,42 L 234,66 L 242,58 L 260,58" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>'
        +'<path class="ecg-heart-path" d="M 278,42 C 278,34 268,28 260,33 C 252,38 253,50 262,59 L 278,74 L 294,59 C 303,50 304,38 296,33 C 288,28 278,34 278,42 Z" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/></svg>'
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
