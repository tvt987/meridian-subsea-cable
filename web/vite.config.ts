import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "/meridian-subsea-cable/",
  plugins: [react()],
  build: {
    target: "es2022",
    sourcemap: false,
    chunkSizeWarningLimit: 650,
    modulePreload: {
      polyfill: true,
      resolveDependencies(_filename, deps) {
        return deps.filter(
          (dep) =>
            !dep.includes("ProjectDocsDrawer") &&
            !dep.includes("workbench-deep") &&
            !dep.includes("postprocessing"),
        );
      },
    },
    rollupOptions: {
      output: {
        manualChunks(id) {
          const normalized = id.replace(/\\/g, "/");
          if (normalized.includes("preload-helper")) {
            return "physics-core";
          }
          if (
            normalized.includes("node_modules/three/examples/jsm/postprocessing") ||
            normalized.includes("node_modules/three/examples/jsm/shaders")
          ) {
            return "postprocessing";
          }
          if (normalized.includes("node_modules/three")) {
            return "three";
          }
          if (
            normalized.includes("node_modules/react/") ||
            normalized.includes("node_modules/react-dom/") ||
            normalized.includes("node_modules/scheduler/")
          ) {
            return "react";
          }
          if (
            normalized.includes("/src/components/ProjectDocsDrawer") ||
            normalized.includes("/src/docs/")
          ) {
            return "ProjectDocsDrawer";
          }
          if (normalized.includes("/src/graphics/")) {
            return "graphics-aaa";
          }
          if (
            normalized.includes("/src/engine/catalog") ||
            normalized.includes("/src/engine/opticalBudget") ||
            normalized.includes("/src/engine/faultReroute") ||
            normalized.includes("/src/engine/pfePower")
          ) {
            return "physics-core";
          }
          if (
            normalized.includes("SubseaWorkbenchDrawer") ||
            normalized.includes("GnConcavityChart") ||
            normalized.includes("OsnrSawtoothChart") ||
            normalized.includes("OtdrTraceChart") ||
            normalized.includes("PfeVoltageChart") ||
            normalized.includes("RerouteComparisonChart") ||
            normalized.includes("OutageSitRepPrintable") ||
            normalized.includes("netconfExport") ||
            normalized.includes("resilienceEngine")
          ) {
            return "workbench-deep";
          }
          return undefined;
        },
      },
    },
  },
});
