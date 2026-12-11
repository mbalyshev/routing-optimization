import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import { useApiData } from "@/hooks/useApiData";
import { Icon } from "@/components/ui/icon";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import SummaryCards from "@/components/pharmacy/SummaryCards";
import HourlyVolumeTable from "@/components/pharmacy/HourlyVolumeTable";
import VolumeTrendChart from "@/components/pharmacy/VolumeTrendChart";
import DashboardSkeleton from "@/components/pharmacy/DashboardSkeleton";
import FillerVolumes from "@/components/pharmacy/FillerVolumes";
import PipelineStatus from "@/components/pharmacy/PipelineStatus";
import CycleTimeAnalysis from "@/components/pharmacy/CycleTimeAnalysis";
import WeeklyTrend from "@/components/pharmacy/WeeklyTrend";
import QAMetrics from "@/components/pharmacy/QAMetrics";
import { processPharmacyData } from "@/lib/pharmacy-utils";

export default function Page1Component() {
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());
  const [activeTab, setActiveTab] = useState("overview");

  const isToday = selectedDate === null;
  const apiOptions = {
    refetchInterval: isToday ? 300_000 : false as const,
    staleTime: 60_000,
  };

  // Core volume data
  const { data, loading, fetching, isError, error, refetch } = useApiData(
    "GetPharmacyVolumes",
    { selectedDate },
    apiOptions
  );

  // Filler data
  const {
    data: fillerData,
    loading: fillerLoading,
    fetching: fillerFetching,
  } = useApiData("GetFillerVolumes", { selectedDate }, apiOptions);

  // Pipeline status
  const {
    data: pipelineData,
    loading: pipelineLoading,
    fetching: pipelineFetching,
  } = useApiData("GetPipelineStatus", { selectedDate }, apiOptions);

  // Cycle times
  const {
    data: cycleData,
    loading: cycleLoading,
    fetching: cycleFetching,
  } = useApiData("GetCycleTimes", { selectedDate }, apiOptions);

  // Weekly trend
  const {
    data: weeklyData,
    loading: weeklyLoading,
    fetching: weeklyFetching,
  } = useApiData("GetWeeklyTrend", { selectedDate }, apiOptions);

  // QA metrics
  const {
    data: qaData,
    loading: qaLoading,
    fetching: qaFetching,
  } = useApiData("GetQAMetrics", { selectedDate }, apiOptions);

  // Track last updated time
  const prevFetchingRef = useRef(fetching);
  useEffect(() => {
    if (prevFetchingRef.current && !fetching && !isError) {
      setLastUpdated(new Date());
    }
    prevFetchingRef.current = fetching;
  }, [fetching, isError]);

  const processed = useMemo(() => {
    if (!data) return null;
    return processPharmacyData(
      data.hourlyData,
      data.historicalHourlyAvg,
      data.historicalDailyTotals,
      data.currentHourUTC
    );
  }, [data]);

  const handleDateChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const val = e.target.value;
      if (!val) {
        setSelectedDate(null);
      } else {
        setSelectedDate(val);
      }
    },
    []
  );

  const handleResetToday = useCallback(() => {
    setSelectedDate(null);
  }, []);

  if (loading) {
    return (
      <div className="min-h-full overflow-auto p-6 space-y-6">
        <DashboardHeader
          selectedDate={selectedDate}
          isToday={isToday}
          fetching={false}
          lastUpdated={lastUpdated}
          onDateChange={handleDateChange}
          onResetToday={handleResetToday}
          onRefresh={refetch}
        />
        <DashboardSkeleton />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="min-h-full overflow-auto p-6 space-y-6">
        <DashboardHeader
          selectedDate={selectedDate}
          isToday={isToday}
          fetching={false}
          lastUpdated={lastUpdated}
          onDateChange={handleDateChange}
          onResetToday={handleResetToday}
          onRefresh={refetch}
        />
        <div className="flex flex-col items-center justify-center gap-4 py-20">
          <Icon icon="alert-triangle" className="h-10 w-10 text-destructive" />
          <p className="text-destructive font-medium">
            Failed to load pharmacy volumes
          </p>
          <p className="text-sm text-muted-foreground max-w-md text-center">
            {error instanceof Error ? error.message : String(error)}
          </p>
          <Button variant="outline" onClick={() => refetch()}>
            <Icon icon="refresh-cw" className="mr-2 h-4 w-4" />
            Retry
          </Button>
        </div>
      </div>
    );
  }

  if (!processed) return null;

  return (
    <div className="min-h-full overflow-auto p-6 space-y-6">
      <DashboardHeader
        selectedDate={selectedDate}
        isToday={isToday}
        fetching={fetching}
        lastUpdated={lastUpdated}
        onDateChange={handleDateChange}
        onResetToday={handleResetToday}
        onRefresh={refetch}
      />

      {/* Summary cards always visible */}
      <div className={fetching ? "opacity-70 transition-opacity" : ""}>
        <SummaryCards
          summaries={processed.summaries}
          combinedTotal={processed.combinedTotal}
          throughput={pipelineData?.throughput}
          sla={pipelineData?.sla}
        />
      </div>

      {/* Tabbed sections */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="w-fit">
          <TabsTrigger value="overview" className="gap-1.5">
            <Icon icon="bar-chart-3" className="h-3.5 w-3.5" />
            Overview
          </TabsTrigger>
          <TabsTrigger value="pipeline" className="gap-1.5">
            <Icon icon="git-branch" className="h-3.5 w-3.5" />
            Pipeline
          </TabsTrigger>
          <TabsTrigger value="cycle-time" className="gap-1.5">
            <Icon icon="timer" className="h-3.5 w-3.5" />
            Cycle Time
          </TabsTrigger>
          <TabsTrigger value="weekly" className="gap-1.5">
            <Icon icon="calendar-days" className="h-3.5 w-3.5" />
            7-Day Trend
          </TabsTrigger>
          <TabsTrigger value="qa" className="gap-1.5">
            <Icon icon="shield-check" className="h-3.5 w-3.5" />
            QA Metrics
          </TabsTrigger>
        </TabsList>

        {/* Overview Tab — original dashboard content */}
        <TabsContent value="overview" className="space-y-6 mt-4">
          <div className={fetching ? "opacity-70 transition-opacity" : ""}>
            <div className="space-y-6">
              <VolumeTrendChart chartData={processed.chartData} />
              <HourlyVolumeTable
                rows={processed.tableRows}
                summaries={processed.summaries}
              />
              <div className={fillerFetching && !fillerLoading ? "opacity-70 transition-opacity" : ""}>
                <FillerVolumes
                  fillers={fillerData?.fillers ?? []}
                  loading={fillerLoading}
                />
              </div>
            </div>
          </div>
        </TabsContent>

        {/* Pipeline Tab */}
        <TabsContent value="pipeline" className="mt-4">
          <div className={pipelineFetching && !pipelineLoading ? "opacity-70 transition-opacity" : ""}>
            <PipelineStatus
              pipeline={pipelineData?.pipeline ?? []}
              throughput={pipelineData?.throughput ?? []}
              loading={pipelineLoading}
            />
          </div>
        </TabsContent>

        {/* Cycle Time Tab */}
        <TabsContent value="cycle-time" className="mt-4">
          <div className={cycleFetching && !cycleLoading ? "opacity-70 transition-opacity" : ""}>
            <CycleTimeAnalysis
              summary={cycleData?.summary ?? []}
              hourly={cycleData?.hourly ?? []}
              loading={cycleLoading}
            />
          </div>
        </TabsContent>

        {/* 7-Day Trend Tab */}
        <TabsContent value="weekly" className="mt-4">
          <div className={weeklyFetching && !weeklyLoading ? "opacity-70 transition-opacity" : ""}>
            <WeeklyTrend
              daily={weeklyData?.daily ?? []}
              loading={weeklyLoading}
            />
          </div>
        </TabsContent>

        {/* QA Metrics Tab */}
        <TabsContent value="qa" className="mt-4">
          <div className={qaFetching && !qaLoading ? "opacity-70 transition-opacity" : ""}>
            <QAMetrics
              users={qaData?.users ?? []}
              summary={qaData?.summary ?? []}
              loading={qaLoading}
            />
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

// --- Header sub-component ---

type DashboardHeaderProps = {
  selectedDate: string | null;
  isToday: boolean;
  fetching: boolean;
  lastUpdated: Date;
  onDateChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onResetToday: () => void;
  onRefresh: () => void;
};

function DashboardHeader({
  selectedDate,
  isToday,
  fetching,
  lastUpdated,
  onDateChange,
  onResetToday,
  onRefresh,
}: DashboardHeaderProps) {
  const dateDisplay = isToday
    ? new Date().toLocaleDateString("en-US", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : new Date(selectedDate + "T12:00:00").toLocaleDateString("en-US", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      });

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-1">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight">
            Pharmacy Volumes
          </h1>
          {isToday && (
            <Badge variant="outline" className="text-xs gap-1">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Live
            </Badge>
          )}
        </div>
        <p className="text-sm text-muted-foreground">{dateDisplay}</p>
      </div>

      <div className="flex items-center gap-2">
        <Input
          type="date"
          value={selectedDate ?? ""}
          onChange={onDateChange}
          max={new Date().toISOString().split("T")[0]}
          className="w-[160px] text-sm"
        />
        {!isToday && (
          <Button variant="outline" size="sm" onClick={onResetToday}>
            Today
          </Button>
        )}
        <Button
          variant="outline"
          size="icon"
          onClick={onRefresh}
          disabled={fetching}
          className="h-9 w-9"
        >
          <Icon
            icon="refresh-cw"
            className={`h-4 w-4 ${fetching ? "animate-spin" : ""}`}
          />
        </Button>
        <span className="text-xs text-muted-foreground whitespace-nowrap">
          {fetching
            ? "Updating…"
            : `Updated ${lastUpdated.toLocaleTimeString()}`}
        </span>
      </div>
    </div>
  );
}
