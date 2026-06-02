# DSL Exporter (Figma plugin)

Растры **ob1–ob3**, **paywall**, **paywall2**, **paywallPad**: среди потомков **экранного** фрейма выбирается узел (**FRAME / COMPONENT / INSTANCE / GROUP / COMPONENT_SET**), у которого ширина и высота совпадают с размером корня экрана (допуск **±1 px**). **paywall** — **0.1.5**; **paywall2** (Second paywall) — **0.3.1** (тот же экспорт копирайта/растра, что у paywall); **paywallPad** — другой фрейм на Main, в имени есть **`paywall`**, не совпадающий с **paywall** / **paywall2**. **launch** (**0.1.1**) — экспорт всего фрейма. В архив: **`figma-export.json`** и **`AppIcon.appiconset`**.

## Импорт в Figma

Figma → Plugins → Development → **Import plugin from manifest…** — укажи `figma-plugin/manifest.json`.

Если версия скриптов из кэша: см. **`figma-plugin/IMPORT.txt`**.

## npm (архив через UI)

При необходимости зависимостей разработки плагина:

```bash
cd figma-plugin
npm install
```
