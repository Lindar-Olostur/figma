// ─────────────────────────────────────────────
// FigmaNodeParser
// Responsibility: traverse Figma node tree and produce
//   an array of classified intermediate nodes.
//
// Rule: NO style transformation here.
//       NO DSL construction here.
//       Only classification and data extraction.
// ─────────────────────────────────────────────

import type { FigmaNode, FigmaNodeType } from "../types/figma.types";

// ── Intermediate representation ────────────────
// This is NOT the final DSL. It is a cleaned, classified
// version of the Figma node tree.

export type IntermediateNodeKind =
  | "stack"      // auto-layout frame
  | "container"  // frame without auto-layout
  | "text"
  | "image"
  | "button"
  | "spacer"
  | "divider"
  | "ignored";   // unsupported or invisible — skip

export interface IntermediateNode {
  id: string;
  name: string;
  kind: IntermediateNodeKind;
  figmaNode: FigmaNode;         // original node kept for downstream stages
  children: IntermediateNode[]; // already filtered
}

// ── Node types we can process ─────────────────

const SUPPORTED_TYPES = new Set<FigmaNodeType>([
  "FRAME",
  "GROUP",
  "TEXT",
  "RECTANGLE",
  "COMPONENT",
  "INSTANCE",
]);

// ── Visibility guard ──────────────────────────

function isVisible(node: FigmaNode): boolean {
  return node.visible !== false;
}

// ── Kind classification ───────────────────────
//
// Order matters: more specific checks first.

import {
  isButtonFrame,
  isSpacerNode,
  isDividerNode,
  hasImageFill,
} from "./LayoutResolver";

function classifyNode(node: FigmaNode): IntermediateNodeKind {
  if (!isVisible(node)) return "ignored";
  if (!SUPPORTED_TYPES.has(node.type)) return "ignored";

  // Spacer / Divider — check before generic frame rules
  if (isSpacerNode(node)) return "spacer";
  if (isDividerNode(node)) return "divider";

  switch (node.type) {
    case "TEXT":
      return "text";

    case "RECTANGLE":
      return hasImageFill(node) ? "image" : "ignored";

    case "FRAME":
    case "COMPONENT":
    case "INSTANCE":
      if (isButtonFrame(node)) return "button";
      if (hasImageFill(node)) return "image";
      // Frame with layoutMode → stack, without → container
      return node.layoutMode && node.layoutMode !== "NONE" ? "stack" : "container";

    case "GROUP":
      // Groups have no layout semantics → container
      return "container";

    default:
      return "ignored";
  }
}

// ── Recursive traversal ───────────────────────

export function parseNode(node: FigmaNode): IntermediateNode {
  const kind = classifyNode(node);

  // Don't recurse into leaf atoms or ignored nodes
  const shouldTraverse =
    kind !== "ignored" &&
    kind !== "text" &&
    kind !== "image" &&
    kind !== "button" &&
    kind !== "spacer" &&
    kind !== "divider";

  const children: IntermediateNode[] = shouldTraverse
    ? (node.children ?? [])
        .map(parseNode)
        .filter((n) => n.kind !== "ignored")
    : [];

  return { id: node.id, name: node.name, kind, figmaNode: node, children };
}

// ── Entry point ───────────────────────────────

/**
 * Find a node by id in the Figma document tree.
 * Figma's /files/:key/nodes endpoint returns a map of nodes,
 * but /files/:key returns the full document.
 */
export function findNodeById(root: FigmaNode, targetId: string): FigmaNode | null {
  if (root.id === targetId) return root;
  for (const child of root.children ?? []) {
    const found = findNodeById(child, targetId);
    if (found) return found;
  }
  return null;
}

/**
 * Parse a single screen (FRAME) from the Figma document.
 * Returns null if the node is not found or not a parseable type.
 */
export function parseFigmaNode(
  document: FigmaNode,
  nodeId: string
): IntermediateNode | null {
  const node = findNodeById(document, nodeId);
  if (!node) return null;

  const parsed = parseNode(node);
  if (parsed.kind === "ignored") return null;

  return parsed;
}
