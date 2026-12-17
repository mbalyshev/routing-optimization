import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Icon } from "@/components/ui/icon";
import { ARCHIVE_QUALITY, ARCHIVE_RANGE } from "@/lib/returns/archive";
import { fmt, fmtDate } from "@/lib/returns/model";

type Stats = { keys: number; chunks: number; ms: number } | undefined;

const SOURCES: { name: string; role: string; cols: string }[] = [
  {
    name: "Google Sheet · Full Archive tab (uploaded export, Jul 27 – Dec 16 2026)",
    role: "Return scans",
    cols: "Date Rec'd → scan date · tracking num → tracking # (text)",
  },
  {
    name: "vetsource_fivetran.epostrx_dbo.order_billship",
    role: "Join key + shipment",
    cols: "ORD_SHIP_TRACK_NUM (= normalized tracking #), ORDER_NUM, ORD_SHIP_DATE, SHIPPER_METHOD, ORDER_PAYMENT_OWNER (customer ID), ORD_SHIP_FIRST/LAST_NAME, CSZ_ZIP_NUM",
  },
  {
    name: "vetsource_fivetran.epostrx_dbo.order_header",
    role: "Order metadata",
    cols: "ORDER_NUM, ORDER_INVOICE_NUMBER, ORDER_DATE, ORDER_TOTAL_AMOUNT (cents), TRADING_PARTNER_NUM → site (604 PDX · 506 HBG · 507 NLK · 508 ATL)",
  },
  {
    name: "vetsource_fivetran.epostrx_dbo.city_state_zip + states",
    role: "Ship-to geography",
    cols: "CSZ_ZIP_NUM → CSZ_ZIP_CODE (ZIP5), STATE_NUM → STATE_CODE",
  },
  {
    name: "vetsource_fivetran.epostrx_dbo.order_lines",
    role: "Line items",
    cols: "ORDER_NUM, E_SCRIPT_MSG_ATTRIBUTE_SEQ, ORDER_LINE_QTY, ORDER_LINE_TOTAL_AMT",
  },
  {
    name: "vetsource_fivetran.epostrx_dbo.e_script_msg_attributes + products",
    role: "Product / item type",
    cols: "DISPENSED_PRODUCT_ID → PROD_ID, PROD_NUMBER (SKU), PROD_NAME, PROD_RX_REQUIRED (RX vs OTC), PROD_DEA > 0 (RX/CS)",
  },
  {
    name: "vetsource_fivetran.replicated_cloud_vs.ecorder",
    role: "Vetsource customer ID (home delivery)",
    cols: "Numeric ORDER_INVOICE_NUMBER = ECO_ID → ECO_ECV_ID (Vetsource customer ID), AUTOREFILL_ID not null = autoship order",
  },
  {
    name: "vetsource_fivetran.replicated_cloud_fulfillmentdb.fulfillment",
    role: "Partner client ID (retail eConnect)",
    cols: "ORDER_INVOICE_NUMBER 'P' + ID = fulfillment.ID → CLIENT_EXTERNAL_ID (partner's client ID; no Vetsource customer); fulfillmentitem.EXTERNAL_AUTOSHIP = autoship",
  },
  {
    name: "vetsource_fivetran.epostrx_dbo.inventory",
    role: "Estimated COGS",
    cols: "PROD_COST (cents), median across PDX/HBG/NLK/ATL trading partners × qty",
  },
];

export default function DataLineagePanel({ stats }: { stats: Stats }) {
  return (
    <Accordion type="single" collapsible className="rounded-lg border bg-background px-4">
      <AccordionItem value="lineage" className="border-none">
        <AccordionTrigger className="text-sm font-semibold">
          <span className="flex items-center gap-2">
            <Icon icon="database" className="h-4 w-4 text-muted-foreground" />
            Data lineage / query config
          </span>
        </AccordionTrigger>
        <AccordionContent className="space-y-4 text-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-muted-foreground">
                <tr>
                  <th className="py-1 pr-4 font-medium">Source</th>
                  <th className="py-1 pr-4 font-medium">Role</th>
                  <th className="py-1 font-medium">Columns used</th>
                </tr>
              </thead>
              <tbody>
                {SOURCES.map((s) => (
                  <tr key={s.name} className="border-t align-top">
                    <td className="py-2 pr-4 font-mono">{s.name}</td>
                    <td className="py-2 pr-4">{s.role}</td>
                    <td className="py-2 font-mono text-muted-foreground">{s.cols}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1">
              <h4 className="font-medium">Tracking # normalization</h4>
              <ul className="list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
                <li>Read as text; trimmed, uppercased, spaces/dashes removed.</li>
                <li>USPS barcode scans starting "420" + ZIP5 (+4) have that prefix stripped.</li>
                <li>34-digit FedEx barcodes (96…) → last 12 digits (verified: 872148263800 → order 73746139).</li>
                <li>Values that aren't 8–40 letters/digits afterward are "Missing Tracking #".</li>
                <li>De-duplicated on tracking # + scan date.</li>
              </ul>
            </div>
            <div className="space-y-1">
              <h4 className="font-medium">Join & batching</h4>
              <ul className="list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
                <li>order_billship.ORD_SHIP_TRACK_NUM = normalized tracking # (exact match).</li>
                <li>Shipments limited to ship dates from 120 days before the first scan through the last scan.</li>
                <li>If one tracking # shipped twice, the latest shipment on/before the scan date wins.</li>
                <li>Tracking #s sent as JSON parameters in chunks of 8,000 (3 in parallel); never inserted into SQL text.</li>
                <li>Ship dates converted from site-local time to Pacific; return rates use outbound shipments in the same date range.</li>
              </ul>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-md bg-muted/40 p-3 text-xs md:grid-cols-5">
            <div>
              <div className="text-muted-foreground">Archive rows loaded</div>
              <div className="font-semibold tabular-nums">{fmt(ARCHIVE_QUALITY.rowsLoaded)}</div>
            </div>
            <div>
              <div className="text-muted-foreground">Scan date range</div>
              <div className="font-semibold">
                {fmtDate(ARCHIVE_RANGE.min)} – {fmtDate(ARCHIVE_RANGE.max)}
              </div>
            </div>
            <div>
              <div className="text-muted-foreground">Duplicates removed / bad dates</div>
              <div className="font-semibold tabular-nums">
                {fmt(ARCHIVE_QUALITY.duplicates)} / {fmt(ARCHIVE_QUALITY.badDates)}
              </div>
            </div>
            <div>
              <div className="text-muted-foreground">Missing / unreadable tracking #</div>
              <div className="font-semibold tabular-nums">{fmt(ARCHIVE_QUALITY.missingTracking)}</div>
            </div>
            <div>
              <div className="text-muted-foreground">Snowflake lookup</div>
              <div className="font-semibold tabular-nums">
                {stats ? `${fmt(stats.keys)} #s · ${stats.chunks} batches · ${(stats.ms / 1000).toFixed(1)}s` : "—"}
              </div>
            </div>
          </div>

          <p className="text-xs text-muted-foreground">
            Not yet connected: the Triage tab (item result, units received, receiver COGS, client name, receiver notes). The
            live Google Sheet can't be read by the shared Google Sheets connection yet; this page uses the uploaded export
            until the sheet is shared with that connection's account.
          </p>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}
