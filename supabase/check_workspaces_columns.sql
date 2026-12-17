-- ============================================================
-- أسماء أعمدة workspaces الحقيقية في المشروع.
-- Prints the real columns of public.workspaces and which one is the primary
-- key, so no script has to guess that the table has an "id".
-- Read-only. Run it before any script that writes or deletes rows there.
-- ============================================================
select c.ordinal_position                                   as "#",
       c.column_name                                        as "العمود",
       c.data_type                                          as "النوع",
       case when c.is_nullable='NO' then 'لازم' else 'اختياري' end as "فاضي؟",
       coalesce((
         select 'PK'
           from information_schema.table_constraints tc
           join information_schema.key_column_usage k
             on k.constraint_name = tc.constraint_name
            and k.table_schema = tc.table_schema
            and k.table_name = tc.table_name
          where tc.table_schema='public' and tc.table_name='workspaces'
            and tc.constraint_type='PRIMARY KEY' and k.column_name=c.column_name
          limit 1), '')                                    as "مفتاح أساسي؟"
  from information_schema.columns c
 where c.table_schema='public' and c.table_name='workspaces'
 order by c.ordinal_position;

-- الأعمدة اللي عليها قيد فريد (اللي بيسمح بـon conflict)
select k.column_name as "عمود عليه unique", tc.constraint_type as "نوع القيد"
  from information_schema.table_constraints tc
  join information_schema.key_column_usage k
    on k.constraint_name = tc.constraint_name
   and k.table_schema = tc.table_schema
   and k.table_name = tc.table_name
 where tc.table_schema='public' and tc.table_name='workspaces'
   and tc.constraint_type in ('PRIMARY KEY','UNIQUE')
 order by 1, 2;
