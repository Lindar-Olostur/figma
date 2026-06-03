# DSL Exporter (Figma plugin)

Растры **ob1–ob3**, **paywall**, **paywall2**, **paywallPad**, **paywall2Pad**: среди потомков **экранного** фрейма выбирается узел (**FRAME / COMPONENT / INSTANCE / GROUP / COMPONENT_SET**), у которого ширина и высота совпадают с размером корня экрана (допуск **±1 px**). **paywall** — **0.1.5**; **paywall2** — **0.3.1**; **paywallPad** — первый фрейм с **`paywall`** в имени (не **paywall** / **paywall2**); **paywall2Pad** — последний с тем же правилом. **launch** (**0.1.1**) — экспорт всего фрейма. В архив: **`figma-export.json`** и **`AppIcon.appiconset`**.

## Импорт в Figma

Figma → Plugins → Development → **Import plugin from manifest…** — укажи `figma-plugin/manifest.json`.

Если версия скриптов из кэша: см. **`figma-plugin/IMPORT.txt`**.

## npm (архив через UI)

При необходимости зависимостей разработки плагина:

```bash
cd figma-plugin
npm install
```
