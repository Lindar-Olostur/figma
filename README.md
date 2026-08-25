# DSL Exporter (Figma plugin)

Растры **ob1–ob3**, **paywall**, **paywall2**, **paywallPad**, **paywall2Pad**: среди потомков **экранного** фрейма выбирается узел (**FRAME / COMPONENT / INSTANCE / GROUP / COMPONENT_SET**), у которого ширина и высота совпадают с размером корня экрана (допуск **±1 px**). **paywall** — **id_xxx / paywalls / 1_1**, **1_1**; **paywallPad** — **paywall-1 $<цена> per week**, **1.1**; **paywall2** — **id_xxx / paywalls / 2_1**, **2_1**; **paywall2Pad** — **paywall-2 $<цена> per week with 3 days free trial**, **2.2** (цена в имени, например **$6.99** / **$9.99**, не важна). Для paywall-экранов в JSON: **`footerViewOrder`**, **`chipStyles.layout`** (`verticalStack` / `horizontalRow` / `twoPlusOne` / …), **`segmentStyles`** (`trackFills` / `pillFills`). **Иконка** — **app icon without alpha** или **app icon**. **launch** (**0.1.1**) — экспорт всего фрейма. В архив: **`figma-export.json`** и **`AppIcon.appiconset`**.

## Импорт в Figma

Figma → Plugins → Development → **Import plugin from manifest…** — укажи `figma-plugin/manifest.json`.

Если версия скриптов из кэша: см. **`figma-plugin/IMPORT.txt`**.

## npm (архив через UI)

При необходимости зависимостей разработки плагина:

```bash
cd figma-plugin
npm install
```
