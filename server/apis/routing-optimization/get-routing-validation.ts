import { api, z, snowflake } from "@superblocksteam/sdk-api";
import { DATE_RE, buildRoutingCte, parsePriorities } from "./routing-sql.js";

const SNOWFLAKE_BASIC = "dcf984a7-f407-413b-87c4-6592f5641b05";

const SAMPLE_ORDERS = 5;
const SNAP_LOOKBACK_DAYS = 30;

const CountRow = z.object({
  ROUTE_CLASS: z.string(),
  ORDERS: z.coerce.number(),
});

const SampleRow = z.object({
  ORDER_NUM: z.coerce.string(),
  ORDER_DATE: z.string().nullable(),
  ZIP5: z.string().nullable(),
  STATE_CODE: z.string().nullable(),
  PREF1: z.string().nullable(),
  SITE: z.string().nullable(),
  ROUTE_CLASS: z.string(),
  INV_CLASS: z.string().nullable(),
  EXCESS_MILES: z.coerce.number().nullable(),
  PROD_NUMBER: z.string().nullable(),
  PROD_NAME: z.string().nullable(),
  QTY: z.coerce.number().nullable(),
  PREF_OH: z.coerce.number().nullable(),
  LINE_CLASS: z.string().nullable(),
});

export default api({
  name: "GetRoutingValidation",
  description: "One-day routing check with sample misrouted orders",
  integrations: {
    snowflake_basic: snowflake(SNOWFLAKE_BASIC),
  },
  input: z.object({
    day: z.string().regex(DATE_RE, "Use YYYY-MM-DD"),
    priorities: z.string().min(1).max(200_000),
  }),
  output: z.object({
    counts: z.array(z.object({ routeClass: z.string(), orders: z.number() })),
    samples: z.array(
      z.object({
        orderNum: z.string(),
        orderDate: z.string().nullable(),
        zip5: z.string().nullable(),
        state: z.string().nullable(),
        pref1: z.string().nullable(),
        site: z.string().nullable(),
        routeClass: z.string(),
        invClass: z.string().nullable(),
        excessMiles: z.number().nullable(),
        prodNumber: z.string().nullable(),
        prodName: z.string().nullable(),
        qty: z.number().nullable(),
        prefOnHand: z.number().nullable(),
        lineClass: z.string().nullable(),
      })
    ),
  }),
  async run(ctx, { day, priorities }) {
    const prio = parsePriorities(priorities);
    const cte = buildRoutingCte(SNAP_LOOKBACK_DAYS);
    const params = [day, day, prio.json];

    const countsSql = `${cte}
select route_class, count(*) as orders
from order_eval
group by route_class
order by orders desc`;

    /* Five misrouted orders with one row per line and the preferred-site on-hand used */
    const samplesSql = `${cte}
, picks as (
    select root
    from order_eval
    where route_class = 'Misrouted'
    order by hash(root)
    limit ${SAMPLE_ORDERS}
)
select oe.order_num::varchar                          as order_num
     , to_char(oe.order_date, 'YYYY-MM-DD')           as order_date
     , oe.zip5                                        as zip5
     , oe.state_code                                  as state_code
     , oe.pref1                                       as pref1
     , oe.site                                        as site
     , oe.route_class                                 as route_class
     , oe.inv_class                                   as inv_class
     , oe.excess_miles                                as excess_miles
     , le.prod_number                                 as prod_number
     , le.prod_name                                   as prod_name
     , le.qty                                         as qty
     , le.pref_oh                                     as pref_oh
     , le.line_class                                  as line_class
from picks pk
join order_eval oe
    on oe.root = pk.root
left join line_eval le
    on le.root = pk.root
order by oe.order_num, le.order_line_num`;

    const [counts, samples] = await Promise.all([
      ctx.integrations.snowflake_basic.query(countsSql, CountRow, params, {
        label: "Routing class counts for one day",
      }),
      ctx.integrations.snowflake_basic.query(samplesSql, SampleRow, params, {
        label: "Sample misrouted orders with line on-hand",
      }),
    ]);

    return {
      counts: counts.map((c) => ({ routeClass: c.ROUTE_CLASS, orders: c.ORDERS })),
      samples: samples.map((s) => ({
        orderNum: s.ORDER_NUM,
        orderDate: s.ORDER_DATE,
        zip5: s.ZIP5,
        state: s.STATE_CODE,
        pref1: s.PREF1,
        site: s.SITE,
        routeClass: s.ROUTE_CLASS,
        invClass: s.INV_CLASS,
        excessMiles: s.EXCESS_MILES,
        prodNumber: s.PROD_NUMBER,
        prodName: s.PROD_NAME,
        qty: s.QTY,
        prefOnHand: s.PREF_OH,
        lineClass: s.LINE_CLASS,
      })),
    };
  },
});
