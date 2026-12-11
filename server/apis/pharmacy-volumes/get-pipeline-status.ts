import { api, z, snowflake } from "@superblocksteam/sdk-api";

const HACKATHON_SNOWFLAKE = "dcf984a7-f407-413b-87c4-6592f5641b05";

const STATUS_LABELS: Record<number, string> = {
  1: "Profiled",
  2: "Filled",
  3: "Workflow",
  4: "Cancelled",
  5: "Open",
  6: "Open Profile",
  7: "Returned",
  8: "Returned (Partial)",
  9: "Shipped",
  19: "Request For New Rx",
};

const PipelineRowSchema = z.object({
  TRADING_PARTNER_NUM: z.coerce.number(),
  STATUS_NUM: z.coerce.number(),
  ITEM_COUNT: z.coerce.number(),
});

const ThroughputRowSchema = z.object({
  TRADING_PARTNER_NUM: z.coerce.number(),
  FILLED_TODAY: z.coerce.number(),
  SHIPPED_TODAY: z.coerce.number(),
});

const SlaRowSchema = z.object({
  TRADING_PARTNER_NUM: z.coerce.number(),
  SLA_ELIGIBLE: z.coerce.number(),
  FILLED_SAME_DAY: z.coerce.number(),
  NOT_YET_FILLED: z.coerce.number(),
});

export default api({
  name: "GetPipelineStatus",
  description: "Fetches pipeline, throughput, and daily SLA metrics",
  integrations: {
    sf: snowflake(HACKATHON_SNOWFLAKE),
  },
  input: z.object({
    selectedDate: z.string().nullable(),
  }),
  output: z.object({
    pipeline: z.array(
      z.object({
        TRADING_PARTNER_NUM: z.number(),
        STATUS_NUM: z.number(),
        STATUS_LABEL: z.string(),
        ITEM_COUNT: z.number(),
      })
    ),
    throughput: z.array(
      z.object({
        TRADING_PARTNER_NUM: z.number(),
        FILLED_TODAY: z.number(),
        SHIPPED_TODAY: z.number(),
      })
    ),
    sla: z.array(
      z.object({
        TRADING_PARTNER_NUM: z.number(),
        SLA_ELIGIBLE: z.number(),
        FILLED_SAME_DAY: z.number(),
        NOT_YET_FILLED: z.number(),
      })
    ),
  }),
  async run(ctx, { selectedDate }) {
    const dateExpr = selectedDate
      ? `TO_DATE('${selectedDate}', 'YYYY-MM-DD')`
      : "CURRENT_DATE()";

    // Pipeline: status breakdown for orders placed on this day
    const rows = await ctx.integrations.sf.query(
      `SELECT
        oh.TRADING_PARTNER_NUM,
        ol.ORDER_LINE_STATUS_NUM AS STATUS_NUM,
        COUNT(*) AS ITEM_COUNT
      FROM VETSOURCE_FIVETRAN.EPOSTRX_DBO.ORDER_HEADER oh
      JOIN VETSOURCE_FIVETRAN.EPOSTRX_DBO.ORDER_LINES ol
        ON oh.ORDER_NUM = ol.ORDER_NUM
      WHERE oh.TRADING_PARTNER_NUM IN (604, 506, 507)
        AND oh.ORDER_DATE >= ${dateExpr}
        AND oh.ORDER_DATE < DATEADD(day, 1, ${dateExpr})
      GROUP BY oh.TRADING_PARTNER_NUM, ol.ORDER_LINE_STATUS_NUM
      ORDER BY oh.TRADING_PARTNER_NUM, ol.ORDER_LINE_STATUS_NUM`,
      PipelineRowSchema,
      [],
      { label: "Pipeline status breakdown (by order date)" }
    );

    const pipeline = rows.map((r) => ({
      TRADING_PARTNER_NUM: r.TRADING_PARTNER_NUM,
      STATUS_NUM: r.STATUS_NUM,
      STATUS_LABEL: STATUS_LABELS[r.STATUS_NUM] ?? `Status ${r.STATUS_NUM}`,
      ITEM_COUNT: r.ITEM_COUNT,
    }));

    // Throughput: items FILLED or SHIPPED today by datetime (any order date)
    const throughput = await ctx.integrations.sf.query(
      `SELECT
        oh.TRADING_PARTNER_NUM,
        COUNT(DISTINCT CASE
          WHEN ol.ORDER_MANUALFILL_DATETIME >= ${dateExpr}
           AND ol.ORDER_MANUALFILL_DATETIME < DATEADD(day, 1, ${dateExpr})
          THEN ol.ORDER_LINE_NUM END) AS FILLED_TODAY,
        COUNT(DISTINCT CASE
          WHEN ol.ORDER_SHIPPACK_DATETIME >= ${dateExpr}
           AND ol.ORDER_SHIPPACK_DATETIME < DATEADD(day, 1, ${dateExpr})
          THEN ol.ORDER_LINE_NUM END) AS SHIPPED_TODAY
      FROM VETSOURCE_FIVETRAN.EPOSTRX_DBO.ORDER_HEADER oh
      JOIN VETSOURCE_FIVETRAN.EPOSTRX_DBO.ORDER_LINES ol
        ON oh.ORDER_NUM = ol.ORDER_NUM
      WHERE oh.TRADING_PARTNER_NUM IN (604, 506, 507)
        AND (
          (ol.ORDER_MANUALFILL_DATETIME >= ${dateExpr} AND ol.ORDER_MANUALFILL_DATETIME < DATEADD(day, 1, ${dateExpr}))
          OR
          (ol.ORDER_SHIPPACK_DATETIME >= ${dateExpr} AND ol.ORDER_SHIPPACK_DATETIME < DATEADD(day, 1, ${dateExpr}))
        )
      GROUP BY oh.TRADING_PARTNER_NUM
      ORDER BY oh.TRADING_PARTNER_NUM`,
      ThroughputRowSchema,
      [],
      { label: "Throughput: items filled/shipped today (by datetime)" }
    );

    // Daily SLA: items entering fulfillment before 2 PM local that must be filled same day.
    // Timestamps are NTZ (local time), so 2 PM = hour 14 for all pharmacies.
    // SLA_ELIGIBLE = items with ORDER_LINE_CREATION_DATETIME before 2 PM on selected day
    // FILLED_SAME_DAY = those items that have ORDER_MANUALFILL_DATETIME on the same calendar day
    // NOT_YET_FILLED = eligible items with no fill datetime yet
    const sla = await ctx.integrations.sf.query(
      `SELECT
        oh.TRADING_PARTNER_NUM,
        COUNT(*) AS SLA_ELIGIBLE,
        SUM(CASE
          WHEN ol.ORDER_MANUALFILL_DATETIME IS NOT NULL
           AND DATE_TRUNC('day', ol.ORDER_MANUALFILL_DATETIME) = DATE_TRUNC('day', ol.ORDER_LINE_CREATION_DATETIME)
          THEN 1 ELSE 0 END) AS FILLED_SAME_DAY,
        SUM(CASE
          WHEN ol.ORDER_MANUALFILL_DATETIME IS NULL
          THEN 1 ELSE 0 END) AS NOT_YET_FILLED
      FROM VETSOURCE_FIVETRAN.EPOSTRX_DBO.ORDER_HEADER oh
      JOIN VETSOURCE_FIVETRAN.EPOSTRX_DBO.ORDER_LINES ol
        ON oh.ORDER_NUM = ol.ORDER_NUM
      WHERE oh.TRADING_PARTNER_NUM IN (604, 506, 507)
        AND ol.ORDER_LINE_CREATION_DATETIME >= ${dateExpr}
        AND ol.ORDER_LINE_CREATION_DATETIME < DATEADD(day, 1, ${dateExpr})
        AND EXTRACT(hour FROM ol.ORDER_LINE_CREATION_DATETIME) < 14
      GROUP BY oh.TRADING_PARTNER_NUM
      ORDER BY oh.TRADING_PARTNER_NUM`,
      SlaRowSchema,
      [],
      { label: "Daily SLA: items entering before 2 PM filled same day" }
    );

    return { pipeline, throughput, sla };
  },
});
