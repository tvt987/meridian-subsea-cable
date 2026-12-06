import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { PROJECT_DOCS } from "../docs/projectDocsData";
import type { Locale } from "../engine/types";

export interface ProjectDocsDrawerProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly locale: Locale;
}

interface HeadingAnchor {
  readonly id: string;
  readonly text: string;
  readonly level: number;
}

type MarkdownBlock =
  | { readonly type: "heading"; readonly level: 1 | 2 | 3 | 4; readonly text: string; readonly id: string }
  | { readonly type: "paragraph"; readonly text: string }
  | { readonly type: "blockquote"; readonly lines: readonly string[] }
  | { readonly type: "code"; readonly language: string; readonly code: string }
  | { readonly type: "ul"; readonly items: readonly string[] }
  | { readonly type: "ol"; readonly items: readonly string[] }
  | { readonly type: "table"; readonly headers: readonly string[]; readonly rows: ReadonlyArray<readonly string[]> }
  | { readonly type: "hr" };

function slugifyHeading(text: string, idx: number): string {
  const base = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `doc-sec-${idx}-${base || "section"}`;
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes("|")) return false;
  const cells = splitTableRow(trimmed);
  return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}

function parseMarkdownBlocks(markdown: string): {
  readonly blocks: readonly MarkdownBlock[];
  readonly headings: readonly HeadingAnchor[];
} {
  const lines = markdown.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").split("\n");
  const blocks: MarkdownBlock[] = [];
  const headings: HeadingAnchor[] = [];
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (trimmed.length === 0) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith("```")) {
      const language = trimmed.slice(3).trim() || "text";
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({ type: "code", language, code: codeLines.join("\n") });
      continue;
    }

    // Horizontal rule
    if (/^-{3,}$/.test(trimmed) || /^\*{3,}$/.test(trimmed)) {
      blocks.push({ type: "hr" });
      i += 1;
      continue;
    }

    // Headings (# .. ####)
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3 | 4;
      const text = headingMatch[2].trim();
      const id = slugifyHeading(text, headings.length);
      headings.push({ id, text, level });
      blocks.push({ type: "heading", level, text, id });
      i += 1;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i += 1;
      }
      blocks.push({ type: "blockquote", lines: quoteLines });
      continue;
    }

    // Pipe Table
    if (trimmed.includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length) {
        const rowTrim = lines[i].trim();
        if (!rowTrim.includes("|") || rowTrim.length === 0) break;
        rows.push(splitTableRow(rowTrim));
        i += 1;
      }
      blocks.push({ type: "table", headers, rows });
      continue;
    }

    // Unordered list (- or *)
    if (/^\s*[-*]\s+/.test(rawLine)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        const itemText = lines[i].replace(/^\s*[-*]\s+/, "").trim();
        items.push(itemText);
        i += 1;
      }
      blocks.push({ type: "ul", items });
      continue;
    }

    // Ordered list (1. 2. ...)
    if (/^\s*\d+\.\s+/.test(rawLine)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        const itemText = lines[i].replace(/^\s*\d+\.\s+/, "").trim();
        items.push(itemText);
        i += 1;
      }
      blocks.push({ type: "ol", items });
      continue;
    }

    // Paragraph (coalesce consecutive non-block lines)
    const paraLines: string[] = [trimmed];
    i += 1;
    while (i < lines.length) {
      const nextRaw = lines[i];
      const nextTrim = nextRaw.trim();
      if (
        nextTrim.length === 0 ||
        nextTrim.startsWith("```") ||
        nextTrim.startsWith("#") ||
        nextTrim.startsWith(">") ||
        /^-{3,}$/.test(nextTrim) ||
        /^\s*[-*]\s+/.test(nextRaw) ||
        /^\s*\d+\.\s+/.test(nextRaw) ||
        (nextTrim.includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(nextTrim);
      i += 1;
    }
    blocks.push({ type: "paragraph", text: paraLines.join(" ") });
  }

  return { blocks, headings };
}

const INLINE_TOKEN_SOURCE = "(`[^`]+`|\\*\\*[^*]+\\*\\*|\\*[^*\\n]+\\*|\\[[^\\]]+\\]\\([^)]+\\))";

export function parseMarkdownDocument(markdown: string) {
  return parseMarkdownBlocks(markdown);
}

export function renderInlineMarkdown(text: string, keyPrefix: string): ReactNode[] {
  const tokenRe = new RegExp(INLINE_TOKEN_SOURCE, "g");
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let matchIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    const tokenKey = `${keyPrefix}-${matchIndex++}`;

    if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push(
        <code key={tokenKey} className="docs-inline-code mono">
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push(
        <strong key={tokenKey} className="docs-strong">
          {renderInlineMarkdown(token.slice(2, -2), `${tokenKey}-b`)}
        </strong>,
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      nodes.push(
        <em key={tokenKey} className="docs-em">
          {token.slice(1, -1)}
        </em>,
      );
    } else if (token.startsWith("[")) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (linkMatch) {
        const label = linkMatch[1];
        const href = linkMatch[2].trim();
        if (/^https?:\/\//i.test(href)) {
          nodes.push(
            <a
              key={tokenKey}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="docs-link"
            >
              {label}
            </a>,
          );
        } else {
          nodes.push(<span key={tokenKey}>{label}</span>);
        }
      } else {
        nodes.push(token);
      }
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

export default function ProjectDocsDrawer({
  isOpen,
  onClose,
  locale,
}: ProjectDocsDrawerProps) {
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [copied, setCopied] = useState<boolean>(false);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);

  const activeDoc = PROJECT_DOCS[activeIndex] ?? PROJECT_DOCS[0];

  const parsed = useMemo(
    () => parseMarkdownBlocks(activeDoc.content),
    [activeDoc.content],
  );

  const sectionAnchors = useMemo(
    () => parsed.headings.filter((h) => h.level === 2),
    [parsed.headings],
  );

  // Pause background WebGL to 0% GPU while reading documentation, resume cleanly on close/unmount
  useEffect(() => {
    if (typeof window === "undefined") return;
    window.dispatchEvent(
      new CustomEvent("tvt:pause-bg-webgl", { detail: { paused: isOpen } }),
    );
    return () => {
      window.dispatchEvent(
        new CustomEvent("tvt:pause-bg-webgl", { detail: { paused: false } }),
      );
    };
  }, [isOpen]);

  // Escape key closes the Docs Reader
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [isOpen, onClose]);

  // Reset reading scroll position when switching tabs
  useEffect(() => {
    if (scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = 0;
    }
    setCopied(false);
  }, [activeIndex]);

  const handleCopyMarkdown = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(activeDoc.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }, [activeDoc.content]);

  const handleJumpSection = useCallback((anchorId: string) => {
    const container = scrollBodyRef.current;
    if (!container) return;
    const target = container.querySelector<HTMLElement>(`#${CSS.escape(anchorId)}`);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, []);

  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="docs-modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <section
        className="docs-modal-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={
          locale === "vi"
            ? "Hồ Sơ Kỹ Thuật & Tài Liệu Dự Án Meridian Subsea"
            : "Meridian Subsea Engineering Dossier & Documentation"
        }
        data-testid="project-docs-drawer"
      >
        {/* TOP HEADER */}
        <header className="docs-modal-header">
          <div className="docs-header-meta">
            <span className="docs-dossier-pill mono">MERIDIAN SUBSEA v4.0 // DOSSIER</span>
            <span className="docs-file-path mono">{activeDoc.filename}</span>
            <span className="docs-gpu-badge mono">WebGL PAUSED · 0% GPU</span>
          </div>

          <div className="docs-header-actions">
            <button
              type="button"
              className={`docs-action-btn${copied ? " copied" : ""}`}
              onClick={handleCopyMarkdown}
            >
              {copied
                ? locale === "vi"
                  ? "Đã Sao Chép MD"
                  : "Copied Markdown"
                : locale === "vi"
                  ? "Sao Chép Markdown"
                  : "Copy Markdown"}
            </button>
            <button
              type="button"
              className="docs-close-btn mono"
              onClick={onClose}
              aria-label={locale === "vi" ? "Đóng tài liệu" : "Close documentation"}
            >
              ESC · X
            </button>
          </div>
        </header>

        {/* 4 STANDALONE MARKDOWN TABS */}
        <nav
          className="docs-tab-strip"
          role="tablist"
          aria-label={locale === "vi" ? "4 Tài liệu dự án" : "Project documentation tabs"}
        >
          {PROJECT_DOCS.map((doc) => {
            const isSelected = doc.index === activeIndex;
            return (
              <button
                key={doc.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                data-testid={`project-docs-tab-${doc.index}`}
                className={`docs-tab-btn${isSelected ? " active" : ""}`}
                onClick={() => setActiveIndex(doc.index)}
              >
                <span className="docs-tab-title">
                  {locale === "vi" ? doc.tabLabelVi : `${doc.tabLabelVi} · ${doc.tabLabelEn.slice(3)}`}
                </span>
                <span className="docs-tab-sub">
                  {locale === "vi" ? doc.subtitleVi : doc.subtitleEn}
                </span>
              </button>
            );
          })}
        </nav>

        {/* QUICK SECTION JUMP BAR */}
        {sectionAnchors.length > 0 && (
          <div className="docs-toc-strip" aria-label="Quick section jump">
            <span className="docs-toc-label mono">
              {locale === "vi" ? "MỤC NHANH:" : "JUMP TO:"}
            </span>
            <div className="docs-toc-pills">
              {sectionAnchors.map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  className="docs-toc-pill"
                  onClick={() => handleJumpSection(sec.id)}
                >
                  {sec.text}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* PURE REACT JSX MARKDOWN READER BODY (ZERO dangerouslySetInnerHTML!) */}
        <article className="docs-reader-body" ref={scrollBodyRef}>
          <div className="docs-prose">
            {parsed.blocks.map((block, bIdx) => {
              const key = `blk-${activeDoc.id}-${bIdx}`;
              switch (block.type) {
                case "heading":
                  if (block.level === 1) {
                    return (
                      <h1 key={key} id={block.id} className="docs-h1">
                        {renderInlineMarkdown(block.text, key)}
                      </h1>
                    );
                  }
                  if (block.level === 2) {
                    return (
                      <h2 key={key} id={block.id} className="docs-h2">
                        {renderInlineMarkdown(block.text, key)}
                      </h2>
                    );
                  }
                  if (block.level === 3) {
                    return (
                      <h3 key={key} id={block.id} className="docs-h3">
                        {renderInlineMarkdown(block.text, key)}
                      </h3>
                    );
                  }
                  return (
                    <h4 key={key} id={block.id} className="docs-h4">
                      {renderInlineMarkdown(block.text, key)}
                    </h4>
                  );

                case "paragraph":
                  return (
                    <p key={key} className="docs-p">
                      {renderInlineMarkdown(block.text, key)}
                    </p>
                  );

                case "blockquote":
                  return (
                    <blockquote key={key} className="docs-quote">
                      {block.lines.map((line, lIdx) => (
                        <Fragment key={`${key}-q-${lIdx}`}>
                          {lIdx > 0 && " "}
                          {renderInlineMarkdown(line, `${key}-q-${lIdx}`)}
                        </Fragment>
                      ))}
                    </blockquote>
                  );

                case "code":
                  return (
                    <div key={key} className="docs-code-wrap">
                      <div className="docs-code-head mono">{block.language}</div>
                      <pre className="docs-code-pre mono">
                        <code>{block.code}</code>
                      </pre>
                    </div>
                  );

                case "ul":
                  return (
                    <ul key={key} className="docs-list docs-ul">
                      {block.items.map((item, idx) => (
                        <li key={`${key}-li-${idx}`}>
                          {renderInlineMarkdown(item, `${key}-li-${idx}`)}
                        </li>
                      ))}
                    </ul>
                  );

                case "ol":
                  return (
                    <ol key={key} className="docs-list docs-ol">
                      {block.items.map((item, idx) => (
                        <li key={`${key}-oli-${idx}`}>
                          {renderInlineMarkdown(item, `${key}-oli-${idx}`)}
                        </li>
                      ))}
                    </ol>
                  );

                case "table":
                  return (
                    <div key={key} className="docs-table-scroll">
                      <table className="docs-table">
                        <thead>
                          <tr>
                            {block.headers.map((header, hIdx) => (
                              <th key={`${key}-th-${hIdx}`}>
                                {renderInlineMarkdown(header, `${key}-th-${hIdx}`)}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {block.rows.map((row, rIdx) => (
                            <tr key={`${key}-tr-${rIdx}`}>
                              {row.map((cell, cIdx) => (
                                <td key={`${key}-td-${rIdx}-${cIdx}`}>
                                  {renderInlineMarkdown(cell, `${key}-td-${rIdx}-${cIdx}`)}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );

                case "hr":
                  return <hr key={key} className="docs-hr" />;
              }
            })}
          </div>
        </article>
      </section>
    </div>
  );
}
