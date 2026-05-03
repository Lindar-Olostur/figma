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
  uikit: ["uikit", "ui kit", "ui-kit", "designsystem"],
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

function findSection(page, sectionName) {
  var target = normalize(sectionName);
  var children = page.children;
  for (var i = 0; i < children.length; i++) {
    var child = children[i];
    if (normalize(child.name).indexOf(target) !== -1) {
      return child;
    }
  }
  return null;
}

function extractColors(prefixes) {
  var styles = figma.getLocalPaintStyles();
  var colors = [];
  var seenNames = {};
  var si;
  for (si = 0; si < styles.length; si++) {
    var style = styles[si];
    var name = style.name;

    if (prefixes.length > 0) {
      var matches = false;
      var pi;
      for (pi = 0; pi < prefixes.length; pi++) {
        if (name.indexOf(prefixes[pi]) === 0) {
          matches = true;
          break;
        }
      }
      if (!matches) continue;
    }

    if (seenNames[name]) continue;
    seenNames[name] = true;

    var paints = style.paints;
    var solidPaint = null;
    var pidx;
    for (pidx = 0; pidx < paints.length; pidx++) {
      var p = paints[pidx];
      if (p.type === "SOLID" && p.visible !== false) {
        solidPaint = p;
        break;
      }
    }
    if (!solidPaint || solidPaint.type !== "SOLID") continue;

    var col = solidPaint.color;
    var r = col.r;
    var g = col.g;
    var b = col.b;
    var op = solidPaint.opacity;
    var a = op !== undefined && op !== null ? op : 1;

    var parts = name.split("/").map(function (x) {
      return x.trim();
    });
    var group0 = parts[0];
    var group = group0 != null ? group0 : name;
    var variant = parts.slice(1).join("/") || "default";

    colors.push({
      figmaName: name,
      group: group,
      variant: variant,
      r: r,
      g: g,
      b: b,
      a: a,
      hex: toHex(r, g, b),
    });
  }

  colors.sort(function (a, b) {
    return a.figmaName.localeCompare(b.figmaName);
  });
  return colors;
}

var SYSTEM_FONTS = [
  "sf pro",
  "sf pro text",
  "sf pro display",
  "sf pro rounded",
  "sf compact",
  "new york",
  ".sf",
  ".apple",
];

function isSystemFont(family) {
  var lower = family.toLowerCase();
  var i;
  for (i = 0; i < SYSTEM_FONTS.length; i++) {
    if (lower.indexOf(SYSTEM_FONTS[i]) !== -1) return true;
  }
  return false;
}

function extractTypography() {
  var styles = figma.getLocalTextStyles();
  var tokens = [];
  var seen = {};
  var si;
  for (si = 0; si < styles.length; si++) {
    var style = styles[si];
    var name = style.name;
    if (seen[name]) continue;
    seen[name] = true;

    if (style.fontName === figma.mixed) continue;
    var fn = style.fontName;
    if (!fn || typeof fn.family !== "string" || typeof fn.style !== "string") continue;

    if (typeof style.fontSize !== "number" || isNaN(style.fontSize)) continue;

    if (isSystemFont(fn.family)) continue;

    tokens.push({
      figmaName: name,
      fontFamily: fn.family,
      fontStyle: fn.style,
      fontSize: Math.round(style.fontSize),
      fontWeight: fontStyleToWeight(fn.style),
      fontPostScriptName: buildPostScriptName(fn.family, fn.style),
    });
  }

  tokens.sort(function (a, b) {
    return a.figmaName.localeCompare(b.figmaName);
  });
  return tokens;
}

function fontStyleToWeight(style) {
  var s = style.toLowerCase();
  if (s.indexOf("black") !== -1 || s.indexOf("heavy") !== -1) return 900;
  if (s.indexOf("extrabold") !== -1 || s.indexOf("ultra") !== -1) return 800;
  if (s.indexOf("bold") !== -1 && s.indexOf("semi") === -1) return 700;
  if (s.indexOf("semibold") !== -1 || s.indexOf("demi") !== -1) return 600;
  if (s.indexOf("medium") !== -1) return 500;
  if (s.indexOf("light") !== -1 && s.indexOf("extra") === -1) return 300;
  if (s.indexOf("extralight") !== -1 || s.indexOf("thin") !== -1) return 200;
  return 400;
}

function buildPostScriptName(family, style) {
  var cleanFamily = family.replace(/\s+/g, "");
  var cleanStyle = style.replace(/\s+/g, "");
  if (cleanStyle === "Regular") return cleanFamily;
  return cleanFamily + "-" + cleanStyle;
}

function extractIcons(sectionName) {
  var uiKitPage = findPage("uikit");
  if (!uiKitPage) return { error: "UI Kit page not found", icons: [] };

  var section = findSection(uiKitPage, sectionName);
  if (!section) {
    var names = uiKitPage.children.map(function (c) {
      return c.name;
    });
    var available = names.join(", ");
    return {
      error:
        'Section "' +
        sectionName +
        '" not found. Available: ' +
        available,
      icons: [],
    };
  }

  var ch = section.children;
  if (!ch || ch.length === 0) {
    return {
      error:
        'Section "' +
        sectionName +
        '" has no direct children (icons must be inside).',
      icons: [],
    };
  }

  var icons = [];
  var seenNames = {};
  var VALID_TYPES = [
    "FRAME",
    "COMPONENT",
    "COMPONENT_SET",
    "INSTANCE",
    "VECTOR",
    "GROUP",
  ];
  var ci;
  for (ci = 0; ci < ch.length; ci++) {
    var child = ch[ci];
    if (VALID_TYPES.indexOf(child.type) === -1) continue;
    if (child.visible === false) continue;

    var fileName = toFileName(child.name);
    if (!fileName || seenNames[fileName]) continue;
    seenNames[fileName] = true;

    icons.push({
      nodeId: child.id,
      figmaName: child.name,
      fileName: fileName,
      category: "icons",
    });
  }

  return { error: null, icons: icons };
}

var MAIN_FLOW_SLOTS = [
  {
    version: "0.1.1",
    slug: "splash",
    titleRu: "splash",
    pngStem: "splash",
    rasterSource: "fullScreen",
  },
  {
    version: "0.1.2",
    slug: "onboarding_1",
    titleRu: "первый экран онбординга",
    pngStem: "ob1",
    rasterSource: "imageFill",
  },
  {
    version: "0.1.3",
    slug: "onboarding_2",
    titleRu: "второй экран онбординга",
    pngStem: "ob2",
    rasterSource: "imageFill",
  },
  {
    version: "0.1.4",
    slug: "onboarding_3",
    titleRu: "третий экран онбординга",
    pngStem: "ob3",
    rasterSource: "imageFill",
  },
  {
    version: "0.1.5",
    slug: "paywall",
    titleRu: "paywall",
    pngStem: "paywall",
    rasterSource: "imageFill",
  },
];

function slotFromFlowScreenName(rawName) {
  var name = String(rawName != null ? rawName : "").trim();
  var i;
  for (i = 0; i < MAIN_FLOW_SLOTS.length; i++) {
    var v = MAIN_FLOW_SLOTS[i].version;
    var re = new RegExp("^" + v.replace(/\./g, "\\.") + "(\\b|[\\s\\-–—:]|$)");
    if (re.test(name)) return MAIN_FLOW_SLOTS[i];
  }
  return null;
}

function discoverMainFlowScreenNodes(mainPage) {
  var bySlug = {};

  function matchableScreenContainer(node) {
    return (
      node.type === "FRAME" ||
      node.type === "COMPONENT" ||
      node.type === "COMPONENT_SET"
    );
  }

  function dfs(node) {
    if (!node) return;
    var slot = slotFromFlowScreenName(node.name);
    if (slot && matchableScreenContainer(node) && !bySlug[slot.slug]) {
      bySlug[slot.slug] = node;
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
  return bySlug;
}

function nodeHasVisibleImagePaint(node) {
  if (!node || node.visible === false) return false;
  if (!("fills" in node) || node.fills === figma.mixed) return false;
  var f = node.fills;
  var fi;
  for (fi = 0; fi < f.length; fi++) {
    var p = f[fi];
    if (!p || p.visible === false) continue;
    if (p.type === "IMAGE") return true;
  }
  return false;
}

function largestImageFillDescendant(screenRoot) {
  var best = null;
  var bestArea = -1;

  function dfs(node) {
    if (!node || node.visible === false) return;
    if (nodeHasVisibleImagePaint(node)) {
      var w = "width" in node ? node.width : 0;
      var h = "height" in node ? node.height : 0;
      var area =
        typeof w === "number" && typeof h === "number" && !isNaN(w * h)
          ? w * h
          : 0;
      if (area > bestArea) {
        bestArea = area;
        best = node;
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

  dfs(screenRoot);
  return best;
}

var SCREEN_BACKDROP_NAME_TAGS = ["bg", "background", "illustration", "illus"];

function nameMatchesBackdropTag(rawName) {
  var tag = normalize(String(rawName != null ? rawName : ""));
  var ti;
  for (ti = 0; ti < SCREEN_BACKDROP_NAME_TAGS.length; ti++) {
    if (tag === SCREEN_BACKDROP_NAME_TAGS[ti]) return true;
  }
  return false;
}

function isRasterizableBackdropContainer(node) {
  var t = node.type;
  return (
    t === "FRAME" ||
    t === "COMPONENT" ||
    t === "INSTANCE" ||
    t === "GROUP"
  );
}

function largestBackdropTaggedFrame(screenRoot) {
  var rw = "width" in screenRoot ? screenRoot.width : 0;
  var rh = "height" in screenRoot ? screenRoot.height : 0;
  var rootArea =
    typeof rw === "number" && typeof rh === "number" && rw > 0 && rh > 0
      ? rw * rh
      : 0;
  var minArea = rootArea > 0 ? rootArea * 0.45 : 0;

  var best = null;
  var bestArea = -1;

  function dfs(node) {
    if (!node || node.visible === false) return;
    if (node !== screenRoot && nameMatchesBackdropTag(node.name)) {
      if (isRasterizableBackdropContainer(node)) {
        var w = "width" in node ? node.width : 0;
        var h = "height" in node ? node.height : 0;
        var area =
          typeof w === "number" && typeof h === "number" && !isNaN(w * h)
            ? w * h
            : 0;
        if (area >= minArea || minArea <= 0) {
          if (area > bestArea) {
            bestArea = area;
            best = node;
          }
        }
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

  dfs(screenRoot);
  return best;
}

var BACKDROP_FULL_BLEED_MIN_W = 0.86;
var BACKDROP_FULL_BLEED_MIN_H = 0.86;

function nodeIsNearlyFullBleedVsScreen(screenRoot, node) {
  var rw = "width" in screenRoot ? screenRoot.width : 0;
  var rh = "height" in screenRoot ? screenRoot.height : 0;
  var nw = "width" in node ? node.width : 0;
  var nh = "height" in node ? node.height : 0;
  if (
    typeof rw !== "number" ||
    typeof rh !== "number" ||
    rw <= 0 ||
    rh <= 0
  )
    return false;
  if (
    typeof nw !== "number" ||
    typeof nh !== "number" ||
    nw <= 0 ||
    nh <= 0
  )
    return false;
  return (
    nw >= rw * BACKDROP_FULL_BLEED_MIN_W &&
    nh >= rh * BACKDROP_FULL_BLEED_MIN_H
  );
}

function bestFullBleedBackdropByGeometry(screenRoot) {
  var best = null;
  var bestDepth = 1000000;
  var bestArea = -1;

  function dfs(node, depth) {
    if (!node || node.visible === false) return;
    if (
      node !== screenRoot &&
      isRasterizableBackdropContainer(node) &&
      nodeIsNearlyFullBleedVsScreen(screenRoot, node)
    ) {
      var w = node.width;
      var h = node.height;
      var area = w * h;
      if (depth < bestDepth || (depth === bestDepth && area > bestArea)) {
        bestDepth = depth;
        bestArea = area;
        best = node;
      }
    }
    if ("children" in node) {
      var ch = node.children;
      var i;
      for (i = 0; i < ch.length; i++) {
        dfs(ch[i], depth + 1);
      }
    }
  }

  dfs(screenRoot, 0);
  return best;
}

function resolveStyledScreenBackdrop(screenRoot) {
  var byImage = largestImageFillDescendant(screenRoot);
  if (byImage) return { node: byImage, resolvedBy: "imageFill" };
  var tagged = largestBackdropTaggedFrame(screenRoot);
  if (tagged) return { node: tagged, resolvedBy: "namedBackdrop" };
  var geom = bestFullBleedBackdropByGeometry(screenRoot);
  if (geom) return { node: geom, resolvedBy: "fullBleedGeometry" };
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
  var styled = resolveStyledScreenBackdrop(matched);
  if (!styled) return { target: null, resolvedBy: null };
  return {
    target: {
      nodeId: styled.node.id,
      figmaName: matched.name + " | bg: " + styled.node.name,
      fileName: cfg.pngStem,
      category: "screens",
    },
    resolvedBy: styled.resolvedBy,
  };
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
  if (paint.type === "IMAGE") return { type: "IMAGE" };
  if (paint.type === "GRADIENT_LINEAR" || paint.type === "GRADIENT_RADIAL")
    return { type: paint.type };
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

function buildMainFlowScreensExport(mainPage) {
  var out = {
    mainScreens: [],
    mainScreensMissingSlugs: [],
    rasterTargets: [],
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
    out.mainScreens.push({
      slug: cfg.slug,
      schemaVersion: cfg.version,
      titleRu: cfg.titleRu,
      figmaNodeId: matched.id,
      figmaName: matched.name,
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
    if ((hitExact || hitLoose) && exportableAppIconTypes(n)) {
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
    category: "app",
    rasterProfile: "appIconJpeg1024",
  };
}

function getPages() {
  return figma.root.children.map(function (p) {
    return { id: p.id, name: p.name };
  });
}

figma.showUI(__html__, { width: 400, height: 500 });

figma.ui.onmessage = function (msg) {
  if (msg.type === "export") {
    (function handleExport() {
      try {
        var colorPrefixes = msg.colorPrefixes;
        var iconsSectionName = msg.iconsSectionName;

        var pages = getPages();
        var cp = colorPrefixes != null ? colorPrefixes : [];
        var colors = extractColors(cp);
        var typography = extractTypography();
        var iconSec = iconsSectionName != null ? iconsSectionName : "Icons";
        var iconResult = extractIcons(iconSec);
        var icons = iconResult.icons;
        var iconsError = iconResult.error;
        var mainPageResolved = findPage("main");
        var flowExport = buildMainFlowScreensExport(mainPageResolved);
        var illustrations = flowExport.rasterTargets.slice();
        var appIconRaster = rasterItemMainAppIcon1024Jpeg(mainPageResolved);
        if (appIconRaster) {
          illustrations.push(appIconRaster);
        }

        var result = {
          version: "1.0",
          exportedAt: new Date().toISOString(),
          fileName: figma.root.name,
          pages: pages,
          colors: colors,
          typography: typography,
          icons: icons,
          mainScreens: flowExport.mainScreens,
          mainScreensMissingSlugs: flowExport.mainScreensMissingSlugs.slice(),
          appIcon: appIconRaster
            ? {
                exported: true,
                figmaNodeId: appIconRaster.nodeId,
                figmaName: appIconRaster.figmaName,
                zipPath: "assets/app/1024.jpeg",
              }
            : { exported: false },
          illustrations: illustrations,
          meta: {
            colorsCount: colors.length,
            typographyCount: typography.length,
            iconsCount: icons.length,
            illustrationsCount: illustrations.length,
            mainScreensFound: flowExport.mainScreens.length,
            mainScreensExpected: MAIN_FLOW_SLOTS.length,
            mainScreensMissingSlugs: flowExport.mainScreensMissingSlugs.slice(),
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
            iconsError: iconsError,
            appIconExported: !!appIconRaster,
            mainAssetFolders: (function () {
              var o = {};
              var qi;
              for (qi = 0; qi < illustrations.length; qi++) {
                var ckey = illustrations[qi].category || "misc";
                o[ckey] = (o[ckey] || 0) + 1;
              }
              return o;
            })(),
          },
        };

        var svgList = [];
        var svgErrors = [];
        var usedByCategory = {};
        var toExport = icons.concat(illustrations);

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
                var fname = uniqueAssetDownloadNameGrouped(
                  usedByCategory,
                  item.category || "misc",
                  item.fileName,
                  ext
                );
                svgList.push({
                  fileName: fname,
                  base64: b64,
                  category: item.category || "misc",
                });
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
