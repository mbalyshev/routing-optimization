import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Icon } from "@/components/ui/icon";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  type Metric,
  STATES,
  ALL_STATE_CODES,
  TRAVEL_CODES,
  METRIC_LABELS,
  pacificYesterday,
} from "@/lib/nlk-shipping-utils";
import { cn } from "@/lib/utils";

type ShippingFiltersProps = {
  startDate: string;
  endDate: string;
  selectedStates: string[];
  travelOnly: boolean;
  metric: Metric;
  fetching: boolean;
  onApplyRange: (startDate: string, endDate: string) => void;
  onStatesChange: (states: string[]) => void;
  onTravelOnlyChange: (v: boolean) => void;
  onMetricChange: (m: Metric) => void;
  onRefresh: () => void;
};

function StateMultiSelect({
  selected,
  disabled,
  onChange,
}: {
  selected: string[];
  disabled: boolean;
  onChange: (states: string[]) => void;
}) {
  const label =
    selected.length === ALL_STATE_CODES.length
      ? `All ${ALL_STATE_CODES.length} states`
      : selected.length === 0
        ? "No states"
        : selected.length <= 3
          ? selected.join(", ")
          : `${selected.length} states`;

  const toggle = (code: string, checked: boolean) => {
    const next = checked ? [...selected, code] : selected.filter((c) => c !== code);
    onChange(ALL_STATE_CODES.filter((c) => next.includes(c)));
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" className="w-[170px] justify-between" disabled={disabled}>
          <span className="truncate">{label}</span>
          <Icon icon="chevron-down" className="h-4 w-4 opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-3" align="start">
        <div className="mb-2 flex items-center justify-between text-xs">
          <button
            type="button"
            className="text-primary hover:underline"
            onClick={() => onChange(ALL_STATE_CODES)}
          >
            Select all
          </button>
          <button
            type="button"
            className="text-muted-foreground hover:underline"
            onClick={() => onChange([])}
          >
            Clear
          </button>
        </div>
        <div className="max-h-80 space-y-1 overflow-y-auto pr-1">
          {STATES.map((s) => (
            <label
              key={s.code}
              className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-sm hover:bg-muted"
            >
              <Checkbox
                checked={selected.includes(s.code)}
                onCheckedChange={(v) => toggle(s.code, v === true)}
              />
              <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
              <span className="w-7 font-medium">{s.code}</span>
              <span className="text-muted-foreground">{s.name}</span>
              {s.travel && (
                <span className="ml-auto rounded bg-muted px-1.5 text-[10px] uppercase text-muted-foreground">
                  Travel
                </span>
              )}
            </label>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export default function ShippingFilters({
  startDate,
  endDate,
  selectedStates,
  travelOnly,
  metric,
  fetching,
  onApplyRange,
  onStatesChange,
  onTravelOnlyChange,
  onMetricChange,
  onRefresh,
}: ShippingFiltersProps) {
  const [draftStart, setDraftStart] = useState(startDate);
  const [draftEnd, setDraftEnd] = useState(endDate);
  const maxDate = pacificYesterday();

  useEffect(() => {
    setDraftStart(startDate);
    setDraftEnd(endDate);
  }, [startDate, endDate]);

  const invalid = !draftStart || !draftEnd || draftStart > draftEnd;
  const dirty = draftStart !== startDate || draftEnd !== endDate;

  return (
    <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-background p-3">
      <div className="flex flex-col gap-1">
        <label className="text-xs text-muted-foreground">Shipped from (PT)</label>
        <Input
          type="date"
          value={draftStart}
          max={draftEnd || maxDate}
          onChange={(e) => setDraftStart(e.target.value)}
          className="w-[150px] text-sm"
        />
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-xs text-muted-foreground">to</label>
        <Input
          type="date"
          value={draftEnd}
          min={draftStart}
          max={maxDate}
          onChange={(e) => setDraftEnd(e.target.value)}
          className="w-[150px] text-sm"
        />
      </div>
      <Button
        onClick={() => onApplyRange(draftStart, draftEnd)}
        disabled={invalid || !dirty}
      >
        Apply
      </Button>

      <div className="mx-1 hidden h-9 w-px bg-border md:block" />

      <div className="flex flex-col gap-1">
        <label className="text-xs text-muted-foreground">States</label>
        <StateMultiSelect
          selected={travelOnly ? TRAVEL_CODES : selectedStates}
          disabled={travelOnly}
          onChange={onStatesChange}
        />
      </div>
      <label className="flex h-9 cursor-pointer items-center gap-2 text-sm">
        <Switch checked={travelOnly} onCheckedChange={onTravelOnlyChange} />
        Travel states only
      </label>

      <div className="mx-1 hidden h-9 w-px bg-border md:block" />

      <div className="flex flex-col gap-1">
        <label className="text-xs text-muted-foreground">Measure</label>
        <div className="flex h-9 items-center gap-1 rounded-md bg-muted p-1">
          {(Object.keys(METRIC_LABELS) as Metric[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => onMetricChange(m)}
              className={cn(
                "rounded px-2.5 py-1 text-xs font-medium transition-colors",
                metric === m
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {METRIC_LABELS[m]}
            </button>
          ))}
        </div>
      </div>

      <Button
        variant="outline"
        size="icon"
        className="ml-auto h-9 w-9"
        onClick={onRefresh}
        disabled={fetching}
        aria-label="Refresh"
      >
        <Icon icon="refresh-cw" className={cn("h-4 w-4", fetching && "animate-spin")} />
      </Button>
    </div>
  );
}
