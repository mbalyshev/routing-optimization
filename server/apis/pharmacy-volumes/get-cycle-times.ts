import { api, z, snowflake } from "@superblocksteam/sdk-api";

const HACKATHON_SNOWFLAKE = "dcf984a7-f407-413b-87c4-6592f5641b05";

// Cycle time = Fill → Ship.
// "Filled today" = ORDER_MANUALFILL_DATETIME on the selected day, regardless of ORDER_DATE.
// Clock starts at 6:30 AM local open if the item was filled before then.
// DB timestamps are stored in local time (NTZ), so 6:30 is used directly.

const CycleTimeRowSchema = z.object({
  TRADING_PARTNER_NUM: z.coerce.number(),
  AVG_FILL_TO_SHIP_MINS: z.coerce.number().nullable(),
  MEDIAN_FILL_TO_SHIP_MINS: z.coerce.number().nullable(),
  MIN_FILL_TO_SHIP_MINS: z.coerce.number().nullable(),
  MAX_FILL_TO_SHIP_MINS: z.coerce.number().nullable(),
  ITEM_COUNT: z.coerce.number(),
});

const HourlyCycleSchema = z.object({
  TRADING_PARTNER_NUM: z.coerce.number(),
  HOUR_OF_DAY: z.coerce.number(),
  AVG_FILL_TO_SHIP_MINS: z.coerce.number().nullable(),
  ITEM_COUNT: z.coerce.number(),
});

export default api({
  name: "GetCycleTimes",
  description: "Fetches fill-to-ship cycle times with 6:30 AM open gate",
  integrations: {
    sf: snowflake(HACKATHON_SNOWFLAKE),
  },
  input: z.object({
    selectedDate: z.string().nullable(),
  }),
  output: z.object({
    summary: z.array(
      z.object({
        TRADING_PARTNER_NUM: z.number(),
        AVG_FILL_TO_SHIP_MINS: z.number().nullable(),
        MEDIAN_FILL_TO_SHIP_MINS: z.number().nullable(),
        MIN_FILL_TO_SHIP_MINS: z.number().nullable(),
        MAX_FILL_TO_SHIP_MINS: z.number().nullable(),
        ITEM_COUNT: z.number(),
      })
    ),
    hourly: z.array(
      z.object({
        TRADING_PARTNER_NUM: z.number(),
        HOUR_OF_DAY: z.number(),
        AVG_FILL_TO_SHIP_MINS: z.number().nullable(),
        ITEM_COUNT: z.number(),
      })
    ),
  }),
  async run(ctx, { selectedDate }) {
    const dateExpr = selectedDate
      ? `TO_DATE('${selectedDate}', 'YYYY-MM-DD')`
      : "CURRENT_DATE()";

    // 6:30 AM on the fill day (local time since DB stores NTZ timestamps)
    const openTime = `TIMESTAMPADD(minute, 6*60+30, DATE_TRUNC('day', ol.ORDER_MANUALFILL_DATETIME))`;

    // Filter by items FILLED on the selected day (not order date).
    // Items from prior orders that were filled today count.
    const cteSql = `
      WITH base AS (
        SELECT
          oh.TRADING_PARTNER_NUM,
          ol.ORDER_MANUALFILL_DATETIME,
          ol.ORDER_SHIPPACK_DATETIME,
          EXTRACT(hour FROM ol.ORDER_MANUALFILL_DATETIME) AS FILL_HOUR,
          DATEDIFF('minute',
            GREATEST(ol.ORDER_MANUALFILL_DATETIME, ${openTime}),
            ol.ORDER_SHIPPACK_DATETIME
          ) AS FILL_TO_SHIP_MINS
        FROM VETSOURCE_FIVETRAN.EPOSTRX_DBO.ORDER_HEADER oh
        JOIN VETSOURCE_FIVETRAN.EPOSTRX_DBO.ORDER_LINES ol
          ON oh.ORDER_NUM = ol.ORDER_NUM
        WHERE oh.TRADING_PARTNER_NUM IN (604, 506, 507)
          AND ol.ORDER_MANUALFILL_DATETIME >= ${dateExpr}
          AND ol.ORDER_MANUALFILL_DATETIME < DATEADD(day, 1, ${dateExpr})
          AND ol.ORDER_SHIPPACK_DATETIME IS NOT NULL
          AND ol.ORDER_SHIPPACK_DATETIME > ol.ORDER_MANUALFILL_DATETIME
      )`;

    const summary = await ctx.integrations.sf.query(
      `${cteSql}
      SELECT
        TRADING_PARTNER_NUM,
        ROUND(AVG(FILL_TO_SHIP_MINS)) AS AVG_FILL_TO_SHIP_MINS,
        ROUND(MEDIAN(FILL_TO_SHIP_MINS)) AS MEDIAN_FILL_TO_SHIP_MINS,
        MIN(FILL_TO_SHIP_MINS) AS MIN_FILL_TO_SHIP_MINS,
        MAX(FILL_TO_SHIP_MINS) AS MAX_FILL_TO_SHIP_MINS,
        COUNT(*) AS ITEM_COUNT
      FROM base
      WHERE FILL_TO_SHIP_MINS >= 0
      GROUP BY TRADING_PARTNER_NUM
      ORDER BY TRADING_PARTNER_NUM`,
      CycleTimeRowSchema,
      [],
      { label: "Fill-to-ship summary (items filled today, 6:30 AM gate)" }
    );

    const hourly = await ctx.integrations.sf.query(
      `${cteSql}
      SELECT
        TRADING_PARTNER_NUM,
        FILL_HOUR AS HOUR_OF_DAY,
        ROUND(AVG(FILL_TO_SHIP_MINS)) AS AVG_FILL_TO_SHIP_MINS,
        COUNT(*) AS ITEM_COUNT
      FROM base
      WHERE FILL_TO_SHIP_MINS >= 0
      GROUP BY TRADING_PARTNER_NUM, FILL_HOUR
      ORDER BY TRADING_PARTNER_NUM, FILL_HOUR`,
      HourlyCycleSchema,
      [],
      { label: "Hourly fill-to-ship (items filled today, 6:30 AM gate)" }
    );

    return { summary, hourly };
  },
});
