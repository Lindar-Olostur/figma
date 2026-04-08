// ─────────────────────────────────────────────
// IconExtractor
// Responsibility: найти все иконки на странице UI Kit
// и скачать их через Figma Images API
// ─────────────────────────────────────────────

import * as fs from "fs";
import * as path from "path";
import type { FigmaNode, FigmaFileResponse } from "../types/figma.types";
import { findPage, findSection } from "./PageLocator";

// ── Иконка ────────────────────────────────────

export interface IconInfo {
  /** Figma node ID */
  nodeId: string;
  /** Оригинальное имя ноды в Figma */
  figmaName: string;
  /** Нормализованное имя файла: "arrow_right" */
  fileName: string;
}

// ── Нормализация имени ────────────────────────
// "Arrow / Right" → "arrow_right"
// "ic_home" → "ic_home"

function toFileName(figmaName: string): string {
  return figmaName
    .toLowerCase()
    .replace(/\s*\/\s*/g, "_")   // слэш → подчёркивание
    .replace(/\s+/g, "_")        // пробелы → подчёркивание
    .replace(/[^a-z0-9_]/g, ""); // убираем спецсимволы
}

// ── Сбор нод иконок ───────────────────────────
// Берём прямых детей секции Icons.
// Каждый ребёнок = одна иконка (FRAME, COMPONENT или VECTOR).

const ICON_NODE_TYPES = new Set(["FRAME", "COMPONENT", "INSTANCE", "VECTOR", "GROUP"]);

function collectIconNodes(sectionNode: FigmaNode): IconInfo[] {
  const icons: IconInfo[] = [];
  const seenNames = new Set<string>();

  for (const child of sectionNode.children ?? []) {
    if (!ICON_NODE_TYPES.has(child.type)) continue;
    if (child.visible === false) continue;

    const fileName = toFileName(child.name);
    if (!fileName) continue;

    // Дедупликация по имени файла
    if (seenNames.has(fileName)) continue;
    seenNames.add(fileName);

    icons.push({
      nodeId: child.id,
      figmaName: child.name,
      fileName,
    });
  }

  return icons;
}

// ── Figma Images API ──────────────────────────
// Максимум 100 нод за один запрос

const BATCH_SIZE = 100;

async function fetchImageUrls(
  fileKey: string,
  token: string,
  nodeIds: string[],
  scale: number,
  format: "png" | "svg"
): Promise<Record<string, string>> {
  const result: Record<string, string> = {};

  for (let i = 0; i < nodeIds.length; i += BATCH_SIZE) {
    const batch = nodeIds.slice(i, i + BATCH_SIZE);
    const ids = batch.join(",");
    const url = `https://api.figma.com/v1/images/${fileKey}?ids=${encodeURIComponent(ids)}&scale=${scale}&format=${format}`;

    const response = await fetch(url, {
      headers: { "X-Figma-Token": token },
    });

    if (!response.ok) {
      throw new Error(`Figma Images API error ${response.status}: ${await response.text()}`);
    }

    const data = await response.json() as { images: Record<string, string> };
    Object.assign(result, data.images);

    // Пауза между батчами чтобы не получить 429
    if (i + BATCH_SIZE < nodeIds.length) {
      await new Promise((r) => setTimeout(r, 500));
    }
  }

  return result;
}

// ── Скачать один файл ─────────────────────────

async function downloadFile(url: string): Promise<Buffer> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to download ${url}: ${response.status}`);
  }
  const arrayBuffer = await response.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

// ── Записать imageset в xcassets ──────────────

function writeImageset(
  xcassetsPath: string,
  fileName: string,
  imageData: Buffer,
  format: "png" | "svg"
): string {
  const imagesetDir = path.join(xcassetsPath, "Icons", `${fileName}.imageset`);
  fs.mkdirSync(imagesetDir, { recursive: true });

  const imageFileName = format === "png" ? `${fileName}@2x.${format}` : `${fileName}.${format}`;
  fs.writeFileSync(path.join(imagesetDir, imageFileName), imageData);

  // Contents.json
  const contents =
    format === "png"
      ? {
          images: [
            { idiom: "universal", scale: "1x" },
            { idiom: "universal", filename: imageFileName, scale: "2x" },
            { idiom: "universal", scale: "3x" },
          ],
          info: { author: "xcode", version: 1 },
        }
      : {
          images: [{ idiom: "universal", filename: imageFileName }],
          info: { author: "xcode", version: 1 },
          properties: { "preserves-vector-representation": true },
        };

  fs.writeFileSync(
    path.join(imagesetDir, "Contents.json"),
    JSON.stringify(contents, null, 2)
  );

  return imagesetDir;
}

// ── Contents.json для папки Icons ────────────

function writeIconsFolderContents(xcassetsPath: string): void {
  const iconsDir = path.join(xcassetsPath, "Icons");
  fs.mkdirSync(iconsDir, { recursive: true });
  fs.writeFileSync(
    path.join(iconsDir, "Contents.json"),
    JSON.stringify(
      { info: { author: "xcode", version: 1 }, properties: { "provides-namespace": true } },
      null,
      2
    )
  );
}

// ── Главная функция ───────────────────────────

export interface ExtractIconsOptions {
  format?: "png" | "svg";
  scale?: number;
  /** Имя секции внутри UI Kit. По умолчанию "Icons" */
  sectionName?: string;
}

export interface IconExportResult {
  total: number;
  downloaded: number;
  failed: { icon: IconInfo; error: string }[];
}

export async function extractAndExportIcons(
  file: FigmaFileResponse,
  figmaToken: string,
  fileKey: string,
  xcassetsPath: string,
  options: ExtractIconsOptions = {}
): Promise<IconExportResult> {
  const { format = "svg", scale = 2, sectionName = "Icons" } = options;

  // 1. Найти страницу UI Kit
  const uiKitPage = findPage(file.document, "uikit");
  if (!uiKitPage) {
    throw new Error('Страница UI Kit не найдена');
  }
  console.log(`  📄 Страница: "${uiKitPage.name}"`);

  // 2. Найти секцию Icons
  const iconsSection = findSection(uiKitPage, sectionName);
  if (!iconsSection) {
    const available = (uiKitPage.node.children ?? []).map((c) => `"${c.name}"`).join(", ");
    throw new Error(`Секция "${sectionName}" не найдена. Доступные: ${available}`);
  }
  console.log(`  📂 Секция: "${iconsSection.name}"`);

  // 3. Собрать ноды
  const icons = collectIconNodes(iconsSection);
  console.log(`  🔍 Найдено иконок: ${icons.length}`);

  if (icons.length === 0) return { total: 0, downloaded: 0, failed: [] };

  // 4. Получить URLs от Figma
  console.log(`  ⬇️  Запрашиваем URLs (${format.toUpperCase()} @${scale}x)...`);
  const nodeIds = icons.map((i) => i.nodeId);
  const imageUrls = await fetchImageUrls(fileKey, figmaToken, nodeIds, scale, format);

  console.log(`  ✅ Получено URLs: ${Object.keys(imageUrls).length}`);

  // 5. Создать папку Icons в xcassets
  writeIconsFolderContents(xcassetsPath);

  // 6. Скачать и записать каждую иконку
  const result: IconExportResult = { total: icons.length, downloaded: 0, failed: [] };

  for (const icon of icons) {
    const url = imageUrls[icon.nodeId];
    if (!url) {
      result.failed.push({ icon, error: "URL не получен от Figma" });
      continue;
    }

    try {
      const imageData = await downloadFile(url);
      writeImageset(xcassetsPath, icon.fileName, imageData, format);
      result.downloaded++;
      process.stdout.write(`  ✅ ${icon.fileName}\n`);
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      result.failed.push({ icon, error });
      process.stdout.write(`  ❌ ${icon.fileName}: ${error}\n`);
    }
  }

  return result;
}
