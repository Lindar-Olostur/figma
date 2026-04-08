import type { FigmaNode, FigmaFileResponse, FigmaColor } from "../types/figma.types";
import { findPage } from "./PageLocator";

export interface ColorToken {
  figmaName: string;
  tokenName: string;
  group: string;
  variant: string;
  r: number;
  g: number;
  b: number;
  a: number;
  hex: string;
  styleId: string;
}

// ── Утилиты ───────────────────────────────────

function toHex(c: FigmaColor): string {
  const r = Math.round(c.r * 255).toString(16).padStart(2, "0");
  const g = Math.round(c.g * 255).toString(16).padStart(2, "0");
  const b = Math.round(c.b * 255).toString(16).padStart(2, "0");
  return `#${r}${g}${b}`;
}

function toTokenName(figmaName: string): string {
  return figmaName
    .split("/")
    .map((part, i) => {
      const clean = part.trim().replace(/[^a-zA-Z0-9]/g, " ").trim();
      const words = clean.split(/\s+/);
      return words
        .map((w, j) =>
          i === 0 && j === 0
            ? w.toLowerCase()
            : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()
        )
        .join("");
    })
    .join("");
}

function parseNameParts(figmaName: string): { group: string; variant: string } {
  const parts = figmaName.split("/").map((p) => p.trim());
  const group = parts[0] ?? figmaName;
  const variant = parts.slice(1).join("/") || "default";
  return { group, variant };
}

// ── Обход поддерева ───────────────────────────

function collectFillColors(
  node: FigmaNode,
  result: Map<string, FigmaColor>
): void {
  const styleId = node.styles?.fill;
  if (styleId && !result.has(styleId)) {
    const solidFill = (node.fills ?? []).find(
      (f) => f.type === "SOLID" && f.visible !== false && f.color
    );
    if (solidFill?.color) {
      result.set(styleId, solidFill.color);
    }
  }
  for (const child of node.children ?? []) {
    collectFillColors(child, result);
  }
}

// ── Whitelist фильтр ──────────────────────────
// Если prefixes не задан — берём всё.
// Если задан — берём только то что начинается с одного из префиксов.
// Сравнение без учёта регистра.

function matchesPrefixes(name: string, prefixes: string[]): boolean {
  if (prefixes.length === 0) return true;
  // Регистрозависимое сравнение — "fill/" != "Fill/"
  return prefixes.some((p) => name.startsWith(p));
}

// ── Главная функция ───────────────────────────

export interface ExtractColorsOptions {
  /** Whitelist префиксов. Пусто = брать всё. */
  colorPrefixes?: string[];
}

export function extractColors(
  file: FigmaFileResponse,
  options: ExtractColorsOptions = {}
): ColorToken[] {
  const prefixes = options.colorPrefixes ?? [];

  const fillStyleIds = Object.entries(file.styles ?? {})
    .filter(([, meta]) => meta.styleType === "FILL")
    .map(([id, meta]) => ({ id, name: meta.name }));

  if (fillStyleIds.length === 0) return [];

  const uiKitPage = findPage(file.document, "uikit");
  const searchRoot: FigmaNode = uiKitPage ? uiKitPage.node : file.document;

  if (!uiKitPage) {
    console.warn("  ⚠️  Страница UI Kit не найдена, читаем весь документ");
    console.warn(`     Страницы: ${
      (file.document.children ?? []).map((p) => `"${p.name}"`).join(", ")
    }`);
  } else {
    console.log(`  📄 Читаем цвета из страницы: "${uiKitPage.name}"`);
  }

  if (prefixes.length > 0) {
    console.log(`  🔍 Whitelist: ${prefixes.map((p) => `"${p}"`).join(", ")}`);
  }

  const colorMap = new Map<string, FigmaColor>();
  collectFillColors(searchRoot, colorMap);

  const tokens: ColorToken[] = [];
  const seenNames = new Set<string>();

  for (const { id, name } of fillStyleIds) {
    // Whitelist фильтр
    if (!matchesPrefixes(name, prefixes)) continue;

    // Дедупликация по имени
    if (seenNames.has(name)) continue;
    seenNames.add(name);

    const color = colorMap.get(id);
    if (!color) continue;

    const { group, variant } = parseNameParts(name);

    tokens.push({
      figmaName: name,
      tokenName: toTokenName(name),
      group,
      variant,
      r: color.r,
      g: color.g,
      b: color.b,
      a: color.a,
      hex: toHex(color),
      styleId: id,
    });
  }

  return tokens.sort((a, b) => a.figmaName.localeCompare(b.figmaName));
}

export type GroupedColors = Record<string, ColorToken[]>;

export function groupColorsBySection(tokens: ColorToken[]): GroupedColors {
  const result: GroupedColors = {};
  for (const token of tokens) {
    if (!result[token.group]) result[token.group] = [];
    result[token.group].push(token);
  }
  return result;
}
