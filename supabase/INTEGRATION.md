# ربط qol-portal بـ Supabase

الموقع الحالي ثابت على GitHub Pages وكل بياناته في `localStorage`
(`qol_member_dashboard_state`) على جهاز كل مستخدم. هذه الخطة تنقله
تدريجيًا إلى Supabase بدون إعادة كتابة الصفحة.

- المشروع: `ipondoqbrhobwqquvzfn`
- الرابط: `https://ipondoqbrhobwqquvzfn.supabase.co`
- المخطط: `supabase/schema.sql` (17 جدولًا، RLS على الكل)
- طبقة الربط: `custom.js` في جذر المستودع

## 1. وسوم السكربت (أضفها في index.html قبل `</body>`)

```html
<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
<script src="custom.js"></script>
```

الأول يعرّف `window.supabase`، والثاني يعرّف `window.QOL`.
قبل النشر: الصق مفتاح **anon public** في `SUPABASE_ANON_KEY`
داخل `custom.js` (Dashboard > Project Settings > API Keys).
المفتاح عام وآمن للنشر لأن RLS هي الحماية؛ **لا تضع
`service_role` في الصفحة أبدًا**.

## 2. اتفاقية الأخطاء

كل دالة في `QOL` ترجع `{ data, error }` ولا ترمي استثناءات.
`error` إما `null` أو رسالة عربية جاهزة للعرض:

```js
const { data, error } = await QOL.login(username, password);
if (error) { showLoginError(error); return; }
// data = { profile, member, role }
```

## 3. ربط نموذج الدخول

النموذج الحالي: `#loginForm` وفيه `#loginName` و`#loginPass`
و`#loginError`، ومبدّل دور عضو/مشرف. في المعالج الحالي
(`loginForm.addEventListener('submit', ...)`) استبدل فحص
الهاشات المحلية بـ:

```js
const { data, error } = await QOL.login(loginName.value, loginPass.value);
if (error) { /* اعرض error في #loginError */ return; }
// الدور يأتي من الخادم، لا من مبدّل الواجهة:
state.role = data.role === 'member' ? 'member' : 'supervisor';
state.user = data.member ? data.member.name : data.profile.full_name;
if (data.profile.must_change_password) { /* اطلب تغيير كلمة المرور */ }
```

اسم المستخدم يتحول داخليًا إلى `username@qol.example`.
المبدّل يبقى شكليًا أو يُحذف؛ الصلاحية الحقيقية من
`profiles.role` (`member` / `supervisor` / `leader`) وتفرضها RLS،
فلا يمكن لعضو أن يمنح نفسه صلاحية مشرف من المتصفح.
حساب `Test` التجريبي لا يوجد في القاعدة — احذف مساره من الكود.

عند تحميل الصفحة: `await QOL.currentProfile()` يعيد الجلسة
إن وجدت (`data` = `null` يعني غير مسجل). الخروج: `QOL.logout()`.

## 4. النقل على مراحل

### المرحلة 1 — دخول + قراءة (بدون كسر أي شيء)
- الدخول والخروج عبر `QOL.login/logout/currentProfile`.
- نقاطي: `QOL.myPoints()` (مجموع سجل `points_ledger`).
- لوحة المتصدرين: `QOL.leaderboard()` من الـview الجاهز.
- الإعلانات والدليل والاستفتاءات والفرص:
  `QOL.announcements()`, `QOL.directory()`, `QOL.polls()`,
  `QOL.opportunities()`.
- يبقى `localStorage` مصدرًا لبقية الواجهة مؤقتًا، لكن لا يُعتمد
  عليه في الهوية أو النقاط.

### المرحلة 2 — الكتابة
- منح النقاط: `QOL.awardPoints(memberId, delta, reason)`
  (سجل لا يُعدَّل ولا يُحذف؛ التصحيح بسطر عكسي، حد 300/ساعة،
  لا منح للنفس، والمشرف داخل لجنته فقط).
- الكؤوس: `QOL.awardTrophy(memberId, trophyId, season)`.
- المقترحات: `QOL.submitSuggestion({title, description, anonymous})`
  وللزوار `QOL.submitGuestSuggestion(body, contact)`.
- التصويت: `QOL.vote(pollId, optionIndex)` — صوت واحد قابل للتغيير،
  والمجهول لا تراه القيادة. (نتائج المجهول التجميعية تحتاج
  view/RPC لاحقًا؛ غير مبنية بعد.)
- الاهتمام بالفرص: `QOL.expressInterest(opportunityId)`.
- بعدها يُستغنى عن `state.creds` و`state.supAcc` والهاشات
  المضمّنة (`SUPERS`, `ADMIN_H`, `DEMO_H`) نهائيًا.

## 5. خطوات يدوية متبقية (Dashboard)

1. تشغيل `supabase/schema.sql` مرة واحدة في SQL Editor، ثم فحص:
   `select tablename from pg_tables where schemaname='public' and not rowsecurity;`
   يجب أن يرجع صفر صفوف.
2. Authentication: تعطيل التسجيل العام، حد أدنى لكلمة المرور 10+،
   إنشاء الحسابات يدويًا بـ Auto Confirm وبإيميل `username@qol.example`
   (التريغر ينشئ `profiles` بدور عضو + سجل `members` تلقائيًا).
3. إنشاء حساب القيادة أولًا ثم ترقيته من SQL Editor:
   `update public.profiles set role='leader' where username='...';`
4. تفعيل التحقق بخطوتين (MFA) لحسابات القيادة ولحسابي
   Supabase وGitHub.
5. تشغيل Security Advisor ومراجعة النتائج (الـviewان
   `leaderboard` و`member_directory` مقصودان ومقيدان).
6. صندوق مقترحات الزوار مفتوح للعامة: إضافة CAPTCHA
   (Cloudflare Turnstile) قبل نشره.
7. الخطة المجانية بلا نسخ احتياطي قابل للتنزيل: تصدير JSON
   أسبوعيًا وحفظه خارج Supabase.
8. لصق مفتاح anon في `custom.js` ثم دفع `custom.js` ووسمي
   السكربت إلى GitHub.

## ملاحظات أمان

- لا أسرار في الصفحة بعد النقل: لا هاشات كلمات مرور ولا
  `service_role`. مفتاح anon وحده لا يمنح أي صلاحية فوق RLS.
- `guest_suggestions` إدخال فقط للعامة، والقراءة للقيادة؛
  الإدخال في `custom.js` بدون `.select()` عمدًا.
- أي عملية مرفوضة ترجع رسالة عربية عامة، والتفاصيل في
  Dashboard > Logs عند الحاجة.
