import { Link, useLocation } from "react-router";
import { Icon } from "@/components/ui/icon";
import type { IconName } from "lucide-react/dynamic";
import { cn } from "@/lib/utils";

const NAV_ITEMS: { to: string; label: string; icon: IconName }[] = [
  { to: "/", label: "Pharmacy Volumes", icon: "chart-column-big" },
  { to: "/renewals", label: "Autoship Renewals", icon: "repeat" },
  { to: "/nlk-shipping", label: "Shipping Analytics", icon: "truck" },
  { to: "/routing-optimization", label: "Routing Optimization", icon: "route" },
  { to: "/returns-trend", label: "Returns Trend Analysis", icon: "package-open" },
];

function isActivePath(pathname: string, to: string): boolean {
  const path = pathname.replace(/\/+$/, "") || "/";
  if (to === "/") return !NAV_ITEMS.some((i) => i.to !== "/" && path.endsWith(i.to));
  return path.endsWith(to);
}

export default function AppNav() {
  const { pathname } = useLocation();

  return (
    <nav className="flex h-12 shrink-0 items-center gap-1 border-b bg-background px-4">
      <span className="mr-4 text-sm font-semibold tracking-tight">Vetsource Pharmacy</span>
      {NAV_ITEMS.map((item) => {
        const active = isActivePath(pathname, item.to);
        return (
          <Link
            key={item.to}
            to={item.to}
            className={cn(
              "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
              active
                ? "bg-muted text-foreground"
                : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
            )}
          >
            <Icon icon={item.icon} className="h-4 w-4" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
