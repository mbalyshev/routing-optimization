import { api, z, snowflake } from "@superblocksteam/sdk-api";

/*
 * Matches returned-package tracking numbers (from the returns archive) to the original
 * ePost shipment, its order lines and products.
 *
 * Sources (read-only, Snowflake):
 *   vetsource_fivetran.epostrx_dbo.order_billship   ORD_SHIP_TRACK_NUM (join key), ship date, carrier, ship-to, customer
 *   vetsource_fivetran.epostrx_dbo.order_header     order date, invoice, order total, ship-from site, return datetime
 *   vetsource_fivetran.epostrx_dbo.city_state_zip / states   ship-to ZIP + state
 *   vetsource_fivetran.epostrx_dbo.order_lines      qty + line amount per product
 *   vetsource_fivetran.epostrx_dbo.e_script_msg_attributes / products   dispensed product, RX / controlled flags
 *   vetsource_fivetran.epostrx_dbo.inventory        PROD_COST (cents) -> estimated COGS
 *   vetsource_fivetran.replicated_cloud_vs.ecorder  numeric ePost invoice = ECO_ID -> ECO_ECV_ID (Vetsource customer ID, home delivery)
 *   vetsource_fivetran.replicated_cloud_fulfillmentdb.fulfillment   'P'+ID invoice -> CLIENT_EXTERNAL_ID (retail partner client ID)
 *   Autoship: home delivery = ecorder.AUTOREFILL_ID is not null; retail = any fulfillmentitem.EXTERNAL_AUTOSHIP = true
 *
 * Tracking numbers are always bound as one JSON parameter per chunk (never interpolated).
 */

const SNOWFLAKE = "dcf984a7-f407-413b-87c4-6592f5641b05";
const CHUNK = 8000;
const CONCURRENCY = 3;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const KEY_RE = /^[A-Z0-9]{8,40}$/;

const num = z.coerce.number();
const numN = z.coerce.number().nullable();
const strN = z.string().nullable();

const OrderRow = z.object({
  t: z.string(),
  o: num,
  inv: strN,
  od: strN,
  sd: strN,
  site: z.string(),
  car: z.string(),
  st: strN,
  zip: strN,
  tot: numN,
  cid: strN,
  cn: strN,
  vid: strN,
  pcid: strN,
  au: strN,
});

const LineRow = z.object({ o: num, p: num, q: num, a: numN });

const ProductRow = z.object({
  id: num,
  num: strN,
  name: strN,
  rx: strN,
  dea: numN,
  cost: numN,
});

async function inBatches<T, R>(items: T[], size: number, fn: (batch: T[]) => Promise<R[]>): Promise<R[]> {
  const batches: T[][] = [];
  for (let i = 0; i < items.length; i += size) batches.push(items.slice(i, i + size));
  const out: R[] = [];
  for (let i = 0; i < batches.length; i += CONCURRENCY) {
    const results = await Promise.all(batches.slice(i, i + CONCURRENCY).map(fn));
    for (const r of results) out.push(...r);
  }
  return out;
}

const ORDERS_SQL = `
with keys as (
    select distinct f.value::varchar as track
    from table(flatten(input => parse_json(?))) f
)
select k.track                                                                         as "t"
     , b.order_num                                                                     as "o"
     , oh.order_invoice_number                                                         as "inv"
     , to_char(oh.order_date::date, 'YYYY-MM-DD')                                      as "od"
     , to_char(to_date(convert_timezone(
           decode(oh.trading_partner_num, 604, 'America/Los_Angeles', 507, 'America/Chicago', 'America/New_York')
         , 'America/Los_Angeles'
         , b.ord_ship_date)), 'YYYY-MM-DD')                                            as "sd"
     , coalesce(decode(oh.trading_partner_num, 604, 'PDX', 506, 'HBG', 507, 'NLK', 508, 'ATL')
              , 'Other (TP ' || oh.trading_partner_num || ')')                         as "site"
     , coalesce(nullif(upper(trim(b.shipper_method)), '')
              , case
                    when k.track like '1Z%' then 'UPS'
                    when regexp_like(k.track, '^9[2-5][0-9]{20,24}$') then 'USPS'
                    when regexp_like(k.track, '^[0-9]{12}$|^[0-9]{15}$') then 'FEDEX'
                    else 'Unknown'
                end)                                                                   as "car"
     , s.state_code                                                                    as "st"
     , left(regexp_replace(coalesce(z.csz_zip_code, ''), '[^0-9]', ''), 5)             as "zip"
     , oh.order_total_amount / 100                                                     as "tot"
     , b.order_payment_owner::varchar                                                  as "cid"
     , initcap(trim(coalesce(b.ord_ship_first_name, '') || ' ' || coalesce(b.ord_ship_last_name, ''))) as "cn"
     , e.eco_ecv_id::varchar                                                          as "vid"
     , f.client_external_id::varchar                                                   as "pcid"
     , case
           when e.eco_id is not null then iff(e.autorefill_id is not null, 'Y', 'N')
           when f.id is not null then iff(fa.autoship, 'Y', 'N')
       end                                                                             as "au"
from keys k
join vetsource_fivetran.epostrx_dbo.order_billship b
    on b.ord_ship_track_num = k.track
join vetsource_fivetran.epostrx_dbo.order_header oh
    on oh.order_num = b.order_num
left join vetsource_fivetran.epostrx_dbo.city_state_zip z
    on z.csz_zip_num = b.csz_zip_num
left join vetsource_fivetran.epostrx_dbo.states s
    on s.state_num = z.state_num
/* Home delivery: numeric invoice is the Vetsource order ID */
left join vetsource_fivetran.replicated_cloud_vs.ecorder e
    on regexp_like(oh.order_invoice_number, '^[0-9]+$')
   and e.eco_id = try_to_number(oh.order_invoice_number)
/* Retail eConnect: 'P' + fulfillment ID */
left join vetsource_fivetran.replicated_cloud_fulfillmentdb.fulfillment f
    on oh.order_invoice_number like 'P%'
   and f.id = try_to_number(substr(oh.order_invoice_number, 2))
left join (
    select fi.id, boolor_agg(coalesce(fi.external_autoship, false)) as autoship
    from vetsource_fivetran.replicated_cloud_fulfillmentdb.fulfillmentitem fi
    where not coalesce(fi._fivetran_deleted, false)
    group by 1
) fa
    on fa.id = f.id
where b.ord_ship_date >= ?::date
  and b.ord_ship_date < dateadd(day, 2, ?::date)
  and not coalesce(b._fivetran_deleted, false)
  and not coalesce(oh._fivetran_deleted, false)
`;

const LINES_SQL = `
with o as (
    select distinct f.value::number as order_num
    from table(flatten(input => parse_json(?))) f
)
select l.order_num                 as "o"
     , e.dispensed_product_id      as "p"
     , sum(l.order_line_qty)       as "q"
     , sum(l.order_line_total_amt) / 100 as "a"
from o
join vetsource_fivetran.epostrx_dbo.order_lines l
    on l.order_num = o.order_num
join vetsource_fivetran.epostrx_dbo.e_script_msg_attributes e
    on e.e_script_msg_attribute_seq = l.e_script_msg_attribute_seq
where l.order_line_creation_datetime >= dateadd(day, -60, ?::date)
  and e.dispensed_product_id is not null
  and not coalesce(l._fivetran_deleted, false)
group by 1, 2
`;

const PRODUCTS_SQL = `
with p as (
    select distinct f.value::number as prod_id
    from table(flatten(input => parse_json(?))) f
)
, cost as (
    select i.prod_id, median(nullif(i.prod_cost, 0)) / 100 as cost
    from vetsource_fivetran.epostrx_dbo.inventory i
    join p on p.prod_id = i.prod_id
    where i.trading_partner_num in (604, 506, 507, 508)
      and not coalesce(i._fivetran_deleted, false)
    group by 1
)
select pd.prod_id          as "id"
     , pd.prod_number      as "num"
     , coalesce(nullif(trim(pd.prod_name_desc), ''), pd.prod_name) as "name"
     , pd.prod_rx_required as "rx"
     , pd.prod_dea         as "dea"
     , c.cost              as "cost"
from p
join vetsource_fivetran.epostrx_dbo.products pd
    on pd.prod_id = p.prod_id
left join cost c
    on c.prod_id = pd.prod_id
`;

export default api({
  name: "GetReturnMatches",
  description: "Matches returned tracking numbers to ePost orders in Snowflake",
  integrations: {
    snowflake_basic: snowflake(SNOWFLAKE),
  },
  input: z.object({
    trackingKeys: z.array(z.string()).max(60000),
    minShipDate: z.string().regex(DATE_RE),
    maxShipDate: z.string().regex(DATE_RE),
  }),
  output: z.object({
    /* [tracking, orderNum, invoice, orderDate, shipDate, site, carrier, state, zip5, orderTotal, customerId, customerName, vetsourceCustomerId, partnerClientId, autoship (true/false/null = unknown)] */
    orders: z.array(
      z.tuple([
        z.string(),
        z.number(),
        z.string().nullable(),
        z.string().nullable(),
        z.string().nullable(),
        z.string(),
        z.string(),
        z.string().nullable(),
        z.string().nullable(),
        z.number().nullable(),
        z.string().nullable(),
        z.string().nullable(),
        z.string().nullable(),
        z.string().nullable(),
        z.boolean().nullable(),
      ])
    ),
    /* [orderNum, productId, qty, lineAmount] */
    lines: z.array(z.tuple([z.number(), z.number(), z.number(), z.number()])),
    products: z.array(
      z.object({
        id: z.number(),
        num: z.string(),
        name: z.string(),
        type: z.enum(["RX", "OTC", "RX/CS"]),
        cost: z.number().nullable(),
      })
    ),
    stats: z.object({ keys: z.number(), chunks: z.number(), ms: z.number() }),
  }),
  async run(ctx, { trackingKeys, minShipDate, maxShipDate }) {
    const started = Date.now();
    if (minShipDate > maxShipDate) throw new Error("minShipDate must be on or before maxShipDate");

    const keys = Array.from(new Set(trackingKeys.map((k) => k.trim().toUpperCase()).filter((k) => KEY_RE.test(k))));
    if (keys.length === 0) {
      return { orders: [], lines: [], products: [], stats: { keys: 0, chunks: 0, ms: 0 } };
    }

    const sf = ctx.integrations.snowflake_basic;

    const orders = await inBatches(keys, CHUNK, (batch) =>
      sf.query(ORDERS_SQL, OrderRow, [JSON.stringify(batch), minShipDate, maxShipDate], {
        label: "Match tracking numbers to ePost shipments",
      })
    );

    const orderNums = Array.from(new Set(orders.map((o) => o.o)));
    const lineRows = await inBatches(orderNums, 5000, (batch) =>
      sf.query(LINES_SQL, LineRow, [JSON.stringify(batch), minShipDate], {
        label: "Order lines for matched returns",
      })
    );

    const prodIds = Array.from(new Set(lineRows.map((l) => l.p)));
    const prodRows = await inBatches(prodIds, 5000, (batch) =>
      sf.query(PRODUCTS_SQL, ProductRow, [JSON.stringify(batch)], {
        label: "Products + cost for returned lines",
      })
    );

    const products = prodRows.map((p) => ({
      id: p.id,
      num: p.num ?? String(p.id),
      name: p.name ?? `Product ${p.id}`,
      type: (p.dea ?? 0) > 0 ? ("RX/CS" as const) : p.rx === "Y" ? ("RX" as const) : ("OTC" as const),
      cost: p.cost,
    }));

    const lines = lineRows.map((l) => [l.o, l.p, l.q, l.a ?? 0] as [number, number, number, number]);

    return {
      orders: orders.map(
        (o) =>
          [o.t, o.o, o.inv, o.od, o.sd, o.site, o.car, o.st, o.zip || null, o.tot, o.cid, o.cn || null, o.vid, o.pcid, o.au === null ? null : o.au === "Y"] as [
            string,
            number,
            string | null,
            string | null,
            string | null,
            string,
            string,
            string | null,
            string | null,
            number | null,
            string | null,
            string | null,
            string | null,
            string | null,
            boolean | null,
          ]
      ),
      lines,
      products,
      stats: { keys: keys.length, chunks: Math.ceil(keys.length / CHUNK), ms: Date.now() - started },
    };
  },
});
