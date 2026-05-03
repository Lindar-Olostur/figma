import { CONFIG } from "./config";

async function main(): Promise<void> {
  if (!CONFIG.figmaToken) {
    console.error(
      "Нет токена: задай figmaToken в figma.config.json или FIGMA_TOKEN в окружении."
    );
    process.exit(1);
  }

  const headers = { "X-Figma-Token": CONFIG.figmaToken };

  const meRes = await fetch("https://api.figma.com/v1/me", { headers });
  if (!meRes.ok) {
    const body = await meRes.text();
    console.error(`GET /v1/me → ${meRes.status}`, body.slice(0, 500));
    process.exit(1);
  }
  const me = (await meRes.json()) as { email?: string; id?: string };
  console.log(`GET /v1/me → ${meRes.status} ok`, me.email ? `(${me.email})` : "");

  if (!CONFIG.fileKey) {
    console.log("fileKey пустой — проверка GET /v1/files/… пропущена.");
    process.exit(0);
  }

  const fileRes = await fetch(
    `https://api.figma.com/v1/files/${CONFIG.fileKey}`,
    { headers }
  );
  const fileText = await fileRes.text();
  if (!fileRes.ok) {
    console.error(`GET /v1/files/… → ${fileRes.status}`, fileText.slice(0, 500));
    if (fileRes.status === 429) {
      console.error(
        "Лимит запросов Figma (429). Повторять сразу бессмысленно: квота открывается не через минуты, а иногда через многие часы или сутки-двое (зависит от плана и насколько выбили лимит). Меньше дергай GET /files, bootstrap и run подряд."
      );
    }
    process.exit(1);
  }
  let name = CONFIG.fileKey;
  try {
    const fileJson = JSON.parse(fileText) as { name?: string };
    if (fileJson.name) name = fileJson.name;
  } catch {
  }
  console.log(`GET /v1/files/… → ${fileRes.status} ok «${name}»`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
