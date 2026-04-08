import { CONFIG } from "./config";
import { extractColors, groupColorsBySection } from "./bootstrap/ColorExtractor";
import { extractTypography, getUniqueFontFamilies } from "./bootstrap/TypographyExtractor";
import { extractAndExportIcons } from "./bootstrap/IconExtractor";
import { exportColorsToXcassets, generateSwiftColorExtension } from "./exporters/XcassetsExporter";
import { generateSwiftFontExtension } from "./exporters/SwiftTypographyExporter";
import type { FigmaFileResponse } from "./types/figma.types";

async function fetchFigmaFile(): Promise<FigmaFileResponse> {
  console.log(`⬇️  Fetching Figma file: ${CONFIG.fileKey}`);
  const response = await fetch(
    `https://api.figma.com/v1/files/${CONFIG.fileKey}`,
    { headers: { "X-Figma-Token": CONFIG.figmaToken } }
  );
  if (!response.ok) {
    throw new Error(`Figma API error ${response.status}: ${await response.text()}`);
  }
  return response.json() as Promise<FigmaFileResponse>;
}

// ── Шаг 1: Цвета ─────────────────────────────

async function bootstrapColors(file: FigmaFileResponse): Promise<void> {
  console.log("\n🎨 Extracting colors...");
  const tokens = extractColors(file, { colorPrefixes: CONFIG.colorPrefixes });

  if (tokens.length === 0) {
    console.warn("  ⚠️  Цвета не найдены. Проверь colorPrefixes в figma.config.json");
    return;
  }

  const grouped = groupColorsBySection(tokens);
  for (const [group, colors] of Object.entries(grouped)) {
    console.log(`  📁 ${group}: ${colors.length} colors`);
    for (const c of colors) {
      console.log(`     • ${c.figmaName.padEnd(40)} ${c.hex}`);
    }
  }

  console.log(`\n💾 Writing ${CONFIG.xcassetsPath}/Colors/...`);
  const result = exportColorsToXcassets(tokens, CONFIG.xcassetsPath);
  console.log(`  ✅ ${result.written.length} files written`);

  generateSwiftColorExtension(tokens, CONFIG.swiftPath);
  console.log(`  ✅ Color+Tokens.swift (${tokens.length} colors)`);
}

// ── Шаг 2: Типографика ────────────────────────

async function bootstrapTypography(file: FigmaFileResponse): Promise<void> {
  console.log("\n🔤 Extracting typography...");
  const tokens = extractTypography(file);

  if (tokens.length === 0) {
    console.warn("  ⚠️  Текстовые стили не найдены.");
    return;
  }

  for (const t of tokens) {
    console.log(`  • ${t.figmaName.padEnd(30)} ${t.fontPostScriptName.padEnd(30)} ${t.fontSize}pt`);
  }

  const families = getUniqueFontFamilies(tokens);
  console.log(`\n  📦 Шрифты для скачивания (${families.length}):`);
  for (const f of families) {
    for (const ps of f.postScriptNames) {
      console.log(`     - ${ps}`);
    }
  }

  const fontSwiftPath = CONFIG.swiftPath.replace("Color+Tokens", "Font+Tokens");
  generateSwiftFontExtension(tokens, fontSwiftPath);
  console.log(`\n  ✅ Font+Tokens.swift (${tokens.length} styles)`);
}

// ── Шаг 3: Иконки ────────────────────────────

async function bootstrapIcons(file: FigmaFileResponse): Promise<void> {
  console.log("\n🎭 Extracting icons...");

  try {
    const result = await extractAndExportIcons(
      file,
      CONFIG.figmaToken,
      CONFIG.fileKey,
      CONFIG.xcassetsPath,
      {
        format: "svg",
        sectionName: CONFIG.iconsSectionName,
      }
    );

    console.log(`\n  ✅ Downloaded: ${result.downloaded}/${result.total}`);
    if (result.failed.length > 0) {
      console.warn(`  ⚠️  Failed: ${result.failed.length}`);
      for (const f of result.failed) {
        console.warn(`     - ${f.icon.figmaName}: ${f.error}`);
      }
    }
  } catch (err) {
    console.error(`  ❌ Icons failed: ${err instanceof Error ? err.message : err}`);
  }
}

// ── Main ──────────────────────────────────────

async function main(): Promise<void> {
  console.log("🚀 Figma Bootstrap — Phase 0\n");

  if (!CONFIG.figmaToken) {
    console.error("❌ figmaToken не задан в figma.config.json");
    process.exit(1);
  }
  if (!CONFIG.fileKey) {
    console.error("❌ fileKey не задан в figma.config.json");
    process.exit(1);
  }

  const file = await fetchFigmaFile();
  console.log(`✅ File loaded: "${file.name}"`);
  console.log(`   Styles: ${Object.keys(file.styles ?? {}).length}`);

  await bootstrapColors(file);
  await bootstrapTypography(file);
  await bootstrapIcons(file);

  console.log("\n✨ Bootstrap complete!");
}

main().catch((err) => {
  console.error("❌ Bootstrap failed:", err.message);
  process.exit(1);
});
