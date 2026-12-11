/*
 * Shared SQL for the Autoship Renewals analysis.
 *
 * Builds one row per autoship prescription "out" event (refills exhausted or expired)
 * at PDX (604), HBG (506) and NLK (507), and classifies its renewal outcome.
 *
 * Bind parameters (positional, in order): start_date, end_date  (YYYY-MM-DD).
 * The text ends inside a WITH clause; callers append their own final SELECT
 * against the `events_final` CTE.
 */

export const PHARMACY_TPS_SQL = "604, 506, 507";

export const RENEWAL_EVENTS_CTE = `
with params as (
    select ?::date as start_date
         , ?::date as end_date
)

/* Demo / test sites to exclude (no per-account test flag exists) */
, demo_sites as (
    select s_id
    from vetsource_fivetran.replicated_cloud_vs.sites
    where is_demo_site::varchar in ('1', 'true', 'TRUE', 'Y')
      and s_id is not null
)

/*
 * Step 1a: refills exhausted.
 * The first dispensed fill that brought refills left to 0, for prescriptions that had
 * at least 1 refill authorized. We look back 2 years so a prescription that already ran
 * out before the window is not re-counted by a later fill inside the window.
 */
, exhausted_all as (
    select try_to_number(e.rx_number)       as rx_num
         , e.trading_partner_num            as tp
         , e.patient_pet_seq
         , e.written_product_id             as product_id
         , e.written_product                as product_name
         , e.vs_site_id
         , f.fill_dispense_date::date       as out_date
    from vetsource_fivetran.epostrx_dbo.e_script_msg_attributes e
    join vetsource_fivetran.epostrx_dbo.rx_fill_aux f
        on f.e_script_msg_attribute_seq = e.e_script_msg_attribute_seq
    cross join params p
    where e.trading_partner_num in (${PHARMACY_TPS_SQL})
      and e.rx_refills_left = 0
      and e.original_num_refills >= 1
      and try_to_number(e.rx_number) is not null
      and not coalesce(e._fivetran_deleted, false)
      and f.fill_dispense_date >= dateadd(year, -2, p.start_date)
      and f.fill_dispense_date < dateadd(day, 1, p.end_date)
    qualify row_number() over (partition by e.rx_number order by f.fill_dispense_date) = 1
)

, exhausted as (
    select x.*, 'Refills exhausted' as event_type
    from exhausted_all x
    cross join params p
    where x.out_date >= p.start_date
)

/*
 * Step 1b: expired.
 * Latest record per prescription whose expiration date falls in the window (and is not in
 * the future) while refills were still left. Excludes transferred (4) and cancelled (8).
 */
, rx_latest as (
    select try_to_number(e.rx_number)       as rx_num
         , e.trading_partner_num            as tp
         , e.patient_pet_seq
         , e.written_product_id             as product_id
         , e.written_product                as product_name
         , e.vs_site_id
         , e.rx_refills_left
         , e.original_num_refills
         , e.rx_status_code_num
         , e.rx_expiration_date::date       as expiration_date
    from vetsource_fivetran.epostrx_dbo.e_script_msg_attributes e
    cross join params p
    where e.trading_partner_num in (${PHARMACY_TPS_SQL})
      and try_to_number(e.rx_number) is not null
      and not coalesce(e._fivetran_deleted, false)
      and e.rx_expiration_date >= p.start_date
      and e.rx_expiration_date < dateadd(day, 1, p.end_date)
      and e.rx_expiration_date <= current_date()
    qualify row_number() over (partition by e.rx_number order by e.e_script_msg_attribute_seq desc) = 1
)

, expired as (
    select r.rx_num, r.tp, r.patient_pet_seq, r.product_id, r.product_name, r.vs_site_id
         , r.expiration_date as out_date
         , 'Expired' as event_type
    from rx_latest r
    where r.rx_refills_left > 0
      and r.original_num_refills >= 1
      and coalesce(r.rx_status_code_num, 0) not in (4, 8)
      and r.rx_num not in (select rx_num from exhausted_all)
)

, candidate_events as (
    select * from exhausted
    union all
    select * from expired
)

/* Step 2: autoship order items (home delivery) with the prescription they shipped on */
, autoship_items as (
    select i.ecoi_scr_id          as rx_num
         , o.eco_ecv_id           as user_id
         , i.ecoi_pet_id          as pet_id
         , i.ecoi_part_num        as sku
         , i.autorefill_item_id
         , o.eco_placed::date     as placed_date
         , o.eco_stat_code
    from vetsource_fivetran.replicated_cloud_vs.ecorderitem i
    join vetsource_fivetran.replicated_cloud_vs.ecorder o
        on o.eco_id = i.ecoi_eco_id
    cross join params p
    where i.autorefill_item_id is not null
      and i.ecoi_scr_id > 0
      and not coalesce(i._fivetran_deleted, false)
      and o.eco_placed >= dateadd(year, -3, p.start_date)
)

/* Earliest cancellation of the autoship item or its parent autoship */
, autoship_status as (
    select a.id as autorefill_item_id
         , nullif(
               least(
                   coalesce(a.datecanceled::date, '9999-12-31'::date)
                 , coalesce(ao.datecanceled::date, '9999-12-31'::date)
               )
             , '9999-12-31'::date
           ) as cancelled_date
    from vetsource_fivetran.replicated_cloud_vs.autorefill_item a
    left join vetsource_fivetran.replicated_cloud_vs.autorefill_order ao
        on ao.id = a.autorefill_order_id
)

/*
 * Step 3: keep events tied to an autoship that was active at the event date.
 * Uses the latest autoship item that shipped on the prescription on/before the event.
 */
, events as (
    select ce.*
         , ai.user_id
         , ai.pet_id
         , ai.sku
         , ai.autorefill_item_id
         , st.cancelled_date
    from candidate_events ce
    join autoship_items ai
        on ai.rx_num = ce.rx_num
       and ai.placed_date <= ce.out_date
    left join autoship_status st
        on st.autorefill_item_id = ai.autorefill_item_id
    where coalesce(ce.vs_site_id, -1) not in (select s_id from demo_sites)
      and (st.cancelled_date is null or st.cancelled_date >= ce.out_date)
    qualify row_number() over (
        partition by ce.rx_num
        order by ai.placed_date desc, ai.autorefill_item_id desc
    ) = 1
)

/*
 * Step 4: re-approval. A different prescription for the same user and pet, also on autoship,
 * written on/after the event with at least 1 refill. Same SKU ranks first; same ePost
 * product with a different SKU is the "equivalent product" fallback.
 */
, reapproval_candidates as (
    select ev.rx_num
         , ai2.rx_num                     as new_rx_num
         , e2.written_date::date          as approval_date
         , iff(ai2.sku = ev.sku, 1, 2)    as match_rank
    from events ev
    join autoship_items ai2
        on ai2.user_id = ev.user_id
       and ai2.pet_id = ev.pet_id
       and ai2.rx_num <> ev.rx_num
    join vetsource_fivetran.epostrx_dbo.e_script_msg_attributes e2
        on try_to_number(e2.rx_number) = ai2.rx_num
    where (ai2.sku = ev.sku or e2.written_product_id = ev.product_id)
      and e2.original_num_refills > 0
      and e2.written_date::date >= ev.out_date
      and e2.written_date::date <= current_date()
      and not coalesce(e2._fivetran_deleted, false)
)

, reapproval as (
    select *
    from reapproval_candidates
    qualify row_number() over (
        partition by rx_num
        order by match_rank, approval_date, new_rx_num
    ) = 1
)

/* Step 5: other outcome signals */
, denial as (
    select ev.rx_num, min(d.denial_date::date) as denial_date
    from events ev
    join vetsource_fivetran.replicated_cloud_vs.denied_order_item d
        on d.autorefill_item_id = ev.autorefill_item_id
       and d.denial_date::date >= ev.out_date
    where not coalesce(d._fivetran_deleted, false)
    group by ev.rx_num
)

/*
 * Pending = an order for the same autoship item currently awaiting vet approval (status W),
 * placed on/after the event. Read from raw order items because orders awaiting approval
 * usually have no prescription attached yet (ecoi_scr_id = 0).
 */
, pending as (
    select distinct ev.rx_num
    from events ev
    join vetsource_fivetran.replicated_cloud_vs.ecorderitem i3
        on i3.autorefill_item_id = ev.autorefill_item_id
    join vetsource_fivetran.replicated_cloud_vs.ecorder o3
        on o3.eco_id = i3.ecoi_eco_id
    where o3.eco_stat_code = 'W'
      and o3.eco_placed::date >= ev.out_date
      and not coalesce(i3._fivetran_deleted, false)
)

/* Renewal request = ePost outbound fax for the original Rx, from 30 days before the event */
, request as (
    select ev.rx_num, min(q.datetime_sent::date) as request_date
    from events ev
    join vetsource_fivetran.epostrx_dbo.outbound_fax_queue q
        on try_to_number(q.rx_number) = ev.rx_num
       and q.datetime_sent::date >= dateadd(day, -30, ev.out_date)
    group by ev.rx_num
)

/* Step 6: one classified row per event */
, events_final as (
    select ev.user_id::varchar                         as user_id
         , ev.pet_id::varchar                          as pet_id
         , ev.rx_num::varchar                          as orig_rx
         , ev.sku
         , coalesce(ev.product_name, ev.sku, 'Unknown') as product_label
         , case ev.tp
               when 604 then 'PDX'
               when 506 then 'HBG'
               when 507 then 'NLK'
           end                                         as pharmacy
         , coalesce(sp.species_desc, 'Unknown')        as species_label
         , ev.event_type
         , ev.out_date
         , to_char(date_trunc('month', ev.out_date), 'YYYY-MM') as out_month
         , rq.request_date
         , ra.new_rx_num::varchar                      as new_rx
         , ra.approval_date
         , datediff(day, ev.out_date, ra.approval_date) as days_to_approval
         , dn.denial_date
         , ev.cancelled_date
         , case
               when ra.match_rank = 1 then 'Re-approved, same SKU'
               when ra.match_rank = 2 then 'Re-approved, equivalent product'
               when dn.denial_date is not null then 'Denied'
               when pd.rx_num is not null then 'Still pending'
               when ev.cancelled_date is not null then 'Autoship cancelled'
               when rq.request_date is not null then 'Request sent, no response'
               else 'No renewal request found'
           end                                         as outcome
    from events ev
    left join reapproval ra on ra.rx_num = ev.rx_num
    left join denial dn on dn.rx_num = ev.rx_num
    left join pending pd on pd.rx_num = ev.rx_num
    left join request rq on rq.rx_num = ev.rx_num
    left join vetsource_fivetran.epostrx_dbo.patient_pets pp
        on pp.patient_pet_seq = ev.patient_pet_seq
    left join vetsource_fivetran.epostrx_dbo.species sp
        on sp.species_num = pp.species_num
)
`;
