import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "/meridian-subsea-cable/",
  plugins: [react()],
  build: {
    target: "es2022",
    sourcemap: false,
    chunkSizeWarningLimit: 650,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/three")) {
            return "three";
          }
          if (
            id.includes("node_modules/react/") ||
            id.includes("node_modules/react-dom/") ||
            id.includes("node_modules/scheduler/")
          ) {
            return "react";
          }
          if (id.includes("/src/graphics/") || id.includes("\\src\\graphics\\")) {
            return "graphics-aaa";
          }
          if (
            id.includes("SubseaWorkbenchDrawer") ||
            id.includes("GnConcavityChart") ||
            id.includes("OsnrSawtoothChart") ||
            id.includes("OtdrTraceChart") ||
            id.includes("PfeVoltageChart") ||
            id.includes("RerouteComparisonChart") ||
            id.includes("OutageSitRepPrintable") ||
            id.includes("netconfExport") ||
            id.includes("resilienceEngine")
          ) {
            return "workbench-deep";
          }
          return undefined;
        },
      },
    },
  },
});
