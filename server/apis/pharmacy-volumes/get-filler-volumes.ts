import { api, z, snowflake } from "@superblocksteam/sdk-api";

const HACKATHON_SNOWFLAKE = "dcf984a7-f407-413b-87c4-6592f5641b05";

const FillerRowSchema = z.object({
  TRADING_PARTNER_NUM: z.coerce.number(),
  FILLER_NAME: z.string(),
  INITIALS: z.string().nullable(),
  FILL_COUNT: z.coerce.number(),
});

export default api({
  name: "GetFillerVolumes",
  description: "Fetches individual filler volumes by pharmacy",
  integrations: {
    sf: snowflake(HACKATHON_SNOWFLAKE),
  },
  input: z.object({
    selectedDate: z.string().nullable(),
  }),
  output: z.object({
    fillers: z.array(
      z.object({
        TRADING_PARTNER_NUM: z.number(),
        FILLER_NAME: z.string(),
        INITIALS: z.string().nullable(),
        FILL_COUNT: z.number(),
      })
    ),
  }),
  async run(ctx, { selectedDate }) {
    const dateFilter = selectedDate
      ? `TO_DATE('${selectedDate}', 'YYYY-MM-DD')`
      : "CURRENT_DATE()";

    const fillers = await ctx.integrations.sf.query(
      `SELECT
        oh.TRADING_PARTNER_NUM,
        u.SYS_USER_FIRST_NAME || ' ' || u.SYS_USER_LAST_NAME AS FILLER_NAME,
        u.SYS_USER_INITIALS AS INITIALS,
        COUNT(*) AS FILL_COUNT
      FROM VETSOURCE_FIVETRAN.EPOSTRX_DBO.ORDER_LINES ol
      JOIN VETSOURCE_FIVETRAN.EPOSTRX_DBO.ORDER_HEADER oh
        ON ol.ORDER_NUM = oh.ORDER_NUM
      JOIN VETSOURCE_FIVETRAN.EPOSTRX_DBO.SYSTEM_USERS u
        ON ol.ORDER_MANUALFILL_USER = u.SYS_USER_NUM
      WHERE oh.TRADING_PARTNER_NUM IN (604, 506, 507)
        AND ol.ORDER_MANUALFILL_DATETIME >= ${dateFilter}
        AND ol.ORDER_MANUALFILL_DATETIME < DATEADD(day, 1, ${dateFilter})
      GROUP BY oh.TRADING_PARTNER_NUM, FILLER_NAME, INITIALS
      ORDER BY oh.TRADING_PARTNER_NUM, FILL_COUNT DESC`,
      FillerRowSchema,
      [],
      { label: "Fetch individual filler volumes by pharmacy" }
    );

    return { fillers };
  },
});
