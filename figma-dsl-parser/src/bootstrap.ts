import { CONFIG, reloadConfig } from "./config";
import {
  runInteractiveSetup,
  wantsConfigureOnly,
  wantsInteractiveSetup,
} from "./interactiveSetup";
import { extractColors, groupColorsBySection } from "./bootstrap/ColorExtractor";
import { extractTypography, getUniqueFontFamilies } from "./bootstrap/TypographyExtractor";
import { extractAndExportIcons } from "./bootstrap/IconExtractor";
import { extractAndExportAppStoreIcon } from "./bootstrap/AppStoreIconExtractor";
import { extractAndExportScreenImages } from "./bootstrap/ScreenImagesExtractor";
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
    console.warn(
      "  ⚠️  Цвета не найдены. Проверьте блок Colors на UI Kit (свотчи со стилями заливки/обводки) или colorPrefixes при обходе всей страницы."
    );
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

async function bootstrapAppIcon(file: FigmaFileResponse): Promise<void> {
  console.log("\n📱 App Store icon (1024×1024 JPEG)...");

  try {
    const result = await extractAndExportAppStoreIcon(
      file,
      CONFIG.figmaToken,
      CONFIG.fileKey,
      CONFIG.xcassetsPath,
      CONFIG.appIconLayerName
    );

    if (!result.ok) {
      console.warn(`  ⚠️  ${result.error}`);
      return;
    }

    console.log(`  ✅ Слой: «${result.nodeName}»`);
    console.log(`  ✅ scale=${result.scale?.toFixed(4)} → ${CONFIG.xcassetsPath}/AppIcon.appiconset/1024.jpeg`);
  } catch (err) {
    console.error(`  ❌ App icon failed: ${err instanceof Error ? err.message : err}`);
  }
}

async function bootstrapScreenImages(file: FigmaFileResponse): Promise<void> {
  console.log("\n🖼️  Main design — большие изображения (PNG @2x → Images)...");

  try {
    const result = await extractAndExportScreenImages(
      file,
      CONFIG.figmaToken,
      CONFIG.fileKey,
      CONFIG.xcassetsPath,
      CONFIG.screenImagesPngScale
    );
    console.log(`\n  ✅ Images: ${result.downloaded}/${result.total}`);
    if (result.failed.length > 0) {
      for (const f of result.failed) {
        console.warn(`  ⚠️  ${f.assetName}: ${f.error}`);
      }
    }
  } catch (err) {
    console.error(
      `  ❌ Screen images failed: ${err instanceof Error ? err.message : err}`
    );
  }
}

// ── Main ──────────────────────────────────────

async function main(): Promise<void> {
  console.log("🚀 Figma Bootstrap — Phase 0\n");

  if (wantsConfigureOnly()) {
    if (!process.stdin.isTTY) {
      console.error("❌ --configure-only нужен интерактивный терминал.");
      process.exit(1);
    }
    await runInteractiveSetup({ force: true });
    process.exit(0);
  }

  const incomplete = !CONFIG.figmaToken || !CONFIG.fileKey;
  if (incomplete && !process.stdin.isTTY) {
    console.error(
      "❌ Нет figmaToken или fileKey, stdin не интерактивный.\n" +
        "   Укажи их в figma.config.json или через FIGMA_TOKEN и FIGMA_FILE_KEY,\n" +
        "   либо запусти: npm run bootstrap (в терминале с TTY)."
    );
    process.exit(1);
  }

  if (wantsInteractiveSetup() && !process.stdin.isTTY) {
    console.error("❌ --interactive / -i нужен интерактивный терминал.");
    process.exit(1);
  }

  if (incomplete || wantsInteractiveSetup()) {
    try {
      await runInteractiveSetup({ force: wantsInteractiveSetup() });
    } catch (err) {
      console.error(
        `❌ ${err instanceof Error ? err.message : String(err)}`
      );
      process.exit(1);
    }
    reloadConfig();
  }

  if (!CONFIG.figmaToken || !CONFIG.fileKey) {
    console.error("❌ Нужны figmaToken и fileKey (мастер или figma.config.json).");
    process.exit(1);
  }

  const file = await fetchFigmaFile();
  console.log(`✅ File loaded: "${file.name}"`);
  console.log(`   Styles: ${Object.keys(file.styles ?? {}).length}`);

  await bootstrapColors(file);
  await bootstrapTypography(file);
  await bootstrapIcons(file);
  await bootstrapAppIcon(file);
  await bootstrapScreenImages(file);

  console.log("\n✨ Bootstrap complete!");
}

main().catch((err) => {
  console.error("❌ Bootstrap failed:", err.message);
  process.exit(1);
});
