import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Icon } from "@/components/ui/icon";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { ALL, ITEM_TYPES, MATCH_STATUSES, type Filters } from "@/lib/returns/model";

type Props = {
  filters: Filters;
  minDate: string;
  maxDate: string;
  carriers: string[];
  sites: string[];
  states: string[];
  fetching: boolean;
  onChange: (f: Filters) => void;
  onReset: () => void;
  onRefresh: () => void;
};

function FilterSelect({
  label,
  value,
  allLabel,
  options,
  onChange,
  width = "w-[140px]",
  disabledNote,
}: {
  label: string;
  value: string;
  allLabel: string;
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
  width?: string;
  disabledNote?: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs text-muted-foreground">{label}</label>
      <Select value={value} onValueChange={onChange} disabled={!!disabledNote}>
        <SelectTrigger className={cn(width, "text-sm")} title={disabledNote}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{allLabel}</SelectItem>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export default function ReturnsFilters({ filters, minDate, maxDate, carriers, sites, states, fetching, onChange, onReset, onRefresh }: Props) {
  const [search, setSearch] = useState(filters.search);
  const set = (patch: Partial<Filters>) => onChange({ ...filters, ...patch });

  useEffect(() => setSearch(filters.search), [filters.search]);
  useEffect(() => {
    if (search === filters.search) return;
    const t = setTimeout(() => onChange({ ...filters, search }), 300);
    return () => clearTimeout(t);
  }, [search, filters, onChange]);

  const opts = (xs: string[]) => xs.map((x) => ({ value: x, label: x }));
  const triageNote = "Needs the Triage tab — not loaded yet";

  return (
    <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-background p-3">
      <div className="flex flex-col gap-1">
        <label className="text-xs text-muted-foreground">Scanned from</label>
        <Input
          type="date"
          value={filters.start}
          min={minDate}
          max={filters.end}
          onChange={(e) => e.target.value && set({ start: e.target.value })}
          className="w-[145px] text-sm"
        />
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-xs text-muted-foreground">to</label>
        <Input
          type="date"
          value={filters.end}
          min={filters.start}
          max={maxDate}
          onChange={(e) => e.target.value && set({ end: e.target.value })}
          className="w-[145px] text-sm"
        />
      </div>

      <div className="mx-1 hidden h-9 w-px bg-border md:block" />

      <FilterSelect label="Source tab" value={filters.source} allLabel="All" options={opts(["Full Archive", "Triage"])} onChange={(v) => set({ source: v })} width="w-[130px]" />
      <FilterSelect label="Item type" value={filters.itemType} allLabel="All" options={opts(ITEM_TYPES)} onChange={(v) => set({ itemType: v })} width="w-[110px]" />
      <FilterSelect
        label="Item result"
        value={filters.itemResult}
        allLabel="All"
        options={opts(["Donated", "Destroyed", "CS Destruction"])}
        onChange={(v) => set({ itemResult: v })}
        width="w-[130px]"
        disabledNote={triageNote}
      />
      <FilterSelect label="Carrier" value={filters.carrier} allLabel="All carriers" options={opts(carriers)} onChange={(v) => set({ carrier: v })} width="w-[130px]" />
      <FilterSelect label="Fulfillment center" value={filters.site} allLabel="All sites" options={opts(sites)} onChange={(v) => set({ site: v })} width="w-[150px]" />
      <FilterSelect label="State" value={filters.state} allLabel="All states" options={opts(states)} onChange={(v) => set({ state: v })} width="w-[110px]" />
      <FilterSelect label="Match status" value={filters.status} allLabel="All" options={opts(MATCH_STATUSES)} onChange={(v) => set({ status: v })} width="w-[190px]" />

      <div className="flex flex-col gap-1">
        <label className="text-xs text-muted-foreground">Tracking #, order or customer</label>
        <div className="relative">
          <Icon icon="search" className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search…" className="w-[220px] pl-8 text-sm" />
        </div>
      </div>

      <Button variant="ghost" size="sm" className="h-9" onClick={onReset}>
        Reset
      </Button>
      <Button variant="outline" size="icon" className="ml-auto h-9 w-9" onClick={onRefresh} disabled={fetching} aria-label="Refresh Snowflake data">
        <Icon icon="refresh-cw" className={cn("h-4 w-4", fetching && "animate-spin")} />
      </Button>
    </div>
  );
}
