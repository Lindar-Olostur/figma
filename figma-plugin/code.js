// ─────────────────────────────────────────────
// DSL Exporter — Figma Plugin
// Читает UI Kit страницу и собирает:
//   - цвета (из локальных стилей)
//   - типографику (из локальных стилей)
//   - иконки (node IDs из секции Icons)
//   - иллюстрации (node IDs из Main Design)
// ─────────────────────────────────────────────

// ── Утилиты ───────────────────────────────────

function normalize(name) {
  return name.toLowerCase().replace(/[\s_\-]/g, "");
}

function toHex(r, g, b) {
  const toHexPart = (v) => Math.round(v * 255).toString(16).padStart(2, "0");
  return `#${toHexPart(r)}${toHexPart(g)}${toHexPart(b)}`;
}

function toFileName(name) {
  return name
    .toLowerCase()
    .replace(/\s*\/\s*/g, "_")
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_]/g, "");
}

// ── Найти страницу по alias ───────────────────

const PAGE_ALIASES = {
  uikit: ["uikit", "ui kit", "ui-kit", "designsystem"],
  main:  ["main", "maindesign", "main design", "screens"],
};

function findPage(alias) {
  const patterns = PAGE_ALIASES[alias] ?? [];
  return figma.root.children.find((page) => {
    const n = normalize(page.name);
    return patterns.some((p) => n.includes(normalize(p)));
  }) ?? null;
}

// ── Найти секцию внутри страницы ─────────────

function findSection(page, sectionName) {
  const target = normalize(sectionName);
  return page.children.find((child) =>
    normalize(child.name).includes(target)
  ) ?? null;
}

// ── Цвета ─────────────────────────────────────

function extractColors(prefixes) {
  const styles = figma.getLocalPaintStyles();
  const colors = [];
  const seenNames = new Set();

  for (const style of styles) {
    const name = style.name;

    // Whitelist фильтр (регистрозависимый)
    if (prefixes.length > 0) {
      const matches = prefixes.some((p) => name.startsWith(p));
      if (!matches) continue;
    }

    // Дедупликация
    if (seenNames.has(name)) continue;
    seenNames.add(name);

    // Берём первую solid заливку
    const solidPaint = style.paints.find(
      (p) => p.type === "SOLID" && p.visible !== false
    );
    if (!solidPaint || solidPaint.type !== "SOLID") continue;

    const { r, g, b } = solidPaint.color;
    const a = solidPaint.opacity ?? 1;

    const parts = name.split("/").map((p) => p.trim());
    const group = parts[0] ?? name;
    const variant = parts.slice(1).join("/") || "default";

    colors.push({
      figmaName: name,
      group,
      variant,
      r, g, b, a,
      hex: toHex(r, g, b),
    });
  }

  return colors.sort((a, b) => a.figmaName.localeCompare(b.figmaName));
}

// ── Типографика ───────────────────────────────

const SYSTEM_FONTS = [
  "sf pro", "sf pro text", "sf pro display", "sf pro rounded",
  "sf compact", "new york", ".sf", ".apple",
];

function isSystemFont(family) {
  const lower = family.toLowerCase();
  return SYSTEM_FONTS.some((s) => lower.includes(s));
}

function extractTypography() {
  const styles = figma.getLocalTextStyles();
  const tokens = [];
  const seenNames = new Set();

  for (const style of styles) {
    const name = style.name;
    if (seenNames.has(name)) continue;
    seenNames.add(name);

    if (isSystemFont(style.fontName.family)) continue;

    tokens.push({
      figmaName: name,
      fontFamily: style.fontName.family,
      fontStyle: style.fontName.style,           // "Bold", "Regular", "SemiBold"
      fontSize: Math.round(style.fontSize),
      fontWeight: fontStyleToWeight(style.fontName.style),
      // PostScript имя — строим из family + style
      fontPostScriptName: buildPostScriptName(style.fontName.family, style.fontName.style),
    });
  }

  return tokens.sort((a, b) => a.figmaName.localeCompare(b.figmaName));
}

function fontStyleToWeight(style) {
  const s = style.toLowerCase();
  if (s.includes("black") || s.includes("heavy")) return 900;
  if (s.includes("extrabold") || s.includes("ultra")) return 800;
  if (s.includes("bold") && !s.includes("semi")) return 700;
  if (s.includes("semibold") || s.includes("demi")) return 600;
  if (s.includes("medium")) return 500;
  if (s.includes("light") && !s.includes("extra")) return 300;
  if (s.includes("extralight") || s.includes("thin")) return 200;
  return 400;
}

function buildPostScriptName(family, style) {
  // "Inter" + "Semi Bold" → "Inter-SemiBold"
  const cleanFamily = family.replace(/\s+/g, "");
  const cleanStyle = style.replace(/\s+/g, "");
  if (cleanStyle === "Regular") return cleanFamily;
  return `${cleanFamily}-${cleanStyle}`;
}

// ── Иконки ────────────────────────────────────

function extractIcons(sectionName) {
  const uiKitPage = findPage("uikit");
  if (!uiKitPage) return { error: "UI Kit page not found", icons: [] };

  const section = findSection(uiKitPage, sectionName);
  if (!section) {
    const available = uiKitPage.children.map((c) => c.name).join(", ");
    return { error: `Section "${sectionName}" not found. Available: ${available}`, icons: [] };
  }

  const icons = [];
  const seenNames = new Set();
  const VALID_TYPES = ["FRAME", "COMPONENT", "INSTANCE", "VECTOR", "GROUP"];

  for (const child of section.children) {
    if (!VALID_TYPES.includes(child.type)) continue;
    if (child.visible === false) continue;

    const fileName = toFileName(child.name);
    if (!fileName || seenNames.has(fileName)) continue;
    seenNames.add(fileName);

    icons.push({
      nodeId: child.id,
      figmaName: child.name,
      fileName,
    });
  }

  return { error: null, icons };
}

// ── Иллюстрации ───────────────────────────────
// Ищем фреймы с ключевыми именами на Main Design странице

const ILLUSTRATION_KEYWORDS = [
  "launch", "splash", "onboarding", "onboard",
  "paywall", "empty", "placeholder", "empty state",
];

function extractIllustrations() {
  const mainPage = findPage("main");
  if (!mainPage) return [];

  const illustrations = [];
  const seenNames = new Set();

  function walk(node) {
    if (node.type === "FRAME" || node.type === "COMPONENT") {
      const nameLower = node.name.toLowerCase();
      const isIllustration = ILLUSTRATION_KEYWORDS.some((kw) =>
        nameLower.includes(kw)
      );

      if (isIllustration) {
        const fileName = toFileName(node.name);
        if (!seenNames.has(fileName)) {
          seenNames.add(fileName);
          illustrations.push({
            nodeId: node.id,
            figmaName: node.name,
            fileName,
          });
          return; // не идём глубже внутрь иллюстрации
        }
      }
    }

    if ("children" in node) {
      for (const child of node.children) {
        walk(child);
      }
    }
  }

  walk(mainPage);
  return illustrations;
}

// ── Страницы файла ────────────────────────────

function getPages() {
  return figma.root.children.map((p) => ({
    id: p.id,
    name: p.name,
  }));
}

// ── Главный обработчик ────────────────────────

figma.showUI(__html__, { width: 400, height: 500 });

figma.ui.onmessage = (msg) => {
  if (msg.type === "export") {
    try {
      const { colorPrefixes, iconsSectionName } = msg;

      const pages = getPages();
      const colors = extractColors(colorPrefixes ?? []);
      const typography = extractTypography();
      const { icons, error: iconsError } = extractIcons(iconsSectionName ?? "Icons");
      const illustrations = extractIllustrations();

      const result = {
        version: "1.0",
        exportedAt: new Date().toISOString(),
        fileName: figma.root.name,
        pages,
        colors,
        typography,
        icons,
        illustrations,
        meta: {
          colorsCount: colors.length,
          typographyCount: typography.length,
          iconsCount: icons.length,
          illustrationsCount: illustrations.length,
          iconsError,
        },
      };

      figma.ui.postMessage({ type: "done", data: result });
    } catch (err) {
      figma.ui.postMessage({
        type: "error",
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }

  if (msg.type === "close") {
    figma.closePlugin();
  }
};
