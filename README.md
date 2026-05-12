# DSL Exporter (Figma plugin)

Растры **ob1–ob3**, **paywall**, **paywallPad**: среди потомков фрейма выбирается узел (**FRAME / COMPONENT / INSTANCE / GROUP / COMPONENT_SET**), у которого ширина и высота совпадают с размером корневого экранного фрейма (допуск **±1 px**); при нескольких кандидатах берётся **наименьшая глубина** в дереве, затем первый по обходу. **launch** (**0.1.1**) по-прежнему экспортируется как весь экранный фрейм. В архив входят **`figma-export.json`** (деревья `mainScreens`) и **`AppIcon.appiconset`** (`1024.jpg` + `Contents.json`).

## Импорт в Figma

Figma → Plugins → Development → **Import plugin from manifest…** — укажи `figma-plugin/manifest.json`.

Если версия скриптов из кэша: см. **`figma-plugin/IMPORT.txt`**.

## npm (архив через UI)

При необходимости зависимостей разработки плагина:

```bash
cd figma-plugin
npm install
```
