import { api, z, snowflake } from "@superblocksteam/sdk-api";

/*
 * Outbound shipment counts by ship-from site, carrier and ship-to state for a date range.
 * Used as the denominator for "returns per 1,000 shipments" on the Returns Trend Analysis page.
 *
 * Sources (read-only, Snowflake):
 *   vetsource_fivetran.epostrx_dbo.order_billship   ship date, tracking number, carrier
 *   vetsource_fivetran.epostrx_dbo.order_header     ship-from site (trading partner)
 *   vetsource_fivetran.epostrx_dbo.city_state_zip / states   ship-to state
 * Carrier inference must stay in sync with get-return-matches.ts.
 */

const SNOWFLAKE = "dcf984a7-f407-413b-87c4-6592f5641b05";
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const Row = z.object({
  site: z.string(),
  car: z.string(),
  st: z.string().nullable(),
  n: z.coerce.number(),
});

const SQL = `
select coalesce(decode(oh.trading_partner_num, 604, 'PDX', 506, 'HBG', 507, 'NLK', 508, 'ATL')
              , 'Other (TP ' || oh.trading_partner_num || ')')                         as "site"
     , coalesce(nullif(upper(trim(b.shipper_method)), '')
              , case
                    when b.ord_ship_track_num like '1Z%' then 'UPS'
                    when regexp_like(b.ord_ship_track_num, '^9[2-5][0-9]{20,24}$') then 'USPS'
                    when regexp_like(b.ord_ship_track_num, '^[0-9]{12}$|^[0-9]{15}$') then 'FEDEX'
                    else 'Unknown'
                end)                                                                   as "car"
     , s.state_code                                                                    as "st"
     , count(*)                                                                        as "n"
from vetsource_fivetran.epostrx_dbo.order_billship b
join vetsource_fivetran.epostrx_dbo.order_header oh
    on oh.order_num = b.order_num
left join vetsource_fivetran.epostrx_dbo.city_state_zip z
    on z.csz_zip_num = b.csz_zip_num
left join vetsource_fivetran.epostrx_dbo.states s
    on s.state_num = z.state_num
where b.ord_ship_date >= ?::date
  and b.ord_ship_date < dateadd(day, 1, ?::date)
  and b.ord_ship_track_num is not null
  and upper(b.ord_ship_track_num) <> 'SHIPPED BY PARTNER'
  and not coalesce(b._fivetran_deleted, false)
  and not coalesce(oh._fivetran_deleted, false)
group by 1, 2, 3
`;

export default api({
  name: "GetShipmentBaseline",
  description: "Counts outbound shipments by site, carrier and state",
  integrations: {
    snowflake_basic: snowflake(SNOWFLAKE),
  },
  input: z.object({
    startDate: z.string().regex(DATE_RE),
    endDate: z.string().regex(DATE_RE),
  }),
  output: z.object({
    rows: z.array(Row),
  }),
  async run(ctx, { startDate, endDate }) {
    if (startDate > endDate) throw new Error("startDate must be on or before endDate");
    const rows = await ctx.integrations.snowflake_basic.query(SQL, Row, [startDate, endDate], {
      label: "Outbound shipments by site, carrier, state",
    });
    return { rows };
  },
});
