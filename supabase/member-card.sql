-- رقم العضوية الثابت لبطاقة العضوية (QOL-0001).
-- شغّله مرة واحدة من Supabase > SQL Editor.
-- الأعضاء الحاليون يُرقَّمون حسب تاريخ إضافتهم، وكل عضو جديد يأخذ الرقم التالي تلقائيًا.
-- بدون هذا الملف تعمل البطاقة، لكن برقم مشتق من معرّف العضو مثل QOL-7F3A21.
begin;

alter table public.members add column if not exists card_no integer;

with o as (
  select id, row_number() over (order by is_demo, created_at, name, id) as n
  from public.members
)
update public.members m set card_no = o.n from o where o.id = m.id and m.card_no is null;

alter table public.members alter column card_no set not null;
alter table public.members add constraint members_card_no_key unique (card_no);
-- generated always: لا يقدر أي مستخدم يغيّر الرقم أو يختاره
alter table public.members alter column card_no add generated always as identity;
select setval(pg_get_serial_sequence('public.members', 'card_no'), (select coalesce(max(card_no), 0) + 1 from public.members), false);

commit;
