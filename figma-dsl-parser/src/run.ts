import { parseFigmaScreen } from "./index";
import { CONFIG } from "./config";

async function main() {
  if (!CONFIG.nodeId) {
    console.log(
      "nodeId не задан — парсер экрана в DSL не используется.\n" +
        "Сбор ассетов и токенов по файлу: npm run bootstrap\n" +
        "Чтобы выгрузить DSL экрана, укажи nodeId фрейма в figma.config.json или FIGMA_NODE_ID."
    );
    process.exit(0);
  }

  const response = await fetch(
    `https://api.figma.com/v1/files/${CONFIG.fileKey}`,
    { headers: { "X-Figma-Token": CONFIG.figmaToken } }
  );

  const figmaJson = await response.json() as any;
  const result = parseFigmaScreen(figmaJson, CONFIG.nodeId);

  if (!result.success) {
    console.error("Ошибка:", result.error, result.code);
    process.exit(1);
  }

  console.log(JSON.stringify(result.dsl, null, 2));
}

main();
