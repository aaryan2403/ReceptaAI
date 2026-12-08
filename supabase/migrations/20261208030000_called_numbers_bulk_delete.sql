-- Recepta Company Numbers: bulk delete and "Replace list" for called numbers.
-- New functions only. Do-not-call rows are never deleted (CRTC): they are skipped and counted.

create function public.cn_delete_called_numbers(p_ids bigint[]) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  n_deleted int; n_kept int;
begin
  if not recepta_private.is_company_numbers_admin() then raise exception 'Admin access required.'; end if;
  if p_ids is null or cardinality(p_ids) > 50000 then raise exception 'Choose at most 50,000 numbers.'; end if;
  select count(*) into n_kept from public.called_numbers where id = any(p_ids) and do_not_call;
  delete from public.called_numbers where id = any(p_ids) and not do_not_call;
  get diagnostics n_deleted = row_count;
  return jsonb_build_object('deleted', n_deleted, 'kept_do_not_call', n_kept);
end $$;
revoke all on function public.cn_delete_called_numbers(bigint[]) from public, anon;
grant execute on function public.cn_delete_called_numbers(bigint[]) to authenticated;

-- Removes every called number except do-not-call entries, then imports the new rows, in one
-- transaction: if the import fails, nothing is removed.
create function public.cn_replace_called_numbers(p_rows jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  n_deleted int; n_kept int; v_import jsonb;
begin
  if not recepta_private.is_company_numbers_admin() then raise exception 'Admin access required.'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 20000 then raise exception 'Send at most 20,000 rows.'; end if;
  select count(*) into n_kept from public.called_numbers where do_not_call;
  delete from public.called_numbers where not do_not_call;
  get diagnostics n_deleted = row_count;
  v_import := public.cn_import_called_numbers(p_rows);
  return v_import || jsonb_build_object('deleted', n_deleted, 'kept_do_not_call', n_kept);
end $$;
revoke all on function public.cn_replace_called_numbers(jsonb) from public, anon;
grant execute on function public.cn_replace_called_numbers(jsonb) to authenticated;
