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

var MAIN_FLOW_SLOTS = [
  {
    version: "0.1.1",
    slug: "launch",
    titleRu: "launch",
    pngStem: "launch",
    rasterSource: "fullScreen",
  },
  {
    version: "0.1.2",
    slug: "onboarding_1",
    titleRu: "первый экран онбординга",
    pngStem: "ob1",
    rasterSource: "fullFrameMatch",
  },
  {
    version: "0.1.3",
    slug: "onboarding_2",
    titleRu: "второй экран онбординга",
    pngStem: "ob2",
    rasterSource: "fullFrameMatch",
  },
  {
    version: "0.1.4",
    slug: "onboarding_3",
    titleRu: "третий экран онбординга",
    pngStem: "ob3",
    rasterSource: "fullFrameMatch",
  },
  {
    version: "0.1.5",
    slug: "paywall",
    titleRu: "paywall",
    pngStem: "paywall",
    rasterSource: "fullFrameMatch",
  },
  {
    slug: "paywallPad",
    schemaVersion: "paywallPad",
    matchNameContains: "paywall",
    excludeSlugForDiscover: "paywall",
    titleRu: "paywallPad",
    pngStem: "paywallPad",
    rasterSource: "fullFrameMatch",
  },
];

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
    if (slot && matchableScreenContainer(node)) {
      var si;
      for (si = 0; si < MAIN_FLOW_SLOTS.length; si++) {
        var def = MAIN_FLOW_SLOTS[si];
        if (
          !def.version ||
          !slot.version ||
          def.version !== slot.version ||
          def.matchNameContains ||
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

  function findScreenByNameContains(needleRaw, excludeNodeId) {
    var needle = normalize(String(needleRaw != null ? needleRaw : ""));
    if (!needle) return null;
    var found = null;
    function walk(n) {
      if (found || !n) return;
      if (n.visible === false) {
      } else if (matchableScreenContainer(n)) {
        var nn = normalize(n.name);
        if (nn.indexOf(needle) !== -1) {
          if (!excludeNodeId || n.id !== excludeNodeId) {
            found = n;
            return;
          }
        }
      }
      if ("children" in n) {
        var kk = n.children;
        var t;
        for (t = 0; t < kk.length; t++) {
          walk(kk[t]);
          if (found) return;
        }
      }
    }
    walk(mainPage);
    return found;
  }

  dfs(mainPage);

  var pi;
  for (pi = 0; pi < MAIN_FLOW_SLOTS.length; pi++) {
    var cfgPad = MAIN_FLOW_SLOTS[pi];
    if (!cfgPad.matchNameContains || bySlug[cfgPad.slug]) continue;
    var exId = null;
    if (cfgPad.excludeSlugForDiscover) {
      var exNd = bySlug[cfgPad.excludeSlugForDiscover];
      if (exNd) exId = exNd.id;
    }
    var hitNm = findScreenByNameContains(cfgPad.matchNameContains, exId);
    if (hitNm) bySlug[cfgPad.slug] = hitNm;
  }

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
    if (!inner) return { target: null, resolvedBy: null };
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

function lowerHumanName(nm) {
  return String(nm != null ? nm : "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function flattenCopyOneLine(s) {
  if (!s || typeof s !== "string") return "";
  return s.replace(/\r\n|\r|\n/g, " ").replace(/\s+/g, " ").trim();
}

function readSceneRootBounds(root) {
  if (!root || typeof root.absoluteBoundingBox !== "object" || !root.absoluteBoundingBox)
    return null;
  var box = root.absoluteBoundingBox;
  if (typeof box.y !== "number" || typeof box.height !== "number") return null;
  return { y: box.y, h: box.height };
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

function readTxtFontSz(txtNd) {
  if (!txtNd || txtNd.type !== "TEXT") return null;
  if (txtNd.fontSize === figma.mixed || typeof txtNd.fontSize !== "number") return null;
  if (isNaN(txtNd.fontSize)) return null;
  return txtNd.fontSize;
}

function extractScreenCopy(sceneRoot, slug) {
  var headlines = [];
  var subtitles = [];
  var chips = [];
  var seenH = {};
  var seenS = {};
  var seenC = {};

  function pushSeen(arr, bucket, txt) {
    var t = flattenCopyOneLine(txt);
    if (!t) return false;
    var ky = t.toLowerCase();
    if (bucket[ky]) return false;
    bucket[ky] = true;
    arr.push(t);
    return true;
  }

  var paywallLike = slug === "paywall" || slug === "paywallPad";
  var onboardingLike =
    slug === "launch" || String(slug).indexOf("onboarding") === 0;

  function isChromePriceOrNav(txt, txtNodeMaybe) {
    var x = flattenCopyOneLine(txt);
    if (!x) return true;
    if (/^[✓√•·]+$/.test(x)) return true;
    if (/^\$\s*[\d.,]+\b/u.test(x) && x.length <= 88) return true;
    var lo = lowerHumanName(x);
    var forbid = [
      "get premium",
      "unlock",
      "upgrade",
      "subscribe",
      "restore purchases",
      "restore",
      "maybe later",
      "no thanks",
      "privacy",
      "terms",
      "privacy policy",
      "terms of use",
      "eula",
      "close",
      "continue",
      "try free",
      "start trial",
      "later",
      "buy now",
      "tap below",
      "soon",
      "maybe not",
    ];
    var fi;
    for (fi = 0; fi < forbid.length; fi++) if (lo === forbid[fi]) return true;
    if (x.length <= 28 && /\b(skip|dismiss)\b/i.test(x)) return true;
    try {
      if (txtNodeMaybe && txtNodeMaybe.parent) {
        var pn = lowerHumanName(
          typeof txtNodeMaybe.parent.name === "string"
            ? txtNodeMaybe.parent.name
            : ""
        );
        if (/\bbutton\b|\bcta\b|\btab\b/i.test(pn)) return true;
      }
    } catch (eBp) {}
    var selfLm = lowerHumanName(
      txtNodeMaybe && typeof txtNodeMaybe.name === "string"
        ? txtNodeMaybe.name
        : ""
    );
    if (/\bbutton\b|\bcta\b/i.test(selfLm)) return true;
    return false;
  }

  function textStyleMarketingRole(styleId) {
    if (
      typeof styleId !== "string" ||
      !styleId ||
      typeof figma.getStyleById !== "function"
    )
      return null;
    try {
      var pst = figma.getStyleById(styleId);
      if (!pst || typeof pst.name !== "string") return null;
      if (String(pst.type || "").toUpperCase() !== "TEXT") return null;
      var M = lowerHumanName(pst.name);
      if (
        /\b(display|marketing\s*heading|landing\s*heading)\b|^h\s*1\b|^h\s*2\b|headline|masthead|^title\b|large\s*title/.test(M)
      )
        return "head";
      if (/\bsubtitle|sub-head|marketing\s*subtitle|dek|deck|^lead\b|introduction/.test(M))
        return "sub";
      if (/\bbenefits?\b|^feature\b|^bullet\b|^chip\b|^perk\b|comparison\b/.test(M))
        return "chip_hint";
      return null;
    } catch (errSty) {
      return null;
    }
  }

  function layerMarketingHint(nmRaw) {
    var rawTrim = String(nmRaw != null ? nmRaw : "").trim();
    var L = lowerHumanName(nmRaw);
    if (!L) return null;
    var compact = L.replace(/\s/g, "");
    if (/^header$/i.test(rawTrim)) return "head";
    if (
      /\b(headline|masthead|masthero|marketing\s*heading|^title\b|^hero\b|#\s*h1\b|#\s*head\b)\b/i.test(
        L
      ) ||
      /^h\s*1$/i.test(compact) ||
      /^herotitle$/i.test(compact)
    )
      return "head";
    if (
      /\b(subtitle|sub-head|descriptor|^lead\b|^intro\b|marketing\s*subtitle|#\s*h2\b|#\s*sub\b)\b/i.test(
        L
      )
    )
      return "sub";
    if (
      paywallLike &&
      /\b(^benefits?$|^features?$|chip|bullet|comparison|checkpoint|^item|^row\b|^tier\b|^perk|^feat\b)\b/i.test(
        L
      )
    )
      return "chip_hint";
    return null;
  }

  function ancestorMarketingHint(txtNode, maxAncestors) {
    var lh = layerMarketingHint(txtNode.name);
    if (lh) return lh;
    var px = txtNode.parent;
    var ux;
    var cap = typeof maxAncestors === "number" ? maxAncestors : 6;
    for (ux = 0; ux < cap && px; ux++) {
      var nmPx = "";
      try {
        nmPx = typeof px.name === "string" ? px.name : "";
      } catch (eNm) {}
      lh = layerMarketingHint(nmPx);
      if (lh) return lh;
      try {
        px = px.parent;
      } catch (ePar) {
        break;
      }
    }
    return null;
  }

  function leafTexts(root) {
    var acc = [];
    function dfc(nod) {
      if (!nod || nod.visible === false) return;
      if (nod.type === "TEXT" && typeof nod.characters === "string") {
        var ln = flattenCopyOneLine(nod.characters);
        if (ln) acc.push({ node: nod, text: ln });
      }
      if ("children" in nod) {
        var cc = nod.children;
        var t;
        for (t = 0; t < cc.length; t++) dfc(cc[t]);
      }
    }
    dfc(root);
    return acc;
  }

  var leaves = leafTexts(sceneRoot);

  function ancestorIsPaywallChipCell(txtNd, ancCap) {
    if (!paywallLike || !txtNd) return false;
    var px = txtNd.parent;
    var ux;
    var lim = typeof ancCap === "number" ? ancCap : 12;
    for (ux = 0; ux < lim && px; ux++) {
      try {
        var tpA = px.type;
        var nmA = typeof px.name === "string" ? px.name.trim() : "";
        if (
          (tpA === "INSTANCE" || tpA === "COMPONENT") &&
          /^cell$/i.test(nmA)
        )
          return true;
        if (tpA === "INSTANCE") {
          var mcCh = px.mainComponent;
          if (
            mcCh &&
            typeof mcCh.name === "string" &&
            /^cell$/i.test(mcCh.name.trim())
          )
            return true;
        }
      } catch (ePwx) {}
      try {
        px = px.parent;
      } catch (ePup) {
        break;
      }
    }
    return false;
  }

  var vi;
  for (vi = 0; vi < leaves.length; vi++) {
    var row = leaves[vi];
    if (isChromePriceOrNav(row.text, row.node)) continue;
    if (paywallLike && ancestorIsPaywallChipCell(row.node, 12)) {
      pushSeen(chips, seenC, row.text);
      continue;
    }
    var sRole = textStyleMarketingRole(row.node.textStyleId);
    var nmRole = ancestorMarketingHint(row.node, 8);
    if (sRole === "chip_hint" || nmRole === "chip_hint") {
      if (paywallLike) pushSeen(chips, seenC, row.text);
      continue;
    }
    if (sRole === "head" || nmRole === "head") pushSeen(headlines, seenH, row.text);
    else if (sRole === "sub" || nmRole === "sub")
      pushSeen(subtitles, seenS, row.text);
  }

  function benefitsLikeContainer(nm) {
    var L = lowerHumanName(nm);
    var short = String(nm != null ? nm : "").trim().toLowerCase();
    if (/^benefits?$/.test(short) || /^features?$/.test(short)) return true;
    return /\b(what'?s\s*included|whatsincluded|plan\s*benefits|premium\s*benefits|highlights?|perks?)\b/i.test(L);
  }

  function findBenefitsFrame(rootNd) {
    var got = null;
    function dq(nn) {
      if (got || !nn || nn.visible === false) return;
      var tp = nn.type;
      if (
        (tp === "FRAME" ||
          tp === "GROUP" ||
          tp === "COMPONENT" ||
          tp === "INSTANCE") &&
        benefitsLikeContainer(nn.name)
      ) {
        got = nn;
        return;
      }
      if ("children" in nn) {
        var chx = nn.children;
        var d;
        for (d = 0; d < chx.length; d++) dq(chx[d]);
      }
    }
    dq(rootNd);
    return got;
  }

  function dfsFirstText(node, mxDepth, dd) {
    var dpd = dd != null ? dd : 0;
    if (!node || node.visible === false) return null;
    if (node.type === "TEXT") return node;
    if (mxDepth != null && dpd >= mxDepth) return null;
    if (!("children" in node)) return null;
    var chy = node.children;
    var p;
    for (p = 0; p < chy.length; p++) {
      var hit = dfsFirstText(chy[p], mxDepth, dpd + 1);
      if (hit) return hit;
    }
    return null;
  }

  function chipsFromRowChildren(containerNd) {
    var outRw = [];
    if (!containerNd || containerNd.visible === false || !("children" in containerNd))
      return outRw;
    var rows = containerNd.children;
    var ir;
    for (ir = 0; ir < rows.length; ir++) {
      var rw = rows[ir];
      if (!rw || rw.visible === false) continue;
      var tx = dfsFirstText(rw, 22, 0);
      if (!tx) continue;
      var str = flattenCopyOneLine(tx.characters);
      if (!str || str.length < 2 || str.length > 260) continue;
      if (isChromePriceOrNav(str, tx)) continue;
      if (!pushSeen(chips, seenC, str)) continue;
      outRw.push(str);
    }
    return outRw;
  }

  function chipsSweepDeepTexts(containerNd, capMx) {
    var bag = [];
    function wg(z) {
      if (!z || z.visible === false) return;
      if (capMx != null && bag.length >= capMx) return;
      if (z.type === "TEXT" && typeof z.characters === "string") {
        var s2 = flattenCopyOneLine(z.characters);
        if (!s2 || s2.length < 3 || s2.length > 220) return;
        if (isChromePriceOrNav(s2, z)) return;
        var cyv = bboxCyCenter(z);
        bag.push({ s: s2, cy: cyv != null ? cyv : 1e18 });
      }
      if ("children" in z) {
        var kz = z.children;
        var jz;
        for (jz = 0; jz < kz.length; jz++) wg(kz[jz]);
      }
    }
    wg(containerNd);
    bag.sort(function (x, y) {
      return x.cy - y.cy;
    });
    var outD = [];
    var qm;
    for (qm = 0; qm < bag.length; qm++) {
      if (pushSeen(chips, seenC, bag[qm].s)) outD.push(bag[qm].s);
    }
    var lim = typeof capMx === "number" ? capMx : 64;
    if (outD.length > lim) return outD.slice(0, lim);
    return outD;
  }

  function nodeIsLikelyBenefitChipRow(nd) {
    if (!nd || nd.visible === false) return false;
    var tpR = nd.type;
    if (tpR !== "INSTANCE" && tpR !== "COMPONENT") return false;
    var nmR = String(nd.name != null ? nd.name : "").trim();
    if (/^cell$/i.test(nmR)) return true;
    try {
      if (tpR === "INSTANCE" && nd.mainComponent) {
        var mcn = nd.mainComponent.name;
        if (typeof mcn === "string" && /^cell$/i.test(mcn.trim()))
          return true;
      }
    } catch (eMcR) {}
    return false;
  }

  function findCellChipHolder(rootNd) {
    var bestGot = null;
    var bestCnt = 0;
    function dfsHolder(nn) {
      if (!nn || nn.visible === false) return;
      if ("children" in nn && nn.children && nn.children.length >= 2) {
        var chH = nn.children;
        var ih;
        var nCell = 0;
        for (ih = 0; ih < chH.length; ih++) {
          if (nodeIsLikelyBenefitChipRow(chH[ih])) nCell++;
        }
        if (nCell >= 2 && nCell > bestCnt) {
          bestCnt = nCell;
          bestGot = nn;
        }
      }
      if ("children" in nn && nn.children) {
        var jh;
        for (jh = 0; jh < nn.children.length; jh++) dfsHolder(nn.children[jh]);
      }
    }
    dfsHolder(rootNd);
    return bestGot;
  }

  function subtitlesDropIfChipsOverlap() {
    var dr;
    for (dr = subtitles.length - 1; dr >= 0; dr--) {
      var sk = flattenCopyOneLine(subtitles[dr]).toLowerCase();
      if (seenC[sk]) {
        subtitles.splice(dr, 1);
        delete seenS[sk];
      }
    }
  }

  if (paywallLike) {
    var bx = findBenefitsFrame(sceneRoot);
    if (bx) {
      var rowListed = chipsFromRowChildren(bx);
      if (rowListed.length === 0) chipsSweepDeepTexts(bx, 56);
    }
    if (chips.length === 0) {
      var cx = findCellChipHolder(sceneRoot);
      if (cx) {
        var rowsCell = chipsFromRowChildren(cx);
        if (rowsCell.length === 0) chipsSweepDeepTexts(cx, 56);
      }
    }
    subtitlesDropIfChipsOverlap();
  }

  function takenLineKey(line) {
    var k = flattenCopyOneLine(line).toLowerCase();
    return !!(seenH[k] || seenS[k] || seenC[k]);
  }

  function typographyFallbackGuess() {
    var poolRaw = [];

    function nearSameFs(a, b) {
      return a != null && b != null && Math.abs(a - b) <= 1.001;
    }

    function uniqDescendingFs(samples) {
      var mpFs = {};
      var si;
      for (si = 0; si < samples.length; si++) {
        if (samples[si].fontSize != null && !isNaN(samples[si].fontSize))
          mpFs[Math.round(samples[si].fontSize * 100)] =
            samples[si].fontSize;
      }
      var keysFs = [];
      var kgx;
      for (kgx in mpFs) keysFs.push(mpFs[kgx]);
      keysFs.sort(function (a2, b2) {
        return b2 - a2;
      });
      var uniq = [];
      var uq;
      for (uq = 0; uq < keysFs.length; uq++) {
        if (uq === 0 || keysFs[uq] !== keysFs[uq - 1]) uniq.push(keysFs[uq]);
      }
      return uniq;
    }

    var pi;
    for (pi = 0; pi < leaves.length; pi++) {
      var lv = leaves[pi];
      if (takenLineKey(lv.text)) continue;
      if (isChromePriceOrNav(lv.text, lv.node)) continue;
      poolRaw.push({
        text: lv.text,
        fontSize: readTxtFontSz(lv.node),
        cy: bboxCyCenter(lv.node),
      });
    }

    poolRaw.sort(function (aR, bR) {
      var ay = aR.cy != null ? aR.cy : 1e18;
      var by = bR.cy != null ? bR.cy : 1e18;
      if (ay !== by) return ay - by;
      return aR.text.length - bR.text.length;
    });

    var rootBox = readSceneRootBounds(sceneRoot);
    var topCut = rootBox ? rootBox.y + rootBox.h * 0.74 : Infinity;
    var payTopBand = rootBox ? rootBox.y + rootBox.h * 0.38 : Infinity;

    var fsUniqSort = uniqDescendingFs(poolRaw);
    var Htier = fsUniqSort.length ? fsUniqSort[0] : null;

    if (Htier != null && headlines.length === 0) {
      var headPick = [];

      function collectHeadCand() {
        var ik;
        for (ik = 0; ik < poolRaw.length; ik++) {
          var pr = poolRaw[ik];
          if (!nearSameFs(pr.fontSize, Htier)) continue;
          if (paywallLike && pr.cy != null && pr.cy > payTopBand) continue;
          if (onboardingLike && pr.cy != null && pr.cy > topCut) continue;
          if (pr.text.length > 640) continue;
          headPick.push(pr);
        }
        headPick.sort(function (qa, qb) {
          return (qa.cy != null ? qa.cy : 0) - (qb.cy != null ? qb.cy : 0);
        });
        var capN = onboardingLike ? 3 : paywallLike ? 4 : 2;
        var hm;
        for (hm = 0; hm < headPick.length && hm < capN; hm++)
          pushSeen(headlines, seenH, headPick[hm].text);
      }

      collectHeadCand();
    }

    if (
      subtitles.length === 0 &&
      fsUniqSort.length >= 2 &&
      Htier != null
    ) {
      var Stier = fsUniqSort[1];
      if (Htier - Stier >= 1) {
        var hx;
        for (hx = 0; hx < poolRaw.length && subtitles.length < 10; hx++) {
          var prx = poolRaw[hx];
          if (!nearSameFs(prx.fontSize, Stier)) continue;
          if (prx.text.length > 1200) continue;
          pushSeen(subtitles, seenS, prx.text);
        }
      }
    }

    if (
      onboardingLike &&
      subtitles.length === 0 &&
      headlines.length > 0 &&
      poolRaw.length
    ) {
      var hk = headlines[0].toLowerCase();
      var minHeadCy = Infinity;
      var ii;
      for (ii = 0; ii < poolRaw.length; ii++) {
        if (flattenCopyOneLine(poolRaw[ii].text).toLowerCase() === hk && poolRaw[ii].cy != null)
          minHeadCy = Math.min(minHeadCy, poolRaw[ii].cy);
      }
      var jj;
      for (jj = 0; jj < poolRaw.length; jj++) {
        if (
          flattenCopyOneLine(poolRaw[jj].text).toLowerCase() === hk ||
          subtitles.length >= 5
        )
          continue;
        if (poolRaw[jj].cy != null && minHeadCy !== Infinity && poolRaw[jj].cy < minHeadCy + 36)
          continue;
        if (poolRaw[jj].text.length > 1200) continue;
        pushSeen(subtitles, seenS, poolRaw[jj].text);
      }
    }

    if (
      onboardingLike &&
      headlines.length === 0 &&
      subtitles.length === 0 &&
      poolRaw.length >= 1
    ) {
      pushSeen(headlines, seenH, poolRaw[0].text);
      if (poolRaw.length >= 2) pushSeen(subtitles, seenS, poolRaw[1].text);
    }

    if (paywallLike && subtitles.length === 0 && fsUniqSort.length >= 2) {
      var St2 = fsUniqSort[1];
      var qq;
      for (qq = 0; qq < poolRaw.length && subtitles.length < 6; qq++) {
        var prq = poolRaw[qq];
        if (!nearSameFs(prq.fontSize, St2)) continue;
        if (flattenCopyOneLine(prq.text).length > 840) continue;
        pushSeen(subtitles, seenS, prq.text);
      }
    }
  }

  typographyFallbackGuess();

  headlines = headlines.slice(0, 14);
  subtitles = subtitles.slice(0, 16);
  chips = chips.slice(0, 72);

  return {
    headlines: headlines,
    subtitles: subtitles,
    chips: chips,
  };
}

function rollupStringsFromMainScreensCopy(mainScreensCopy) {
  var titles = [];
  var subtitles = [];
  var chips = [];
  var mi;
  var list = mainScreensCopy || [];
  for (mi = 0; mi < list.length; mi++) {
    var ent = list[mi];
    if (!ent) continue;
    var hA = ent.headlines;
    if (hA && hA.length) {
      var hi;
      for (hi = 0; hi < hA.length; hi++) titles.push(hA[hi]);
    }
    var sA = ent.subtitles;
    if (sA && sA.length) {
      var si;
      for (si = 0; si < sA.length; si++) subtitles.push(sA[si]);
    }
    var cA = ent.chips;
    if (cA && cA.length) {
      var ci;
      for (ci = 0; ci < cA.length; ci++) chips.push(cA[ci]);
    }
  }
  return { titles: titles, subtitles: subtitles, chips: chips };
}

function buildMainFlowScreensExport(mainPage) {
  var out = {
    mainScreens: [],
    mainScreensCopy: [],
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
    var schVer =
      cfg.schemaVersion != null && cfg.schemaVersion !== ""
        ? cfg.schemaVersion
        : cfg.version;
    var scrCopy = extractScreenCopy(matched, cfg.slug);
    out.mainScreensCopy.push({
      slug: cfg.slug,
      schemaVersion: schVer,
      titleRu: cfg.titleRu,
      figmaNodeId: matched.id,
      figmaName: matched.name,
      headlines: scrCopy.headlines.slice(),
      subtitles: scrCopy.subtitles.slice(),
      chips: scrCopy.chips.slice(),
    });
    out.mainScreens.push({
      slug: cfg.slug,
      schemaVersion: schVer,
      titleRu: cfg.titleRu,
      figmaNodeId: matched.id,
      figmaName: matched.name,
      screenCopy: scrCopy,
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
