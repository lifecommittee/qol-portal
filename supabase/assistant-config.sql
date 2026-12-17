-- جدول إعدادات المساعد على الخادم فقط (مفتاح OpenRouter + حالة PKCE المؤقتة)
create table if not exists public.assistant_config (
  key text primary key,
  value text,
  expires_at timestamptz
);
alter table public.assistant_config enable row level security;
revoke all on public.assistant_config from anon, authenticated;
grant select, insert, update, delete on public.assistant_config to service_role;
-- ملاحظة: الأفضل مستقبلًا نقل المفتاح إلى سر البيئة OPENROUTER_API_KEY
-- (الدالة تعطيه الأولوية) وحذف صف openrouter_key من الجدول.
