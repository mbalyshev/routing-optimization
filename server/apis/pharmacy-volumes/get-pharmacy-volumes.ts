import { api, z, snowflake } from "@superblocksteam/sdk-api";

const HACKATHON_SNOWFLAKE = "dcf984a7-f407-413b-87c4-6592f5641b05";

const HourlyRowSchema = z.object({
  HOUR_OF_DAY: z.coerce.number(),
  TRADING_PARTNER_NUM: z.coerce.number(),
  HOURLY_ORDERS: z.coerce.number(),
  HOURLY_ITEMS: z.coerce.number(),
});

const HistoricalDaySchema = z.object({
  ORDER_DAY: z.string(),
  TRADING_PARTNER_NUM: z.coerce.number(),
  TOTAL_ORDERS: z.coerce.number(),
  TOTAL_ITEMS: z.coerce.number(),
});

const HistoricalHourlySchema = z.object({
  HOUR_OF_DAY: z.coerce.number(),
  TRADING_PARTNER_NUM: z.coerce.number(),
  AVG_ORDERS: z.coerce.number(),
  AVG_ITEMS: z.coerce.number(),
});

export default api({
  name: "GetPharmacyVolumes",
  description: "Fetches hourly pharmacy volumes from Snowflake",
  integrations: {
    sf: snowflake(HACKATHON_SNOWFLAKE),
  },
  input: z.object({
    selectedDate: z.string().nullable(),
  }),
  output: z.object({
    hourlyData: z.array(
      z.object({
        HOUR_OF_DAY: z.number(),
        TRADING_PARTNER_NUM: z.number(),
        HOURLY_ORDERS: z.number(),
        HOURLY_ITEMS: z.number(),
      })
    ),
    historicalDailyTotals: z.array(
      z.object({
        ORDER_DAY: z.string(),
        TRADING_PARTNER_NUM: z.number(),
        TOTAL_ORDERS: z.number(),
        TOTAL_ITEMS: z.number(),
      })
    ),
    historicalHourlyAvg: z.array(
      z.object({
        HOUR_OF_DAY: z.number(),
        TRADING_PARTNER_NUM: z.number(),
        AVG_ORDERS: z.number(),
        AVG_ITEMS: z.number(),
      })
    ),
    currentHourUTC: z.number(),
    queryDate: z.string(),
  }),
  async run(ctx, { selectedDate }) {
    const dateFilter = selectedDate
      ? `TO_DATE('${selectedDate}', 'YYYY-MM-DD')`
      : "CURRENT_DATE()";

    // 1. Get hourly data for the selected (or current) date
    const hourlyData = await ctx.integrations.sf.query(
      `SELECT
        EXTRACT(hour FROM oh.ORDER_DATE) as HOUR_OF_DAY,
        oh.TRADING_PARTNER_NUM,
        COUNT(DISTINCT oh.ORDER_NUM) as HOURLY_ORDERS,
        COUNT(ol.ORDER_LINE_CREATION_DATETIME) as HOURLY_ITEMS
      FROM VETSOURCE_FIVETRAN.EPOSTRX_DBO.ORDER_HEADER oh
      JOIN VETSOURCE_FIVETRAN.EPOSTRX_DBO.ORDER_LINES ol
        ON oh.ORDER_NUM = ol.ORDER_NUM
      WHERE oh.TRADING_PARTNER_NUM IN (604, 506, 507)
        AND oh.ORDER_DATE >= ${dateFilter}
        AND oh.ORDER_DATE < DATEADD(day, 1, ${dateFilter})
      GROUP BY HOUR_OF_DAY, oh.TRADING_PARTNER_NUM
      ORDER BY HOUR_OF_DAY, oh.TRADING_PARTNER_NUM`,
      HourlyRowSchema,
      [],
      { label: "Fetch hourly pharmacy volumes" }
    );

    // 2. Get historical same-weekday daily totals (last 4 weeks)
    const historicalDailyTotals = await ctx.integrations.sf.query(
      `SELECT
        DATE_TRUNC('day', oh.ORDER_DATE)::VARCHAR as ORDER_DAY,
        oh.TRADING_PARTNER_NUM,
        COUNT(DISTINCT oh.ORDER_NUM) as TOTAL_ORDERS,
        COUNT(ol.ORDER_LINE_CREATION_DATETIME) as TOTAL_ITEMS
      FROM VETSOURCE_FIVETRAN.EPOSTRX_DBO.ORDER_HEADER oh
      JOIN VETSOURCE_FIVETRAN.EPOSTRX_DBO.ORDER_LINES ol
        ON oh.ORDER_NUM = ol.ORDER_NUM
      WHERE oh.TRADING_PARTNER_NUM IN (604, 506, 507)
        AND oh.ORDER_DATE >= DATEADD(week, -4, ${dateFilter})
        AND oh.ORDER_DATE < ${dateFilter}
        AND DAYOFWEEK(oh.ORDER_DATE) = DAYOFWEEK(${dateFilter})
      GROUP BY ORDER_DAY, oh.TRADING_PARTNER_NUM
      ORDER BY ORDER_DAY`,
      HistoricalDaySchema,
      [],
      { label: "Fetch historical same-weekday totals" }
    );

    // 3. Get historical hourly averages for same weekday (last 4 weeks)
    const historicalHourlyAvg = await ctx.integrations.sf.query(
      `SELECT
        EXTRACT(hour FROM oh.ORDER_DATE) as HOUR_OF_DAY,
        oh.TRADING_PARTNER_NUM,
        ROUND(COUNT(DISTINCT oh.ORDER_NUM) / COUNT(DISTINCT DATE_TRUNC('day', oh.ORDER_DATE))) as AVG_ORDERS,
        ROUND(COUNT(ol.ORDER_LINE_CREATION_DATETIME) / COUNT(DISTINCT DATE_TRUNC('day', oh.ORDER_DATE))) as AVG_ITEMS
      FROM VETSOURCE_FIVETRAN.EPOSTRX_DBO.ORDER_HEADER oh
      JOIN VETSOURCE_FIVETRAN.EPOSTRX_DBO.ORDER_LINES ol
        ON oh.ORDER_NUM = ol.ORDER_NUM
      WHERE oh.TRADING_PARTNER_NUM IN (604, 506, 507)
        AND oh.ORDER_DATE >= DATEADD(week, -4, ${dateFilter})
        AND oh.ORDER_DATE < ${dateFilter}
        AND DAYOFWEEK(oh.ORDER_DATE) = DAYOFWEEK(${dateFilter})
      GROUP BY HOUR_OF_DAY, oh.TRADING_PARTNER_NUM
      ORDER BY HOUR_OF_DAY, oh.TRADING_PARTNER_NUM`,
      HistoricalHourlySchema,
      [],
      { label: "Fetch historical hourly averages for projection" }
    );

    // Get current hour in UTC for reference
    const currentHourUTC = new Date().getUTCHours();

    return {
      hourlyData,
      historicalDailyTotals,
      historicalHourlyAvg,
      currentHourUTC,
      queryDate: selectedDate || new Date().toISOString().split("T")[0],
    };
  },
});
