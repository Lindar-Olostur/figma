// ─────────────────────────────────────────────
// LayoutResolver
// Responsibility: convert Figma layout data → DSL layout model
// Rule: must NOT touch style or text content
// ─────────────────────────────────────────────

import type { FigmaNode, FigmaLayoutMode } from "../types/figma.types";
import type { DSLStackNode, DSLContainerNode } from "../types/dsl.types";

export type ResolvedLayoutType = "VStack" | "HStack" | "ZStack" | "Container";

// ── Layout mode → DSL type ─────────────────────

export function resolveLayoutType(layoutMode: FigmaLayoutMode | undefined): ResolvedLayoutType {
  switch (layoutMode) {
    case "VERTICAL":
      return "VStack";
    case "HORIZONTAL":
      return "HStack";
    case "NONE":
    case undefined:
      return "ZStack";
    default:
      // exhaustive guard — future Figma layout modes
      return "ZStack";
  }
}

// ── Spacing normalizer ─────────────────────────
//
// Figma itemSpacing can be negative (overlapping children).
// We clamp to 0 as DSL stacks don't support negative gaps yet.

export function resolveSpacing(itemSpacing: number | undefined): number {
  if (itemSpacing === undefined) return 0;
  return Math.max(0, Math.round(itemSpacing));
}

// ── Stack frame detection ─────────────────────
//
// A FRAME with children and a layoutMode → Stack
// A FRAME with no children or no layoutMode → Container (holds absolute children)

export interface LayoutInfo {
  layoutType: ResolvedLayoutType;
  spacing: number;
  isAbsolute: boolean;
}

export function resolveLayoutInfo(node: FigmaNode): LayoutInfo {
  const hasChildren = (node.children?.length ?? 0) > 0;
  const hasLayoutMode =
    node.layoutMode !== undefined && node.layoutMode !== "NONE";

  const layoutType = hasLayoutMode
    ? resolveLayoutType(node.layoutMode)
    : hasChildren
    ? "ZStack"       // children exist but no auto-layout → layered (ZStack)
    : "Container";   // leaf container with no children

  return {
    layoutType,
    spacing: resolveSpacing(node.itemSpacing),
    isAbsolute: !hasLayoutMode && hasChildren,
  };
}

// ── Button frame detection ────────────────────
//
// A FRAME named "Button/*" or "CTA/*" is treated as a Button atom,
// not traversed into children.
//
// Naming convention check — returns true if frame should be a Button.

export function isButtonFrame(node: FigmaNode): boolean {
  if (node.type !== "FRAME" && node.type !== "COMPONENT" && node.type !== "INSTANCE") {
    return false;
  }
  const name = node.name.toLowerCase();
  return (
    name.startsWith("button") ||
    name.startsWith("btn") ||
    name.startsWith("cta") ||
    name.includes("/button") ||
    name.includes("/btn")
  );
}

// ── Spacer / Divider detection ────────────────
//
// A node named "Spacer" or a 1–2px tall RECTANGLE named "Divider"
// should become semantic DSL nodes, not Containers.

export function isSpacerNode(node: FigmaNode): boolean {
  return node.name.toLowerCase() === "spacer";
}

export function isDividerNode(node: FigmaNode): boolean {
  const name = node.name.toLowerCase();
  if (!name.includes("divider") && !name.includes("separator")) return false;
  const height = node.absoluteBoundingBox?.height ?? 0;
  return height <= 2;
}

// ── Image fill detection ──────────────────────
//
// A RECTANGLE (or FRAME) whose only visible fill is an IMAGE fill
// should become a DSLImageNode, not a Container.

export function hasImageFill(node: FigmaNode): boolean {
  const fills = node.fills ?? [];
  return fills.some(
    (f) => f.type === "IMAGE" && f.visible !== false
  );
}
