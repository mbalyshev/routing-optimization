/*
 * Shared SQL + helpers for the Routing Optimization tab.
 *
 * Sources (all read-only, Snowflake):
 *   vetsource_fivetran.epostrx_dbo.order_header / order_billship / order_lines   shipped orders, ship date, lines
 *   vetsource_fivetran.epostrx_dbo.city_state_zip / states                       ship-to ZIP + state
 *   vetsource_fivetran.epostrx_dbo.e_script_msg_attributes / products            dispensed product per line
 *   analytics_production.core.inventory_picking_overstock                        daily on-hand by site + product
 * Routing priorities (ZIP3 -> PRIORITY_1..4, miles per site) are passed in from the
 * routing workbook until OPS.ROUTING_PRIORITY_ZIP3 exists in Snowflake.
 */

export const SITES = ["PDX", "HBG", "NLK", "ATL"] as const;
export type Site = (typeof SITES)[number];

/* ePost trading partner (ship-from pharmacy) per site */
export const SITE_TRADING_PARTNER: Record<Site, number> = { PDX: 604, HBG: 506, NLK: 507, ATL: 508 };

/* ATL's first shipment; before this date ATL is skipped when picking the preferred site */
export const ATL_OPEN_DATE = "2026-09-29";

/* Shipped statuses (same as the NLK report): orders 6/7/97, lines 3/11 */
export const SHIPPED_ORDER_STATUSES = "6, 7, 97";
export const SHIPPED_LINE_STATUSES = "3, 11";

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/*
 * Priorities arrive as "zip3|p1|p2|p3|p4|miPdx|miHbg|miNlk|miAtl;..." and are validated
 * here, then bound to Snowflake as a single JSON parameter (never interpolated).
 */
export function parsePriorities(raw: string): { json: string; count: number } {
  const rows: (string | number)[][] = [];
  const seen = new Set<string>();
  for (const chunk of raw.split(";")) {
    const line = chunk.trim();
    if (!line) continue;
    const f = line.split("|");
    if (f.length !== 9) throw new Error(`Bad priority row: ${line.slice(0, 40)}`);
    const [zip3, p1, p2, p3, p4, ...miles] = f;
    if (!/^\d{3}$/.test(zip3)) throw new Error(`Bad ZIP3 in priority list: ${zip3}`);
    const ranks = [p1, p2, p3, p4];
    if (!ranks.every((s) => (SITES as readonly string[]).includes(s)) || new Set(ranks).size !== 4) {
      throw new Error(`Priority sites for ZIP3 ${zip3} must be PDX, HBG, NLK and ATL in some order`);
    }
    const mi = miles.map(Number);
    if (!mi.every((m) => Number.isFinite(m) && m >= 0)) {
      throw new Error(`Bad mileage for ZIP3 ${zip3}`);
    }
    if (seen.has(zip3)) continue;
    seen.add(zip3);
    rows.push([zip3, p1, p2, p3, p4, ...mi]);
  }
  if (rows.length === 0) throw new Error("Routing priority list is empty");
  if (rows.length > 2000) throw new Error("Routing priority list is too large");
  return { json: JSON.stringify(rows), count: rows.length };
}

const TP_LIST = Object.values(SITE_TRADING_PARTNER).join(", ");

const miFor = (siteExpr: string) =>
  `decode(${siteExpr}, 'PDX', r.mi_pdx, 'HBG', r.mi_hbg, 'NLK', r.mi_nlk, 'ATL', r.mi_atl)`;

/*
 * Builds the CTE chain. Binds (in order): start_date, end_date, priorities JSON.
 * Ends with: order_eval (one row per order/root) and line_eval (lines of non-optimal orders).
 *   - Order = invoice root: split pieces share PARENT_ORDER_INVOICE_NUMBER; >1 site => Split
 *   - Ship day = ship datetime converted from site-local time to Pacific
 *   - Preferred site = PRIORITY_1 for the ZIP3, skipping ATL for orders placed before it opened
 *   - Inventory check uses the snapshot dated on the order date
 */
export function buildRoutingCte(snapLookbackDays: number): string {
  return `
with params as (
    select ?::date                as start_date
         , ?::date                as end_date
         , parse_json(?)          as prio_json
         , '${ATL_OPEN_DATE}'::date as atl_open
)
, prio as (
    select f.value[0]::varchar as zip3
         , f.value[1]::varchar as p1
         , f.value[2]::varchar as p2
         , f.value[3]::varchar as p3
         , f.value[4]::varchar as p4
         , f.value[5]::float   as mi_pdx
         , f.value[6]::float   as mi_hbg
         , f.value[7]::float   as mi_nlk
         , f.value[8]::float   as mi_atl
    from params p
       , lateral flatten(input => p.prio_json) f
)
, shipments as (
    select oh.order_num                                                                    as order_num
         , coalesce(nullif(trim(oh.parent_order_invoice_number), '')
                  , nullif(trim(oh.order_invoice_number), '')
                  , oh.order_num::varchar)                                                 as root
         , oh.order_date                                                                   as order_date
         , decode(oh.trading_partner_num, 604, 'PDX', 506, 'HBG', 507, 'NLK', 508, 'ATL')  as site
         , to_date(convert_timezone(
               decode(oh.trading_partner_num, 604, 'America/Los_Angeles', 507, 'America/Chicago', 'America/New_York')
             , 'America/Los_Angeles'
             , b.ord_ship_date))                                                           as ship_date_pt
         , z.csz_zip_code                                                                  as zip_raw
         , s.state_code                                                                    as state_code
    from vetsource_fivetran.epostrx_dbo.order_header oh
    join vetsource_fivetran.epostrx_dbo.order_billship b
        on b.order_num = oh.order_num
    cross join params p
    left join vetsource_fivetran.epostrx_dbo.city_state_zip z
        on z.csz_zip_num = b.csz_zip_num
    left join vetsource_fivetran.epostrx_dbo.states s
        on s.state_num = z.state_num
    where oh.trading_partner_num in (${TP_LIST})
      and oh.order_status_num in (${SHIPPED_ORDER_STATUSES})
      and b.ord_ship_date >= dateadd(day, -1, p.start_date)
      and b.ord_ship_date < dateadd(day, 2, p.end_date)
)
, in_range as (
    select sh.*
    from shipments sh
    cross join params p
    where sh.ship_date_pt between p.start_date and p.end_date
)
, orders as (
    select root                                             as root
         , min(order_num)                                   as order_num
         , count(distinct site)                             as site_count
         , min(site)                                        as site
         , listagg(distinct site, '+') within group (order by site) as sites
         , min(ship_date_pt)                                as ship_date
         , to_date(min(order_date))                         as order_date
         , min_by(zip_raw, order_num)                       as zip_raw
         , min_by(state_code, order_num)                    as state_code
    from in_range
    group by root
)
, zips as (
    select o.*
         , regexp_replace(coalesce(o.zip_raw, ''), '[^0-9]', '') as zip_digits
    from orders o
)
, ranked as (
    select z.*
         , case
               when length(z.zip_digits) = 9 then left(z.zip_digits, 5)
               when length(z.zip_digits) between 3 and 5 then lpad(z.zip_digits, 5, '0')
           end                                                         as zip5
         , pr.zip3                                                     as zip3
         , pr.zip3 is not null                                         as matched
         , (z.order_date < p.atl_open and z.site <> 'ATL')             as atl_closed
         , pr.p1, pr.p2, pr.p3, pr.p4
         , pr.mi_pdx, pr.mi_hbg, pr.mi_nlk, pr.mi_atl
         , case z.site when pr.p1 then 1 when pr.p2 then 2 when pr.p3 then 3 when pr.p4 then 4 end as raw_rank
         , case 'ATL' when pr.p1 then 1 when pr.p2 then 2 when pr.p3 then 3 when pr.p4 then 4 end  as atl_rank
    from zips z
    cross join params p
    left join prio pr
        on pr.zip3 = left(case
                              when length(z.zip_digits) = 9 then left(z.zip_digits, 5)
                              when length(z.zip_digits) between 3 and 5 then lpad(z.zip_digits, 5, '0')
                          end, 3)
)
, routed as (
    select r.*
         , iff(r.atl_closed and r.p1 = 'ATL', r.p2, r.p1)                                   as pref1
         , case when r.atl_closed and (r.p1 = 'ATL' or r.p2 = 'ATL') then r.p3 else r.p2 end as pref2
         , iff(r.atl_closed and r.atl_rank < r.raw_rank, r.raw_rank - 1, r.raw_rank)        as eff_rank
    from ranked r
)
, classified as (
    select r.*
         , case
               when r.site_count > 1 then 'Split'
               when not r.matched then 'Unmatched'
               when r.eff_rank = 1 then 'Optimal'
               when r.eff_rank = 2 then 'Acceptable'
               else 'Misrouted'
           end                                                                          as route_class
         , iff(r.site_count = 1 and r.matched, ${miFor("r.site")} - ${miFor("r.pref1")}, null) as excess_miles
         , iff(r.matched, ${miFor("r.pref1")}, null)                                     as pref1_miles
         , iff(r.site_count = 1 and r.matched, ${miFor("r.site")}, null)                  as actual_miles
    from routed r
)
, nonopt as (
    select root, pref1, order_date
    from classified
    where route_class in ('Acceptable', 'Misrouted')
)
, nonopt_lines as (
    select n.root                                               as root
         , n.pref1                                              as pref1
         , n.order_date                                         as order_date
         , l.order_num                                          as order_num
         , l.order_line_num                                     as order_line_num
         , l.order_line_qty                                     as qty
         , pd.prod_number                                       as prod_number
         , pd.prod_name                                         as prod_name
         , regexp_replace(pd.prod_number, '[A-Z]+$', '')        as base_code
    from nonopt n
    join in_range r
        on r.root = n.root
    join vetsource_fivetran.epostrx_dbo.order_lines l
        on l.order_num = r.order_num
    left join vetsource_fivetran.epostrx_dbo.e_script_msg_attributes e
        on e.e_script_msg_attribute_seq = l.e_script_msg_attribute_seq
    left join vetsource_fivetran.epostrx_dbo.products pd
        on pd.prod_id = e.dispensed_product_id
    where l.order_line_status_num in (${SHIPPED_LINE_STATUSES})
)
, snap as (
    select i.created_date                                                                  as created_date
         , decode(i.oracle_pharmacy_id, '10', 'PDX', '20', 'HBG', '30', 'NLK', '40', 'ATL') as site
         , i.product_vso_id                                                                as code
         , regexp_replace(i.product_vso_id, '[A-Z]+$', '')                                 as base_code
         , sum(i.on_hand_quantity)                                                         as oh
    from analytics_production.core.inventory_picking_overstock i
    cross join params p
    where i.created_date between dateadd(day, -${snapLookbackDays}, p.start_date) and p.end_date
      and i.oracle_pharmacy_id in ('10', '20', '30', '40')
      and i.product_vso_id is not null
    group by 1, 2, 3, 4
)
, snap_base as (
    select created_date, site, base_code, sum(oh) as oh
    from snap
    group by 1, 2, 3
)
, snap_days as (
    select distinct created_date, site from snap
)
, snap_universe as (
    select distinct created_date, base_code from snap
)
, line_eval as (
    select nl.*
         , coalesce(se.oh, sb.oh)                              as pref_oh
         , case
               when sd.site is null then 'Unknown'
               when nl.prod_number is null then 'Unknown'
               when su.base_code is null then 'Unknown'
               when coalesce(se.oh, sb.oh) is null then 'Not stocked'
               when coalesce(se.oh, sb.oh) < nl.qty then 'Out of stock'
               else 'Available'
           end                                                 as line_class
    from nonopt_lines nl
    left join snap_days sd
        on sd.created_date = nl.order_date and sd.site = nl.pref1
    left join snap se
        on se.created_date = nl.order_date and se.site = nl.pref1 and se.code = nl.prod_number
    left join snap_base sb
        on sb.created_date = nl.order_date and sb.site = nl.pref1 and sb.base_code = nl.base_code
    left join snap_universe su
        on su.created_date = nl.order_date and su.base_code = nl.base_code
)
, order_inv as (
    select root
         , case max(case line_class when 'Not stocked' then 4 when 'Out of stock' then 3 when 'Unknown' then 2 else 1 end)
               when 4 then 'Not stocked'
               when 3 then 'Out of stock'
               when 2 then 'Unknown'
               else 'Stock available'
           end as inv_class
    from line_eval
    group by root
)
, order_eval as (
    select c.*
         , iff(c.route_class in ('Acceptable', 'Misrouted'), coalesce(oi.inv_class, 'Unknown'), null) as inv_class
    from classified c
    left join order_inv oi
        on oi.root = c.root
)`;
}
