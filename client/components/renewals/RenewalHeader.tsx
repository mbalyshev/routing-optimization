import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Icon } from "@/components/ui/icon";
import { todayLocal } from "@/lib/renewal-utils";

type RenewalHeaderProps = {
  startDate: string;
  endDate: string;
  fetching: boolean;
  onApply: (startDate: string, endDate: string) => void;
  onRefresh: () => void;
};

export default function RenewalHeader({
  startDate,
  endDate,
  fetching,
  onApply,
  onRefresh,
}: RenewalHeaderProps) {
  const [draftStart, setDraftStart] = useState(startDate);
  const [draftEnd, setDraftEnd] = useState(endDate);

  useEffect(() => {
    setDraftStart(startDate);
    setDraftEnd(endDate);
  }, [startDate, endDate]);

  const invalid = !draftStart || !draftEnd || draftStart > draftEnd;
  const dirty = draftStart !== startDate || draftEnd !== endDate;

  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight">Autoship Rx Renewals</h1>
        <p className="text-sm text-muted-foreground max-w-2xl">
          Autoship prescriptions (with at least 1 refill authorized) that ran out of
          refills or expired, and whether the vet re-approved a new prescription.
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1">
          <label className="text-xs text-muted-foreground">Ran out from</label>
          <Input
            type="date"
            value={draftStart}
            max={draftEnd || todayLocal()}
            onChange={(e) => setDraftStart(e.target.value)}
            className="w-[160px] text-sm"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs text-muted-foreground">to</label>
          <Input
            type="date"
            value={draftEnd}
            min={draftStart}
            max={todayLocal()}
            onChange={(e) => setDraftEnd(e.target.value)}
            className="w-[160px] text-sm"
          />
        </div>
        <Button
          onClick={() => onApply(draftStart, draftEnd)}
          disabled={invalid || !dirty || fetching}
        >
          Apply
        </Button>
        <Button
          variant="outline"
          size="icon"
          onClick={onRefresh}
          disabled={fetching}
          className="h-9 w-9"
          aria-label="Refresh"
        >
          <Icon icon="refresh-cw" className={`h-4 w-4 ${fetching ? "animate-spin" : ""}`} />
        </Button>
      </div>
    </div>
  );
}
