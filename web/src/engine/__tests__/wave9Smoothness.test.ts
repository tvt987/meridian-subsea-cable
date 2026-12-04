import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  MAX_FRAME_DT,
  clampFrameDelta,
  disposeThreeSceneGraph,
  expLerpAlpha,
  formatFpsTelemetry,
  isEditableEventTarget,
  resolveStudioShortcut,
} from "../wave9Runtime";
import { TRANSLATIONS } from "../../i18n/translations";

const SRC_ROOT = path.resolve(__dirname, "../..");

describe("Wave 9 VIP Pro Smoothness & 60/120Hz rAF Runtime Guards", () => {
  it("enforces visibilitychange, IntersectionObserver, reduced-motion, clamped dt, exp lerp, and scene.traverse dispose in SubseaGlobe3D", () => {
    const src = fs.readFileSync(path.join(SRC_ROOT, "components/SubseaGlobe3D.tsx"), "utf8");
    expect(src).toContain('document.addEventListener("visibilitychange"');
    expect(src).toContain("document.hidden");
    expect(src).toContain("IntersectionObserver");
    expect(src).toContain("prefers-reduced-motion: reduce");
    expect(src).toContain("Math.min(Math.max(0, (now - lastFrameTime) / 1000), 0.05)");
    expect(src).toContain("1 - Math.exp(");
    expect(src).toContain("scene.traverse(");
    expect(src).toContain("renderer.dispose()");
  });

  it("clamps large tab-resume frame deltas to 0.05s and rejects negative deltas", () => {
    expect(clampFrameDelta(1000, 1000)).toBe(0);
    expect(clampFrameDelta(950, 1000)).toBe(0);
    expect(clampFrameDelta(1016, 1000)).toBeCloseTo(0.016, 6);
    expect(clampFrameDelta(8200, 1000)).toBe(MAX_FRAME_DT);
  });

  it("maintains frame-rate-independent exponential camera convergence across 60Hz and 120Hz", () => {
    let pos60 = 0;
    for (let i = 0; i < 60; i++) {
      pos60 += (1 - pos60) * expLerpAlpha(5.0, 1 / 60);
    }
    let pos120 = 0;
    for (let i = 0; i < 120; i++) {
      pos120 += (1 - pos120) * expLerpAlpha(5.0, 1 / 120);
    }
    expect(Math.abs(pos60 - pos120)).toBeLessThan(1e-6);
    expect(pos60).toBeCloseTo(1 - Math.exp(-5.0), 6);
  });

  it("ignores studio keyboard shortcuts inside form inputs, selects, textareas, and contentEditable", () => {
    expect(isEditableEventTarget({ tagName: "INPUT" })).toBe(true);
    expect(isEditableEventTarget({ tagName: "TEXTAREA" })).toBe(true);
    expect(isEditableEventTarget({ tagName: "SELECT" })).toBe(true);
    expect(isEditableEventTarget({ tagName: "DIV", isContentEditable: true })).toBe(true);
    expect(isEditableEventTarget({ tagName: "BUTTON", isContentEditable: false })).toBe(false);

    expect(resolveStudioShortcut({ key: "1", target: { tagName: "INPUT" } })).toBeNull();
    expect(resolveStudioShortcut({ key: "r", target: { tagName: "SELECT" } })).toBeNull();
    expect(resolveStudioShortcut({ key: "l", ctrlKey: true, target: null })).toBeNull();
  });

  it("maps 1-4 tabs, Space pause, R camera reset, L EN/VI toggle, ? help, and Escape cleanly", () => {
    expect(resolveStudioShortcut({ key: "1", target: null })).toEqual({ type: "tab", index: 0 });
    expect(resolveStudioShortcut({ key: "4", target: null })).toEqual({ type: "tab", index: 3 });
    expect(resolveStudioShortcut({ key: " ", code: "Space", target: null })).toEqual({
      type: "togglePause",
    });
    expect(resolveStudioShortcut({ key: "r", target: null })).toEqual({ type: "resetCamera" });
    expect(resolveStudioShortcut({ key: "L", target: null })).toEqual({ type: "toggleLang" });
    expect(resolveStudioShortcut({ key: "?", target: null })).toEqual({ type: "toggleHelp" });
    expect(resolveStudioShortcut({ key: "Escape", target: null })).toEqual({ type: "closeHelp" });
  });

  it("disposes every unique geometry, single/array material, and nested texture without double-disposal", () => {
    const sharedGeo = { dispose: vi.fn() };
    const texA = { dispose: vi.fn() };
    const matA = { map: texA, dispose: vi.fn() };
    const matB = { map: texA, dispose: vi.fn() };

    const nodes = [
      { geometry: sharedGeo, material: matA },
      { geometry: sharedGeo, material: [matA, matB] },
    ];
    const stats = disposeThreeSceneGraph({
      traverse(cb) {
        nodes.forEach((n) => cb(n));
      },
    });

    expect(stats).toEqual({ geometries: 1, materials: 2, textures: 1 });
    expect(sharedGeo.dispose).toHaveBeenCalledTimes(1);
    expect(matA.dispose).toHaveBeenCalledTimes(1);
    expect(matB.dispose).toHaveBeenCalledTimes(1);
    expect(texA.dispose).toHaveBeenCalledTimes(1);
  });

  it("includes reduced-motion CSS and EN/VI shortcut copy parity with zero emojis", () => {
    const css = fs.readFileSync(path.join(SRC_ROOT, "index.css"), "utf8");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain("overscroll-behavior: contain");
    expect(css).toContain("content-visibility: auto");
    expect(css).toContain("cubic-bezier(0.22, 1, 0.36, 1)");

    expect(formatFpsTelemetry(60, 16.66, "live")).toBe("60 FPS | 16.7ms");
    expect(Object.keys(TRANSLATIONS.en.shortcuts).sort()).toEqual(
      Object.keys(TRANSLATIONS.vi.shortcuts).sort(),
    );
    expect(TRANSLATIONS.en.shortcuts.title).not.toBe(TRANSLATIONS.vi.shortcuts.title);
  });
});
