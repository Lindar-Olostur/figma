// ─────────────────────────────────────────────
// UI DSL v1 — Intermediate JSON format
// This is the contract between Parser and Code Generator
// ─────────────────────────────────────────────

// ── Element types ──────────────────────────────

export type DSLElementType =
  | "VStack"
  | "HStack"
  | "ZStack"
  | "Text"
  | "Image"
  | "Button"
  | "Container"
  | "Spacer"
  | "Divider";

// ── Style tokens ───────────────────────────────

/** Semantic text styles — NO raw font sizes in DSL */
export type DSLTextStyle =
  | "largeTitle"
  | "title"
  | "title2"
  | "title3"
  | "headline"
  | "body"
  | "callout"
  | "subheadline"
  | "footnote"
  | "caption"
  | "caption2"
  | "unknown";

/** Semantic color tokens */
export type DSLColorToken =
  | "primary"
  | "secondary"
  | "tertiary"
  | "background"
  | "surface"
  | "accent"
  | "destructive"
  | "success"
  | "warning"
  | "onPrimary"
  | "onBackground"
  | string; // fallback: raw hex "#RRGGBB"

/** Button variants */
export type DSLButtonStyle = "primary" | "secondary" | "ghost" | "destructive" | "text";

// ── Padding / Spacing ──────────────────────────

export interface DSLEdgeInsets {
  top: number;
  bottom: number;
  leading: number;
  trailing: number;
}

// ── Frame info (optional, for absolute layout) ─

export interface DSLFrame {
  x: number;
  y: number;
  width: number;
  height: number;
}

// ── Per-element node shapes ────────────────────

interface DSLBaseNode {
  /** Unique ID, taken directly from Figma node id */
  id: string;
  /** Original Figma node name, useful for debugging */
  name: string;
  padding?: DSLEdgeInsets;
  /** Background color token or null */
  background?: DSLColorToken;
  cornerRadius?: number;
  opacity?: number;
  /** Present only for absolute-positioned elements */
  frame?: DSLFrame;
}

export interface DSLStackNode extends DSLBaseNode {
  type: "VStack" | "HStack" | "ZStack";
  spacing: number;
  children: DSLNode[];
}

export interface DSLContainerNode extends DSLBaseNode {
  type: "Container";
  children: DSLNode[];
}

export interface DSLTextNode extends DSLBaseNode {
  type: "Text";
  value: string;
  style: DSLTextStyle;
  color?: DSLColorToken;
  align?: "leading" | "center" | "trailing";
  bold?: boolean;
  italic?: boolean;
}

export interface DSLImageNode extends DSLBaseNode {
  type: "Image";
  /** imageRef from Figma fill, or placeholder */
  imageRef: string | null;
  /** width / height from bounding box */
  width?: number;
  height?: number;
  scaleMode?: "fill" | "fit" | "crop";
}

export interface DSLButtonNode extends DSLBaseNode {
  type: "Button";
  title: string;
  style: DSLButtonStyle;
  /** Action identifier — filled by code gen layer later */
  action?: string;
  iconRef?: string;
}

export interface DSLSpacerNode {
  id: string;
  name: string;
  type: "Spacer";
}

export interface DSLDividerNode {
  id: string;
  name: string;
  type: "Divider";
  color?: DSLColorToken;
}

// ── Union ──────────────────────────────────────

export type DSLNode =
  | DSLStackNode
  | DSLContainerNode
  | DSLTextNode
  | DSLImageNode
  | DSLButtonNode
  | DSLSpacerNode
  | DSLDividerNode;

// ── Screen root ────────────────────────────────

export interface DSLScreen {
  /** DSL schema version */
  version: "1.0";
  screenName: string;
  /** Figma node id this was built from */
  sourceNodeId: string;
  /** Top-level layout node */
  root: DSLNode;
  /** ISO timestamp of generation */
  generatedAt: string;
}
