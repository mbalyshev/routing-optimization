import { api, z, snowflake } from "@superblocksteam/sdk-api";

const SNOWFLAKE_BASIC = "dcf984a7-f407-413b-87c4-6592f5641b05";

/* Northlake pharmacy = ePost trading partner 507 (ship-from location, not inventory/billing) */
const NLK_TRADING_PARTNER = 507;

/* Order statuses treated as shipped: 97 SHIPPED, 6/7 shipped with returned/replaced items */
const SHIPPED_ORDER_STATUSES = "6, 7, 97";
/* Line statuses treated as shipped: 3 SHIPPED, 11 SHIPPED BY PARTNER */
const SHIPPED_LINE_STATUSES = "3, 11";

/* Keep in sync with STATES in client/lib/nlk-shipping-utils.ts (AR and OK are travel states) */
const TARGET_STATES = [
  "AL", "AK", "AR", "ID", "IL", "IA", "KS", "KY", "LA", "MD", "MA",
  "MI", "MS", "NE", "NV", "OH", "OK", "OR", "TN", "TX", "VA", "WV",
];
const TARGET_STATE_SQL = TARGET_STATES.map((s) => `'${s}'`).join(", ");

const DateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

/* Ship dates are stored in Northlake local (Central) time; day boundaries use Pacific time */
const BASE_CTE = `
with params as (
    select ?::date as start_date
         , ?::date as end_date
)
, shipped_orders as (
    select oh.order_num                                                                       as order_num
         , to_date(convert_timezone('America/Chicago', 'America/Los_Angeles', b.ord_ship_date)) as ship_date_pt
         , b.ord_ship_date                                                                    as ship_datetime_local
         , b.csz_zip_num                                                                      as csz_zip_num
         , z.csz_zip_num                                                                      as zip_found
         , z.csz_zip_code                                                                     as zip_code
         , s.state_num                                                                        as state_num
         , s.state_code                                                                       as state_code
         , s.ctry_num                                                                         as ctry_num
    from vetsource_fivetran.epostrx_dbo.order_header oh
    join vetsource_fivetran.epostrx_dbo.order_billship b
        on b.order_num = oh.order_num
    cross join params p
    left join vetsource_fivetran.epostrx_dbo.city_state_zip z
        on z.csz_zip_num = b.csz_zip_num
    left join vetsource_fivetran.epostrx_dbo.states s
        on s.state_num = z.state_num
    where oh.trading_partner_num = ${NLK_TRADING_PARTNER}
      and oh.order_status_num in (${SHIPPED_ORDER_STATUSES})
      and b.ord_ship_date >= dateadd(day, -1, p.start_date)
      and b.ord_ship_date < dateadd(day, 2, p.end_date)
)
, in_range as (
    select so.*
    from shipped_orders so
    cross join params p
    where so.ship_date_pt between p.start_date and p.end_date
)`;

const DailyRowSchema = z.object({
  SHIP_DATE: z.string(),
  GRP: z.string(),
  ORDERS: z.coerce.number(),
  LINES: z.coerce.number(),
  UNITS: z.coerce.number(),
});

const IssueRowSchema = z.object({
  ORDER_NUM: z.coerce.string(),
  SHIP_DATE: z.string(),
  ISSUE: z.string(),
  ZIP_CODE: z.string().nullable(),
  STATE_CODE: z.string().nullable(),
  TOTAL_COUNT: z.coerce.number(),
});

const MAX_RANGE_DAYS = 800;
const ISSUE_LIMIT = 200;

export default api({
  name: "GetNlkStateShipments",
  description: "NLK shipped orders by ship-to state from Snowflake",
  integrations: {
    snowflake_basic: snowflake(SNOWFLAKE_BASIC),
  },
  input: z.object({
    startDate: DateString,
    endDate: DateString,
  }),
  output: z.object({
    daily: z.array(
      z.object({
        date: z.string(),
        group: z.string(),
        orders: z.number(),
        lines: z.number(),
        units: z.number(),
      })
    ),
    issues: z.array(
      z.object({
        orderNum: z.string(),
        shipDate: z.string(),
        issue: z.string(),
        zipCode: z.string().nullable(),
        stateCode: z.string().nullable(),
      })
    ),
    issueCount: z.number(),
  }),
  async run(ctx, { startDate, endDate }) {
    if (startDate > endDate) {
      throw new Error("Start date must be on or before end date");
    }
    const spanDays =
      (Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`)) / 86_400_000;
    if (spanDays > MAX_RANGE_DAYS) {
      throw new Error(`Date range is limited to ${MAX_RANGE_DAYS} days`);
    }

    /* One row per Pacific ship date and state group (target states, everything else = OTHER) */
    const dailySql = `${BASE_CTE}
, shipped_lines as (
    select ol.order_num                  as order_num
         , count(*)                      as lines
         , sum(ol.order_line_qty)        as units
    from vetsource_fivetran.epostrx_dbo.order_lines ol
    join in_range r
        on r.order_num = ol.order_num
    where ol.order_line_status_num in (${SHIPPED_LINE_STATUSES})
    group by ol.order_num
)
select to_char(r.ship_date_pt, 'YYYY-MM-DD')                                  as ship_date
     , iff(r.state_code in (${TARGET_STATE_SQL}), r.state_code, 'OTHER')      as grp
     , count(distinct r.order_num)                                            as orders
     , coalesce(sum(l.lines), 0)                                              as lines
     , coalesce(sum(l.units), 0)                                              as units
from in_range r
left join shipped_lines l
    on l.order_num = r.order_num
group by 1, 2
order by 1, 2`;

    /* NLK shipments whose ship-to state is blank, unknown, or outside the 50 states + DC */
    const issueSql = `${BASE_CTE}
select r.order_num::varchar                               as order_num
     , to_char(r.ship_date_pt, 'YYYY-MM-DD')              as ship_date
     , case
           when r.csz_zip_num is null then 'No ship-to zip on order'
           when r.zip_found is null then 'Zip not found in lookup'
           when r.state_num is null then 'State not found in lookup'
           when r.state_num = 999 then 'Undefined state'
           when r.ctry_num <> 1 then 'Non-US address'
           else 'US territory / military'
       end                                                as issue
     , r.zip_code                                         as zip_code
     , r.state_code                                       as state_code
     , count(*) over ()                                   as total_count
from in_range r
where r.state_num is null
   or r.state_num > 51
   or r.ctry_num <> 1
order by r.ship_date_pt desc, r.order_num
limit ${ISSUE_LIMIT}`;

    const params = [startDate, endDate];

    const [dailyRows, issueRows] = await Promise.all([
      ctx.integrations.snowflake_basic.query(dailySql, DailyRowSchema, params, {
        label: "NLK shipments by day and state",
        description: "Shipped NLK orders, Rx lines and units grouped by Pacific ship date and ship-to state",
      }),
      ctx.integrations.snowflake_basic.query(issueSql, IssueRowSchema, params, {
        label: "NLK shipments with unrecognized ship-to state",
        description: "Data-quality list of NLK shipments falling out of the state counts",
      }),
    ]);

    return {
      daily: dailyRows.map((r) => ({
        date: r.SHIP_DATE,
        group: r.GRP,
        orders: r.ORDERS,
        lines: r.LINES,
        units: r.UNITS,
      })),
      issues: issueRows.map((r) => ({
        orderNum: r.ORDER_NUM,
        shipDate: r.SHIP_DATE,
        issue: r.ISSUE,
        zipCode: r.ZIP_CODE,
        stateCode: r.STATE_CODE,
      })),
      issueCount: issueRows[0]?.TOTAL_COUNT ?? 0,
    };
  },
});
