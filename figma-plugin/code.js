// DSL_EXPORTER v2 code.js — строка 6: function normalize (если у тебя тут PAGE_ALIASES — неверная папка или кэш Figma)
// ─────────────────────────────────────────────
// DSL Exporter — Figma Plugin
// ─────────────────────────────────────────────

function normalize(name) {
  return name.toLowerCase().replace(/[\s_\-]/g, "");
}

function hexByte(n) {
  var h = Math.round(n * 255).toString(16);
  return h.length === 1 ? "0" + h : h;
}

function toHex(r, g, b) {
  return "#" + hexByte(r) + hexByte(g) + hexByte(b);
}

function toFileName(name) {
  return name
    .toLowerCase()
    .replace(/\s*\/\s*/g, "_")
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_]/g, "");
}

function slugCategoryFolder(name, fallbackId) {
  var s = toFileName(name);
  if (s) return s;
  if (fallbackId != null && String(fallbackId) !== "") {
    return ("id_" + String(fallbackId).replace(/[^a-zA-Z0-9]+/g, "_")).toLowerCase();
  }
  return "section";
}

function uint8ToBase64(bytes) {
  var table =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  var out = "";
  var len = bytes.length;
  var i = 0;
  while (i < len) {
    var rem = len - i;
    var chunk =
      ((bytes[i] & 255) << 16) |
      (rem >= 2 ? (bytes[i + 1] & 255) << 8 : 0) |
      (rem >= 3 ? bytes[i + 2] & 255 : 0);
    if (rem === 1) {
      out +=
        table[(chunk >> 18) & 63] + table[(chunk >> 12) & 63] + "==";
    } else if (rem === 2) {
      out +=
        table[(chunk >> 18) & 63] +
        table[(chunk >> 12) & 63] +
        table[(chunk >> 6) & 63] +
        "=";
    } else {
      out +=
        table[(chunk >> 18) & 63] +
        table[(chunk >> 12) & 63] +
        table[(chunk >> 6) & 63] +
        table[chunk & 63];
    }
    i += 3;
  }
  return out;
}

function utf8ToUint8(str) {
  if (typeof TextEncoder !== "undefined") {
    return new TextEncoder().encode(str);
  }
  var esc = encodeURIComponent(str);
  var bytes = [];
  var k = 0;
  while (k < esc.length) {
    if (esc.charAt(k) === "%") {
      bytes.push(parseInt(esc.substr(k + 1, 2), 16));
      k += 3;
      continue;
    }
    bytes.push(esc.charCodeAt(k));
    k += 1;
  }
  return new Uint8Array(bytes);
}

function utf8StringToBase64(str) {
  return uint8ToBase64(utf8ToUint8(str));
}

function exportPayloadToBase64(payload) {
  if (typeof payload === "string") {
    return utf8StringToBase64(payload);
  }
  if (payload instanceof ArrayBuffer) {
    return uint8ToBase64(new Uint8Array(payload));
  }
  if (payload instanceof Uint8Array) {
    return uint8ToBase64(payload);
  }
  throw new Error("unexpected export payload type");
}

function formatExportErr(e) {
  if (!e) return "unknown";
  if (e.message) return e.message;
  return String(e);
}

function collectTextFontLoads(node, list) {
  if (node.type === "TEXT") {
    if (node.fontName !== figma.mixed && node.fontName) {
      list.push(node.fontName);
    }
  }
  if ("children" in node) {
    var kids = node.children;
    var i;
    for (i = 0; i < kids.length; i++) {
      collectTextFontLoads(kids[i], list);
    }
  }
}

function loadFontsForSubtreeAsync(node, done) {
  if (typeof figma.loadFontAsync !== "function") {
    done();
    return;
  }
  var fonts = [];
  collectTextFontLoads(node, fonts);
  var i = 0;
  function step() {
    if (i >= fonts.length) {
      done();
      return;
    }
    var fn = fonts[i++];
    try {
      var pr = figma.loadFontAsync(fn);
      if (pr && typeof pr.then === "function") {
        pr.then(step).catch(function () {
          step();
        });
      } else {
        step();
      }
    } catch (e) {
      step();
    }
  }
  step();
}

function uniqueAssetDownloadName(used, stem, ext) {
  var dot = "." + ext;
  var n = stem + dot;
  if (!used[n]) {
    used[n] = true;
    return n;
  }
  var k = 2;
  for (;;) {
    var c = stem + "_" + k + dot;
    k++;
    if (!used[c]) {
      used[c] = true;
      return c;
    }
  }
}

function uniqueAssetDownloadNameGrouped(groups, categoryKey, stem, ext) {
  var key =
    typeof categoryKey === "string" && categoryKey.trim() !== ""
      ? categoryKey.trim()
      : "misc";
  if (!groups[key]) groups[key] = {};
  return uniqueAssetDownloadName(groups[key], stem, ext);
}

function exportNodeOnce(node, settings, next) {
  function ok(payload) {
    try {
      next(null, exportPayloadToBase64(payload));
    } catch (e) {
      next(e);
    }
  }

  function tryAsync() {
    if (typeof node.exportAsync !== "function") {
      next(new Error("no async export"));
      return;
    }
    try {
      var out = node.exportAsync.call(node, settings);
      if (out != null && typeof out.then === "function") {
        out.then(ok).catch(function (err) {
          next(err || new Error("exportAsync rejected"));
        });
      } else if (out !== undefined && out !== null) {
        ok(out);
      } else {
        next(new Error("exportAsync returned empty"));
      }
    } catch (e) {
      next(e);
    }
  }

  if (typeof node.export === "function") {
    try {
      ok(node.export.call(node, settings));
    } catch (eSync) {
      tryAsync();
    }
  } else {
    tryAsync();
  }
}

var PNG_EXPORT_SCALE = 3;

function exportNodePngPreferScale(node, next) {
  exportNodeOnce(
    node,
    {
      format: "PNG",
      constraint: { type: "SCALE", value: PNG_EXPORT_SCALE },
    },
    function (e1, b64) {
      if (!e1) {
        next(null, b64, "png");
        return;
      }
      exportNodeOnce(node, { format: "PNG" }, function (e2, b642) {
        if (!e2) {
          next(null, b642, "png");
          return;
        }
        next(
          new Error(
            "PNG@" +
              PNG_EXPORT_SCALE +
              ": " +
              formatExportErr(e1) +
              " | PNG: " +
              formatExportErr(e2)
          ),
          null,
          null
        );
      });
    }
  );
}

function exportNodeJpegWidth1024(node, next) {
  exportNodeOnce(
    node,
    { format: "JPG", constraint: { type: "WIDTH", value: 1024 } },
    function (e1, b64) {
      if (!e1) {
        next(null, b64, "jpeg");
        return;
      }
      exportNodeOnce(
        node,
        { format: "JPG", constraint: { type: "HEIGHT", value: 1024 } },
        function (e2, b642) {
          if (!e2) {
            next(null, b642, "jpeg");
            return;
          }
          exportNodeOnce(node, { format: "JPG" }, function (e3, b643) {
            if (!e3) {
              next(null, b643, "jpeg");
              return;
            }
            next(
              new Error(
                "JPG@1024w: " +
                  formatExportErr(e1) +
                  " | JPG@1024h: " +
                  formatExportErr(e2) +
                  " | JPG: " +
                  formatExportErr(e3)
              ),
              null,
              null
            );
          });
        }
      );
    }
  );
}

function collectExportTargets(node) {
  var out = [];
  if (!node) return out;
  out.push(node);
  if (node.type === "INSTANCE" && node.mainComponent) {
    out.push(node.mainComponent);
  }
  if (node.type === "COMPONENT_SET") {
    if (node.defaultVariant) {
      out.push(node.defaultVariant);
    } else if ("children" in node && node.children.length > 0) {
      var k;
      for (k = 0; k < node.children.length; k++) {
        var ch = node.children[k];
        if (ch.type === "COMPONENT") {
          out.push(ch);
          break;
        }
      }
    }
  }
  return out;
}

var PAGE_ALIASES = {
  main: ["main", "maindesign", "main design", "screens"],
};

function findPage(alias) {
  var rawPatterns = PAGE_ALIASES[alias];
  var patterns = rawPatterns != null ? rawPatterns : [];
  var pages = figma.root.children;
  for (var i = 0; i < pages.length; i++) {
    var page = pages[i];
    var n = normalize(page.name);
    var j;
    for (j = 0; j < patterns.length; j++) {
      if (n.indexOf(normalize(patterns[j])) !== -1) {
        return page;
      }
    }
  }
  return null;
}

var APP_ICON_CONTENTS_JSON = [
  "{",
  '  "images" : [',
  "    {",
  '      "filename" : "1024.jpg",',
  '      "idiom" : "universal",',
  '      "platform" : "ios",',
  '      "size" : "1024x1024"',
  "    }",
  "  ],",
  '  "info" : {',
  '    "author" : "xcode",',
  "    \"version\" : 1",
  "  }",
  "}",
].join("\n");

var COPY = {
  headline: "headlines",
  subtitle: "subtitles",
  chip: "chips",
};

var STRING = {
  titles: "titles",
  subtitles: "subtitles",
  chips: "chips",
  ob1Subtitle: "ob1Subtitle",
  ob2Subtitle: "ob2Subtitle",
  ob3Subtitle: "ob3Subtitle",
  paywallTitle: "paywallTitle",
  paywallChip: "paywallChip",
  fixedSubtitle: "fixedSubtitle",
};

var ROLLUP_FIXED_SUBTITLE = "Subscribe to unlock all the features";

var SLOT = {
  launch: {
    slug: "launch",
    version: "0.1.1",
    png: "launch",
    label: "launch",
    rasterSource: "fullScreen",
  },
  ob1: {
    slug: "onboarding_1",
    version: "0.1.2",
    png: "ob1",
    label: "первый экран онбординга",
    rasterSource: "fullFrameMatch",
  },
  ob2: {
    slug: "onboarding_2",
    version: "0.1.3",
    png: "ob2",
    label: "второй экран онбординга",
    rasterSource: "fullFrameMatch",
  },
  ob3: {
    slug: "onboarding_3",
    version: "0.1.4",
    png: "ob3",
    label: "третий экран онбординга",
    rasterSource: "fullFrameMatch",
  },
  paywall: {
    slug: "paywall",
    png: "paywall",
    label: "paywall",
    rasterSource: "fullFrameMatch",
    discoverNames: ["id_xxx / paywalls / 1_1", "1_1"],
  },
  paywall2: {
    slug: "paywall2",
    png: "paywall2",
    label: "paywall2",
    rasterSource: "fullFrameMatch",
    discoverNames: ["id_xxx / paywalls / 2_1", "2_1"],
  },
  paywallPad: {
    slug: "paywallPad",
    schemaVersion: "paywallPad",
    png: "paywallPad",
    label: "paywallPad",
    rasterSource: "fullFrameMatch",
    discoverNames: ["paywall-1 $6.99 per week", "1.1"],
  },
  paywall2Pad: {
    slug: "paywall2Pad",
    schemaVersion: "paywall2Pad",
    png: "paywall2Pad",
    label: "paywall2Pad",
    rasterSource: "fullFrameMatch",
    discoverNames: [
      "paywall-2 $6.99 per week with 3 days free trial",
      "2.2",
    ],
    discoverNamePick: "last",
  },
};

var SLOT_ORDER = [
  "launch",
  "ob1",
  "ob2",
  "ob3",
  "paywall",
  "paywall2",
  "paywallPad",
  "paywall2Pad",
];

var PAYWALL_SLOT_KEYS = ["paywall", "paywall2", "paywallPad", "paywall2Pad"];

var DISCOVER_SLOT_ORDER = [
  "paywallPad",
  "paywall2Pad",
  "paywall",
  "paywall2",
];

function readDiscoverNodeArea(n) {
  var sz = readNodeLayoutSize(n);
  if (!sz) return 0;
  return sz.w * sz.h;
}

function mainFlowSlotCfgByKey(slotKey) {
  var i;
  for (i = 0; i < MAIN_FLOW_SLOTS.length; i++) {
    if (MAIN_FLOW_SLOTS[i].slotKey === slotKey) return MAIN_FLOW_SLOTS[i];
  }
  return null;
}

function mainFlowSlotCfg(slotKey) {
  var d = SLOT[slotKey];
  var cfg = {
    slotKey: slotKey,
    slug: d.slug,
    titleRu: d.label,
    pngStem: d.png,
    rasterSource: d.rasterSource,
  };
  if (d.version) cfg.version = d.version;
  if (d.versionPrefixes && d.versionPrefixes.length)
    cfg.versionPrefixes = d.versionPrefixes.slice();
  if (d.schemaVersion) cfg.schemaVersion = d.schemaVersion;
  if (d.discoverNames && d.discoverNames.length)
    cfg.discoverNames = d.discoverNames.slice();
  if (d.discoverNamePick) cfg.discoverNamePick = d.discoverNamePick;
  return cfg;
}

var MAIN_FLOW_SLOTS = (function () {
  var out = [];
  var i;
  for (i = 0; i < SLOT_ORDER.length; i++) {
    out.push(mainFlowSlotCfg(SLOT_ORDER[i]));
  }
  return out;
})();

function slotFromFlowScreenName(rawName) {
  var name = String(rawName != null ? rawName : "").trim();
  var i;
  for (i = 0; i < MAIN_FLOW_SLOTS.length; i++) {
    var v = MAIN_FLOW_SLOTS[i].version;
    if (!v) continue;
    var re = new RegExp("^" + v.replace(/\./g, "\\.") + "(\\b|[\\s\\-–—:]|$)");
    if (re.test(name)) return MAIN_FLOW_SLOTS[i];
  }
  return null;
}

function normalizeDiscoverScreenName(rawName) {
  return String(rawName != null ? rawName : "")
    .trim()
    .toLowerCase()
    .replace(/\$\s*\d+(?:[.,]\d+)?/g, "$price")
    .replace(/\s+/g, " ");
}

function screenNameMatchesDiscoverList(rawName, names) {
  var nm = normalizeDiscoverScreenName(rawName);
  if (!nm) return false;
  var i;
  for (i = 0; i < names.length; i++) {
    if (nm === normalizeDiscoverScreenName(names[i])) return true;
  }
  return false;
}

function discoverSlotsByExactNames(mainPage, bySlug, matchableScreenContainer) {
  function nodeIdUsed(nodeId) {
    var sk;
    for (sk in bySlug) {
      if (bySlug[sk] && bySlug[sk].id === nodeId) return true;
    }
    return false;
  }

  var pi;
  for (pi = 0; pi < DISCOVER_SLOT_ORDER.length; pi++) {
    var cfg = mainFlowSlotCfgByKey(DISCOVER_SLOT_ORDER[pi]);
    if (!cfg || !cfg.discoverNames || !cfg.discoverNames.length || bySlug[cfg.slug])
      continue;
    var pickLast = cfg.discoverNamePick === "last";
    var hits = [];

    function walk(n) {
      if (!n || n.visible === false) return;
      if (matchableScreenContainer(n) && !nodeIdUsed(n.id)) {
        if (screenNameMatchesDiscoverList(n.name, cfg.discoverNames)) {
          hits.push({
            node: n,
            area: readDiscoverNodeArea(n),
            order: hits.length,
          });
        }
      }
      if ("children" in n) {
        var ch = n.children;
        var j;
        for (j = 0; j < ch.length; j++) {
          walk(ch[j]);
        }
      }
    }

    walk(mainPage);
    if (!hits.length) continue;

    var best;
    if (pickLast) {
      best = hits[hits.length - 1].node;
    } else {
      hits.sort(function (a, b) {
        if (b.area !== a.area) return b.area - a.area;
        return a.order - b.order;
      });
      best = hits[0].node;
    }
    bySlug[cfg.slug] = best;
  }
}

function discoverMainFlowScreenNodes(mainPage) {
  var bySlug = {};

  function matchableScreenContainer(node) {
    return (
      node.type === "FRAME" ||
      node.type === "GROUP" ||
      node.type === "COMPONENT" ||
      node.type === "INSTANCE" ||
      node.type === "COMPONENT_SET"
    );
  }

  function dfs(node) {
    if (!node) return;
    var slot = slotFromFlowScreenName(node.name);
    if (slot && matchableScreenContainer(node)) {
      var si;
      for (si = 0; si < MAIN_FLOW_SLOTS.length; si++) {
        var def = MAIN_FLOW_SLOTS[si];
        if (
          !def.version ||
          !slot.version ||
          def.version !== slot.version ||
          bySlug[def.slug]
        ) {
          continue;
        }
        bySlug[def.slug] = node;
      }
    }
    if ("children" in node) {
      var ch = node.children;
      var j;
      for (j = 0; j < ch.length; j++) {
        dfs(ch[j]);
      }
    }
  }

  dfs(mainPage);
  discoverSlotsByExactNames(mainPage, bySlug, matchableScreenContainer);

  return bySlug;
}

var FRAME_SIZE_MATCH_EPS = 1;

function readNodeLayoutSize(node) {
  if (!node) return null;
  if (
    "width" in node &&
    "height" in node &&
    typeof node.width === "number" &&
    typeof node.height === "number" &&
    node.width > 0 &&
    node.height > 0 &&
    !isNaN(node.width) &&
    !isNaN(node.height)
  ) {
    return { w: node.width, h: node.height };
  }
  if ("absoluteBoundingBox" in node && node.absoluteBoundingBox) {
    var b = node.absoluteBoundingBox;
    if (
      typeof b.width === "number" &&
      typeof b.height === "number" &&
      b.width > 0 &&
      b.height > 0
    ) {
      return { w: b.width, h: b.height };
    }
  }
  return null;
}

function almostSameDimension(a, b) {
  return Math.abs(a - b) <= FRAME_SIZE_MATCH_EPS;
}

function isFrameSizeRasterCandidate(node) {
  if (!node || node.visible === false) return false;
  var t = node.type;
  return (
    t === "FRAME" ||
    t === "COMPONENT" ||
    t === "INSTANCE" ||
    t === "GROUP" ||
    t === "COMPONENT_SET"
  );
}

function findDescendantMatchingScreenFrameSize(screenRoot) {
  var rootSz = readNodeLayoutSize(screenRoot);
  if (!rootSz) return null;
  var rw = rootSz.w;
  var rh = rootSz.h;
  var hits = [];

  function dfs(node, depth) {
    if (!node || node.visible === false) return;
    if (node !== screenRoot && isFrameSizeRasterCandidate(node)) {
      var ns = readNodeLayoutSize(node);
      if (
        ns &&
        almostSameDimension(ns.w, rw) &&
        almostSameDimension(ns.h, rh)
      ) {
        hits.push({ node: node, depth: depth });
      }
    }
    if ("children" in node) {
      var ch = node.children;
      var j;
      for (j = 0; j < ch.length; j++) {
        dfs(ch[j], depth + 1);
      }
    }
  }

  dfs(screenRoot, 0);
  if (hits.length === 0) return null;
  var md = hits[0].depth;
  var hi;
  for (hi = 1; hi < hits.length; hi++) {
    if (hits[hi].depth < md) md = hits[hi].depth;
  }
  var i;
  for (i = 0; i < hits.length; i++) {
    if (hits[i].depth === md) return hits[i].node;
  }
  return null;
}

function rasterPayloadForMainFlowSlot(cfg, matched) {
  if (cfg.rasterSource === "fullScreen") {
    return {
      target: {
        nodeId: matched.id,
        figmaName: matched.name,
        fileName: cfg.pngStem,
        category: "screens",
      },
      resolvedBy: "fullScreen",
    };
  }
  if (cfg.rasterSource === "fullFrameMatch") {
    var inner = findDescendantMatchingScreenFrameSize(matched);
    if (inner) {
      return {
        target: {
          nodeId: inner.id,
          figmaName: matched.name + " | fullSizeChild: " + inner.name,
          fileName: cfg.pngStem,
          category: "screens",
        },
        resolvedBy: "frameSizeMatch",
      };
    }
    if (isFrameSizeRasterCandidate(matched)) {
      return {
        target: {
          nodeId: matched.id,
          figmaName: matched.name,
          fileName: cfg.pngStem,
          category: "screens",
        },
        resolvedBy: "fullScreenFallback",
      };
    }
    return { target: null, resolvedBy: null };
  }
  return { target: null, resolvedBy: null };
}

function serializePaintForJson(paint) {
  if (!paint || paint.visible === false) return null;
  if (paint.type === "SOLID") {
    var c = paint.color;
    return {
      type: "SOLID",
      color: toHex(c.r, c.g, c.b),
      opacity: paint.opacity != null ? paint.opacity : 1,
    };
  }
  if (
    paint.type === "GRADIENT_LINEAR" ||
    paint.type === "GRADIENT_RADIAL" ||
    paint.type === "GRADIENT_ANGULAR" ||
    paint.type === "GRADIENT_DIAMOND"
  ) {
    var go = {
      type: paint.type,
      opacity: paint.opacity != null ? paint.opacity : 1,
    };
    if (paint.gradientStops && paint.gradientStops.length) {
      go.gradientStops = [];
      var gi;
      for (gi = 0; gi < paint.gradientStops.length; gi++) {
        var gs = paint.gradientStops[gi];
        var gc = gs.color;
        go.gradientStops.push({
          position: gs.position,
          color: toHex(gc.r, gc.g, gc.b),
          opacity: typeof gc.a === "number" ? gc.a : 1,
        });
      }
    }
    if (paint.gradientTransform && paint.gradientTransform.length >= 2) {
      go.gradientTransform = mtx2dToArr(paint.gradientTransform);
    }
    return go;
  }
  if (paint.type === "IMAGE") return { type: "IMAGE" };
  return { type: paint.type };
}

function serializePaintsArr(paints, mixedRef) {
  if (paints == null || paints === mixedRef) return null;
  var out = [];
  var i;
  for (i = 0; i < paints.length; i++) {
    out.push(serializePaintForJson(paints[i]));
  }
  return out;
}

function mtx2dToArr(t) {
  if (!t || t.length < 2) return null;
  return [
    [t[0][0], t[0][1], t[0][2]],
    [t[1][0], t[1][1], t[1][2]],
  ];
}

function serializeNodeTree(node, depth) {
  if (!node) return null;
  var d = depth != null ? depth : 0;
  if (d > 240) return { id: node.id, type: node.type, name: node.name, truncatedDepth: true };

  var o = {
    id: node.id,
    type: node.type,
    name: node.name,
    visible: node.visible !== false,
  };

  try {
    if ("locked" in node) o.locked = node.locked === true;
    if ("opacity" in node && typeof node.opacity === "number") o.opacity = node.opacity;
    if ("blendMode" in node) o.blendMode = node.blendMode;

    if ("relativeTransform" in node) {
      var rt = mtx2dToArr(node.relativeTransform);
      if (rt) o.relativeTransform = rt;
    }
    if ("absoluteBoundingBox" in node && node.absoluteBoundingBox) {
      var abb = node.absoluteBoundingBox;
      o.absoluteBoundingBox = {
        x: abb.x,
        y: abb.y,
        width: abb.width,
        height: abb.height,
      };
    }

    if ("width" in node && typeof node.width === "number") {
      o.width = node.width;
      o.height = node.height;
    }

    if ("constraints" in node && node.constraints) {
      o.constraints = {
        horizontal: node.constraints.horizontal,
        vertical: node.constraints.vertical,
      };
    }

    if ("fills" in node)
      o.fills = serializePaintsArr(node.fills, figma.mixed);
    if ("strokes" in node)
      o.strokes = serializePaintsArr(node.strokes, figma.mixed);
    if ("strokeWeight" in node && typeof node.strokeWeight === "number")
      o.strokeWeight = node.strokeWeight;
    if ("cornerRadius" in node && typeof node.cornerRadius === "number")
      o.cornerRadius = node.cornerRadius;

    if ("fillStyleId" in node && typeof node.fillStyleId === "string" && node.fillStyleId)
      o.fillStyleId = node.fillStyleId;
    if ("strokeStyleId" in node && typeof node.strokeStyleId === "string" && node.strokeStyleId)
      o.strokeStyleId = node.strokeStyleId;
    if ("effectStyleId" in node && typeof node.effectStyleId === "string" && node.effectStyleId)
      o.effectStyleId = node.effectStyleId;

    if (
      node.type === "FRAME" ||
      node.type === "COMPONENT" ||
      node.type === "INSTANCE"
    ) {
      if ("layoutMode" in node && node.layoutMode && node.layoutMode !== "NONE") {
        o.layoutMode = node.layoutMode;
        if ("primaryAxisSizingMode" in node)
          o.primaryAxisSizingMode = node.primaryAxisSizingMode;
        if ("counterAxisSizingMode" in node)
          o.counterAxisSizingMode = node.counterAxisSizingMode;
        if ("primaryAxisAlignItems" in node)
          o.primaryAxisAlignItems = node.primaryAxisAlignItems;
        if ("counterAxisAlignItems" in node)
          o.counterAxisAlignItems = node.counterAxisAlignItems;
        if ("paddingLeft" in node) o.paddingLeft = node.paddingLeft;
        if ("paddingRight" in node) o.paddingRight = node.paddingRight;
        if ("paddingTop" in node) o.paddingTop = node.paddingTop;
        if ("paddingBottom" in node) o.paddingBottom = node.paddingBottom;
        if ("itemSpacing" in node) o.itemSpacing = node.itemSpacing;
        if ("layoutWrap" in node) o.layoutWrap = node.layoutWrap;
      }
      if ("layoutAlign" in node) o.layoutAlign = node.layoutAlign;
      if ("layoutGrow" in node) o.layoutGrow = node.layoutGrow;
      if ("layoutSizingHorizontal" in node)
        o.layoutSizingHorizontal = node.layoutSizingHorizontal;
      if ("layoutSizingVertical" in node)
        o.layoutSizingVertical = node.layoutSizingVertical;
      if ("clipsContent" in node) o.clipsContent = node.clipsContent;
    }

    if (node.type === "TEXT") {
      if (typeof node.characters === "string") o.characters = node.characters;
      if ("textAlignHorizontal" in node) o.textAlignHorizontal = node.textAlignHorizontal;
      if ("textAlignVertical" in node) o.textAlignVertical = node.textAlignVertical;
      if ("textDecoration" in node) o.textDecoration = node.textDecoration;
      if (node.fontSize !== figma.mixed && typeof node.fontSize === "number")
        o.fontSize = node.fontSize;
      if (node.fontName != null && node.fontName !== figma.mixed) {
        var fn = node.fontName;
        if (typeof fn.family === "string")
          o.fontFamily = fn.family;
        if (typeof fn.style === "string") o.fontStyle = fn.style;
      }
      if (typeof node.letterSpacing === "object" && node.letterSpacing) {
        o.letterSpacing = {
          unit: node.letterSpacing.unit,
          value: node.letterSpacing.value,
        };
      }
      if (typeof node.lineHeight === "object" && node.lineHeight && node.lineHeight.unit) {
        o.lineHeight = {
          unit: node.lineHeight.unit,
          value:
            typeof node.lineHeight.value === "number"
              ? node.lineHeight.value
              : undefined,
        };
      }
      if ("textStyleId" in node && typeof node.textStyleId === "string" && node.textStyleId)
        o.textStyleId = node.textStyleId;
    }

    if (node.type === "INSTANCE" && node.mainComponent) {
      try {
        var mc = node.mainComponent;
        o.mainComponentId = mc.id;
        o.mainComponentName = mc.name;
      } catch (eMc) {}
    }

    if (
      "effects" in node &&
      node.effects &&
      node.effects !== figma.mixed &&
      node.effects.length
    ) {
      o.effectsSummary = [];
      var ei;
      for (ei = 0; ei < node.effects.length; ei++) {
        var ef = node.effects[ei];
        if (ef.visible === false) continue;
        o.effectsSummary.push({ type: ef.type, radius: ef.radius });
      }
      if (o.effectsSummary.length === 0) delete o.effectsSummary;
    }
  } catch (eSer) {
    o.serializeNote = formatExportErr(eSer);
  }

  if ("children" in node) {
    var kids = node.children;
    o.children = [];
    var k;
    for (k = 0; k < kids.length; k++) {
      o.children.push(serializeNodeTree(kids[k], d + 1));
    }
  }

  return o;
}

function lowerHumanName(nm) {
  return String(nm != null ? nm : "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeScreenCopyText(s) {
  if (!s || typeof s !== "string") return "";
  return s.replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
}

var PAYWALL_LIKE_SLUGS = (function () {
  var o = {};
  var pi;
  for (pi = 0; pi < PAYWALL_SLOT_KEYS.length; pi++) {
    o[SLOT[PAYWALL_SLOT_KEYS[pi]].slug] = true;
  }
  return o;
})();

function isPaywallLikeSlug(slug) {
  return !!PAYWALL_LIKE_SLUGS[slug];
}

function bboxCyCenter(nd) {
  if (!nd || typeof nd.absoluteBoundingBox !== "object" || !nd.absoluteBoundingBox)
    return null;
  var b = nd.absoluteBoundingBox;
  if (
    typeof b.y !== "number" ||
    typeof b.height !== "number"
  )
    return null;
  return b.y + b.height * 0.5;
}

function paywallNodeIsCell(nd) {
  if (!nd || nd.visible === false) return false;
  var tp = nd.type;
  if (tp !== "INSTANCE" && tp !== "COMPONENT") return false;
  if (/^cell$/i.test(String(nd.name != null ? nd.name : "").trim())) return true;
  try {
    if (tp === "INSTANCE" && nd.mainComponent) {
      var mnm = nd.mainComponent.name;
      if (typeof mnm === "string" && /^cell$/i.test(mnm.trim())) return true;
    }
  } catch (eCl) {}
  return false;
}

function isDescendantOfPaywallCell(node) {
  if (!node) return false;
  var px = node.parent;
  var guard = 0;
  while (px && guard < 200) {
    if (paywallNodeIsCell(px)) return true;
    try {
      px = px.parent;
    } catch (eA) {
      break;
    }
    guard++;
  }
  return false;
}

function isStrictDescendantOfNode(ancestor, node) {
  if (!ancestor || !node) return false;
  var px = node.parent;
  var guard = 0;
  while (px && guard < 200) {
    if (px === ancestor) return true;
    try {
      px = px.parent;
    } catch (eA) {
      break;
    }
    guard++;
  }
  return false;
}

var PAYWALL_CAPSULE_LAYER_RES = [
  /^background$/i,
  /^bg$/i,
  /^capsule$/i,
  /^chip$/i,
  /^pill$/i,
  /^container$/i,
  /^badge$/i,
  /^tag$/i,
  /^label$/i,
];

var PAYWALL_PRODUCT_CARD_NAME_RES = [
  /^card$/i,
  /^plan$/i,
  /^product\s*card$/i,
  /^pricing\s*card$/i,
  /^subscription\s*card$/i,
];

function paywallNameMatchesAny(raw, res) {
  var trimmed = String(raw != null ? raw : "").trim();
  var ri;
  for (ri = 0; ri < res.length; ri++) {
    if (res[ri].test(trimmed)) return true;
  }
  return false;
}

function paywallNodeIsProductCard(nd) {
  if (!nd || nd.visible === false) return false;
  if (paywallNodeIsCell(nd)) return false;
  var tp = nd.type;
  if (tp !== "INSTANCE" && tp !== "COMPONENT") return false;
  var nm = String(nd.name != null ? nd.name : "").trim();
  if (paywallNameMatchesAny(nm, PAYWALL_PRODUCT_CARD_NAME_RES)) return true;
  try {
    if (tp === "INSTANCE" && nd.mainComponent) {
      var mnm = nd.mainComponent.name;
      if (typeof mnm === "string" && paywallNameMatchesAny(mnm.trim(), PAYWALL_PRODUCT_CARD_NAME_RES))
        return true;
    }
  } catch (ePc) {}
  return false;
}

function findNamedNodeDfs(root, nameRe) {
  if (!root || root.visible === false) return null;
  var nm = String(root.name != null ? root.name : "").trim();
  if (nameRe.test(nm)) return root;
  if ("children" in root) {
    var ch = root.children;
    var i;
    for (i = 0; i < ch.length; i++) {
      var h = findNamedNodeDfs(ch[i], nameRe);
      if (h) return h;
    }
  }
  return null;
}

function collectTextNamedSorted(root, nameRe, out) {
  if (!root || root.visible === false) return;
  if (root.type === "TEXT" && typeof root.characters === "string") {
    var nm = String(root.name != null ? root.name : "").trim();
    if (nameRe.test(nm)) out.push(root);
  }
  if ("children" in root) {
    var cc = root.children;
    var j;
    for (j = 0; j < cc.length; j++) collectTextNamedSorted(cc[j], nameRe, out);
  }
}

function sortNodesByY(list) {
  list.sort(function (a, b) {
    var ya = bboxCyCenter(a);
    var yb = bboxCyCenter(b);
    if (ya != null && yb != null && ya !== yb) return ya - yb;
    if (ya != null && yb == null) return -1;
    if (ya == null && yb != null) return 1;
    return 0;
  });
}

function paywallSceneLayoutRoots(sceneRoot) {
  var reContent = /^content$/i;
  var reFeatures = /^features$/i;
  var reHeaderCt = /^header\s*container$/i;
  var contentRoot = findNamedNodeDfs(sceneRoot, reContent);
  var featuresRoot = contentRoot
    ? findNamedNodeDfs(contentRoot, reFeatures)
    : findNamedNodeDfs(sceneRoot, reFeatures);
  var headerCt = contentRoot
    ? findNamedNodeDfs(contentRoot, reHeaderCt)
    : null;
  if (!headerCt) headerCt = findNamedNodeDfs(sceneRoot, reHeaderCt);
  return {
    contentRoot: contentRoot,
    featuresRoot: featuresRoot,
    headerCt: headerCt,
    searchRoot: contentRoot || sceneRoot,
  };
}

function paywallDfsFirstText(node, mxDepth, dd) {
  var dpd = dd != null ? dd : 0;
  if (!node || node.visible === false) return null;
  if (node.type === "TEXT") return node;
  if (mxDepth != null && dpd >= mxDepth) return null;
  if (!("children" in node)) return null;
  var ch = node.children;
  var q;
  for (q = 0; q < ch.length; q++) {
    var ht = paywallDfsFirstText(ch[q], mxDepth, dpd + 1);
    if (ht) return ht;
  }
  return null;
}

function paywallTextNodeFromCell(cel) {
  var descIn = [];
  collectTextNamedSorted(cel, /^description$/i, descIn);
  if (descIn.length) {
    sortNodesByY(descIn);
    return descIn[0];
  }
  return paywallDfsFirstText(cel, 28, 0);
}

function paywallTextFromCell(cel) {
  var tn = paywallTextNodeFromCell(cel);
  if (!tn || tn.type !== "TEXT" || typeof tn.characters !== "string") return "";
  return normalizeScreenCopyText(tn.characters);
}

function paywallCellsGatherRoot(layout, sceneRoot) {
  if (layout.featuresRoot) return layout.featuresRoot;
  if (layout.contentRoot) return layout.contentRoot;
  if (layout.headerCt) return layout.headerCt;
  return sceneRoot;
}

function gatherPaywallCellsSorted(sceneRoot) {
  var layout = paywallSceneLayoutRoots(sceneRoot);
  var cellsAcc = [];
  function gatherCells(nd) {
    if (!nd || nd.visible === false) return;
    if (paywallNodeIsCell(nd)) cellsAcc.push(nd);
    if ("children" in nd) {
      var gc = nd.children;
      var g;
      for (g = 0; g < gc.length; g++) gatherCells(gc[g]);
    }
  }
  gatherCells(paywallCellsGatherRoot(layout, sceneRoot));
  sortNodesByY(cellsAcc);
  return cellsAcc;
}

function nodeHasVisibleFills(node) {
  if (!node || !("fills" in node)) return false;
  try {
    if (node.fills === figma.mixed || !node.fills || !node.fills.length) return false;
    var q;
    for (q = 0; q < node.fills.length; q++) {
      if (node.fills[q].visible !== false) return true;
    }
  } catch (eF) {}
  return false;
}

function pickPaywallCapsuleHost(scopeNode) {
  if (!scopeNode) return null;
  function dfsNamed(root, depth) {
    if (!root || root.visible === false || depth > 28) return null;
    if (root.type !== "TEXT") {
      var nm = String(root.name != null ? root.name : "").trim();
      var ri;
      for (ri = 0; ri < PAYWALL_CAPSULE_LAYER_RES.length; ri++) {
        if (PAYWALL_CAPSULE_LAYER_RES[ri].test(nm) && nodeHasVisibleFills(root)) return root;
      }
    }
    if ("children" in root) {
      var ch = root.children;
      var i;
      for (i = 0; i < ch.length; i++) {
        var hit = dfsNamed(ch[i], depth + 1);
        if (hit) return hit;
      }
    }
    return null;
  }
  var byName = dfsNamed(scopeNode, 0);
  if (byName) return byName;
  function dfsFill(root, depth) {
    if (!root || root.visible === false || depth > 28) return null;
    if (root.type !== "TEXT" && nodeHasVisibleFills(root)) return root;
    if ("children" in root) {
      var ch2 = root.children;
      var j;
      for (j = 0; j < ch2.length; j++) {
        var hit2 = dfsFill(ch2[j], depth + 1);
        if (hit2) return hit2;
      }
    }
    return null;
  }
  return dfsFill(scopeNode, 0);
}

function readCornerRadiiNode(node) {
  var o = {};
  if (!node) return o;
  try {
    if ("cornerRadius" in node && typeof node.cornerRadius === "number")
      o.cornerRadius = node.cornerRadius;
    if ("topLeftRadius" in node && typeof node.topLeftRadius === "number")
      o.topLeftRadius = node.topLeftRadius;
    if ("topRightRadius" in node && typeof node.topRightRadius === "number")
      o.topRightRadius = node.topRightRadius;
    if ("bottomLeftRadius" in node && typeof node.bottomLeftRadius === "number")
      o.bottomLeftRadius = node.bottomLeftRadius;
    if ("bottomRightRadius" in node && typeof node.bottomRightRadius === "number")
      o.bottomRightRadius = node.bottomRightRadius;
  } catch (eCr) {}
  return o;
}

function readLayoutSizeNode(node) {
  var w = null;
  var h = null;
  try {
    if ("width" in node && typeof node.width === "number") w = node.width;
    if ("height" in node && typeof node.height === "number") h = node.height;
  } catch (eSz) {}
  if (w != null && h != null) return { width: w, height: h };
  try {
    if ("absoluteBoundingBox" in node && node.absoluteBoundingBox) {
      var b = node.absoluteBoundingBox;
      if (typeof b.width === "number" && typeof b.height === "number")
        return { width: b.width, height: b.height };
    }
  } catch (eB) {}
  return { width: w, height: h };
}

function paywallTextInHost(hostNd) {
  if (!hostNd) return null;
  var named = [/^description$/i, /^text$/i, /^label$/i, /^title$/i];
  var ni;
  for (ni = 0; ni < named.length; ni++) {
    var hits = [];
    collectTextNamedSorted(hostNd, named[ni], hits);
    if (hits.length) {
      sortNodesByY(hits);
      return hits[0];
    }
  }
  return paywallDfsFirstText(hostNd, 16, 0);
}

function appendPaintFieldsToSpec(item, hostNd, capsuleNd, textNd) {
  var sz = readLayoutSizeNode(hostNd);
  item.width = sz.width;
  item.height = sz.height;
  var cr = readCornerRadiiNode(hostNd);
  var ck;
  for (ck in cr) item[ck] = cr[ck];
  try {
    if ("fills" in hostNd)
      item.capsuleFills = serializePaintsArr(hostNd.fills, figma.mixed);
  } catch (eBg) {
    item.capsuleFills = [];
  }
  if (!item.capsuleFills) item.capsuleFills = [];
  try {
    if (capsuleNd && "strokes" in capsuleNd) {
      item.capsuleStrokes = serializePaintsArr(capsuleNd.strokes, figma.mixed);
      if (typeof capsuleNd.strokeWeight === "number")
        item.strokeWeight = capsuleNd.strokeWeight;
    }
  } catch (eSt) {}
  try {
    if (textNd && "fills" in textNd)
      item.textFills = serializePaintsArr(textNd.fills, figma.mixed);
  } catch (eTf) {
    item.textFills = [];
  }
  if (!item.textFills) item.textFills = [];
}

function serializePaywallCapsuleStyle(scopeNode) {
  var capsuleNd = pickPaywallCapsuleHost(scopeNode);
  if (!capsuleNd) return null;
  var textNd = paywallTextInHost(capsuleNd);
  var txt =
    textNd && textNd.type === "TEXT" && typeof textNd.characters === "string"
      ? normalizeScreenCopyText(textNd.characters)
      : "";
  var item = {
    text: txt || null,
    capsuleNodeId: capsuleNd.id,
    capsuleNodeName: typeof capsuleNd.name === "string" ? capsuleNd.name : "",
    textNodeId: textNd ? textNd.id : null,
  };
  appendPaintFieldsToSpec(item, capsuleNd, capsuleNd, textNd);
  return item;
}

function gatherPaywallProductCardsSorted(sceneRoot) {
  var layout = paywallSceneLayoutRoots(sceneRoot);
  var cardsAcc = [];
  function gather(nd) {
    if (!nd || nd.visible === false) return;
    if (paywallNodeIsProductCard(nd) && !isDescendantOfPaywallCell(nd)) {
      cardsAcc.push(nd);
    }
    if ("children" in nd) {
      var ch = nd.children;
      var i;
      for (i = 0; i < ch.length; i++) gather(ch[i]);
    }
  }
  gather(layout.searchRoot);
  var top = [];
  var ci;
  for (ci = 0; ci < cardsAcc.length; ci++) {
    var nested = false;
    var cj;
    for (cj = 0; cj < cardsAcc.length; cj++) {
      if (
        ci !== cj &&
        isStrictDescendantOfNode(cardsAcc[cj], cardsAcc[ci])
      ) {
        nested = true;
        break;
      }
    }
    if (!nested) top.push(cardsAcc[ci]);
  }
  sortNodesByY(top);
  return top;
}

var PAYWALL_FOOTER_VIEW_ROLES = [
  "title",
  "subscriptionText",
  "segmentedProducts",
  "chips",
  "timeline",
  "continue",
  "terms",
];

function paywallNodeSubtreeMatches(root, nameRe, depth, maxDepth) {
  if (!root || root.visible === false || depth > maxDepth) return false;
  var nm = String(root.name != null ? root.name : "").trim();
  if (nameRe.test(nm)) return true;
  if ("children" in root) {
    var ch = root.children;
    var i;
    for (i = 0; i < ch.length; i++) {
      if (paywallNodeSubtreeMatches(ch[i], nameRe, depth + 1, maxDepth))
        return true;
    }
  }
  return false;
}

function paywallFooterStackRoot(sceneRoot) {
  var layout = paywallSceneLayoutRoots(sceneRoot);
  var content = layout.contentRoot;
  if (!content || !("children" in content)) return layout.searchRoot;
  var kids = content.children;
  var i;
  for (i = 0; i < kids.length; i++) {
    var nd = kids[i];
    if (!nd || nd.visible === false) continue;
    var nm = String(nd.name != null ? nd.name : "").trim();
    if (!/^container$/i.test(nm)) continue;
    if (
      paywallNodeSubtreeMatches(nd, /^header$/i, 0, 2) ||
      paywallNodeSubtreeMatches(nd, /^features$/i, 0, 2) ||
      paywallNodeSubtreeMatches(nd, /continue\s*button/i, 0, 4)
    ) {
      return nd;
    }
  }
  return content;
}

function classifyPaywallFooterStackNode(nd) {
  if (!nd || nd.visible === false) return null;
  var nm = String(nd.name != null ? nd.name : "").trim();
  var nmLow = nm.toLowerCase();

  if (/^bars\b/.test(nmLow) || /home\s*indicator|status\s*bar/.test(nmLow))
    return null;

  if (nd.type === "TEXT" && /^header$/i.test(nm)) return "title";
  if (nd.type === "TEXT" && /^description$/i.test(nm)) return "subscriptionText";

  if (/^features$/i.test(nm)) return "chips";
  if (paywallNodeIsCell(nd)) return "chips";

  if (
    /^button\s*\/\s*main$/i.test(nm) ||
    /^continue(\s*button)?$/i.test(nm) ||
    paywallNodeSubtreeMatches(nd, /^continue\s*button$/i, 0, 4)
  ) {
    return "continue";
  }

  if (
    /^buttons$/i.test(nm) ||
    /terms\s*of\s*use|privacy\s*policy|restore/i.test(nm) ||
    paywallNodeSubtreeMatches(nd, /^terms\s*of\s*use(\s*button)?$/i, 0, 4)
  ) {
    if (
      /^buttons$/i.test(nm) ||
      paywallNodeSubtreeMatches(nd, /button\s*\/\s*link|terms|privacy|restore/i, 0, 3)
    ) {
      return "terms";
    }
  }

  if (/^description$/i.test(nm) && nd.type !== "TEXT") {
    if (
      paywallNodeSubtreeMatches(nd, /^block(\s*\d+)?$/i, 0, 4) ||
      paywallNodeSubtreeMatches(nd, /^line$/i, 0, 4) ||
      paywallNodeSubtreeMatches(nd, /timeline|trial\s*step/i, 0, 4)
    ) {
      return "timeline";
    }
    return "timeline";
  }

  if (
    /segmented(\s*control)?|segment\s*control|trial\s*(picker|toggle|switch)/i.test(
      nm
    ) ||
    paywallNodeSubtreeMatches(nd, /segmented(\s*control)?|segment\s*control/i, 0, 3)
  ) {
    return "segmentedProducts";
  }

  if (paywallNodeIsProductCard(nd)) return "segmentedProducts";
  if (
    paywallNodeSubtreeMatches(nd, /^(card|plan|product\s*card)$/i, 0, 3) &&
    !paywallNodeSubtreeMatches(nd, /^cell$/i, 0, 3)
  ) {
    return "segmentedProducts";
  }

  return null;
}

function extractPaywallFooterViewOrder(sceneRoot) {
  var empty = {
    found: false,
    roles: [],
    items: [],
    reason: null,
  };
  if (!sceneRoot) {
    empty.reason = "screenNotFound";
    return empty;
  }

  var stackRoot = paywallFooterStackRoot(sceneRoot);
  if (!stackRoot || !("children" in stackRoot)) {
    empty.reason = "footerStackNotFound";
    return empty;
  }

  var kids = [];
  var i;
  for (i = 0; i < stackRoot.children.length; i++) {
    var ch = stackRoot.children[i];
    if (!ch || ch.visible === false) continue;
    kids.push(ch);
  }
  sortNodesByY(kids);

  var roles = [];
  var items = [];
  var seen = {};
  for (i = 0; i < kids.length; i++) {
    var nd = kids[i];
    var role = classifyPaywallFooterStackNode(nd);
    if (!role || seen[role]) continue;
    seen[role] = true;
    roles.push(role);
    items.push({
      role: role,
      figmaName: String(nd.name != null ? nd.name : ""),
      figmaNodeId: nd.id,
      type: nd.type,
    });
  }

  if (!roles.length) {
    empty.reason = "footerRolesNotResolved";
    return empty;
  }

  return {
    found: true,
    roles: roles,
    items: items,
    stackFigmaName: String(stackRoot.name != null ? stackRoot.name : ""),
    stackFigmaNodeId: stackRoot.id,
  };
}

function extractPaywallProductCardSpecs(screenRoot, slug) {
  var base = { found: false, slug: slug, cards: [] };
  if (!isPaywallLikeSlug(slug)) {
    base.reason = "notPaywallLike";
    return base;
  }
  if (!screenRoot) {
    base.reason = "screenNotFound";
    return base;
  }
  var cards = gatherPaywallProductCardsSorted(screenRoot);
  if (!cards.length) {
    base.reason = "productCardsNotFound";
    return base;
  }
  var outCards = [];
  var pi;
  for (pi = 0; pi < cards.length; pi++) {
    var cardNd = cards[pi];
    var entry = {
      cardNodeId: cardNd.id,
      cardNodeName: typeof cardNd.name === "string" ? cardNd.name : "",
      capsule: serializePaywallCapsuleStyle(cardNd),
    };
    try {
      if ("fills" in cardNd)
        entry.cardFills = serializePaintsArr(cardNd.fills, figma.mixed);
    } catch (eCf) {}
    outCards.push(entry);
  }
  base.found = outCards.some(function (c) {
    return c.capsule != null;
  });
  base.cards = outCards.slice(0, 24);
  if (!base.found) base.reason = "productCardCapsuleNotResolved";
  return base;
}

function clusterPaywallNodesByRow(nodes, yTol) {
  var tol = typeof yTol === "number" ? yTol : 8;
  var sorted = nodes.slice();
  sortNodesByY(sorted);
  var rows = [];
  var i;
  for (i = 0; i < sorted.length; i++) {
    var nd = sorted[i];
    var cy = bboxCyCenter(nd);
    if (cy == null) {
      rows.push([nd]);
      continue;
    }
    var placed = false;
    var r;
    for (r = 0; r < rows.length; r++) {
      var rowCy = bboxCyCenter(rows[r][0]);
      if (rowCy != null && Math.abs(rowCy - cy) <= tol) {
        rows[r].push(nd);
        placed = true;
        break;
      }
    }
    if (!placed) rows.push([nd]);
  }
  for (r = 0; r < rows.length; r++) {
    rows[r].sort(function (a, b) {
      var ax =
        a.absoluteBoundingBox && typeof a.absoluteBoundingBox.x === "number"
          ? a.absoluteBoundingBox.x
          : 0;
      var bx =
        b.absoluteBoundingBox && typeof b.absoluteBoundingBox.x === "number"
          ? b.absoluteBoundingBox.x
          : 0;
      return ax - bx;
    });
  }
  return rows;
}

function inferPaywallChipsLayout(featuresRoot, cells) {
  var meta = {
    layout: "verticalStack",
    layoutMode: null,
    layoutWrap: null,
    itemSpacing: null,
    rowCounts: [],
  };
  if (featuresRoot) {
    try {
      if ("layoutMode" in featuresRoot && featuresRoot.layoutMode)
        meta.layoutMode = featuresRoot.layoutMode;
      if ("layoutWrap" in featuresRoot && featuresRoot.layoutWrap)
        meta.layoutWrap = featuresRoot.layoutWrap;
      if ("itemSpacing" in featuresRoot && typeof featuresRoot.itemSpacing === "number")
        meta.itemSpacing = featuresRoot.itemSpacing;
    } catch (eLm) {}
  }
  if (!cells || !cells.length) return meta;

  var rows = clusterPaywallNodesByRow(cells, 8);
  var rowCounts = [];
  var ri;
  for (ri = 0; ri < rows.length; ri++) rowCounts.push(rows[ri].length);
  meta.rowCounts = rowCounts;

  if (rowCounts.length === cells.length) {
    meta.layout = "verticalStack";
  } else if (rowCounts.length === 1 && rowCounts[0] > 1) {
    meta.layout = "horizontalRow";
  } else if (
    rowCounts.length === 2 &&
    rowCounts[0] === 2 &&
    rowCounts[1] === 1
  ) {
    meta.layout = "twoPlusOne";
  } else if (
    rowCounts.length === 2 &&
    rowCounts[0] === 1 &&
    rowCounts[1] === 2
  ) {
    meta.layout = "onePlusTwo";
  } else if (meta.layoutMode === "VERTICAL" && meta.layoutWrap !== "WRAP") {
    meta.layout = "verticalStack";
  } else if (meta.layoutMode === "HORIZONTAL" && meta.layoutWrap === "WRAP") {
    meta.layout = "wrapFlow";
  } else if (meta.layoutMode === "HORIZONTAL") {
    meta.layout = "horizontalRow";
  } else {
    meta.layout = "wrapFlow";
  }
  return meta;
}

function findPaywallSegmentedControlRoot(sceneRoot) {
  if (!sceneRoot) return null;
  var exact = findNamedNodeDfs(sceneRoot, /^segmented\s*control$/i);
  if (exact) return exact;
  return findNamedNodeDfs(sceneRoot, /segmented(\s*control)?/i);
}

function collectNamedNodesDfs(root, nameRe, out, depth, maxDepth) {
  if (!root || root.visible === false || depth > maxDepth) return;
  var nm = String(root.name != null ? root.name : "").trim();
  if (nameRe.test(nm)) out.push(root);
  if ("children" in root) {
    var ch = root.children;
    var i;
    for (i = 0; i < ch.length; i++) {
      collectNamedNodesDfs(ch[i], nameRe, out, depth + 1, maxDepth);
    }
  }
}

function firstSolidFillsFromNode(nd) {
  if (!nd) return null;
  try {
    if (!("fills" in nd) || nd.fills === figma.mixed || !nd.fills) return null;
    var arr = serializePaintsArr(nd.fills, figma.mixed);
    if (!arr || !arr.length) return null;
    var i;
    for (i = 0; i < arr.length; i++) {
      if (arr[i] && arr[i].type === "SOLID") return arr;
    }
    return arr;
  } catch (eF) {
    return null;
  }
}

function extractPaywallSegmentedControlSpecs(screenRoot, slug) {
  var base = {
    found: false,
    slug: slug,
    trackFills: [],
    pillFills: [],
    normalTextFills: [],
    selectedTextFills: [],
  };
  if (!isPaywallLikeSlug(slug)) {
    base.reason = "notPaywallLike";
    return base;
  }
  if (!screenRoot) {
    base.reason = "screenNotFound";
    return base;
  }

  var root = findPaywallSegmentedControlRoot(screenRoot);
  if (!root) {
    base.reason = "segmentedControlNotFound";
    return base;
  }
  base.figmaNodeId = root.id;
  base.figmaName = typeof root.name === "string" ? root.name : "";

  var trackNd = findNamedNodeDfs(root, /^bottom$/i);
  if (!trackNd || !nodeHasVisibleFills(trackNd)) {
    trackNd = null;
    var filledHosts = [];
    collectNamedNodesDfs(root, /^(bottom|track|background|bg)$/i, filledHosts, 0, 6);
    var hi;
    for (hi = 0; hi < filledHosts.length; hi++) {
      if (nodeHasVisibleFills(filledHosts[hi])) {
        trackNd = filledHosts[hi];
        break;
      }
    }
  }
  if (!trackNd) {
    var anyFilled = [];
    function walkFilled(nd, depth) {
      if (!nd || nd.visible === false || depth > 5) return;
      var nm = String(nd.name != null ? nd.name : "").trim();
      if (
        !/^segment$/i.test(nm) &&
        !/^tag$/i.test(nm) &&
        nodeHasVisibleFills(nd) &&
        nd !== root
      ) {
        anyFilled.push(nd);
      }
      if ("children" in nd) {
        var ch = nd.children;
        var j;
        for (j = 0; j < ch.length; j++) walkFilled(ch[j], depth + 1);
      }
    }
    walkFilled(root, 0);
    sortNodesByY(anyFilled);
    if (anyFilled.length) {
      anyFilled.sort(function (a, b) {
        var sa = readDiscoverNodeArea(a);
        var sb = readDiscoverNodeArea(b);
        return sb - sa;
      });
      trackNd = anyFilled[0];
    }
  }

  var segments = [];
  collectNamedNodesDfs(root, /^segment$/i, segments, 0, 8);
  sortNodesByY(segments);
  var activeSeg = null;
  var inactiveSeg = null;
  var si;
  for (si = 0; si < segments.length; si++) {
    if (nodeHasVisibleFills(segments[si])) {
      if (!activeSeg) activeSeg = segments[si];
    } else if (!inactiveSeg) {
      inactiveSeg = segments[si];
    }
  }
  if (!activeSeg && segments.length) activeSeg = segments[0];
  if (!inactiveSeg && segments.length > 1) inactiveSeg = segments[1];

  var trackFills = firstSolidFillsFromNode(trackNd);
  var pillFills = firstSolidFillsFromNode(activeSeg);
  if (trackFills) base.trackFills = trackFills;
  if (pillFills) base.pillFills = pillFills;

  var selectedTextNd = paywallTextInHost(activeSeg);
  var normalTextNd = paywallTextInHost(inactiveSeg);
  try {
    if (selectedTextNd && "fills" in selectedTextNd)
      base.selectedTextFills = serializePaintsArr(
        selectedTextNd.fills,
        figma.mixed
      ) || [];
  } catch (eSt) {}
  try {
    if (normalTextNd && "fills" in normalTextNd)
      base.normalTextFills = serializePaintsArr(
        normalTextNd.fills,
        figma.mixed
      ) || [];
  } catch (eNt) {}

  if (trackNd) {
    var cr = readCornerRadiiNode(trackNd);
    if (cr.cornerRadius != null) base.cornerRadius = cr.cornerRadius;
    var sz = readLayoutSizeNode(trackNd);
    if (sz.width != null) base.trackWidth = sz.width;
    if (sz.height != null) base.trackHeight = sz.height;
  }
  if (activeSeg) {
    var crP = readCornerRadiiNode(activeSeg);
    if (crP.cornerRadius != null) base.pillCornerRadius = crP.cornerRadius;
  }

  base.found =
    (base.trackFills && base.trackFills.length > 0) ||
    (base.pillFills && base.pillFills.length > 0);
  if (!base.found) base.reason = "segmentFillsNotResolved";
  return base;
}

function extractPaywallChipSpecs(screenRoot, slug) {
  var base = {
    found: false,
    slug: slug,
    chips: [],
    layout: "verticalStack",
    layoutMeta: null,
  };
  if (!isPaywallLikeSlug(slug)) {
    base.reason = "notPaywallLike";
    return base;
  }
  if (!screenRoot) {
    base.reason = "screenNotFound";
    return base;
  }
  var layoutRoots = paywallSceneLayoutRoots(screenRoot);
  var cells = gatherPaywallCellsSorted(screenRoot);
  var layoutInfo = inferPaywallChipsLayout(layoutRoots.featuresRoot, cells);
  base.layout = layoutInfo.layout;
  base.layoutMeta = layoutInfo;
  if (!cells.length) {
    base.reason = "cellsNotFound";
    return base;
  }
  var fixedLow = ROLLUP_FIXED_SUBTITLE.toLowerCase();
  var chips = [];
  var cx;
  for (cx = 0; cx < cells.length; cx++) {
    var cel = cells[cx];
    var txt = paywallTextFromCell(cel);
    if (!txt || txt.toLowerCase() === fixedLow) continue;
    var capsuleStyle = serializePaywallCapsuleStyle(cel);
    if (!capsuleStyle) continue;
    var item = {
      text: txt,
      cellNodeId: cel.id,
      cellNodeName: typeof cel.name === "string" ? cel.name : "",
      textNodeId: capsuleStyle.textNodeId,
      capsuleNodeId: capsuleStyle.capsuleNodeId,
      capsuleNodeName: capsuleStyle.capsuleNodeName,
      capsuleFills: capsuleStyle.capsuleFills,
      textFills: capsuleStyle.textFills,
      width: capsuleStyle.width,
      height: capsuleStyle.height,
    };
    if (capsuleStyle.capsuleStrokes) item.capsuleStrokes = capsuleStyle.capsuleStrokes;
    if (capsuleStyle.strokeWeight != null) item.strokeWeight = capsuleStyle.strokeWeight;
    if (capsuleStyle.cornerRadius != null) item.cornerRadius = capsuleStyle.cornerRadius;
    chips.push(item);
  }
  base.found = chips.length > 0;
  base.chips = chips.slice(0, 72);
  if (!base.found) base.reason = "chipStylesNotResolved";
  return base;
}

function extractScreenCopy(sceneRoot, slug) {
  var headlines = [];
  var subtitles = [];
  var chips = [];
  var seenH = {};
  var seenS = {};
  var seenC = {};

  function pushSeen(arr, bucket, txt) {
    var t = normalizeScreenCopyText(txt);
    if (!t) return false;
    var ky = t.toLowerCase();
    if (bucket[ky]) return false;
    bucket[ky] = true;
    arr.push(t);
    return true;
  }

  var paywallLike = isPaywallLikeSlug(slug);

  function textFromNd(tn) {
    if (!tn || tn.type !== "TEXT" || typeof tn.characters !== "string")
      return "";
    return normalizeScreenCopyText(tn.characters);
  }

  function isStrictDescendantOf(ancestor, node) {
    return isStrictDescendantOfNode(ancestor, node);
  }

  function findPaywallSubtitleDescription(contentNd, headerCtNd) {
    if (contentNd) {
      var f1 = findNamedNodeDfs(contentNd, /^frame\s*1$/i);
      if (f1) {
        var inFr = [];
        collectTextNamedSorted(f1, /^description$/i, inFr);
        sortNodesByY(inFr);
        var fi;
        for (fi = 0; fi < inFr.length; fi++) {
          if (!isDescendantOfPaywallCell(inFr[fi])) return inFr[fi];
        }
      }
    }
    if (headerCtNd) {
      var inHdr = [];
      collectTextNamedSorted(headerCtNd, /^description$/i, inHdr);
      sortNodesByY(inHdr);
      var hi;
      for (hi = 0; hi < inHdr.length; hi++) {
        if (!isDescendantOfPaywallCell(inHdr[hi])) return inHdr[hi];
      }
    }
    if (!contentNd) return null;
    var allD = [];
    collectTextNamedSorted(contentNd, /^description$/i, allD);
    sortNodesByY(allD);
    var k;
    for (k = 0; k < allD.length; k++) {
      if (headerCtNd && isStrictDescendantOf(headerCtNd, allD[k])) continue;
      if (isDescendantOfPaywallCell(allD[k])) continue;
      return allD[k];
    }
    return null;
  }

  var layout = paywallSceneLayoutRoots(sceneRoot);
  var contentRoot = layout.contentRoot;
  var searchRoot = layout.searchRoot;
  var headerCt = layout.headerCt;

  var reHeader = /^header$/i;

  var headerTexts = [];
  if (headerCt) {
    collectTextNamedSorted(headerCt, reHeader, headerTexts);
    sortNodesByY(headerTexts);
  }
  if (headerTexts.length) {
    var hi;
    for (hi = 0; hi < headerTexts.length; hi++) {
      var hs = textFromNd(headerTexts[hi]);
      if (hs) pushSeen(headlines, seenH, hs);
    }
  }

  if (paywallLike) {
    var fixedChipSkip = ROLLUP_FIXED_SUBTITLE.toLowerCase();
    var cellsAcc = gatherPaywallCellsSorted(sceneRoot);
    var cx;
    for (cx = 0; cx < cellsAcc.length; cx++) {
      var cs = paywallTextFromCell(cellsAcc[cx]);
      if (!cs) continue;
      if (normalizeScreenCopyText(cs).toLowerCase() === fixedChipSkip) continue;
      pushSeen(chips, seenC, cs);
    }

    var subNd = findPaywallSubtitleDescription(searchRoot, headerCt);
    var subPay = textFromNd(subNd);
    if (subPay) pushSeen(subtitles, seenS, subPay);
  } else {
    var descOb = [];
    if (headerCt) collectTextNamedSorted(headerCt, /^description$/i, descOb);
    sortNodesByY(descOb);
    if (descOb.length) {
      var ds = textFromNd(descOb[0]);
      if (ds) pushSeen(subtitles, seenS, ds);
    }
  }

  headlines = headlines.slice(0, 14);
  subtitles = subtitles.slice(0, 16);
  chips = chips.slice(0, 72);

  return {
    [COPY.headline]: headlines,
    [COPY.subtitle]: subtitles,
    [COPY.chip]: chips,
  };
}

function rollupStringsFromMainScreensCopy(mainScreensCopy) {
  var titles = [];
  var subtitles = [];
  var chips = [];
  var seenT = {};
  var seenC = {};
  var fixedLow = ROLLUP_FIXED_SUBTITLE.toLowerCase();

  function tryPush(arr, bucket, raw) {
    var t = normalizeScreenCopyText(raw);
    if (!t) return;
    var k = t.toLowerCase();
    if (bucket[k]) return;
    bucket[k] = true;
    arr.push(t);
  }

  var list = mainScreensCopy || [];
  var mi;
  for (mi = 0; mi < list.length; mi++) {
    var ent = list[mi];
    if (!ent) continue;
    var hA = ent[COPY.headline];
    if (hA && hA.length) {
      var hi;
      for (hi = 0; hi < hA.length; hi++) tryPush(titles, seenT, hA[hi]);
    }
  }

  function entBySlug(slug) {
    var sx;
    for (sx = 0; sx < list.length; sx++) {
      if (list[sx] && list[sx].slug === slug) return list[sx];
    }
    return null;
  }

  function firstSubtitle(ent) {
    if (!ent || !ent[COPY.subtitle] || !ent[COPY.subtitle].length) return null;
    return normalizeScreenCopyText(ent[COPY.subtitle][0]);
  }

  var e1 = entBySlug(SLOT.ob1.slug);
  var e2 = entBySlug(SLOT.ob2.slug);
  var e3 = entBySlug(SLOT.ob3.slug);
  var u1 = firstSubtitle(e1);
  var u2 = firstSubtitle(e2);
  var u3 = firstSubtitle(e3);
  if (u1) subtitles.push(u1);
  if (u2) subtitles.push(u2);
  if (u3) subtitles.push(u3);
  if (subtitles.length > 3) subtitles = subtitles.slice(0, 3);
  subtitles.push(ROLLUP_FIXED_SUBTITLE);

  for (mi = 0; mi < list.length; mi++) {
    var entCh = list[mi];
    if (!entCh) continue;
    if (!isPaywallLikeSlug(entCh.slug)) continue;
    var cA = entCh[COPY.chip];
    if (!cA || !cA.length) continue;
    var ci;
    for (ci = 0; ci < cA.length; ci++) {
      var ct = normalizeScreenCopyText(cA[ci]);
      if (!ct) continue;
      if (ct.toLowerCase() === fixedLow) continue;
      tryPush(chips, seenC, cA[ci]);
    }
  }

  var payEnt = entBySlug(SLOT.paywall.slug);
  var payTitle = null;
  var payChips = [];
  if (payEnt) {
    if (payEnt[COPY.headline] && payEnt[COPY.headline].length) {
      payTitle = normalizeScreenCopyText(payEnt[COPY.headline][0]);
    }
    if (payEnt[COPY.chip] && payEnt[COPY.chip].length) {
      var pci;
      for (pci = 0; pci < payEnt[COPY.chip].length; pci++) {
        var pct = normalizeScreenCopyText(payEnt[COPY.chip][pci]);
        if (!pct) continue;
        if (pct.toLowerCase() === fixedLow) continue;
        payChips.push(payEnt[COPY.chip][pci]);
      }
    }
  }

  var out = {};
  out[STRING.titles] = titles;
  out[STRING.subtitles] = subtitles;
  out[STRING.chips] = chips;
  out[STRING.ob1Subtitle] = u1 || null;
  out[STRING.ob2Subtitle] = u2 || null;
  out[STRING.ob3Subtitle] = u3 || null;
  out[STRING.fixedSubtitle] = ROLLUP_FIXED_SUBTITLE;
  out[STRING.paywallTitle] = payTitle;
  out[STRING.paywallChip] = payChips;
  return out;
}

function pickContinueButtonHost(textNode) {
  var p = textNode.parent;
  var steps = 0;
  var lastFrameLike = null;
  while (p && steps < 18) {
    var tp = p.type;
    if (
      tp === "FRAME" ||
      tp === "COMPONENT" ||
      tp === "INSTANCE" ||
      tp === "RECTANGLE" ||
      tp === "ELLIPSE"
    ) {
      lastFrameLike = p;
      try {
        if ("fills" in p && p.fills !== figma.mixed && p.fills && p.fills.length) {
          var q;
          for (q = 0; q < p.fills.length; q++) {
            if (p.fills[q].visible !== false) return p;
          }
        }
      } catch (eF) {}
    }
    try {
      p = p.parent;
    } catch (eU) {
      break;
    }
    steps++;
  }
  return lastFrameLike;
}

function findContinueTextDfs(root, out) {
  if (!root || root.visible === false) return;
  if (root.type === "TEXT" && typeof root.characters === "string") {
    if (normalizeScreenCopyText(root.characters).toLowerCase() === "continue")
      out.push(root);
  }
  if ("children" in root) {
    var ch = root.children;
    var i;
    for (i = 0; i < ch.length; i++) findContinueTextDfs(ch[i], out);
  }
}

function extractContinueButton012Spec(screenRoot) {
  var base = {
    found: false,
    screen: SLOT.ob1.version,
    slug: SLOT.ob1.slug,
  };
  if (!screenRoot) {
    base.reason = "screenNotFound";
    return base;
  }
  var texts = [];
  findContinueTextDfs(screenRoot, texts);
  if (!texts.length) {
    base.reason = "continueTextNotFound";
    return base;
  }
  var textNd = texts[0];
  var host = pickContinueButtonHost(textNd);
  if (!host) {
    base.reason = "buttonHostNotFound";
    return base;
  }

  var spec = {
    found: true,
    screen: SLOT.ob1.version,
    slug: SLOT.ob1.slug,
    buttonNodeId: host.id,
    buttonNodeName: typeof host.name === "string" ? host.name : "",
    textNodeId: textNd.id,
    textNodeName: typeof textNd.name === "string" ? textNd.name : "",
  };

  var sz = readLayoutSizeNode(host);
  spec.width = sz.width;
  spec.height = sz.height;

  var cr = readCornerRadiiNode(host);
  var ck;
  for (ck in cr) spec[ck] = cr[ck];

  try {
    if ("fills" in host)
      spec.backgroundFills = serializePaintsArr(host.fills, figma.mixed);
  } catch (eBg) {
    spec.backgroundFills = [];
  }
  if (!spec.backgroundFills) spec.backgroundFills = [];

  try {
    if ("fills" in textNd)
      spec.textFills = serializePaintsArr(textNd.fills, figma.mixed);
  } catch (eTf) {
    spec.textFills = [];
  }
  if (!spec.textFills) spec.textFills = [];

  return spec;
}

function buildMainFlowScreensExport(mainPage) {
  var out = {
    mainScreens: [],
    mainScreensCopy: [],
    mainScreensMissingSlugs: [],
    rasterTargets: [],
    continueButton012: {
      found: false,
      screen: SLOT.ob1.version,
      slug: SLOT.ob1.slug,
      reason: "noMainPage",
    },
    paywallChipStyles: {
      found: false,
      slug: SLOT.paywall.slug,
      chips: [],
      layout: "verticalStack",
      reason: "noMainPage",
    },
    paywallProductCardStyles: {
      found: false,
      slug: SLOT.paywall.slug,
      cards: [],
      reason: "noMainPage",
    },
    paywallSegmentStyles: {
      found: false,
      slug: SLOT.paywall.slug,
      trackFills: [],
      pillFills: [],
      reason: "noMainPage",
    },
  };
  if (!mainPage) {
    var siAll;
    for (siAll = 0; siAll < MAIN_FLOW_SLOTS.length; siAll++) {
      out.mainScreensMissingSlugs.push(MAIN_FLOW_SLOTS[siAll].slug);
    }
    return out;
  }

  var bySlug = discoverMainFlowScreenNodes(mainPage);
  var ord;
  for (ord = 0; ord < MAIN_FLOW_SLOTS.length; ord++) {
    var cfg = MAIN_FLOW_SLOTS[ord];
    var matched = bySlug[cfg.slug];
    if (!matched) {
      out.mainScreensMissingSlugs.push(cfg.slug);
      continue;
    }
    var rp = rasterPayloadForMainFlowSlot(cfg, matched);
    var rt = rp.target;
    var schVer =
      cfg.schemaVersion != null && cfg.schemaVersion !== ""
        ? cfg.schemaVersion
        : cfg.version;
    var scrCopy = extractScreenCopy(matched, cfg.slug);
    var chipStyles = isPaywallLikeSlug(cfg.slug)
      ? extractPaywallChipSpecs(matched, cfg.slug)
      : null;
    var productCardStyles = isPaywallLikeSlug(cfg.slug)
      ? extractPaywallProductCardSpecs(matched, cfg.slug)
      : null;
    var segmentStyles = isPaywallLikeSlug(cfg.slug)
      ? extractPaywallSegmentedControlSpecs(matched, cfg.slug)
      : null;
    var footerViewOrder = isPaywallLikeSlug(cfg.slug)
      ? extractPaywallFooterViewOrder(matched)
      : null;
    out.mainScreensCopy.push({
      slotKey: cfg.slotKey,
      slug: cfg.slug,
      schemaVersion: schVer,
      titleRu: cfg.titleRu,
      figmaNodeId: matched.id,
      figmaName: matched.name,
      [COPY.headline]: scrCopy[COPY.headline].slice(),
      [COPY.subtitle]: scrCopy[COPY.subtitle].slice(),
      [COPY.chip]: scrCopy[COPY.chip].slice(),
      chipStyles: chipStyles,
      productCardStyles: productCardStyles,
      segmentStyles: segmentStyles,
      footerViewOrder: footerViewOrder,
    });
    out.mainScreens.push({
      slotKey: cfg.slotKey,
      slug: cfg.slug,
      schemaVersion: schVer,
      titleRu: cfg.titleRu,
      figmaNodeId: matched.id,
      figmaName: matched.name,
      screenCopy: scrCopy,
      chipStyles: chipStyles,
      productCardStyles: productCardStyles,
      segmentStyles: segmentStyles,
      footerViewOrder: footerViewOrder,
      tree: serializeNodeTree(matched, 0),
      rasterPng: {
        stem: cfg.pngStem,
        mode: cfg.rasterSource,
        exportedNodeId: rt != null ? rt.nodeId : null,
        skipped: rt === null,
        resolvedBy: rp.resolvedBy,
      },
    });
    if (rt) {
      out.rasterTargets.push(rt);
    }
  }
  out.continueButton012 = extractContinueButton012Spec(
    bySlug[SLOT.ob1.slug]
  );
  out.paywallChipStyles = extractPaywallChipSpecs(
    bySlug[SLOT.paywall.slug],
    SLOT.paywall.slug
  );
  out.paywallProductCardStyles = extractPaywallProductCardSpecs(
    bySlug[SLOT.paywall.slug],
    SLOT.paywall.slug
  );
  out.paywallSegmentStyles = extractPaywallSegmentedControlSpecs(
    bySlug[SLOT.paywall.slug],
    SLOT.paywall.slug
  );
  return out;
}

function findAppIconWithoutAlphaLayer(mainPage) {
  if (!mainPage) return null;
  var exactNm = normalize("app icon without alpha");
  var hits = [];

  function exportableAppIconTypes(n) {
    var tp = n.type;
    return (
      tp === "FRAME" ||
      tp === "GROUP" ||
      tp === "COMPONENT" ||
      tp === "INSTANCE" ||
      tp === "RECTANGLE" ||
      tp === "ELLIPSE" ||
      tp === "VECTOR" ||
      tp === "COMPONENT_SET"
    );
  }

  function dfs(n) {
    if (!n || n.visible === false) return;
    var nm = normalize(n.name);
    var hitExact = nm === exactNm;
    var hitLoose =
      nm.indexOf("appicon") !== -1 && nm.indexOf("withoutalpha") !== -1;
    var hitAppIcon = nm === normalize("app icon");
    if ((hitExact || hitLoose || hitAppIcon) && exportableAppIconTypes(n)) {
      var w = "width" in n ? n.width : 0;
      var h = "height" in n ? n.height : 0;
      var ar =
        typeof w === "number" && typeof h === "number" && !isNaN(w * h)
          ? w * h
          : 0;
      hits.push({ node: n, area: ar });
    }
    if ("children" in n) {
      var ch = n.children;
      var j;
      for (j = 0; j < ch.length; j++) {
        dfs(ch[j]);
      }
    }
  }

  dfs(mainPage);
  if (hits.length === 0) return null;
  hits.sort(function (a, b) {
    return b.area - a.area;
  });
  return hits[0].node;
}

function rasterItemMainAppIcon1024Jpeg(mainPage) {
  var nd = findAppIconWithoutAlphaLayer(mainPage);
  if (!nd) return null;
  return {
    nodeId: nd.id,
    figmaName: nd.name,
    fileName: "1024",
    bundlePath: "AppIcon.appiconset",
    category: "appIcon",
    rasterProfile: "appIconJpeg1024",
  };
}

figma.showUI(__html__, { width: 400, height: 380 });

figma.ui.onmessage = function (msg) {
  if (msg.type === "export") {
    (function handleExport() {
      try {
        var mainPageResolved = findPage("main");
        var flowExport = buildMainFlowScreensExport(mainPageResolved);
        var rasterQueue = flowExport.rasterTargets.slice();
        var appIconRaster = rasterItemMainAppIcon1024Jpeg(mainPageResolved);
        if (appIconRaster) {
          rasterQueue.push(appIconRaster);
        }

        var result = {
          version: "1.0",
          exportedAt: new Date().toISOString(),
          fileName: figma.root.name,
          mainScreensCopy: flowExport.mainScreensCopy,
          strings: rollupStringsFromMainScreensCopy(flowExport.mainScreensCopy),
          continueButton012: flowExport.continueButton012,
          paywallChipStyles: flowExport.paywallChipStyles,
          paywallProductCardStyles: flowExport.paywallProductCardStyles,
          paywallSegmentStyles: flowExport.paywallSegmentStyles,
          mainScreens: flowExport.mainScreens,
          mainScreensMissingSlugs: flowExport.mainScreensMissingSlugs.slice(),
          appIcon: appIconRaster
            ? {
                exported: true,
                figmaNodeId: appIconRaster.nodeId,
                figmaName: appIconRaster.figmaName,
                zipPathImage: "assets/AppIcon.appiconset/1024.jpg",
                zipPathContents: "assets/AppIcon.appiconset/Contents.json",
                contentsJson: APP_ICON_CONTENTS_JSON,
              }
            : { exported: false },
          meta: {
            rasterAssetCount: rasterQueue.length,
            mainScreensFound: flowExport.mainScreens.length,
            mainScreensExpected: MAIN_FLOW_SLOTS.length,
            mainScreensMissingSlugs: flowExport.mainScreensMissingSlugs.slice(),
            slotOrder: SLOT_ORDER.slice(),
            stringKeys: STRING,
            copyKeys: COPY,
            mainFlowRasterSkippedStems: (function () {
              var stems = [];
              var ms = flowExport.mainScreens;
              var qi;
              for (qi = 0; qi < ms.length; qi++) {
                if (ms[qi].rasterPng && ms[qi].rasterPng.skipped) {
                  stems.push(ms[qi].rasterPng.stem);
                }
              }
              return stems;
            })(),
            appIconExported: !!appIconRaster,
            mainAssetFolders: (function () {
              var o = {};
              var qi;
              for (qi = 0; qi < rasterQueue.length; qi++) {
                var it = rasterQueue[qi];
                var ckey =
                  it.bundlePath && String(it.bundlePath).trim() !== ""
                    ? String(it.bundlePath).trim()
                    : it.category || "misc";
                o[ckey] = (o[ckey] || 0) + 1;
              }
              return o;
            })(),
          },
        };

        var svgList = [];
        var svgErrors = [];
        var usedByCategory = {};
        var toExport = rasterQueue;

        function finish() {
          figma.ui.postMessage({
            type: "done",
            data: result,
            svgs: svgList,
            svgErrors: svgErrors,
          });
        }

        var idx = 0;

        function exportOneItem(item, done) {
          var node = figma.getNodeById(item.nodeId);
          if (!node) {
            svgErrors.push(
              "[" +
                (item.category || "?") +
                "] " +
                item.fileName +
                ": node not found"
            );
            done();
            return;
          }
          var targetsRaw = collectExportTargets(node);
          var targets = [];
          var ri;
          for (ri = 0; ri < targetsRaw.length; ri++) {
            var tr = targetsRaw[ri];
            if (
              tr &&
              (typeof tr.exportAsync === "function" ||
                typeof tr.export === "function")
            ) {
              targets.push(tr);
            }
          }
          if (targets.length === 0) {
            svgErrors.push(
              "[" +
                (item.category || "?") +
                "] " +
                item.fileName +
                ": export not supported for this node type"
            );
            done();
            return;
          }
          var ti = 0;
          var lastErrParts = [];
          function tryTarget() {
            if (ti >= targets.length) {
              svgErrors.push(
                "[" +
                  (item.category || "?") +
                  "] " +
                  item.fileName +
                  ": " +
                  (lastErrParts.length
                    ? lastErrParts.join(" | ")
                    : "export failed")
              );
              done();
              return;
            }
            var t = targets[ti++];
            loadFontsForSubtreeAsync(t, function () {
              var useJpeg1024 =
                item.rasterProfile === "appIconJpeg1024";
              function onRasterExportDone(err, b64, ext) {
                if (err) {
                  lastErrParts.push(formatExportErr(err));
                  tryTarget();
                  return;
                }
                var nameExt =
                  ext === "jpeg" &&
                  item.rasterProfile === "appIconJpeg1024"
                    ? "jpg"
                    : ext;
                var groupKey =
                  item.bundlePath && String(item.bundlePath).trim() !== ""
                    ? String(item.bundlePath).trim()
                    : item.category || "misc";
                var fname = uniqueAssetDownloadNameGrouped(
                  usedByCategory,
                  groupKey,
                  item.fileName,
                  nameExt
                );
                var entry = {
                  fileName: fname,
                  base64: b64,
                  category: item.category || "misc",
                };
                if (item.bundlePath && String(item.bundlePath).trim() !== "") {
                  entry.bundlePath = String(item.bundlePath).trim();
                }
                svgList.push(entry);
                done();
              }
              if (useJpeg1024) {
                exportNodeJpegWidth1024(t, onRasterExportDone);
              } else {
                exportNodePngPreferScale(t, onRasterExportDone);
              }
            });
          }
          tryTarget();
        }

        function exportNext() {
          if (idx >= toExport.length) {
            finish();
            return;
          }
          var item = toExport[idx++];
          exportOneItem(item, exportNext);
        }

        exportNext();
      } catch (err) {
        var stack = err instanceof Error ? err.stack : "";
        var base = err instanceof Error ? err.message : String(err);
        figma.ui.postMessage({
          type: "error",
          message: stack ? base + "\n\n" + stack : base,
        });
      }
    })();
  }

  if (msg.type === "close") {
    figma.closePlugin();
  }
};
