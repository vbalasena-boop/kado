-- L'API Supabase (extension safeupdate) refuse un DELETE sans WHERE : la tâche
-- quotidienne échouait et le cache des statistiques admin restait figé.
-- Seul le DELETE change par rapport à la migration 0088.
create or replace function public.refresh_admin_stats()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  with totals as (
    select count(*)::bigint as plays_total,
           count(*) filter (where play_type = 'instagram')::bigint as insta,
           count(*) filter (where play_type = 'review')::bigint as review,
           count(*) filter (where not coalesce(is_losing, prize_label ilike '%rien%', false))::bigint as won,
           count(*) filter (where redeemed_at is not null)::bigint as redeemed
      from public.plays
    union all
    select coalesce(sum(plays_total), 0), coalesce(sum(insta), 0),
           coalesce(sum(review), 0), coalesce(sum(won), 0), coalesce(sum(redeemed), 0)
      from public.play_monthly_archive
  )
  insert into public.admin_stats_cache (id, plays_total, insta, review, won, redeemed, refreshed_at)
  select 1, sum(plays_total), sum(insta), sum(review), sum(won), sum(redeemed), now()
    from totals
  on conflict (id) do update set
    plays_total = excluded.plays_total,
    insta = excluded.insta,
    review = excluded.review,
    won = excluded.won,
    redeemed = excluded.redeemed,
    refreshed_at = excluded.refreshed_at;

  delete from public.business_play_totals where business_id is not null;
  insert into public.business_play_totals (business_id, plays)
  select business_id, sum(plays)::bigint
    from (
      select business_id, count(*)::bigint as plays
        from public.plays group by business_id
      union all
      select business_id, sum(plays_total)
        from public.play_monthly_archive group by business_id
    ) all_plays
   group by business_id;
end;
$$;
revoke all on function public.refresh_admin_stats() from public, anon, authenticated;
grant execute on function public.refresh_admin_stats() to service_role;
