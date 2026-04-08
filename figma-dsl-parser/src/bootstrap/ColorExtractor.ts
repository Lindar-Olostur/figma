import type {
  FigmaNode,
  FigmaFileResponse,
  FigmaColor,
  FigmaPaint,
} from "../types/figma.types";
import { findColorsSectionNode, findPage } from "./PageLocator";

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

function colorFromPaint(paint: FigmaPaint): FigmaColor | null {
  if (paint.visible === false) return null;
  if (paint.type === "SOLID" && paint.color) return paint.color;
  if (
    typeof paint.type === "string" &&
    paint.type.startsWith("GRADIENT") &&
    paint.gradientStops?.[0]?.color
  ) {
    return paint.gradientStops[0].color;
  }
  return null;
}

function collectPaintStyleColors(
  node: FigmaNode,
  result: Map<string, FigmaColor>
): void {
  const fillSid = node.styles?.fill;
  if (fillSid && !result.has(fillSid)) {
    for (const paint of node.fills ?? []) {
      const c = colorFromPaint(paint);
      if (c) {
        result.set(fillSid, c);
        break;
      }
    }
  }
  const strokeSid = node.styles?.stroke;
  if (strokeSid && !result.has(strokeSid)) {
    for (const paint of node.strokes ?? []) {
      const c = colorFromPaint(paint);
      if (c) {
        result.set(strokeSid, c);
        break;
      }
    }
  }
  for (const child of node.children ?? []) {
    collectPaintStyleColors(child, result);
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
  /**
   * Устаревающий фильтр по префиксу имени стиля. Используется только если
   * на странице UI Kit не найден блок Colors — тогда обход идёт по всей странице.
   */
  colorPrefixes?: string[];
}

export function extractColors(
  file: FigmaFileResponse,
  options: ExtractColorsOptions = {}
): ColorToken[] {
  const prefixes = options.colorPrefixes ?? [];
  const styleTable = file.styles ?? {};
  const fillStyleCount = Object.values(styleTable).filter(
    (m) => m.styleType === "FILL"
  ).length;
  if (fillStyleCount === 0) return [];

  const uiKitPage = findPage(file.document, "uikit");
  let searchRoot: FigmaNode;
  let applyPrefixFilter = false;

  if (!uiKitPage) {
    console.warn("  ⚠️  Страница UI Kit не найдена, читаем весь документ");
    console.warn(
      `     Страницы: ${(file.document.children ?? [])
        .map((p) => `"${p.name}"`)
        .join(", ")}`
    );
    searchRoot = file.document;
    applyPrefixFilter = prefixes.length > 0;
  } else {
    console.log(`  📄 Страница: "${uiKitPage.name}"`);
    const colorsBlock = findColorsSectionNode(uiKitPage.node);
    if (colorsBlock) {
      searchRoot = colorsBlock;
      console.log(`  📂 Блок: "${colorsBlock.name}" (все FILL-стили из слоя)`);
    } else {
      searchRoot = uiKitPage.node;
      applyPrefixFilter = prefixes.length > 0;
      if (applyPrefixFilter) {
        console.log(`  🔍 Whitelist: ${prefixes.map((p) => `"${p}"`).join(", ")}`);
      } else {
        console.log("  🔍 Слой Colors не найден — обход всей страницы UI Kit");
      }
    }
  }

  const colorMap = new Map<string, FigmaColor>();
  collectPaintStyleColors(searchRoot, colorMap);

  const tokens: ColorToken[] = [];
  const seenNames = new Set<string>();

  const sortedIds = [...colorMap.keys()].sort((a, b) => {
    const na = styleTable[a]?.name ?? a;
    const nb = styleTable[b]?.name ?? b;
    return na.localeCompare(nb);
  });

  for (const id of sortedIds) {
    const meta = styleTable[id];
    if (!meta || meta.styleType !== "FILL") continue;

    const name = meta.name;
    if (applyPrefixFilter && !matchesPrefixes(name, prefixes)) continue;

    if (seenNames.has(name)) continue;
    seenNames.add(name);

    const color = colorMap.get(id)!;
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

  return tokens;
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
