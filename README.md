# DSL Exporter (Figma plugin)

Поиск топ-фреймов на Main: **логические имена**, а не только `0.1.x`. Имя узла приводится к нижнему регистру; пробелы, `_` и `-` убираются. Слот попадает по **любому** из `matchIncludes` (подстрока; для `ob1`–`ob3` без ложного совпадения `ob10`; для строк вида `0.1.2` — только префикс версии без лишних цифр). У **paywall** в `matchExcludes` перечислены варианты **paywallPad**, чтобы iPad-экран не зацепился за phone paywall. Поля `matchIncludes` / `matchExcludes` и `schemaVersion` (для JSON) заданы в **`code.js`** у `MAIN_FLOW_SLOTS`. Растр: **launch** — весь фрейм; **ob1–ob3**, **paywall**, **paywallPad** — дочерний узел в размер экрана (±1 px). Архив: **`figma-export.json`**, **`AppIcon.appiconset`**.

## Импорт в Figma

Figma → Plugins → Development → **Import plugin from manifest…** — укажи `figma-plugin/manifest.json`.

Если версия скриптов из кэша: см. **`figma-plugin/IMPORT.txt`**.

## npm (архив через UI)

При необходимости зависимостей разработки плагина:

```bash
cd figma-plugin
npm install
```
