-- Wendyam public verification registry.
-- Run once in Supabase SQL Editor as the project owner.

create table if not exists public.wendyam_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.wendyam_documents (
  reference text primary key check (reference ~ '^WEN-[A-F0-9]{32}$'),
  document_type text not null check (document_type in ('invoice', 'receipt')),
  stage text not null check (stage in ('articles', 'transport')),
  mode text not null check (mode in ('individual', 'group')),
  amount numeric(14, 0) not null check (amount >= 0),
  party_count integer not null check (party_count between 1 and 60),
  status text not null check (status in ('to_pay', 'paid', 'cancelled')),
  issued_at timestamptz not null default now(),
  issued_by uuid not null references auth.users (id)
);

alter table public.wendyam_admins enable row level security;
alter table public.wendyam_documents enable row level security;
revoke all on public.wendyam_admins from public, anon, authenticated;
revoke all on public.wendyam_documents from public, anon, authenticated;

create or replace function public.is_wendyam_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.wendyam_admins a where a.user_id = auth.uid()
  );
$$;

revoke all on function public.is_wendyam_admin() from public;
grant execute on function public.is_wendyam_admin() to authenticated;

drop policy if exists "Wendyam admins can read their own membership" on public.wendyam_admins;
create policy "Wendyam admins can read their own membership"
  on public.wendyam_admins for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "Wendyam admins can read the document registry" on public.wendyam_documents;
create policy "Wendyam admins can read the document registry"
  on public.wendyam_documents for select to authenticated
  using (public.is_wendyam_admin());

drop policy if exists "Wendyam admins can issue documents" on public.wendyam_documents;
create policy "Wendyam admins can issue documents"
  on public.wendyam_documents for insert to authenticated
  with check (public.is_wendyam_admin() and issued_by = auth.uid());

grant select on public.wendyam_admins to authenticated;
grant select, insert on public.wendyam_documents to authenticated;
revoke all on public.wendyam_admins from anon;
revoke all on public.wendyam_documents from anon;

create or replace function public.verify_wendyam_document(p_reference text)
returns table (
  reference text,
  document_type text,
  stage text,
  mode text,
  amount numeric,
  party_count integer,
  status text,
  issued_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select d.reference, d.document_type, d.stage, d.mode, d.amount,
         d.party_count, d.status, d.issued_at
  from public.wendyam_documents d
  where d.reference = upper(trim(p_reference))
  limit 1;
$$;

revoke all on function public.verify_wendyam_document(text) from public;
grant execute on function public.verify_wendyam_document(text) to anon, authenticated;
