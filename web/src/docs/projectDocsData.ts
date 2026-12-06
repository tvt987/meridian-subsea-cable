import overviewRaw from "../../docs/01-project-overview.md?raw";
import userGuideRaw from "../../docs/02-user-guide.md?raw";
import techArchRaw from "../../docs/03-tech-architecture.md?raw";
import skillsRaw from "../../docs/04-engineering-skills.md?raw";

export type ProjectDocId = "overview" | "guide" | "architecture" | "skills";

export interface ProjectDocEntry {
  readonly id: ProjectDocId;
  readonly index: 0 | 1 | 2 | 3;
  readonly code: string;
  readonly filename: string;
  readonly tabLabelVi: string;
  readonly tabLabelEn: string;
  readonly subtitleVi: string;
  readonly subtitleEn: string;
  readonly content: string;
}

function normalizeDoc(raw: string): string {
  return raw.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
}

export const PROJECT_DOCS: readonly ProjectDocEntry[] = [
  {
    id: "overview",
    index: 0,
    code: "01",
    filename: "docs/01-project-overview.md",
    tabLabelVi: "01 Tổng Quan",
    tabLabelEn: "01 Overview",
    subtitleVi: "Bài toán cáp quang biển, 8 CLS / 11 tuyến & Living World 3D",
    subtitleEn: "Subsea domain, 8 CLS / 11 trunks & Living World 3D actors",
    content: normalizeDoc(overviewRaw),
  },
  {
    id: "guide",
    index: 1,
    code: "02",
    filename: "docs/02-user-guide.md",
    tabLabelVi: "02 Hướng Dẫn",
    tabLabelEn: "02 User Guide",
    subtitleVi: "Điều khiển 3D, 4 pha Triton ROV-07 & Bab el-Mandeb Cut Reroute",
    subtitleEn: "3D controls, 4-phase Triton ROV-07 & Bab el-Mandeb reroute",
    content: normalizeDoc(userGuideRaw),
  },
  {
    id: "architecture",
    index: 2,
    code: "03",
    filename: "docs/03-tech-architecture.md",
    tabLabelVi: "03 Công Nghệ",
    tabLabelEn: "03 Tech & Arch",
    subtitleVi: ".NET 10 + React 19 + Three.js, 0 PointLights, 60 FPS & OWASP CSP",
    subtitleEn: ".NET 10 + React 19 + Three.js, 0 PointLights, 60 FPS & OWASP CSP",
    content: normalizeDoc(techArchRaw),
  },
  {
    id: "skills",
    index: 3,
    code: "04",
    filename: "docs/04-engineering-skills.md",
    tabLabelVi: "04 Kỹ Năng",
    tabLabelEn: "04 Skills",
    subtitleVi: "Ma trận năng lực Solution Architect & Full-Stack / 3D Engineering",
    subtitleEn: "Solution Architect & Full-Stack / 3D Engineering competency matrix",
    content: normalizeDoc(skillsRaw),
  },
] as const;
