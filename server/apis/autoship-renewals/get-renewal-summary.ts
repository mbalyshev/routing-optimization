import { api, z, snowflake } from "@superblocksteam/sdk-api";
import { RENEWAL_EVENTS_CTE } from "./renewal-events-sql.js";

const SNOWFLAKE_BASIC = "dcf984a7-f407-413b-87c4-6592f5641b05";

const DateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

/* One aggregated row per dimension value (long format) */
const AggRowSchema = z.object({
  DIM: z.string(),
  LABEL: z.string().nullable(),
  EVENTS: z.coerce.number(),
  USERS: z.coerce.number(),
  REAPPROVED_EVENTS: z.coerce.number(),
  REAPPROVED_USERS: z.coerce.number(),
  SAME_SKU_EVENTS: z.coerce.number(),
  EQUIVALENT_EVENTS: z.coerce.number(),
  MEDIAN_DAYS: z.coerce.number().nullable(),
  AVG_DAYS: z.coerce.number().nullable(),
});

const AggOut = z.object({
  label: z.string(),
  events: z.number(),
  users: z.number(),
  reapprovedEvents: z.number(),
  reapprovedUsers: z.number(),
  sameSkuEvents: z.number(),
  equivalentEvents: z.number(),
  medianDays: z.number().nullable(),
  avgDays: z.number().nullable(),
});

type AggRow = z.infer<typeof AggRowSchema>;

/* Shared aggregate column list; re-approved = either re-approval outcome */
const AGG_COLS = `
      count(*)                                                        as events
    , count(distinct user_id)                                         as users
    , count_if(outcome like 'Re-approved%')                           as reapproved_events
    , count(distinct iff(outcome like 'Re-approved%', user_id, null)) as reapproved_users
    , count_if(outcome = 'Re-approved, same SKU')                     as same_sku_events
    , count_if(outcome = 'Re-approved, equivalent product')           as equivalent_events
    , median(days_to_approval)                                        as median_days
    , round(avg(days_to_approval), 1)                                 as avg_days`;

export default api({
  name: "GetRenewalSummary",
  description: "Aggregates autoship Rx renewal outcomes from Snowflake",
  integrations: {
    snowflake_basic: snowflake(SNOWFLAKE_BASIC),
  },
  input: z.object({
    startDate: DateString,
    endDate: DateString,
  }),
  output: z.object({
    kpis: AggOut,
    byOutcome: z.array(AggOut),
    byEventType: z.array(AggOut),
    byMonth: z.array(AggOut),
    byPharmacy: z.array(AggOut),
    bySpecies: z.array(AggOut),
    byProduct: z.array(AggOut),
  }),
  async run(ctx, { startDate, endDate }) {
    if (startDate > endDate) {
      throw new Error("Start date must be on or before end date");
    }

    /* Run the event pipeline once and return every breakdown in a single result set */
    const sql = `${RENEWAL_EVENTS_CTE}
    select 'kpi' as dim, 'All' as label, ${AGG_COLS}
    from events_final

    union all
    select 'outcome', outcome, ${AGG_COLS}
    from events_final group by outcome

    union all
    select 'event_type', event_type, ${AGG_COLS}
    from events_final group by event_type

    union all
    select 'month', out_month, ${AGG_COLS}
    from events_final group by out_month

    union all
    select 'pharmacy', pharmacy, ${AGG_COLS}
    from events_final group by pharmacy

    union all
    select 'species', species_label, ${AGG_COLS}
    from events_final group by species_label

    /* Top 25 products by event volume */
    union all
    select * from (
        select 'product' as dim, product_label as label, ${AGG_COLS}
        from events_final group by product_label
        order by events desc
        limit 25
    )`;

    const rows = await ctx.integrations.snowflake_basic.query(
      sql,
      AggRowSchema,
      [startDate, endDate],
      {
        label: "Autoship renewal summary",
        description: "Out-of-refills/expired autoship Rx events and renewal outcomes, all breakdowns",
      }
    );

    const toOut = (r: AggRow) => ({
      label: r.LABEL ?? "Unknown",
      events: r.EVENTS,
      users: r.USERS,
      reapprovedEvents: r.REAPPROVED_EVENTS,
      reapprovedUsers: r.REAPPROVED_USERS,
      sameSkuEvents: r.SAME_SKU_EVENTS,
      equivalentEvents: r.EQUIVALENT_EVENTS,
      medianDays: r.MEDIAN_DAYS,
      avgDays: r.AVG_DAYS,
    });

    const pick = (dim: string) =>
      rows.filter((r) => r.DIM === dim).map(toOut);

    const kpiRow = rows.find((r) => r.DIM === "kpi");
    const kpis = kpiRow
      ? toOut(kpiRow)
      : {
          label: "All",
          events: 0,
          users: 0,
          reapprovedEvents: 0,
          reapprovedUsers: 0,
          sameSkuEvents: 0,
          equivalentEvents: 0,
          medianDays: null,
          avgDays: null,
        };

    return {
      kpis,
      byOutcome: pick("outcome"),
      byEventType: pick("event_type"),
      byMonth: pick("month").sort((a, b) => a.label.localeCompare(b.label)),
      byPharmacy: pick("pharmacy").sort((a, b) => b.events - a.events),
      bySpecies: pick("species").sort((a, b) => b.events - a.events),
      byProduct: pick("product").sort((a, b) => b.events - a.events),
    };
  },
});
