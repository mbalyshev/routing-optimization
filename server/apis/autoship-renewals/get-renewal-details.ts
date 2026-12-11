import { api, z, snowflake } from "@superblocksteam/sdk-api";
import { RENEWAL_EVENTS_CTE } from "./renewal-events-sql.js";

const SNOWFLAKE_BASIC = "dcf984a7-f407-413b-87c4-6592f5641b05";

const DateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

const DetailRowSchema = z.object({
  USER_ID: z.coerce.string().nullable(),
  PET_ID: z.coerce.string().nullable(),
  ORIG_RX: z.coerce.string(),
  SKU: z.string().nullable(),
  PRODUCT: z.string().nullable(),
  PHARMACY: z.string().nullable(),
  SPECIES: z.string().nullable(),
  EVENT_TYPE: z.string(),
  OUT_DATE: z.string(),
  REQUEST_DATE: z.string().nullable(),
  NEW_RX: z.coerce.string().nullable(),
  APPROVAL_DATE: z.string().nullable(),
  DAYS_TO_APPROVAL: z.coerce.number().nullable(),
  OUTCOME: z.string(),
  TOTAL_COUNT: z.coerce.number(),
});

const DetailOut = z.object({
  userId: z.string().nullable(),
  petId: z.string().nullable(),
  originalRx: z.string(),
  sku: z.string().nullable(),
  product: z.string().nullable(),
  pharmacy: z.string().nullable(),
  species: z.string().nullable(),
  eventType: z.string(),
  outDate: z.string(),
  requestDate: z.string().nullable(),
  newRx: z.string().nullable(),
  approvalDate: z.string().nullable(),
  daysToApproval: z.number().nullable(),
  outcome: z.string(),
});

const MAX_LIMIT = 10000;

export default api({
  name: "GetRenewalDetails",
  description: "Lists filtered autoship Rx renewal events from Snowflake",
  integrations: {
    snowflake_basic: snowflake(SNOWFLAKE_BASIC),
  },
  input: z.object({
    startDate: DateString,
    endDate: DateString,
    outcome: z.string().nullable(),
    pharmacy: z.string().nullable(),
    eventType: z.string().nullable(),
    search: z.string().nullable(),
    offset: z.number().int().min(0),
    limit: z.number().int().min(1).max(MAX_LIMIT),
  }),
  output: z.object({
    rows: z.array(DetailOut),
    totalCount: z.number(),
  }),
  async run(ctx, input) {
    if (input.startDate > input.endDate) {
      throw new Error("Start date must be on or before end date");
    }

    const search = input.search?.trim() ? input.search.trim() : null;

    /* All filter values are bound parameters, never interpolated */
    const sql = `${RENEWAL_EVENTS_CTE}
    select user_id                                   as user_id
         , pet_id                                    as pet_id
         , orig_rx                                   as orig_rx
         , sku                                       as sku
         , product_label                             as product
         , pharmacy                                  as pharmacy
         , species_label                             as species
         , event_type                                as event_type
         , to_char(out_date, 'YYYY-MM-DD')           as out_date
         , to_char(request_date, 'YYYY-MM-DD')       as request_date
         , new_rx                                    as new_rx
         , to_char(approval_date, 'YYYY-MM-DD')      as approval_date
         , days_to_approval                          as days_to_approval
         , outcome                                   as outcome
         , count(*) over ()                          as total_count
    from events_final
    where (?::varchar is null or outcome = ?)
      and (?::varchar is null or pharmacy = ?)
      and (?::varchar is null or event_type = ?)
      and (
            ?::varchar is null
         or user_id = ?
         or pet_id = ?
         or orig_rx = ?
         or new_rx = ?
         or upper(sku) = upper(?)
      )
    order by out_date desc, orig_rx
    limit ? offset ?`;

    const params = [
      input.startDate,
      input.endDate,
      input.outcome, input.outcome,
      input.pharmacy, input.pharmacy,
      input.eventType, input.eventType,
      search, search, search, search, search, search,
      input.limit,
      input.offset,
    ];

    const rows = await ctx.integrations.snowflake_basic.query(
      sql,
      DetailRowSchema,
      params,
      {
        label: "Autoship renewal detail rows",
        description: "Filtered event-level rows for the detail table / CSV export",
      }
    );

    return {
      totalCount: rows[0]?.TOTAL_COUNT ?? 0,
      rows: rows.map((r) => ({
        userId: r.USER_ID,
        petId: r.PET_ID,
        originalRx: r.ORIG_RX,
        sku: r.SKU,
        product: r.PRODUCT,
        pharmacy: r.PHARMACY,
        species: r.SPECIES,
        eventType: r.EVENT_TYPE,
        outDate: r.OUT_DATE,
        requestDate: r.REQUEST_DATE,
        newRx: r.NEW_RX,
        approvalDate: r.APPROVAL_DATE,
        daysToApproval: r.DAYS_TO_APPROVAL,
        outcome: r.OUTCOME,
      })),
    };
  },
});
