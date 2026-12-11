import { Outlet } from "react-router";

import { App as AppProvider } from "@superblocksteam/library";

import AppNav from "./components/AppNav";
import { Toaster } from "./components/common/sonner";

export default function AppComponent() {
  return (
    <>
      {/* Do not remove the AppProvider */}
      <AppProvider className="h-full w-full">
        <div className="flex h-full w-full flex-col">
          <AppNav />
          <div className="min-h-0 flex-1 overflow-auto">
            <Outlet />
          </div>
        </div>
      </AppProvider>
      <Toaster />
    </>
  );
}
