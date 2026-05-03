# Figma → DSL / iOS assets (tooling)

TypeScript-пайплайн в каталоге **`figma-dsl-parser/`**: выгрузка токенов и ассетов в `output/`, парсинг фрейма в JSON DSL.

## Быстрый старт

```bash
cd figma-dsl-parser
npm install
```

По умолчанию настройки в **`figma.config.json`**. При необходимости переопредели `FIGMA_TOKEN`, `FIGMA_FILE_KEY`, `FIGMA_NODE_ID`. Для другого файла Figma отредактируй `fileKey` и при необходимости `nodeId`. Папка **`output/`** в `.gitignore`.

```bash
npm run check-api  # GET /v1/me и /v1/files/:key по figma.config.json (или env)
npm run configure   # интерактивно создать/обновить figma.config.json
npm run bootstrap   # цвета, шрифты (Swift), иконки, иконка приложения, изображения экранов
npm run run         # DSL одного фрейма (нужен nodeId)
```

Подробности и архитектура: [AGENTS.md](./AGENTS.md).

## 429 от Figma API

Если `check-api` или `bootstrap` отвечают **429 Rate limit**, токен может быть рабочим (`/v1/me` = 200), но выборка файла временно закрыта. Пауза **15–20 минут** часто не помогает: после сильной нагрузки квота нормализуется **многие часы или сутки**. Имеет смысл реже вызывать полный `GET /v1/files` и не гонять пайплайн в цикле.
