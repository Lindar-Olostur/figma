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

  if (!CONFIG.fileKey) {
    console.error("Ошибка: пустой fileKey в figma.config.json или FIGMA_FILE_KEY.");
    process.exit(1);
  }

  if (!CONFIG.figmaToken) {
    console.error("Ошибка: пустой figmaToken в figma.config.json или FIGMA_TOKEN.");
    process.exit(1);
  }

  const response = await fetch(
    `https://api.figma.com/v1/files/${CONFIG.fileKey}`,
    { headers: { "X-Figma-Token": CONFIG.figmaToken } }
  );

  const figmaJson = (await response.json()) as Record<string, unknown>;

  if (!response.ok) {
    const errMsg =
      typeof figmaJson.err === "string"
        ? figmaJson.err
        : JSON.stringify(figmaJson).slice(0, 500);
    console.error(
      `Figma API ${response.status}: ${errMsg}\n` +
        "Проверь токен, fileKey и лимиты (429). Для smoke-теста: npm run check-api"
    );
    process.exit(1);
  }

  if (!figmaJson.document) {
    console.error(
      "Ответ Figma без поля document (это не полный JSON файла).\n" +
        `Ключи в ответе: ${Object.keys(figmaJson).join(", ")}\n` +
        "Часто так бывает при ошибке API в теле при HTTP 200 — см. сырой ответ выше или check-api."
    );
    process.exit(1);
  }

  const result = parseFigmaScreen(figmaJson as any, CONFIG.nodeId);

  if (!result.success) {
    console.error("Ошибка:", result.error, result.code);
    process.exit(1);
  }

  console.log(JSON.stringify(result.dsl, null, 2));
}

main();
