# DSL Exporter (Figma plugin)

На Main Design имена топ-фреймов по префиксу: **0.1.1** — launch, **0.1.2–0.1.4** — onboarding (**ob1–ob3**), **0.1.5** — paywall, **0.1.6** — **paywallPad** (отдельный экран, не дубль 0.1.5). Растры ob1–ob3 / paywall / paywallPad: среди потомков экранного фрейма ищется узел того же размера, что фрейм (±1 px); **launch** экспортируется целиком. В архиве **`figma-export.json`** и **`AppIcon.appiconset`**.

## Импорт в Figma

Figma → Plugins → Development → **Import plugin from manifest…** — укажи `figma-plugin/manifest.json`.

Если версия скриптов из кэша: см. **`figma-plugin/IMPORT.txt`**.

## npm (архив через UI)

При необходимости зависимостей разработки плагина:

```bash
cd figma-plugin
npm install
```
