// ─────────────────────────────────────────────
// DSLBuilder
// Responsibility: convert IntermediateNode tree → DSLNode tree
//
// This is the only layer that produces DSL types.
// It reads from IntermediateNode and delegates all style
// resolution to StyleMapper and layout resolution to LayoutResolver.
// ─────────────────────────────────────────────

import type { IntermediateNode } from "./FigmaNodeParser";
import type { FigmaFileResponse, FigmaStyleMeta } from "../types/figma.types";
import type {
  DSLNode,
  DSLScreen,
  DSLStackNode,
  DSLContainerNode,
  DSLTextNode,
  DSLImageNode,
  DSLButtonNode,
  DSLSpacerNode,
  DSLDividerNode,
  DSLColorToken,
} from "../types/dsl.types";

import {
  resolveLayoutInfo,
  resolveLayoutType,
} from "./LayoutResolver";

import {
  resolveTextStyle,
  resolveColorToken,
  normalizePadding,
  inferButtonStyle,
} from "./StyleMapper";

// ── Style meta lookup ─────────────────────────

function getStyleMeta(
  styleId: string | undefined,
  styles: Record<string, FigmaStyleMeta>
): FigmaStyleMeta | undefined {
  if (!styleId) return undefined;
  return styles[styleId];
}

// ── Per-kind builders ─────────────────────────

function buildTextNode(intermediate: IntermediateNode, styles: Record<string, FigmaStyleMeta>): DSLTextNode {
  const node = intermediate.figmaNode;
  const textStyleMeta = getStyleMeta(node.styles?.text, styles);
  const fillStyleMeta = getStyleMeta(node.styles?.fill, styles);

  const { token, bold, italic } = resolveTextStyle(node.style, textStyleMeta);
  const color = resolveColorToken(node.fills, fillStyleMeta);

  const align = (() => {
    switch (node.style?.textAlignHorizontal) {
      case "CENTER": return "center" as const;
      case "RIGHT": return "trailing" as const;
      default: return "leading" as const;
    }
  })();

  return {
    id: node.id,
    name: node.name,
    type: "Text",
    value: node.characters ?? "",
    style: token,
    color,
    align,
    bold,
    italic,
    padding: normalizePadding(
      node.paddingTop,
      node.paddingBottom,
      node.paddingLeft,
      node.paddingRight
    ),
  };
}

function buildImageNode(intermediate: IntermediateNode): DSLImageNode {
  const node = intermediate.figmaNode;
  const imageFill = (node.fills ?? []).find((f) => f.type === "IMAGE" && f.visible !== false);

  const bbox = node.absoluteBoundingBox;

  return {
    id: node.id,
    name: node.name,
    type: "Image",
    imageRef: imageFill?.imageRef ?? null,
    width: bbox?.width,
    height: bbox?.height,
    scaleMode: imageFill?.scaleMode?.toLowerCase() as DSLImageNode["scaleMode"] ?? "fill",
    cornerRadius: node.cornerRadius,
  };
}

function buildButtonNode(intermediate: IntermediateNode): DSLButtonNode {
  const node = intermediate.figmaNode;

  // Extract label from first TEXT child, if available
  const labelChild = (node.children ?? []).find((c) => c.type === "TEXT");
  const title = labelChild?.characters ?? node.name;

  return {
    id: node.id,
    name: node.name,
    type: "Button",
    title,
    style: inferButtonStyle(node.name),
    cornerRadius: node.cornerRadius,
    padding: normalizePadding(
      node.paddingTop,
      node.paddingBottom,
      node.paddingLeft,
      node.paddingRight
    ),
  };
}

function buildSpacerNode(intermediate: IntermediateNode): DSLSpacerNode {
  return {
    id: intermediate.figmaNode.id,
    name: intermediate.name,
    type: "Spacer",
  };
}

function buildDividerNode(
  intermediate: IntermediateNode,
  styles: Record<string, FigmaStyleMeta>
): DSLDividerNode {
  const node = intermediate.figmaNode;
  const fillMeta = getStyleMeta(node.styles?.fill, styles);
  const color = resolveColorToken(node.fills, fillMeta);
  return {
    id: node.id,
    name: node.name,
    type: "Divider",
    color,
  };
}

function buildStackOrContainerNode(
  intermediate: IntermediateNode,
  styles: Record<string, FigmaStyleMeta>
): DSLStackNode | DSLContainerNode {
  const node = intermediate.figmaNode;
  const { layoutType, spacing } = resolveLayoutInfo(node);
  const fillMeta = getStyleMeta(node.styles?.fill, styles);
  const background = resolveColorToken(node.fills, fillMeta);

  const children = intermediate.children.map((child) => buildDSLNode(child, styles));

  const base = {
    id: node.id,
    name: node.name,
    background,
    cornerRadius: node.cornerRadius,
    opacity: node.opacity !== 1 ? node.opacity : undefined,
    padding: normalizePadding(
      node.paddingTop,
      node.paddingBottom,
      node.paddingLeft,
      node.paddingRight
    ),
  };

  if (layoutType === "Container") {
    return { ...base, type: "Container", children } as DSLContainerNode;
  }

  return {
    ...base,
    type: layoutType as "VStack" | "HStack" | "ZStack",
    spacing,
    children,
  } as DSLStackNode;
}

// ── Main dispatcher ────────────────────────────

function buildDSLNode(
  intermediate: IntermediateNode,
  styles: Record<string, FigmaStyleMeta>
): DSLNode {
  switch (intermediate.kind) {
    case "text":
      return buildTextNode(intermediate, styles);
    case "image":
      return buildImageNode(intermediate);
    case "button":
      return buildButtonNode(intermediate);
    case "spacer":
      return buildSpacerNode(intermediate);
    case "divider":
      return buildDividerNode(intermediate, styles);
    case "stack":
    case "container":
      return buildStackOrContainerNode(intermediate, styles);
    default:
      // "ignored" nodes should never reach here — defensive fallback
      return buildStackOrContainerNode(intermediate, styles);
  }
}

// ── Screen builder ─────────────────────────────

export function buildDSLScreen(
  intermediate: IntermediateNode,
  figmaFile: Pick<FigmaFileResponse, "name" | "styles">
): DSLScreen {
  const root = buildDSLNode(intermediate, figmaFile.styles ?? {});

  return {
    version: "1.0",
    screenName: intermediate.name,
    sourceNodeId: intermediate.id,
    root,
    generatedAt: new Date().toISOString(),
  };
}
