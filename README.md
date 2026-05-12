# DSL Exporter (Figma plugin)

Каталог **`figma-plugin/`** — плагин Figma для экспорта деревьев экранов main flow, растров (PNG/JPEG) и архива **`figma-export.zip`** (без отдельной выгрузки цветов, типографики и иконок из UI Kit).

## Импорт в Figma

Figma → Plugins → Development → **Import plugin from manifest…** — укажи `figma-plugin/manifest.json`.

Если версия скриптов из кэша: см. **`figma-plugin/IMPORT.txt`**.

## npm (архив через UI)

При необходимости зависимостей разработки плагина:

```bash
cd figma-plugin
npm install
```
