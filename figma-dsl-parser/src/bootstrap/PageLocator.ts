// ─────────────────────────────────────────────
// PageLocator
// Responsibility: найти нужные страницы Figma по имени
//
// Figma структура:
//   document → DOCUMENT
//     children → CANVAS (это страницы)
//       children → FRAME (это экраны/секции)
// ─────────────────────────────────────────────

import type { FigmaNode } from "../types/figma.types";

export interface FigmaPage {
  id: string;
  name: string;
  node: FigmaNode;
}

// Нормализация для сравнения без учёта регистра и пробелов
function normalize(name: string): string {
  return name.toLowerCase().replace(/[\s_\-]/g, "");
}

const PAGE_ALIASES: Record<string, string[]> = {
  uikit:    ["uikit", "ui kit", "ui-kit", "designsystem", "design system"],
  main:     ["main", "maindesign", "main design", "screens", "flows"],
  cover:    ["cover"],
  draft:    ["draft", "drafts", "wip"],
};

export function getPageAlias(pageName: string): string | null {
  const n = normalize(pageName);
  for (const [alias, patterns] of Object.entries(PAGE_ALIASES)) {
    if (patterns.some((p) => n.includes(normalize(p)))) return alias;
  }
  return null;
}

// ── Получить все страницы документа ──────────

export function getAllPages(document: FigmaNode): FigmaPage[] {
  if (document.type !== "DOCUMENT") {
    throw new Error("Expected DOCUMENT node as root");
  }
  return (document.children ?? []).map((child) => ({
    id: child.id,
    name: child.name,
    node: child,
  }));
}

// ── Найти страницу по alias ───────────────────

export function findPage(
  document: FigmaNode,
  alias: keyof typeof PAGE_ALIASES
): FigmaPage | null {
  const pages = getAllPages(document);
  return (
    pages.find((p) => getPageAlias(p.name) === alias) ?? null
  );
}

// ── Найти секцию внутри страницы ─────────────
// Например: страница "UI Kit" → секция "Colors"

export function findSection(
  page: FigmaPage,
  sectionName: string
): FigmaNode | null {
  const target = normalize(sectionName);
  return (
    (page.node.children ?? []).find(
      (child) => normalize(child.name).includes(target)
    ) ?? null
  );
}

export function findColorsSectionNode(
  root: FigmaNode,
  maxDepth = 28
): FigmaNode | null {
  function walkExact(node: FigmaNode, depth: number): FigmaNode | null {
    if (depth > maxDepth) return null;
    if (normalize(node.name) === "colors") return node;
    for (const c of node.children ?? []) {
      const r = walkExact(c, depth + 1);
      if (r) return r;
    }
    return null;
  }
  function walkIncludes(node: FigmaNode, depth: number): FigmaNode | null {
    if (depth > maxDepth) return null;
    if (normalize(node.name).includes("colors")) return node;
    for (const c of node.children ?? []) {
      const r = walkIncludes(c, depth + 1);
      if (r) return r;
    }
    return null;
  }
  return walkExact(root, 0) ?? walkIncludes(root, 0);
}

// ── Найти все дочерние фреймы страницы ───────

export function getTopLevelFrames(page: FigmaPage): FigmaNode[] {
  return (page.node.children ?? []).filter(
    (child) => child.type === "FRAME" || child.type === "COMPONENT" || child.type === "INSTANCE"
  );
}
