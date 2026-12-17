/**
 * API Registry - Central export for all APIs.
 */
import GetPharmacyVolumes from './pharmacy-volumes/get-pharmacy-volumes.js';
import GetFillerVolumes from './pharmacy-volumes/get-filler-volumes.js';
import GetPipelineStatus from './pharmacy-volumes/get-pipeline-status.js';
import GetCycleTimes from './pharmacy-volumes/get-cycle-times.js';
import GetWeeklyTrend from './pharmacy-volumes/get-weekly-trend.js';
import GetQAMetrics from './pharmacy-volumes/get-qa-metrics.js';
import GetRenewalSummary from './autoship-renewals/get-renewal-summary.js';
import GetRenewalDetails from './autoship-renewals/get-renewal-details.js';
import GetNlkStateShipments from './nlk-shipping/get-nlk-state-shipments.js';
import GetRoutingSummary from './routing-optimization/get-routing-summary.js';
import GetRoutingValidation from './routing-optimization/get-routing-validation.js';
import GetReturnMatches from './returns/get-return-matches.js';
import GetShipmentBaseline from './returns/get-shipment-baseline.js';

const apis = {
  GetPharmacyVolumes,
  GetFillerVolumes,
  GetPipelineStatus,
  GetCycleTimes,
  GetWeeklyTrend,
  GetQAMetrics,
  GetRenewalSummary,
  GetRenewalDetails,
  GetNlkStateShipments,
  GetRoutingSummary,
  GetRoutingValidation,
  GetReturnMatches,
  GetShipmentBaseline,
} as const;

export default apis;

/** Type for useApi inference - exported for client type-only imports */
export type ApiRegistry = typeof apis;
