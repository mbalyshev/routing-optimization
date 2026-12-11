import { api, z, snowflake } from "@superblocksteam/sdk-api";
import { DATE_RE, buildRoutingCte, parsePriorities } from "./routing-sql.js";

const SNOWFLAKE_BASIC = "dcf984a7-f407-413b-87c4-6592f5641b05";

const MAX_RANGE_DAYS = 400;
const SNAP_LOOKBACK_DAYS = 30;
const PRODUCT_LIMIT = 400;
const UNMATCHED_LIMIT = 150;

/* One generic row shape so every aggregate comes back from a single statement (the CTE runs once) */
const RowSchema = z.object({
  KIND: z.string(),
  K1: z.string().nullable(),
  K2: z.string().nullable(),
  K3: z.string().nullable(),
  K4: z.string().nullable(),
  K5: z.string().nullable(),
  K6: z.string().nullable(),
  N1: z.coerce.number().nullable(),
  N2: z.coerce.number().nullable(),
  N3: z.coerce.number().nullable(),
});

const AggRow = z.object({
  month: z.string(),
  pref1: z.string().nullable(),
  site: z.string(),
  state: z.string().nullable(),
  routeClass: z.string(),
  invClass: z.string().nullable(),
  orders: z.number(),
  excessMiles: z.number(),
});

const ProductRow = z.object({
  pref1: z.string(),
  site: z.string(),
  invClass: z.string(),
  prodNumber: z.string(),
  prodName: z.string().nullable(),
  orders: z.number(),
  units: z.number(),
});

const UnmatchedRow = z.object({
  zip3: z.string(),
  state: z.string().nullable(),
  orders: z.number(),
});

const SnapCoverageRow = z.object({
  site: z.string(),
  firstDate: z.string().nullable(),
  lastDate: z.string().nullable(),
});

export default api({
  name: "GetRoutingSummary",
  description: "Routing optimization aggregates from Snowflake",
  integrations: {
    snowflake_basic: snowflake(SNOWFLAKE_BASIC),
  },
  input: z.object({
    startDate: z.string().regex(DATE_RE, "Use YYYY-MM-DD"),
    endDate: z.string().regex(DATE_RE, "Use YYYY-MM-DD"),
    priorities: z.string().min(1).max(200_000),
  }),
  output: z.object({
    agg: z.array(AggRow),
    products: z.array(ProductRow),
    unmatched: z.array(UnmatchedRow),
    snapCoverage: z.array(SnapCoverageRow),
    priorityCount: z.number(),
  }),
  async run(ctx, { startDate, endDate, priorities }) {
    if (startDate > endDate) throw new Error("Start date must be on or before end date");
    const spanDays =
      (Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`)) / 86_400_000;
    if (spanDays > MAX_RANGE_DAYS) throw new Error(`Date range is limited to ${MAX_RANGE_DAYS} days`);

    const prio = parsePriorities(priorities);

    const sql = `${buildRoutingCte(SNAP_LOOKBACK_DAYS)}
select 'agg'                                       as kind
     , to_char(date_trunc('month', ship_date), 'YYYY-MM') as k1
     , pref1                                       as k2
     , iff(site_count > 1, sites, site)            as k3
     , state_code                                  as k4
     , route_class                                 as k5
     , inv_class                                   as k6
     , count(*)                                    as n1
     , coalesce(sum(excess_miles), 0)              as n2
     , null::number                                as n3
from order_eval
group by 2, 3, 4, 5, 6, 7

union all

select * from (
    select 'product'
         , le.pref1
         , oe.site
         , le.line_class
         , le.prod_number
         , max(le.prod_name)
         , null
         , count(distinct le.root)
         , sum(le.qty)
         , null
    from line_eval le
    join order_eval oe
        on oe.root = le.root
    where le.line_class in ('Out of stock', 'Not stocked')
      and le.prod_number is not null
    group by le.pref1, oe.site, le.line_class, le.prod_number
    order by count(distinct le.root) desc
    limit ${PRODUCT_LIMIT}
)

union all

select * from (
    select 'unmatched'
         , coalesce(left(zip5, 3), 'blank')
         , max(state_code)
         , null, null, null, null
         , count(*)
         , null, null
    from order_eval
    where route_class = 'Unmatched'
    group by coalesce(left(zip5, 3), 'blank')
    order by count(*) desc
    limit ${UNMATCHED_LIMIT}
)

union all

select 'snapcov'
     , site
     , to_char(min(created_date), 'YYYY-MM-DD')
     , to_char(max(created_date), 'YYYY-MM-DD')
     , null, null, null
     , null, null, null
from snap_days
group by site`;

    const rows = await ctx.integrations.snowflake_basic.query(
      sql,
      RowSchema,
      [startDate, endDate, prio.json],
      {
        label: "Routing optimization aggregates",
        description:
          "Shipped orders classified against ZIP3 routing priority, with order-date inventory check at the preferred site",
      }
    );

    const agg: z.infer<typeof AggRow>[] = [];
    const products: z.infer<typeof ProductRow>[] = [];
    const unmatched: z.infer<typeof UnmatchedRow>[] = [];
    const snapCoverage: z.infer<typeof SnapCoverageRow>[] = [];

    for (const r of rows) {
      if (r.KIND === "agg") {
        agg.push({
          month: r.K1 ?? "",
          pref1: r.K2,
          site: r.K3 ?? "",
          state: r.K4,
          routeClass: r.K5 ?? "",
          invClass: r.K6,
          orders: r.N1 ?? 0,
          excessMiles: r.N2 ?? 0,
        });
      } else if (r.KIND === "product") {
        products.push({
          pref1: r.K1 ?? "",
          site: r.K2 ?? "",
          invClass: r.K3 ?? "",
          prodNumber: r.K4 ?? "",
          prodName: r.K5,
          orders: r.N1 ?? 0,
          units: r.N2 ?? 0,
        });
      } else if (r.KIND === "unmatched") {
        unmatched.push({ zip3: r.K1 ?? "blank", state: r.K2, orders: r.N1 ?? 0 });
      } else if (r.KIND === "snapcov") {
        snapCoverage.push({ site: r.K1 ?? "", firstDate: r.K2, lastDate: r.K3 });
      }
    }

    return { agg, products, unmatched, snapCoverage, priorityCount: prio.count };
  },
});
