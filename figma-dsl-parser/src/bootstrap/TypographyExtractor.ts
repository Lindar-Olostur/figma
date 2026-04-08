// ─────────────────────────────────────────────
// TypographyExtractor
// Responsibility: извлечь текстовые стили из Figma
//
// Источник: file.styles где styleType === "TEXT"
// Реальные параметры шрифта берём из нод на странице UI Kit
// у которых styles.text совпадает с ID стиля.
// ─────────────────────────────────────────────

import type { FigmaNode, FigmaFileResponse, FigmaTypeStyle } from "../types/figma.types";
import { findPage } from "./PageLocator";

// ── Результирующий токен типографики ─────────

export interface TypographyToken {
  /** Полное имя из Figma: "Large title" */
  figmaName: string;
  /** Swift имя свойства: "largeTitle" */
  tokenName: string;
  /** Имя семейства шрифта: "Inter" */
  fontFamily: string;
  /** PostScript имя: "Inter-Bold" (используется в Font.custom) */
  fontPostScriptName: string;
  /** Размер в pt */
  fontSize: number;
  /** Вес: 400, 600, 700 и т.д. */
  fontWeight: number;
  /** Figma style ID */
  styleId: string;
}

// ── Утилиты ───────────────────────────────────

// "Large title" → "largeTitle"
// "Body / Default" → "bodyDefault"
function toTokenName(figmaName: string): string {
  return figmaName
    .replace(/[\/\-]/g, " ")
    .trim()
    .split(/\s+/)
    .map((w, i) =>
      i === 0
        ? w.charAt(0).toLowerCase() + w.slice(1)
        : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()
    )
    .join("");
}

// fontWeight number → Swift Font.Weight
export function toSwiftFontWeight(weight: number): string {
  if (weight >= 900) return ".black";
  if (weight >= 800) return ".heavy";
  if (weight >= 700) return ".bold";
  if (weight >= 600) return ".semibold";
  if (weight >= 500) return ".medium";
  if (weight >= 300) return ".light";
  if (weight >= 200) return ".thin";
  if (weight >= 100) return ".ultraLight";
  return ".regular";
}


// ── Системные шрифты Apple — всегда игнорируем ──
// Они встроены в iOS, добавлять в проект не нужно.

const SYSTEM_FONT_FAMILIES = [
  'sf pro',
  'sf pro text',
  'sf pro display',
  'sf pro rounded',
  'sf compact',
  'sf compact text',
  'sf compact display',
  'new york',
  '.sf',
  '.apple',
];

function isSystemFont(fontFamily: string): boolean {
  const lower = fontFamily.toLowerCase();
  return SYSTEM_FONT_FAMILIES.some((s) => lower.includes(s));
}

// ── Рекурсивный обход — ищем text стили ──────

function collectTextStyles(
  node: FigmaNode,
  result: Map<string, FigmaTypeStyle>
): void {
  const styleId = node.styles?.text;
  if (styleId && !result.has(styleId) && node.style) {
    result.set(styleId, node.style);
  }
  for (const child of node.children ?? []) {
    collectTextStyles(child, result);
  }
}

// ── Главная функция ───────────────────────────

export function extractTypography(file: FigmaFileResponse): TypographyToken[] {
  // Все TEXT стили из метаданных файла
  const textStyleIds = Object.entries(file.styles ?? {})
    .filter(([, meta]) => meta.styleType === "TEXT")
    .map(([id, meta]) => ({ id, name: meta.name }));

  if (textStyleIds.length === 0) return [];

  // Ищем на странице UI Kit
  const uiKitPage = findPage(file.document, "uikit");
  const searchRoot: FigmaNode = uiKitPage ? uiKitPage.node : file.document;

  if (!uiKitPage) {
    console.warn("  ⚠️  Страница UI Kit не найдена, читаем весь документ");
  } else {
    console.log(`  📄 Читаем шрифты из страницы: "${uiKitPage.name}"`);
  }

  // Собираем реальные параметры шрифта по styleId
  const styleMap = new Map<string, FigmaTypeStyle>();
  collectTextStyles(searchRoot, styleMap);

  const tokens: TypographyToken[] = [];
  const seenNames = new Set<string>();

  for (const { id, name } of textStyleIds) {
    if (seenNames.has(name)) continue;
    seenNames.add(name);

    const typeStyle = styleMap.get(id);
    if (!typeStyle) continue;

    // Нужен хотя бы fontFamily и fontSize
    if (!typeStyle.fontFamily || !typeStyle.fontSize) continue;

    // Пропускаем системные шрифты Apple
    if (isSystemFont(typeStyle.fontFamily)) continue;

    const postScriptName =
      typeStyle.fontPostScriptName ??
      `${typeStyle.fontFamily}-Regular`;

    tokens.push({
      figmaName: name,
      tokenName: toTokenName(name),
      fontFamily: typeStyle.fontFamily,
      fontPostScriptName: postScriptName,
      fontSize: Math.round(typeStyle.fontSize),
      fontWeight: typeStyle.fontWeight ?? 400,
      styleId: id,
    });
  }

  return tokens.sort((a, b) => a.figmaName.localeCompare(b.figmaName));
}

// ── Уникальные шрифты для скачивания ─────────

export interface FontFamilyInfo {
  family: string;
  weights: number[];
  postScriptNames: string[];
}

export function getUniqueFontFamilies(tokens: TypographyToken[]): FontFamilyInfo[] {
  const map = new Map<string, FontFamilyInfo>();

  for (const token of tokens) {
    if (!map.has(token.fontFamily)) {
      map.set(token.fontFamily, {
        family: token.fontFamily,
        weights: [],
        postScriptNames: [],
      });
    }
    const info = map.get(token.fontFamily)!;
    if (!info.weights.includes(token.fontWeight)) {
      info.weights.push(token.fontWeight);
    }
    if (!info.postScriptNames.includes(token.fontPostScriptName)) {
      info.postScriptNames.push(token.fontPostScriptName);
    }
  }

  return Array.from(map.values());
}
