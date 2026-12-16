# التحديثات الأمنية — لوحة أعضاء لجنة جودة الحياة

آخر تحديث: 2026-12-16

## 1) إصلاح زر تغيير كلمة السر للمشرفين والقيادة

**الخلل:**
- الزر `supPwBtn` في لوحة المشرفين ليس له معالج نقر، فلا يحدث شيء عند الضغط عليه.
- النافذة `openCredSetup` تدعم وضع `'super'` لكن لا أحد يستدعيه.
- الزر يظهر فقط عند `fo || sc`، و`sc` تكون `null` لمن لديهم صلاحية كل اللجان، فيبقى الزر مخفيًا عنهم.

**الإصلاح:** الصق الكود التالي في `index.html` مباشرة بعد السطر:

```js
if (pwBtn) pwBtn.addEventListener('click', () => { const m = me(); if (m) openCredSetup(m.name, 'change'); });
```

```js
const supPwBtn = document.getElementById('supPwBtn');
if (supPwBtn) {
  supPwBtn.addEventListener('click', () => {
    const key = isFounder() ? state.sUser : supAccKey();
    if (!key) { showToast('تغيير كلمة السر غير متاح لهذا الحساب'); return; }
    openCredSetup(key, 'super');
  });
  const showSupPw = () => {
    if ((isFounder() || supAccKey()) && supPwBtn.style.display !== 'flex') supPwBtn.style.display = 'flex';
  };
  new MutationObserver(showSupPw).observe(supPwBtn, { attributes: true, attributeFilter: ['style'] });
  showSupPw();
}
```

**بعد التطبيق:** كلمة سر القيادة تُحفظ في `state.superPw`، وكلمة سر المشرف في `state.supAcc[مفتاح المشرف].p`. يُطلب التحقق من كلمة السر الحالية، والجديدة 4 أحرف على الأقل مع التأكيد.

## 2) ملاحظة على نموذج الحماية

التحقق من الدخول وتخزين كلمات السر (بصيغة مجزّأة) يتمان داخل المتصفح (`localStorage`) وفي شيفرة الصفحة نفسها. أي شخص يفتح مصدر الصفحة يستطيع قراءة قيم التجزئة الافتراضية. هذا مناسب لواجهة داخلية خفيفة، لكنه لا يعدّ حماية حقيقية للبيانات الحساسة؛ الحماية الفعلية تتطلب تحققًا من جهة خادم.
