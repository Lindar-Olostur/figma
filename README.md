# DSL Exporter (Figma plugin)

Экспорт: **`AppIcon.appiconset`** (`1024.jpg` + `Contents.json` в Xcode-формате), растры **`launch`**, **`ob1`–`ob3`**, **`paywall`**, **`paywallPad`** (оба с фрейма **0.1.5**), и **`figma-export.json`** — полные деревья узлов (`mainScreens[].tree`) для вёрстки. Список страниц и токены цветов/шрифтов не выгружаются.

## Импорт в Figma

Figma → Plugins → Development → **Import plugin from manifest…** — укажи `figma-plugin/manifest.json`.

Если версия скриптов из кэша: см. **`figma-plugin/IMPORT.txt`**.

## npm (архив через UI)

При необходимости зависимостей разработки плагина:

```bash
cd figma-plugin
npm install
```
