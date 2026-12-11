import { useState, useEffect, useRef, useCallback } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  type DetailFilters,
  OUTCOMES,
  PHARMACIES,
  EVENT_TYPES,
} from "@/lib/renewal-utils";

const ALL = "__all__";

type DetailFiltersBarProps = {
  filters: DetailFilters;
  onChange: (next: DetailFilters) => void;
};

function FilterSelect({
  value,
  placeholder,
  options,
  onChange,
  width,
}: {
  value: string | null;
  placeholder: string;
  options: string[];
  onChange: (v: string | null) => void;
  width: string;
}) {
  return (
    <Select value={value ?? ALL} onValueChange={(v) => onChange(v === ALL ? null : v)}>
      <SelectTrigger className={`${width} text-sm`}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{placeholder}</SelectItem>
        {options.map((o) => (
          <SelectItem key={o} value={o}>
            {o}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export default function DetailFiltersBar({ filters, onChange }: DetailFiltersBarProps) {
  const [searchDraft, setSearchDraft] = useState(filters.search ?? "");
  const timerRef = useRef<ReturnType<typeof setTimeout>>();
  const filtersRef = useRef(filters);
  filtersRef.current = filters;

  useEffect(() => {
    setSearchDraft(filters.search ?? "");
  }, [filters.search]);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const handleSearch = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const v = e.target.value;
      setSearchDraft(v);
      clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        onChange({ ...filtersRef.current, search: v.trim() || null });
      }, 500);
    },
    [onChange]
  );

  const hasFilters =
    filters.outcome || filters.pharmacy || filters.eventType || filters.search;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative">
        <Icon
          icon="search"
          className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          value={searchDraft}
          onChange={handleSearch}
          placeholder="User, pet, Rx # or SKU"
          className="w-[220px] pl-8 text-sm"
        />
      </div>
      <FilterSelect
        value={filters.outcome}
        placeholder="All outcomes"
        options={OUTCOMES.map((o) => o.label)}
        onChange={(v) => onChange({ ...filters, outcome: v })}
        width="w-[230px]"
      />
      <FilterSelect
        value={filters.pharmacy}
        placeholder="All pharmacies"
        options={PHARMACIES}
        onChange={(v) => onChange({ ...filters, pharmacy: v })}
        width="w-[150px]"
      />
      <FilterSelect
        value={filters.eventType}
        placeholder="All event types"
        options={EVENT_TYPES}
        onChange={(v) => onChange({ ...filters, eventType: v })}
        width="w-[170px]"
      />
      {hasFilters && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() =>
            onChange({ outcome: null, pharmacy: null, eventType: null, search: null })
          }
        >
          Clear
        </Button>
      )}
    </div>
  );
}
