# مساعد البوابة الذكي
الطبقات: هوية ثابتة، استرجاع من معرفة البوابة، أدوات السيرفر (نقاط/فرص/استفتاءات)،
صلاحيات حسب الدور، حماية من حقن التعليمات وطلب البيانات الخاصة، كاش، وسجل أسئلة.

## الحالة (2026-12-17)
مفعّل بنموذج OpenRouter المجاني (`openrouter/free`). المفتاح مربوط مباشرة بالخادم
عبر OpenRouter OAuth PKCE ومحفوظ فقط في جدول `public.assistant_config`
(RLS مفعّل، بلا سياسات للعميل، صلاحيات service_role فقط). لا يوضع المفتاح في الكود أبدًا.
دالة `assistant` منشورة مع إيقاف Enforce JWT verification لأنها تتحقق من توكن
المستخدم بنفسها، ورابط PKCE محمي بـ state/verifier لمرة واحدة مع انتهاء صلاحية.
تم اختبارها فعليًا بسؤال عربي ورجعت إجابة من النموذج.

## إعادة الربط عند الحاجة
إما أضف السر `OPENROUTER_API_KEY` في Edge Function secrets (له الأولوية)،
أو كرّر ربط PKCE: أنشئ جدول `assistant_config` كما في كود الدالة، ضع صفّي
`pkce_state` و`pkce_verifier` بانتهاء قصير، امنح service_role فقط، ثم افتح
رابط `https://openrouter.ai/auth` بـ callback_url لدالة assistant و
code_challenge (S256) وstate وkey_label وlimit.
اختياري: شغّل `assistant-rag.sql` لقاعدة المعرفة المتجهية.
