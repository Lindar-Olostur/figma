import * as fs from "fs";
import * as path from "path";
import type { FigmaNode, FigmaFileResponse } from "../types/figma.types";
import { findPage } from "./PageLocator";

const TARGET_APP_ICON_PX = 1024;
const APP_ICON_FILENAME = "1024.jpeg";

function normalizeLayerName(name: string): string {
  return name.toLowerCase().replace(/[\s_\-]/g, "");
}

function asciiKey(name: string): string {
  return normalizeLayerName(name).replace(/[^a-z0-9]/g, "");
}

export function matchesAppIconLayer(figmaName: string, hint: string): boolean {
  const layer = asciiKey(figmaName);
  const h = asciiKey(hint);
  if (!h) return false;
  return layer === h || layer.includes(h);
}

function findNodeDepthFirst(
  node: FigmaNode,
  predicate: (n: FigmaNode) => boolean
): FigmaNode | null {
  if (predicate(node)) return node;
  for (const child of node.children ?? []) {
    const found = findNodeDepthFirst(child, predicate);
    if (found) return found;
  }
  return null;
}

export function findAppIconNode(
  file: FigmaFileResponse,
  layerNameHint: string
): FigmaNode | null {
  const main = findPage(file.document, "main");
  if (!main) return null;
  return findNodeDepthFirst(main.node, (n) => {
    if (n.visible === false) return false;
    return matchesAppIconLayer(n.name, layerNameHint);
  });
}

function computeJpegScale(node: FigmaNode): number {
  const box = node.absoluteBoundingBox;
  if (!box || box.width <= 0 || box.height <= 0) return 1;
  const base = Math.max(box.width, box.height);
  return TARGET_APP_ICON_PX / base;
}

async function fetchJpegImageUrl(
  fileKey: string,
  token: string,
  nodeId: string,
  scale: number
): Promise<string> {
  const q = new URLSearchParams({
    ids: nodeId,
    scale: String(scale),
    format: "jpg",
  });
  const url = `https://api.figma.com/v1/images/${fileKey}?${q.toString()}`;
  const response = await fetch(url, {
    headers: { "X-Figma-Token": token },
  });
  if (!response.ok) {
    throw new Error(`Figma Images API error ${response.status}: ${await response.text()}`);
  }
  const data = (await response.json()) as { images: Record<string, string | null> };
  const imageUrl = data.images[nodeId];
  if (!imageUrl) {
    throw new Error("Figma не вернула URL для App Icon");
  }
  return imageUrl;
}

async function downloadBinary(url: string): Promise<Buffer> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Скачивание: ${response.status}`);
  }
  return Buffer.from(await response.arrayBuffer());
}

export interface AppIconExportResult {
  ok: boolean;
  path?: string;
  nodeName?: string;
  scale?: number;
  error?: string;
}

export async function extractAndExportAppStoreIcon(
  file: FigmaFileResponse,
  figmaToken: string,
  fileKey: string,
  xcassetsPath: string,
  layerNameHint: string
): Promise<AppIconExportResult> {
  const node = findAppIconNode(file, layerNameHint);
  if (!node) {
    return {
      ok: false,
      error: `Слой «${layerNameHint}» не найден на странице Main Design`,
    };
  }

  const scale = computeJpegScale(node);
  const imageUrl = await fetchJpegImageUrl(fileKey, figmaToken, node.id, scale);
  const jpeg = await downloadBinary(imageUrl);

  const setDir = path.join(xcassetsPath, "AppIcon.appiconset");
  fs.mkdirSync(setDir, { recursive: true });

  const contents = {
    images: [
      {
        filename: APP_ICON_FILENAME,
        idiom: "universal",
        platform: "ios",
        size: "1024x1024",
      },
    ],
    info: { author: "xcode", version: 1 },
  };

  fs.writeFileSync(
    path.join(setDir, "Contents.json"),
    JSON.stringify(contents, null, 2)
  );
  fs.writeFileSync(path.join(setDir, APP_ICON_FILENAME), jpeg);

  return {
    ok: true,
    path: setDir,
    nodeName: node.name,
    scale,
  };
}
