import RoutingOptimizationTab from "@/components/routing/RoutingOptimizationTab";

export default function RoutingOptimizationPage() {
  return (
    <div className="h-full space-y-6 overflow-auto p-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight">Routing Optimization</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Where orders should have shipped from under ZIP3 routing priorities versus where they
          actually shipped, across PDX, HBG, NLK and ATL. Days are Pacific time.
        </p>
      </div>
      <RoutingOptimizationTab />
    </div>
  );
}
