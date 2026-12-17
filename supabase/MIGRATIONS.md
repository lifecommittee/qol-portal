# ترتيب ملفات قاعدة البيانات
شغّلها بهذا الترتيب عند إعادة بناء القاعدة من الصفر:
1. `schema.sql` — الجداول والسياسات والبذرة
2. `policies.sql` — سياسات RLS الإضافية
3. `fixes.sql` — إصلاحات الأمان
4. `username-login.sql` — دالة `login_email`
5. `first-login-username.sql` — السماح بتغيير اليوزر عند أول دخول
6. `assistant-config.sql` — جدول إعدادات المساعد (خادم فقط)
7. `assistant-usage.sql` — جدول حدود استخدام المساعد
8. `assistant-rag.sql` — اختياري: قاعدة معرفة متجهية (غير مفعّلة)
