// ─────────────────────────────────────────────
// StyleMapper
// Responsibility: convert raw Figma style data → semantic DSL tokens
// Rule: NO raw values (font sizes, hex colors) must leak into the DSL
// ─────────────────────────────────────────────

import type { FigmaColor, FigmaPaint, FigmaTypeStyle, FigmaStyleMeta } from "../types/figma.types";
import type {
  DSLTextStyle,
  DSLColorToken,
  DSLButtonStyle,
  DSLEdgeInsets,
} from "../types/dsl.types";

// ── Font size → text style token ──────────────
//
// Mapping follows Apple HIG Dynamic Type scale (approximately).
// If a project uses Figma text styles, those names take priority (see mapTextStyleName).

const FONT_SIZE_TO_TOKEN: Array<[number, DSLTextStyle]> = [
  [34, "largeTitle"],
  [28, "title"],
  [22, "title2"],
  [20, "title3"],
  [17, "headline"],  // headline is bold body — same size
  [16, "callout"],
  [15, "subheadline"],
  [13, "footnote"],
  [12, "caption"],
  [11, "caption2"],
];

export function mapFontSizeToToken(fontSize: number): DSLTextStyle {
  // Walk from largest to smallest — return first bucket where fontSize >= threshold
  for (const [size, token] of FONT_SIZE_TO_TOKEN) {
    if (fontSize >= size) return token;
  }
  return "caption2";
}

// ── Figma style name → text style token ───────
//
// When Figma uses named text styles (e.g. "Heading/H1"), we map by name first.
// This is more reliable than font size inference.

const TEXT_STYLE_NAME_MAP: Record<string, DSLTextStyle> = {
  // common Figma style naming conventions
  "heading/h1": "largeTitle",
  "heading/h2": "title",
  "heading/h3": "title2",
  "heading/h4": "title3",
  "heading/h5": "headline",
  "body/large": "body",
  "body/default": "body",
  "body/small": "callout",
  "label/large": "subheadline",
  "label/default": "footnote",
  "caption/default": "caption",
  "caption/small": "caption2",
  // also accept flat names
  largetitle: "largeTitle",
  title: "title",
  headline: "headline",
  body: "body",
  callout: "callout",
  subheadline: "subheadline",
  footnote: "footnote",
  caption: "caption",
};

export function mapTextStyleName(figmaStyleName: string): DSLTextStyle | null {
  const normalized = figmaStyleName.toLowerCase().trim();
  return TEXT_STYLE_NAME_MAP[normalized] ?? null;
}

// ── Combined text style resolver ──────────────

export interface ResolvedTextStyle {
  token: DSLTextStyle;
  bold: boolean;
  italic: boolean;
}

export function resolveTextStyle(
  typeStyle: FigmaTypeStyle | undefined,
  figmaStyleMeta: FigmaStyleMeta | undefined
): ResolvedTextStyle {
  let token: DSLTextStyle = "body";

  // Priority 1: named Figma text style
  if (figmaStyleMeta?.name) {
    const mapped = mapTextStyleName(figmaStyleMeta.name);
    if (mapped) token = mapped;
  }

  // Priority 2: font size inference (fallback)
  if (token === "body" && typeStyle?.fontSize) {
    token = mapFontSizeToToken(typeStyle.fontSize);
    // disambiguate headline (bold body) vs body
    if (token === "headline" && (typeStyle.fontWeight ?? 400) < 600) {
      token = "body";
    }
  }

  return {
    token,
    bold: (typeStyle?.fontWeight ?? 400) >= 600,
    italic: typeStyle?.italic ?? false,
  };
}

// ── Color → DSL token ─────────────────────────
//
// Priority 1: named Figma fill style ("Colors/Primary", "Colors/Background", etc.)
// Priority 2: heuristic RGB matching for common palette positions
// Priority 3: fallback to hex string

const COLOR_STYLE_NAME_MAP: Record<string, DSLColorToken> = {
  "colors/primary": "primary",
  "colors/secondary": "secondary",
  "colors/tertiary": "tertiary",
  "colors/background": "background",
  "colors/surface": "surface",
  "colors/accent": "accent",
  "colors/error": "destructive",
  "colors/destructive": "destructive",
  "colors/success": "success",
  "colors/warning": "warning",
  "colors/on primary": "onPrimary",
  "colors/on background": "onBackground",
  // also accept flat names
  primary: "primary",
  secondary: "secondary",
  background: "background",
  accent: "accent",
};

export function mapColorStyleName(figmaStyleName: string): DSLColorToken | null {
  const normalized = figmaStyleName.toLowerCase().trim();
  return COLOR_STYLE_NAME_MAP[normalized] ?? null;
}

export function figmaColorToHex(c: FigmaColor): string {
  const r = Math.round(c.r * 255);
  const g = Math.round(c.g * 255);
  const b = Math.round(c.b * 255);
  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
}

export function resolveColorToken(
  fills: FigmaPaint[] | undefined,
  fillStyleMeta: FigmaStyleMeta | undefined
): DSLColorToken | undefined {
  if (!fills || fills.length === 0) return undefined;

  // only use visible fills
  const activeFill = fills.find((f) => f.visible !== false);
  if (!activeFill) return undefined;

  // Priority 1: named style
  if (fillStyleMeta?.name) {
    const mapped = mapColorStyleName(fillStyleMeta.name);
    if (mapped) return mapped;
  }

  // Priority 2: solid color → hex fallback
  if (activeFill.type === "SOLID" && activeFill.color) {
    return figmaColorToHex(activeFill.color);
  }

  // IMAGE / GRADIENT fills — handled elsewhere (ImageNode etc.)
  return undefined;
}

// ── Padding normalizer ─────────────────────────

export function normalizePadding(
  top = 0,
  bottom = 0,
  left = 0,
  right = 0
): DSLEdgeInsets | undefined {
  if (top === 0 && bottom === 0 && left === 0 && right === 0) return undefined;
  return { top, bottom, leading: left, trailing: right };
}

// ── Button style heuristic ────────────────────
//
// We don't have a semantic "button type" from Figma directly.
// We infer from node name conventions that designers follow.

export function inferButtonStyle(nodeName: string): DSLButtonStyle {
  const n = nodeName.toLowerCase();
  if (n.includes("primary") || n.includes("cta")) return "primary";
  if (n.includes("secondary") || n.includes("outline")) return "secondary";
  if (n.includes("ghost") || n.includes("transparent")) return "ghost";
  if (n.includes("destructive") || n.includes("delete") || n.includes("danger")) return "destructive";
  if (n.includes("text") || n.includes("link")) return "text";
  return "primary"; // safe default
}
