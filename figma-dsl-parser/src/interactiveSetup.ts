import * as readline from "readline/promises";
import { stdin as input, stdout as output } from "process";
import {
  CONFIG,
  CONFIG_PATH,
  reloadConfig,
  writeConfigFile,
} from "./config";
import { parseFigmaFileKey, parseNodeIdFromFigmaUrl } from "./figmaFileKey";

async function ask(
  rl: readline.Interface,
  prompt: string,
  defaultValue?: string
): Promise<string> {
  const hint =
    defaultValue !== undefined && defaultValue !== ""
      ? ` [${defaultValue}]`
      : "";
  const line = (await rl.question(`${prompt}${hint}: `)).trim();
  if (!line && defaultValue !== undefined) return defaultValue;
  return line;
}

export async function runInteractiveSetup(options: {
  force: boolean;
}): Promise<void> {
  if (!process.stdin.isTTY) {
    throw new Error(
      "Нужен интерактивный терминал (TTY). Заполни figma.config.json вручную или используй FIGMA_TOKEN и FIGMA_FILE_KEY."
    );
  }

  const rl = readline.createInterface({ input, output });

  const needsToken = !CONFIG.figmaToken;
  const needsKey = !CONFIG.fileKey;
  const shouldRun = options.force || needsToken || needsKey;

  try {
    if (!shouldRun) {
      const yn = (
        await rl.question(
          "Конфиг уже заполнен. Запустить мастер заново? (y/N): "
        )
      )
        .trim()
        .toLowerCase();
      if (yn !== "y" && yn !== "yes") {
        return;
      }
    }

    console.log("\n—— Настройка figma-dsl-parser ——\n");
    console.log(
      "Нужны ссылка на файл Figma (или file key) и personal access token.\n"
    );

    let fileUrl = "";
    let fileKey: string | null = null;
    while (!fileKey) {
      fileUrl = await ask(
        rl,
        "Ссылка на файл Figma или file key",
        CONFIG.fileKey || undefined
      );
      fileKey = parseFigmaFileKey(fileUrl);
      if (!fileKey) {
        console.log(
          "Не вижу file key. Пример: https://www.figma.com/design/XXXXXXXX/Название"
        );
      }
    }
    console.log(`  → fileKey: ${fileKey}`);

    const nodeFromUrl = parseNodeIdFromFigmaUrl(fileUrl);

    let token = await ask(
      rl,
      "Figma token (figd_...)",
      CONFIG.figmaToken || undefined
    );
    while (!token) {
      console.log(
        "Нужен token: https://www.figma.com/developers/api#access-tokens"
      );
      token = (await rl.question("Figma token: ")).trim();
    }

    const xc = await ask(
      rl,
      "Путь к Assets.xcassets",
      CONFIG.xcassetsPath
    );
    const swift = await ask(
      rl,
      "Путь к Color+Tokens.swift",
      CONFIG.swiftPath
    );

    const defaultNode = (CONFIG.nodeId || nodeFromUrl || "").trim();
    const nodeId = await ask(
      rl,
      "node-id фрейма экрана для run.ts (опционально)",
      defaultNode || undefined
    );

    const iconsSection = await ask(
      rl,
      "Имя секции иконок на UI Kit",
      CONFIG.iconsSectionName
    );
    const appIconLayer = await ask(
      rl,
      "Имя слоя App Icon на Main Design",
      CONFIG.appIconLayerName
    );

    const prefixesLine = await rl.question(
      `Префиксы цветов через запятую (Enter — оставить как в файле, сейчас ${CONFIG.colorPrefixes.length} шт.): `
    );
    const updates: Record<string, unknown> = {
      figmaToken: token,
      fileKey,
      xcassetsPath: xc,
      swiftPath: swift,
      iconsSectionName: iconsSection,
      appIconLayerName: appIconLayer,
    };

    if (nodeId) {
      updates.nodeId = nodeId;
    }

    if (prefixesLine.trim()) {
      updates.colorPrefixes = prefixesLine
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    }

    writeConfigFile(updates);
    reloadConfig();
    console.log(`\nГотово. Записано: ${CONFIG_PATH}\n`);
  } finally {
    rl.close();
  }
}

export function wantsInteractiveSetup(): boolean {
  return (
    process.argv.includes("--interactive") ||
    process.argv.includes("-i")
  );
}

export function wantsConfigureOnly(): boolean {
  return (
    process.argv.includes("--configure-only") ||
    process.argv.includes("--configure")
  );
}
