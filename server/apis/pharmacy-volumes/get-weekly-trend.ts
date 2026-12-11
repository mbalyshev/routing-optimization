import { api, z, snowflake } from "@superblocksteam/sdk-api";

const HACKATHON_SNOWFLAKE = "dcf984a7-f407-413b-87c4-6592f5641b05";

const DailyRowSchema = z.object({
  ORDER_DAY: z.string(),
  DAY_LABEL: z.string(),
  TRADING_PARTNER_NUM: z.coerce.number(),
  TOTAL_ORDERS: z.coerce.number(),
  TOTAL_ITEMS: z.coerce.number(),
});

export default api({
  name: "GetWeeklyTrend",
  description: "Fetches 7-day daily order and item totals",
  integrations: {
    sf: snowflake(HACKATHON_SNOWFLAKE),
  },
  input: z.object({
    selectedDate: z.string().nullable(),
  }),
  output: z.object({
    daily: z.array(
      z.object({
        ORDER_DAY: z.string(),
        DAY_LABEL: z.string(),
        TRADING_PARTNER_NUM: z.number(),
        TOTAL_ORDERS: z.number(),
        TOTAL_ITEMS: z.number(),
      })
    ),
  }),
  async run(ctx, { selectedDate }) {
    const dateFilter = selectedDate
      ? `TO_DATE('${selectedDate}', 'YYYY-MM-DD')`
      : "CURRENT_DATE()";

    const daily = await ctx.integrations.sf.query(
      `SELECT
        DATE_TRUNC('day', oh.ORDER_DATE)::VARCHAR AS ORDER_DAY,
        TO_CHAR(oh.ORDER_DATE, 'DY MM/DD') AS DAY_LABEL,
        oh.TRADING_PARTNER_NUM,
        COUNT(DISTINCT oh.ORDER_NUM) AS TOTAL_ORDERS,
        COUNT(ol.ORDER_LINE_CREATION_DATETIME) AS TOTAL_ITEMS
      FROM VETSOURCE_FIVETRAN.EPOSTRX_DBO.ORDER_HEADER oh
      JOIN VETSOURCE_FIVETRAN.EPOSTRX_DBO.ORDER_LINES ol
        ON oh.ORDER_NUM = ol.ORDER_NUM
      WHERE oh.TRADING_PARTNER_NUM IN (604, 506, 507)
        AND oh.ORDER_DATE >= DATEADD(day, -6, ${dateFilter})
        AND oh.ORDER_DATE < DATEADD(day, 1, ${dateFilter})
      GROUP BY ORDER_DAY, DAY_LABEL, oh.TRADING_PARTNER_NUM
      ORDER BY ORDER_DAY, oh.TRADING_PARTNER_NUM`,
      DailyRowSchema,
      [],
      { label: "Fetch 7-day daily trend" }
    );

    return { daily };
  },
});
