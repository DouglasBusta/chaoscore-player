-- Apply after bustacraft-schema.sql. The API calls this as service_role only.
begin;

alter table public.bc_orders add column if not exists email_sent_at timestamptz;

create index if not exists bc_licenses_order_ref
  on public.bc_licenses (order_ref) where order_ref is not null;

create or replace function public.bc_fulfil_order(
  p_order_ref text, p_email text, p_products text[], p_amount_cents integer,
  p_provider text, p_codes text[]
)
returns table (product text, code text, email_sent_at timestamptz)
language plpgsql
set search_path = ''
as $$
declare
  purchase public.bc_orders%rowtype;
begin
  if coalesce(cardinality(p_products), 0) = 0
     or cardinality(p_products) is distinct from cardinality(p_codes) then
    raise exception 'Missing products or licence codes';
  end if;

  insert into public.bc_orders (order_ref, email, products, amount_cents, provider)
    values (p_order_ref, p_email, p_products, p_amount_cents, p_provider)
    on conflict (order_ref) do nothing;

  select o.* into strict purchase
    from public.bc_orders o where o.order_ref = p_order_ref for update;

  if lower(purchase.email) is distinct from p_email
     or not (purchase.products @> p_products and p_products @> purchase.products)
     or purchase.amount_cents is distinct from p_amount_cents
     or purchase.provider is distinct from p_provider then
    raise exception 'Order details differ from the original fulfilment';
  end if;

  insert into public.bc_licenses (code, product, email, source, order_ref)
    select item.licence_code, item.product_id, p_email, 'purchase', p_order_ref
    from unnest(p_products, p_codes) as item (product_id, licence_code)
    where not exists (
      select 1 from public.bc_licenses l
      where l.order_ref = p_order_ref and l.product = item.product_id
    );

  return query
    select l.product, l.code, purchase.email_sent_at
    from public.bc_licenses l
    where l.order_ref = p_order_ref and l.product = any(p_products)
    order by l.product;
end;
$$;

revoke all on function public.bc_fulfil_order(text, text, text[], integer, text, text[])
  from public, anon, authenticated;
grant execute on function public.bc_fulfil_order(text, text, text[], integer, text, text[])
  to service_role;

notify pgrst, 'reload schema';
commit;
