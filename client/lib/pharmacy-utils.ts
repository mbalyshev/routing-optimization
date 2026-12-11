// Pharmacy location mapping with local timezone offsets
export const PHARMACY_MAP: Record<
  number,
  { code: string; name: string; color: string; utcOffset: number; tz: string }
> = {
  604: { code: "PDX", name: "Portland", color: "var(--chart-1)", utcOffset: -8, tz: "PST" },
  506: { code: "HBG", name: "Harrisburg", color: "var(--chart-2)", utcOffset: -5, tz: "EST" },
  507: { code: "NLK", name: "Northlake", color: "var(--chart-3)", utcOffset: -6, tz: "CST" },
};

export const PHARMACY_TPS = [604, 506, 507] as const;

export type HourlyRow = {
  HOUR_OF_DAY: number;
  TRADING_PARTNER_NUM: number;
  HOURLY_ORDERS: number;
  HOURLY_ITEMS: number;
};

export type HistoricalHourlyAvg = {
  HOUR_OF_DAY: number;
  TRADING_PARTNER_NUM: number;
  AVG_ORDERS: number;
  AVG_ITEMS: number;
};

export type HistoricalDailyTotal = {
  ORDER_DAY: string;
  TRADING_PARTNER_NUM: number;
  TOTAL_ORDERS: number;
  TOTAL_ITEMS: number;
};

// Hours displayed in the table (UTC hours corresponding to 4 AM - 6 PM PST = 12 - 2 UTC next day)
// PST = UTC - 8, so 4 AM PST = 12 UTC, 6 PM PST = 2 UTC next day
// But Snowflake ORDER_DATE stores in UTC, so we work in UTC hours
export const DISPLAY_HOURS = Array.from({ length: 24 }, (_, i) => i);

/**
 * Convert a UTC hour to a local hour given a UTC offset.
 */
export function utcToLocal(utcHour: number, utcOffset: number): number {
  return (utcHour + utcOffset + 24) % 24;
}

/**
 * Format a UTC hour into a local time string for a specific pharmacy.
 * e.g. "4:00 AM PST", "7:00 AM EST"
 */
export function formatHourForTP(utcHour: number, tp: number): string {
  const { utcOffset, tz } = PHARMACY_MAP[tp];
  const localHour = utcToLocal(utcHour, utcOffset);
  const amPm = localHour >= 12 ? "PM" : "AM";
  const display = localHour === 0 ? 12 : localHour > 12 ? localHour - 12 : localHour;
  return `${display}:00 ${amPm} ${tz}`;
}

/**
 * Short format for chart axis — uses PST as the shared reference.
 */
export function formatHourShort(utcHour: number): string {
  const pstHour = utcToLocal(utcHour, -8);
  const amPm = pstHour >= 12 ? "PM" : "AM";
  const display = pstHour === 0 ? 12 : pstHour > 12 ? pstHour - 12 : pstHour;
  return `${display}${amPm}`;
}

/**
 * Format a UTC hour in a specific timezone, short form for table row labels.
 * e.g. "4:00 AM"
 */
export function formatHourLocal(utcHour: number, utcOffset: number): string {
  const localHour = utcToLocal(utcHour, utcOffset);
  const amPm = localHour >= 12 ? "PM" : "AM";
  const display = localHour === 0 ? 12 : localHour > 12 ? localHour - 12 : localHour;
  return `${display}:00 ${amPm}`;
}

export type PharmacySummary = {
  tp: number;
  code: string;
  name: string;
  totalOrders: number;
  totalItems: number;
  projectedOrders: number;
  projectedItems: number;
  paceIndicator: "ahead" | "behind" | "on-pace";
};

export type HourlyTableRow = {
  utcHour: number;
  label: string;
  isCurrent: boolean;
  isFuture: boolean;
  pharmacies: Record<
    number,
    {
      cumulativeOrders: number;
      cumulativeItems: number;
      gainOrders: number;
      gainItems: number;
    }
  >;
};

/**
 * Build the processed data for the dashboard from raw API response.
 */
export function processPharmacyData(
  hourlyData: HourlyRow[],
  historicalHourlyAvg: HistoricalHourlyAvg[],
  historicalDailyTotals: HistoricalDailyTotal[],
  currentHourUTC: number
) {
  // -- Build cumulative hourly table --
  // Group hourly data by hour
  const hourMap = new Map<number, Map<number, { orders: number; items: number }>>();
  for (const row of hourlyData) {
    if (!hourMap.has(row.HOUR_OF_DAY)) {
      hourMap.set(row.HOUR_OF_DAY, new Map());
    }
    hourMap.get(row.HOUR_OF_DAY)!.set(row.TRADING_PARTNER_NUM, {
      orders: row.HOURLY_ORDERS,
      items: row.HOURLY_ITEMS,
    });
  }

  // Determine which hours have data
  const hoursWithData = Array.from(hourMap.keys()).sort((a, b) => a - b);

  // Order by business day: the earliest timezone is EST (UTC-5).
  // Pharmacy hours roughly 4AM–7PM local. 4AM EST = 9 UTC.
  // PDX (PST/UTC-8) closes latest: ~7PM PST = 3 UTC next day.
  // So the business day in UTC wraps: ~9 UTC → 3 UTC next day.
  // We use a "business day start" of UTC 9 (4AM EST) and display 24 hours from there.
  const BUSINESS_DAY_START_UTC = 9; // 4 AM EST = 9 UTC

  // Build a display range ordered by business day (wrapping around midnight)
  const buildBusinessDayRange = (): number[] => {
    const range: number[] = [];
    for (let i = 0; i < 24; i++) {
      range.push((BUSINESS_DAY_START_UTC + i) % 24);
    }
    return range;
  };

  // Only show hours from first data through last data + a few future slots
  const fullDayRange = buildBusinessDayRange();
  const hoursWithDataSet = new Set(hoursWithData);

  // Find first and last hour with data in business-day order
  let firstDataIdx = fullDayRange.findIndex((h) => hoursWithDataSet.has(h));
  let lastDataIdx = -1;
  for (let i = fullDayRange.length - 1; i >= 0; i--) {
    if (hoursWithDataSet.has(fullDayRange[i])) {
      lastDataIdx = i;
      break;
    }
  }

  const displayRange: number[] = [];
  if (firstDataIdx >= 0 && lastDataIdx >= 0) {
    const rangeEnd = Math.min(lastDataIdx + 4, fullDayRange.length - 1);
    for (let i = firstDataIdx; i <= rangeEnd; i++) {
      displayRange.push(fullDayRange[i]);
    }
  }

  // Calculate cumulative values
  const cumulatives: Record<number, { orders: number; items: number }> = {};
  for (const tp of PHARMACY_TPS) {
    cumulatives[tp] = { orders: 0, items: 0 };
  }

  const tableRows: HourlyTableRow[] = [];
  for (const hour of displayRange) {
    const pharmacies: HourlyTableRow["pharmacies"] = {};
    const hourData = hourMap.get(hour);

    for (const tp of PHARMACY_TPS) {
      const data = hourData?.get(tp);
      const gainOrders = data?.orders ?? 0;
      const gainItems = data?.items ?? 0;
      cumulatives[tp].orders += gainOrders;
      cumulatives[tp].items += gainItems;

      pharmacies[tp] = {
        cumulativeOrders: cumulatives[tp].orders,
        cumulativeItems: cumulatives[tp].items,
        gainOrders,
        gainItems,
      };
    }

    const hasData = hourData && hourData.size > 0;
    // Use business-day index to determine future vs past
    const hourBizIdx = fullDayRange.indexOf(hour);
    const lastDataBizIdx = lastDataIdx;
    tableRows.push({
      utcHour: hour,
      label: "",
      isCurrent: hour === currentHourUTC,
      isFuture: !hasData && hourBizIdx > lastDataBizIdx,
      pharmacies,
    });
  }

  // -- Calculate EoD projections --
  // Historical avg hourly data grouped by TP
  const histHourlyMap = new Map<number, Map<number, { avgOrders: number; avgItems: number }>>();
  for (const row of historicalHourlyAvg) {
    if (!histHourlyMap.has(row.TRADING_PARTNER_NUM)) {
      histHourlyMap.set(row.TRADING_PARTNER_NUM, new Map());
    }
    histHourlyMap.get(row.TRADING_PARTNER_NUM)!.set(row.HOUR_OF_DAY, {
      avgOrders: row.AVG_ORDERS,
      avgItems: row.AVG_ITEMS,
    });
  }

  // Historical daily totals averaged
  const histDailyAvg: Record<number, { avgDayOrders: number; avgDayItems: number }> = {};
  for (const tp of PHARMACY_TPS) {
    const tpDays = historicalDailyTotals.filter((d) => d.TRADING_PARTNER_NUM === tp);
    if (tpDays.length > 0) {
      histDailyAvg[tp] = {
        avgDayOrders: Math.round(tpDays.reduce((s, d) => s + d.TOTAL_ORDERS, 0) / tpDays.length),
        avgDayItems: Math.round(tpDays.reduce((s, d) => s + d.TOTAL_ITEMS, 0) / tpDays.length),
      };
    } else {
      histDailyAvg[tp] = { avgDayOrders: 0, avgDayItems: 0 };
    }
  }

  // Projection: (current total / historical total at same hour) * historical daily total
  const summaries: PharmacySummary[] = PHARMACY_TPS.map((tp) => {
    const current = cumulatives[tp];
    const histAvgAtHour = histHourlyMap.get(tp);
    const histDaily = histDailyAvg[tp];

    // Sum historical avg orders up to current hour
    let histCumulativeOrders = 0;
    let histCumulativeItems = 0;
    if (histAvgAtHour) {
      for (const [h, v] of histAvgAtHour) {
        if (h <= currentHourUTC) {
          histCumulativeOrders += v.avgOrders;
          histCumulativeItems += v.avgItems;
        }
      }
    }

    const paceRatio =
      histCumulativeOrders > 0 ? current.orders / histCumulativeOrders : 1;

    const projectedOrders =
      histDaily.avgDayOrders > 0
        ? Math.round(histDaily.avgDayOrders * paceRatio)
        : current.orders;

    const projectedItems =
      histDaily.avgDayItems > 0
        ? Math.round(
            histDaily.avgDayItems *
              (histCumulativeItems > 0
                ? current.items / histCumulativeItems
                : 1)
          )
        : current.items;

    let paceIndicator: PharmacySummary["paceIndicator"] = "on-pace";
    if (paceRatio > 1.05) paceIndicator = "ahead";
    else if (paceRatio < 0.95) paceIndicator = "behind";

    return {
      tp,
      code: PHARMACY_MAP[tp].code,
      name: PHARMACY_MAP[tp].name,
      totalOrders: current.orders,
      totalItems: current.items,
      projectedOrders,
      projectedItems,
      paceIndicator,
    };
  });

  // -- Build chart data --
  const chartData = tableRows
    .filter((r) => !r.isFuture)
    .map((row) => {
      const point: Record<string, string | number> = {
        hour: formatHourShort(row.utcHour),
      };
      for (const tp of PHARMACY_TPS) {
        const code = PHARMACY_MAP[tp].code;
        point[code] = row.pharmacies[tp]?.cumulativeOrders ?? 0;
      }
      return point;
    });

  // Historical average chart overlay — accumulate in business-day order
  const histChartData = displayRange.map((hour, idx) => {
    const point: Record<string, string | number> = {
      hour: formatHourShort(hour),
    };
    let hasSomeData = false;
    for (const tp of PHARMACY_TPS) {
      const code = PHARMACY_MAP[tp].code + " Avg";
      const histMap = histHourlyMap.get(tp);
      // Sum historical averages through business-day order up to this index
      let cumAvg = 0;
      if (histMap) {
        for (let i = 0; i <= idx; i++) {
          const v = histMap.get(displayRange[i]);
          if (v) cumAvg += v.avgOrders;
        }
      }
      if (cumAvg > 0) hasSomeData = true;
      point[code] = cumAvg;
    }
    if (!hasSomeData) return null;
    return point;
  }).filter(Boolean);

  // Merge chart data with historical
  const mergedChartData = displayRange.map((hour) => {
    const hourLabel = formatHourShort(hour);
    const actual = chartData.find((d) => d.hour === hourLabel);
    const hist = histChartData.find((d) => d && d.hour === hourLabel);
    return {
      hour: hourLabel,
      ...(actual || {}),
      ...(hist || {}),
    };
  });

  return {
    tableRows,
    summaries,
    chartData: mergedChartData,
    combinedTotal: {
      orders: PHARMACY_TPS.reduce((s, tp) => s + cumulatives[tp].orders, 0),
      items: PHARMACY_TPS.reduce((s, tp) => s + cumulatives[tp].items, 0),
      projectedOrders: summaries.reduce((s, p) => s + p.projectedOrders, 0),
      projectedItems: summaries.reduce((s, p) => s + p.projectedItems, 0),
    },
  };
}

export function formatNumber(n: number): string {
  return n.toLocaleString("en-US");
}
