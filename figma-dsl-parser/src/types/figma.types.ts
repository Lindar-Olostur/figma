// ─────────────────────────────────────────────
// Figma API — raw node types (subset we care about)
// Source: https://www.figma.com/developers/api#node-types
// ─────────────────────────────────────────────

export type FigmaNodeType =
  | "DOCUMENT"
  | "CANVAS"
  | "SECTION"
  | "FRAME"
  | "GROUP"
  | "TEXT"
  | "RECTANGLE"
  | "ELLIPSE"
  | "VECTOR"
  | "COMPONENT"
  | "INSTANCE"
  | "BOOLEAN_OPERATION"
  | "SLICE"
  | "STAR"
  | "LINE"
  | "REGULAR_POLYGON"
  | "COMPONENT_SET";

export type FigmaLayoutMode = "HORIZONTAL" | "VERTICAL" | "NONE";

export type FigmaTextAlignHorizontal = "LEFT" | "CENTER" | "RIGHT" | "JUSTIFIED";

export interface FigmaColor {
  r: number; // 0–1
  g: number; // 0–1
  b: number; // 0–1
  a: number; // 0–1
}

export interface FigmaGradientStop {
  position: number;
  color: FigmaColor;
}

export interface FigmaPaint {
  type: "SOLID" | "GRADIENT_LINEAR" | "GRADIENT_RADIAL" | "IMAGE" | string;
  visible?: boolean;
  opacity?: number;
  color?: FigmaColor;
  imageRef?: string;
  scaleMode?: "FILL" | "FIT" | "CROP" | "TILE";
  gradientStops?: FigmaGradientStop[];
}

export interface FigmaTypeStyle {
  fontFamily?: string;
  fontPostScriptName?: string;
  fontSize?: number;
  fontWeight?: number;
  lineHeightPx?: number;
  letterSpacing?: number;
  textAlignHorizontal?: FigmaTextAlignHorizontal;
  italic?: boolean;
}

export interface FigmaNode {
  id: string;
  name: string;
  type: FigmaNodeType;
  visible?: boolean;

  // Layout (FRAME, COMPONENT, INSTANCE)
  layoutMode?: FigmaLayoutMode;
  itemSpacing?: number;
  paddingTop?: number;
  paddingBottom?: number;
  paddingLeft?: number;
  paddingRight?: number;
  primaryAxisSizingMode?: "FIXED" | "AUTO";
  counterAxisSizingMode?: "FIXED" | "AUTO";

  // Geometry
  absoluteBoundingBox?: { x: number; y: number; width: number; height: number };
  size?: { x: number; y: number };
  constraints?: { horizontal: string; vertical: string };

  // Style
  fills?: FigmaPaint[];
  strokes?: FigmaPaint[];
  cornerRadius?: number;
  opacity?: number;

  // Text-specific
  characters?: string;
  style?: FigmaTypeStyle;
  styleOverrideTable?: Record<string, Partial<FigmaTypeStyle>>;

  // Design token references (Figma Styles)
  styles?: {
    fill?: string;
    text?: string;
    stroke?: string;
    effect?: string;
  };

  // Children
  children?: FigmaNode[];
}

export interface FigmaFileResponse {
  name: string;
  document: FigmaNode;
  styles: Record<string, FigmaStyleMeta>;
  components: Record<string, FigmaComponentMeta>;
}

export interface FigmaStyleMeta {
  key: string;
  name: string;
  styleType: "FILL" | "TEXT" | "EFFECT" | "GRID";
  description?: string;
}

export interface FigmaComponentMeta {
  key: string;
  name: string;
  description?: string;
}
