// ─────────────────────────────────────────────
// parseFigmaScreen
// Public API of the pipeline.
//
// Input:  Figma file JSON + target node id
// Output: DSL screen JSON
//
// Pipeline stages:
//   1. FigmaNodeParser  — tree traversal & classification
//   2. LayoutResolver   — layout type resolution (called inside DSLBuilder)
//   3. StyleMapper      — style token resolution (called inside DSLBuilder)
//   4. DSLBuilder       — produce final DSL
// ─────────────────────────────────────────────

import type { FigmaFileResponse } from "./types/figma.types";
import type { DSLScreen } from "./types/dsl.types";

import { parseFigmaNode } from "./parser/FigmaNodeParser";
import { buildDSLScreen } from "./parser/DSLBuilder";

// ── Result type ───────────────────────────────

export interface ParseResult {
  success: true;
  dsl: DSLScreen;
}

export interface ParseError {
  success: false;
  error: string;
  code:
    | "NODE_NOT_FOUND"
    | "NODE_UNSUPPORTED"
    | "EMPTY_TREE"
    | "INVALID_INPUT";
}

export type ParseOutcome = ParseResult | ParseError;

// ── Main function ─────────────────────────────

export function parseFigmaScreen(
  figmaJson: FigmaFileResponse,
  nodeId: string
): ParseOutcome {
  // ── Input validation ──
  if (!figmaJson?.document) {
    return { success: false, error: "figmaJson.document is missing", code: "INVALID_INPUT" };
  }
  if (!nodeId || typeof nodeId !== "string") {
    return { success: false, error: "nodeId must be a non-empty string", code: "INVALID_INPUT" };
  }

  // ── Stage 1: Parse + classify ──
  const intermediate = parseFigmaNode(figmaJson.document, nodeId);

  if (!intermediate) {
    return {
      success: false,
      error: `Node "${nodeId}" not found in document`,
      code: "NODE_NOT_FOUND",
    };
  }

  if (intermediate.kind === "ignored") {
    return {
      success: false,
      error: `Node "${nodeId}" is of unsupported type`,
      code: "NODE_UNSUPPORTED",
    };
  }

  if (intermediate.children.length === 0 && intermediate.kind === "stack") {
    // A stack with no children is technically valid but likely a design error
    console.warn(`[parseFigmaScreen] Node "${nodeId}" is a stack with no visible children`);
  }

  // ── Stages 2–4: Layout, Style, DSL ──
  const dsl = buildDSLScreen(intermediate, figmaJson);

  return { success: true, dsl };
}

// ── Convenience: parse from nodes endpoint ────
//
// Figma GET /v1/files/:key/nodes returns:
//   { nodes: { [nodeId]: { document: FigmaNode } } }
//
// This helper normalises that shape into FigmaFileResponse.

export function parseFigmaScreenFromNodesEndpoint(
  nodesResponse: { nodes: Record<string, { document: import("./types/figma.types").FigmaNode }> },
  fileStyles: FigmaFileResponse["styles"],
  fileName: string,
  nodeId: string
): ParseOutcome {
  const nodeData = nodesResponse.nodes[nodeId];
  if (!nodeData) {
    return { success: false, error: `nodeId "${nodeId}" not in response`, code: "NODE_NOT_FOUND" };
  }

  const syntheticFile: FigmaFileResponse = {
    name: fileName,
    document: {
      id: "0:0",
      name: "document",
      type: "DOCUMENT",
      children: [nodeData.document],
    },
    styles: fileStyles ?? {},
    components: {},
  };

  return parseFigmaScreen(syntheticFile, nodeData.document.id);
}
