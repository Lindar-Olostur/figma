import { parseFigmaScreen } from "./index";
import { CONFIG } from "./config";

async function main() {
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
