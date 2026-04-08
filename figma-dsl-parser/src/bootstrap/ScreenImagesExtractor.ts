import * as fs from "fs";
import * as path from "path";
import type { FigmaFileResponse, FigmaNode } from "../types/figma.types";
import { findPage } from "./PageLocator";

const PNG_SCALE = 2;
const BATCH_SIZE = 100;

export function matchesVersionPrefix(figmaName: string, prefix: string): boolean {
  const n = figmaName.trim().toLowerCase();
  const p = prefix.trim().toLowerCase();
  if (!n.startsWith(p)) return false;
  if (n.length === p.length) return true;
  const next = n[p.length];
  return next < "0" || next > "9";
}

function normSeg(s: string): string {
  return s.toLowerCase().replace(/[\s_\-]/g, "");
}

function findDirectChildNamed(
  parent: FigmaNode,
  segment: string
): FigmaNode | null {
  const hint = normSeg(segment);
  for (const c of parent.children ?? []) {
    if (c.visible === false) continue;
    const cn = normSeg(c.name);
    if (cn === hint || cn.includes(hint)) return c;
  }
  return null;
}

export function findFrameByPrefixWithContext(
  root: FigmaNode,
  prefix: string
): { node: FigmaNode; parent: FigmaNode; index: number } | null {
  let hit: { node: FigmaNode; parent: FigmaNode; index: number } | null = null;

  function walk(parent: FigmaNode): void {
    const kids = parent.children ?? [];
    for (let i = 0; i < kids.length; i++) {
      const ch = kids[i];
      if (ch.visible === false) continue;
      if (matchesVersionPrefix(ch.name, prefix)) {
        hit = { node: ch, parent, index: i };
        return;
      }
      walk(ch);
      if (hit) return;
    }
  }

  walk(root);
  return hit;
}

function findFrameByPrefix(root: FigmaNode, prefix: string): FigmaNode | null {
  return findFrameByPrefixWithContext(root, prefix)?.node ?? null;
}

export function matchesIllustrationLikeName(figmaName: string): boolean {
  return (
    matchesIllustrationPrimary(figmaName) ||
    matchesIllustrationFallback(figmaName)
  );
}

function matchesIllustrationPrimary(figmaName: string): boolean {
  return normSeg(figmaName).includes("illustration");
}

function matchesIllustrationFallback(figmaName: string): boolean {
  const n = normSeg(figmaName);
  if (n === "image" || n === "img") return true;
  return false;
}

export function findIllustrationLayer(frame: FigmaNode): FigmaNode | null {
  function dfs(n: FigmaNode, onlyIllustrationWord: boolean): FigmaNode | null {
    if (n.visible === false) return null;
    const ok = onlyIllustrationWord
      ? matchesIllustrationPrimary(n.name)
      : matchesIllustrationFallback(n.name);
    if (ok) return n;
    for (const c of n.children ?? []) {
      const found = dfs(c, onlyIllustrationWord);
      if (found) return found;
    }
    return null;
  }

  const primary = dfs(frame, true);
  if (primary) return primary;
  return dfs(frame, false);
}

function collectPaywallNamedFramesWithIllustration(
  root: FigmaNode,
  excludeFrameId: string | null
): FigmaNode[] {
  const hits: FigmaNode[] = [];

  function walk(n: FigmaNode): void {
    if (n.visible === false) return;
    const nm = n.name.toLowerCase();
    if (
      nm.includes("paywall") &&
      findIllustrationLayer(n) &&
      (!excludeFrameId || n.id !== excludeFrameId)
    ) {
      hits.push(n);
    }
    for (const c of n.children ?? []) walk(c);
  }

  walk(root);
  return hits;
}

export interface ScreenImageTarget {
  assetName: string;
  node: FigmaNode;
  sourceLabel: string;
}

export function resolveMainDesignScreenImages(
  file: FigmaFileResponse
): ScreenImageTarget[] {
  const main = findPage(file.document, "main");
  if (!main) {
    throw new Error('Страница Main design не найдена');
  }
  const root = main.node;
  const out: ScreenImageTarget[] = [];

  const splash = findFrameByPrefix(root, "0.1.1");
  if (splash) {
    out.push({
      assetName: "splash",
      node: splash,
      sourceLabel: splash.name,
    });
  } else {
    console.warn("  ⚠️  Не найден слой 0.1.1 (splash)");
  }

  const obPairs: [string, string][] = [
    ["0.1.2", "ob1"],
    ["0.1.3", "ob2"],
    ["0.1.4", "ob3"],
  ];
  for (const [prefix, asset] of obPairs) {
    const fr = findFrameByPrefix(root, prefix);
    if (!fr) {
      console.warn(`  ⚠️  Не найден слой ${prefix} (${asset})`);
      continue;
    }
    const ill = findIllustrationLayer(fr);
    if (!ill) {
      console.warn(
        `  ⚠️  В ${prefix} нет слоя illustration / image / img (${asset})`
      );
      continue;
    }
    out.push({
      assetName: asset,
      node: ill,
      sourceLabel: `${fr.name} → ${ill.name}`,
    });
  }

  const pwsFr = findFrameByPrefix(root, "0.1.5");
  if (pwsFr) {
    const ill = findIllustrationLayer(pwsFr);
    if (ill) {
      out.push({
        assetName: "pws",
        node: ill,
        sourceLabel: `${pwsFr.name} → ${ill.name}`,
      });
    } else {
      console.warn(
        "  ⚠️  В 0.1.5 нет слоя illustration / image / img (pws)"
      );
    }
  } else {
    console.warn("  ⚠️  Не найден слой 0.1.5 (paywall)");
  }

  const pwlCandidates = collectPaywallNamedFramesWithIllustration(
    root,
    pwsFr?.id ?? null
  );
  const ipadFirst = pwlCandidates.find((fr) =>
    normSeg(fr.name).includes("ipad")
  );
  const pwlFrame = ipadFirst ?? pwlCandidates[0];
  if (pwlFrame) {
    const ill = findIllustrationLayer(pwlFrame);
    if (ill) {
      out.push({
        assetName: "pwl",
        node: ill,
        sourceLabel: `${pwlFrame.name} → ${ill.name}`,
      });
    } else {
      console.warn(
        "  ⚠️  В paywall для pwl нет слоя illustration / image / img"
      );
    }
  } else {
    console.warn(
      "  ⚠️  Нет paywall-слоя (кроме 0.1.5) с дочерним illustration / image / img (pwl)"
    );
  }

  const settings = findFrameByPrefix(root, "0.2.1");
  if (settings) {
    const content = findDirectChildNamed(settings, "content");
    if (!content) {
      console.warn("  ⚠️  В 0.2.1 не найдена группа content");
    } else {
      const banners = (content.children ?? []).filter(
        (c) => c.visible !== false && normSeg(c.name).includes("banner")
      );
      const premiumNamed = findDirectChildNamed(content, "premium");

      if (banners[0]) {
        out.push({
          assetName: "getPremium",
          node: banners[0],
          sourceLabel: `${settings.name} → content → ${banners[0].name}`,
        });
      } else {
        console.warn(
          "  ⚠️  В content нет banner для getPremium"
        );
      }

      if (premiumNamed) {
        out.push({
          assetName: "premium",
          node: premiumNamed,
          sourceLabel: `${settings.name} → content → ${premiumNamed.name}`,
        });
      } else if (banners[1]) {
        out.push({
          assetName: "premium",
          node: banners[1],
          sourceLabel: `${settings.name} → content → ${banners[1].name} (2-й banner)`,
        });
      } else {
        console.warn(
          "  ⚠️  Нет второго banner или слоя premium (premium)"
        );
      }
    }
  } else {
    console.warn("  ⚠️  Не найден слой 0.2.1 (настройки)");
  }

  return out;
}

async function fetchPngUrls(
  fileKey: string,
  token: string,
  nodeIds: string[],
  scale: number
): Promise<Record<string, string | null>> {
  const result: Record<string, string | null> = {};
  for (let i = 0; i < nodeIds.length; i += BATCH_SIZE) {
    const batch = nodeIds.slice(i, i + BATCH_SIZE);
    const q = new URLSearchParams({
      ids: batch.join(","),
      scale: String(scale),
      format: "png",
    });
    const url = `https://api.figma.com/v1/images/${fileKey}?${q.toString()}`;
    const response = await fetch(url, {
      headers: { "X-Figma-Token": token },
    });
    if (!response.ok) {
      throw new Error(
        `Figma Images API error ${response.status}: ${await response.text()}`
      );
    }
    const data = (await response.json()) as { images: Record<string, string | null> };
    Object.assign(result, data.images);

    if (i + BATCH_SIZE < nodeIds.length) {
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  return result;
}

async function downloadFile(url: string): Promise<Buffer> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Скачивание: ${response.status}`);
  }
  return Buffer.from(await response.arrayBuffer());
}

function writeImagesFolderRoot(xcassetsPath: string): void {
  const dir = path.join(xcassetsPath, "Images");
  fs.mkdirSync(dir, { recursive: true });
  const contentsPath = path.join(dir, "Contents.json");
  if (!fs.existsSync(contentsPath)) {
    fs.writeFileSync(
      contentsPath,
      `${JSON.stringify(
        {
          info: { author: "xcode", version: 1 },
          properties: { "provides-namespace": true },
        },
        null,
        2
      )}\n`,
      "utf-8"
    );
  }
}

function writePngImageset(
  xcassetsPath: string,
  assetName: string,
  pngData: Buffer
): void {
  const imagesetDir = path.join(xcassetsPath, "Images", `${assetName}.imageset`);
  fs.mkdirSync(imagesetDir, { recursive: true });
  const imageFile = `${assetName}.png`;
  fs.writeFileSync(path.join(imagesetDir, imageFile), pngData);
  const contents = {
    images: [
      { idiom: "universal", scale: "1x" },
      { idiom: "universal", filename: imageFile, scale: "2x" },
      { idiom: "universal", scale: "3x" },
    ],
    info: { author: "xcode", version: 1 },
  };
  fs.writeFileSync(
    path.join(imagesetDir, "Contents.json"),
    `${JSON.stringify(contents, null, 2)}\n`,
    "utf-8"
  );
}

export interface ScreenImagesExportResult {
  total: number;
  downloaded: number;
  failed: { assetName: string; error: string }[];
}

export async function extractAndExportScreenImages(
  file: FigmaFileResponse,
  figmaToken: string,
  fileKey: string,
  xcassetsPath: string,
  scale: number = PNG_SCALE
): Promise<ScreenImagesExportResult> {
  const targets = resolveMainDesignScreenImages(file);
  const failed: { assetName: string; error: string }[] = [];

  if (targets.length === 0) {
    return { total: 0, downloaded: 0, failed: [] };
  }

  const nodeIds = targets.map((t) => t.node.id);
  console.log(`  ⬇️  PNG URLs (@${scale}x), слоёв: ${targets.length}...`);
  const urlMap = await fetchPngUrls(fileKey, figmaToken, nodeIds, scale);

  writeImagesFolderRoot(xcassetsPath);

  let downloaded = 0;
  for (const t of targets) {
    const url = urlMap[t.node.id];
    if (!url) {
      failed.push({
        assetName: t.assetName,
        error: "URL не вернулся",
      });
      continue;
    }
    try {
      const buf = await downloadFile(url);
      writePngImageset(xcassetsPath, t.assetName, buf);
      downloaded++;
      console.log(`  ✅ ${t.assetName}  ←  ${t.sourceLabel}`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      failed.push({ assetName: t.assetName, error: msg });
      console.warn(`  ❌ ${t.assetName}: ${msg}`);
    }
  }

  return { total: targets.length, downloaded, failed };
}
