# DSL Exporter (Figma plugin)

Растры **ob1–ob3**, **paywall**, **paywallPad**: среди потомков **экранного** фрейма выбирается узел (**FRAME / COMPONENT / INSTANCE / GROUP / COMPONENT_SET**), у которого ширина и высота совпадают с размером корня экрана (допуск **±1 px**). **paywall** ищется по префиксу имени **0.1.5**; **paywallPad** — по **другому** фрейму на Main, в имени которого есть **`paywall`** (после нормализации), не совпадающему с узлом **paywall** (например `paywall $6.99 per week…`). **launch** (**0.1.1**) — экспорт всего фрейма. В архив: **`figma-export.json`** и **`AppIcon.appiconset`**.

## Импорт в Figma

Figma → Plugins → Development → **Import plugin from manifest…** — укажи `figma-plugin/manifest.json`.

Если версия скриптов из кэша: см. **`figma-plugin/IMPORT.txt`**.

## npm (архив через UI)

При необходимости зависимостей разработки плагина:

```bash
cd figma-plugin
npm install
```
