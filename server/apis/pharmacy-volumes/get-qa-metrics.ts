import { api, z, snowflake } from "@superblocksteam/sdk-api";

const HACKATHON_SNOWFLAKE = "dcf984a7-f407-413b-87c4-6592f5641b05";

const QAUserRowSchema = z.object({
  TRADING_PARTNER_NUM: z.coerce.number(),
  ROLE: z.string(),
  USER_NAME: z.string(),
  INITIALS: z.string().nullable(),
  CHECK_COUNT: z.coerce.number(),
});

const QASummarySchema = z.object({
  TRADING_PARTNER_NUM: z.coerce.number(),
  PRECHECK_COUNT: z.coerce.number(),
  QA_COUNT: z.coerce.number(),
  PACK_COUNT: z.coerce.number(),
});

export default api({
  name: "GetQAMetrics",
  description: "Fetches precheck, QA, and pack user volumes",
  integrations: {
    sf: snowflake(HACKATHON_SNOWFLAKE),
  },
  input: z.object({
    selectedDate: z.string().nullable(),
  }),
  output: z.object({
    users: z.array(
      z.object({
        TRADING_PARTNER_NUM: z.number(),
        ROLE: z.string(),
        USER_NAME: z.string(),
        INITIALS: z.string().nullable(),
        CHECK_COUNT: z.number(),
      })
    ),
    summary: z.array(
      z.object({
        TRADING_PARTNER_NUM: z.number(),
        PRECHECK_COUNT: z.number(),
        QA_COUNT: z.number(),
        PACK_COUNT: z.number(),
      })
    ),
  }),
  async run(ctx, { selectedDate }) {
    const dateFilter = selectedDate
      ? `TO_DATE('${selectedDate}', 'YYYY-MM-DD')`
      : "CURRENT_DATE()";

    // Individual user metrics for precheck, QA, and pack
    const users = await ctx.integrations.sf.query(
      `WITH precheck AS (
        SELECT oh.TRADING_PARTNER_NUM, 'Precheck' AS ROLE,
          u.SYS_USER_FIRST_NAME || ' ' || u.SYS_USER_LAST_NAME AS USER_NAME,
          u.SYS_USER_INITIALS AS INITIALS,
          COUNT(*) AS CHECK_COUNT
        FROM VETSOURCE_FIVETRAN.EPOSTRX_DBO.ORDER_LINES ol
        JOIN VETSOURCE_FIVETRAN.EPOSTRX_DBO.ORDER_HEADER oh ON ol.ORDER_NUM = oh.ORDER_NUM
        JOIN VETSOURCE_FIVETRAN.EPOSTRX_DBO.SYSTEM_USERS u ON ol.ORDER_PRECHECK_USER = u.SYS_USER_NUM
        WHERE oh.TRADING_PARTNER_NUM IN (604, 506, 507)
          AND oh.ORDER_DATE >= ${dateFilter}
          AND oh.ORDER_DATE < DATEADD(day, 1, ${dateFilter})
          AND ol.ORDER_PRECHECK_USER IS NOT NULL
        GROUP BY oh.TRADING_PARTNER_NUM, USER_NAME, INITIALS
      ),
      qa AS (
        SELECT oh.TRADING_PARTNER_NUM, 'QA' AS ROLE,
          u.SYS_USER_FIRST_NAME || ' ' || u.SYS_USER_LAST_NAME AS USER_NAME,
          u.SYS_USER_INITIALS AS INITIALS,
          COUNT(*) AS CHECK_COUNT
        FROM VETSOURCE_FIVETRAN.EPOSTRX_DBO.ORDER_LINES ol
        JOIN VETSOURCE_FIVETRAN.EPOSTRX_DBO.ORDER_HEADER oh ON ol.ORDER_NUM = oh.ORDER_NUM
        JOIN VETSOURCE_FIVETRAN.EPOSTRX_DBO.SYSTEM_USERS u ON ol.ORDER_MANUALQA_USER = u.SYS_USER_NUM
        WHERE oh.TRADING_PARTNER_NUM IN (604, 506, 507)
          AND oh.ORDER_DATE >= ${dateFilter}
          AND oh.ORDER_DATE < DATEADD(day, 1, ${dateFilter})
          AND ol.ORDER_MANUALQA_USER IS NOT NULL
        GROUP BY oh.TRADING_PARTNER_NUM, USER_NAME, INITIALS
      ),
      pack AS (
        SELECT oh.TRADING_PARTNER_NUM, 'Pack' AS ROLE,
          u.SYS_USER_FIRST_NAME || ' ' || u.SYS_USER_LAST_NAME AS USER_NAME,
          u.SYS_USER_INITIALS AS INITIALS,
          COUNT(*) AS CHECK_COUNT
        FROM VETSOURCE_FIVETRAN.EPOSTRX_DBO.ORDER_LINES ol
        JOIN VETSOURCE_FIVETRAN.EPOSTRX_DBO.ORDER_HEADER oh ON ol.ORDER_NUM = oh.ORDER_NUM
        JOIN VETSOURCE_FIVETRAN.EPOSTRX_DBO.SYSTEM_USERS u ON ol.ORDER_SHIPPACK_USER = u.SYS_USER_NUM
        WHERE oh.TRADING_PARTNER_NUM IN (604, 506, 507)
          AND oh.ORDER_DATE >= ${dateFilter}
          AND oh.ORDER_DATE < DATEADD(day, 1, ${dateFilter})
          AND ol.ORDER_SHIPPACK_USER IS NOT NULL
        GROUP BY oh.TRADING_PARTNER_NUM, USER_NAME, INITIALS
      )
      SELECT * FROM precheck
      UNION ALL
      SELECT * FROM qa
      UNION ALL
      SELECT * FROM pack
      ORDER BY TRADING_PARTNER_NUM, ROLE, CHECK_COUNT DESC`,
      QAUserRowSchema,
      [],
      { label: "Fetch precheck/QA/pack user metrics" }
    );

    // Summary counts per pharmacy
    const summary = await ctx.integrations.sf.query(
      `SELECT
        oh.TRADING_PARTNER_NUM,
        COUNT(DISTINCT CASE WHEN ol.ORDER_PRECHECK_USER IS NOT NULL THEN ol.ORDER_LINE_CREATION_DATETIME END) AS PRECHECK_COUNT,
        COUNT(DISTINCT CASE WHEN ol.ORDER_MANUALQA_USER IS NOT NULL THEN ol.ORDER_LINE_CREATION_DATETIME END) AS QA_COUNT,
        COUNT(DISTINCT CASE WHEN ol.ORDER_SHIPPACK_USER IS NOT NULL THEN ol.ORDER_LINE_CREATION_DATETIME END) AS PACK_COUNT
      FROM VETSOURCE_FIVETRAN.EPOSTRX_DBO.ORDER_HEADER oh
      JOIN VETSOURCE_FIVETRAN.EPOSTRX_DBO.ORDER_LINES ol
        ON oh.ORDER_NUM = ol.ORDER_NUM
      WHERE oh.TRADING_PARTNER_NUM IN (604, 506, 507)
        AND oh.ORDER_DATE >= ${dateFilter}
        AND oh.ORDER_DATE < DATEADD(day, 1, ${dateFilter})
      GROUP BY oh.TRADING_PARTNER_NUM
      ORDER BY oh.TRADING_PARTNER_NUM`,
      QASummarySchema,
      [],
      { label: "Fetch QA summary counts" }
    );

    return { users, summary };
  },
});
