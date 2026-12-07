import { describe, expect, it } from "vitest";
import { PROJECT_DOCS } from "../../docs/projectDocsData";
import { parseMarkdownDocument, renderInlineMarkdown } from "../ProjectDocsDrawer";

const FORBIDDEN_EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
const FORBIDDEN_HTML_INJECTION_RE =
  /<\s*(script|iframe|object|embed|style|img|svg)\b|\bon\w+\s*=|javascript:/i;

describe("Project Engineering Dossier — 4 Standalone Bilingual Markdown Docs", () => {
  it("loads all 4 separate standalone markdown documents non-empty via Vite ?raw", () => {
    expect(PROJECT_DOCS).toHaveLength(4);
    expect(PROJECT_DOCS.map((d) => d.filename)).toEqual([
      "docs/01-project-overview.md",
      "docs/02-user-guide.md",
      "docs/03-tech-architecture.md",
      "docs/04-engineering-skills.md",
    ]);

    for (const doc of PROJECT_DOCS) {
      expect(doc.content.trim().length).toBeGreaterThan(2000);
      expect(doc.content.startsWith("# ")).toBe(true);
      expect(doc.content).toContain("## ");
      expect(doc.tabLabelVi.length).toBeGreaterThan(4);
      expect(doc.tabLabelEn.length).toBeGreaterThan(4);
    }
  });

  it("contains zero forbidden UI emojis, dingbats, or raw HTML/XSS injection sinks", () => {
    for (const doc of PROJECT_DOCS) {
      expect(FORBIDDEN_EMOJI_RE.test(doc.content)).toBe(false);
      expect(FORBIDDEN_EMOJI_RE.test(doc.tabLabelVi)).toBe(false);
      expect(FORBIDDEN_EMOJI_RE.test(doc.tabLabelEn)).toBe(false);
      expect(FORBIDDEN_HTML_INJECTION_RE.test(doc.content)).toBe(false);
    }
  });

  it("grounds all 4 docs factually in Meridian Subsea domain, Living World ROV & architecture", () => {
    const [overview, guide, arch, skills] = PROJECT_DOCS;

    // 01 Overview: global subsea scale + authentic non-human actors + ROI
    expect(overview.content).toContain("78,660 km");
    expect(overview.content).toContain("Triton ROV-07");
    expect(overview.content).toContain("AUV-Meridian-04");
    expect(overview.content).toContain("CS Rene Descartes");
    expect(overview.content).not.toContain("ROV Pilot Officer");

    // 02 User Guide: 4 Living World phases + Bab el-Mandeb Cut Reroute + DWDM
    expect(guide.content).toContain("AUV-Meridian-04");
    expect(guide.content).toContain("Triton ROV-07");
    expect(guide.content).not.toContain("ROV Pilot Officer");
    expect(guide.content).toContain("ROV Dive");
    expect(guide.content).toContain("Cable Splice");
    expect(guide.content).toContain("OTDR Ping");
    expect(guide.content).toContain("Link Live");
    expect(guide.content).toContain("Bab el-Mandeb");
    expect(guide.content).toContain("DWDM");

    // 03 Tech Architecture: stack versions, 0 PointLights, 60 FPS SwiftShader, OWASP CSP
    expect(arch.content).toContain("^19.0.0");
    expect(arch.content).toContain("^0.170.0");
    expect(arch.content).toContain("net10.0");
    expect(arch.content).toContain("0 PointLights");
    expect(arch.content).toContain("SwiftShader");
    expect(arch.content).toContain("tvt:pause-bg-webgl");
    expect(arch.content).toContain("OWASP");

    // 04 Engineering Skills: competency matrix & real codebase evidence
    expect(skills.content).toContain("Solution Architect");
    expect(skills.content).toContain("golden_vectors.json");
    expect(skills.content).toContain("studioStageRuntime.ts");
    expect(skills.content).toContain("ProjectDocsDrawer.tsx");
  });

  it("parses and inline-renders all 4 markdown docs cleanly without regex re-entrancy stalls", () => {
    for (const doc of PROJECT_DOCS) {
      const parsed = parseMarkdownDocument(doc.content);
      expect(parsed.blocks.length).toBeGreaterThan(10);
      expect(parsed.headings.length).toBeGreaterThan(3);

      for (let i = 0; i < parsed.blocks.length; i++) {
        const blk = parsed.blocks[i];
        if (blk.type === "paragraph" || blk.type === "heading") {
          expect(renderInlineMarkdown(blk.text, `${doc.id}-${i}`).length).toBeGreaterThan(0);
        } else if (blk.type === "ul" || blk.type === "ol") {
          for (const item of blk.items) {
            expect(renderInlineMarkdown(item, `${doc.id}-${i}`).length).toBeGreaterThan(0);
          }
        }
      }
    }
  });
});
