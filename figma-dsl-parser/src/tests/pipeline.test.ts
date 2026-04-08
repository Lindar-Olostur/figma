// ─────────────────────────────────────────────
// Pipeline unit tests
// Run with: npx ts-node src/tests/pipeline.test.ts
// (no test framework dependency — plain assertions)
// ─────────────────────────────────────────────

import { parseFigmaScreen } from "../index";
import { MOCK_FIGMA_LOGIN_SCREEN, LOGIN_SCREEN_NODE_ID } from "./mockFigmaData";
import { mapFontSizeToToken, mapTextStyleName, inferButtonStyle } from "../parser/StyleMapper";
import { resolveLayoutType, resolveSpacing, isButtonFrame, hasImageFill } from "../parser/LayoutResolver";
import { parseFigmaNode } from "../parser/FigmaNodeParser";
import type { DSLStackNode, DSLTextNode, DSLImageNode, DSLButtonNode } from "../types/dsl.types";
import {
  applyIconFileNameShortening,
  collectIconNodes,
  stripSharedLeadingTokens,
} from "../bootstrap/IconExtractor";
import { matchesAppIconLayer } from "../bootstrap/AppStoreIconExtractor";
import { parseFigmaFileKey, parseNodeIdFromFigmaUrl } from "../figmaFileKey";
import {
  matchesVersionPrefix,
  findIllustrationLayer,
  matchesIllustrationLikeName,
} from "../bootstrap/ScreenImagesExtractor";
import { extractColors } from "../bootstrap/ColorExtractor";
import type { FigmaFileResponse, FigmaNode } from "../types/figma.types";

// ── Minimal test harness ──────────────────────

let passed = 0;
let failed = 0;

function expect(label: string, actual: unknown, expected: unknown): void {
  const actualStr = JSON.stringify(actual);
  const expectedStr = JSON.stringify(expected);
  if (actualStr === expectedStr) {
    console.log(`  ✅ ${label}`);
    passed++;
  } else {
    console.error(`  ❌ ${label}`);
    console.error(`     expected: ${expectedStr}`);
    console.error(`     actual:   ${actualStr}`);
    failed++;
  }
}

function expectTrue(label: string, value: boolean): void {
  expect(label, value, true);
}

function expectNotNull(label: string, value: unknown): void {
  expectTrue(label, value !== null && value !== undefined);
}

// ─────────────────────────────────────────────
// StyleMapper tests
// ─────────────────────────────────────────────
console.log("\n── StyleMapper ──────────────────────────────");

expect("fontSize 34 → largeTitle", mapFontSizeToToken(34), "largeTitle");
expect("fontSize 28 → title", mapFontSizeToToken(28), "title");
expect("fontSize 17 → headline", mapFontSizeToToken(17), "headline");
expect("fontSize 16 → callout", mapFontSizeToToken(16), "callout");
expect("fontSize 12 → caption", mapFontSizeToToken(12), "caption");
expect("fontSize 11 → caption2", mapFontSizeToToken(11), "caption2");
expect("fontSize 9 → caption2 (clamp)", mapFontSizeToToken(9), "caption2");

expect("style name 'Heading/H1' → largeTitle", mapTextStyleName("Heading/H1"), "largeTitle");
expect("style name 'Body/Default' → body", mapTextStyleName("Body/Default"), "body");
expect("style name 'caption/default' → caption", mapTextStyleName("caption/default"), "caption");
expect("unknown style name → null", mapTextStyleName("Random/Style"), null);

expect("button name 'Button/Primary' → primary", inferButtonStyle("Button/Primary"), "primary");
expect("button name 'Button/Secondary' → secondary", inferButtonStyle("Button/Secondary"), "secondary");
expect("button name 'CTAButton' → primary", inferButtonStyle("CTAButton"), "primary");
expect("button name 'Delete action' → destructive", inferButtonStyle("Delete action"), "destructive");
expect("button name 'Link Text' → text", inferButtonStyle("Link Text"), "text");

// ─────────────────────────────────────────────
// LayoutResolver tests
// ─────────────────────────────────────────────
console.log("\n── LayoutResolver ───────────────────────────");

expect("VERTICAL → VStack", resolveLayoutType("VERTICAL"), "VStack");
expect("HORIZONTAL → HStack", resolveLayoutType("HORIZONTAL"), "HStack");
expect("NONE → ZStack", resolveLayoutType("NONE"), "ZStack");
expect("undefined → ZStack", resolveLayoutType(undefined), "ZStack");

expect("spacing 16 → 16", resolveSpacing(16), 16);
expect("spacing 0 → 0", resolveSpacing(0), 0);
expect("negative spacing → 0 (clamped)", resolveSpacing(-8), 0);
expect("undefined spacing → 0", resolveSpacing(undefined), 0);

expectTrue("Button/Primary isButtonFrame",
  isButtonFrame({ id: "", name: "Button/Primary", type: "FRAME" } as any)
);
expectTrue("BtnSend isButtonFrame",
  isButtonFrame({ id: "", name: "BtnSend", type: "FRAME" } as any)
);
expect("Text node isButtonFrame → false",
  isButtonFrame({ id: "", name: "Text", type: "TEXT" } as any), false
);

expectTrue("RECTANGLE with IMAGE fill → hasImageFill",
  hasImageFill({ id: "", name: "", type: "RECTANGLE", fills: [{ type: "IMAGE", visible: true, imageRef: "abc" }] } as any)
);
expect("RECTANGLE with SOLID fill → no image",
  hasImageFill({ id: "", name: "", type: "RECTANGLE", fills: [{ type: "SOLID" }] } as any), false
);

// ─────────────────────────────────────────────
// FigmaNodeParser tests
// ─────────────────────────────────────────────
console.log("\n── FigmaNodeParser ──────────────────────────");

const intermediate = parseFigmaNode(MOCK_FIGMA_LOGIN_SCREEN.document, LOGIN_SCREEN_NODE_ID);

expectNotNull("intermediate node found", intermediate);
expect("root kind is stack", intermediate?.kind, "stack");
expect("root name is 'Login Screen'", intermediate?.name, "Login Screen");

// Hidden node should be filtered out
const allIds = collectAllIds(intermediate!);
expect("hidden node 10:99 is excluded", allIds.includes("10:99"), false);

// Image node found
expectTrue("logo image node present", allIds.includes("10:2"));

// Button found
expectTrue("button node present", allIds.includes("10:10"));

function collectAllIds(node: typeof intermediate): string[] {
  if (!node) return [];
  return [node.id, ...node.children.flatMap(collectAllIds)];
}

// ─────────────────────────────────────────────
// Full pipeline integration test
// ─────────────────────────────────────────────
console.log("\n── Full Pipeline ─────────────────────────────");

const result = parseFigmaScreen(MOCK_FIGMA_LOGIN_SCREEN, LOGIN_SCREEN_NODE_ID);

expectTrue("pipeline returns success", result.success);

if (result.success) {
  const { dsl } = result;

  expect("version is 1.0", dsl.version, "1.0");
  expect("screenName matches", dsl.screenName, "Login Screen");
  expect("sourceNodeId matches", dsl.sourceNodeId, LOGIN_SCREEN_NODE_ID);
  expectNotNull("generatedAt is set", dsl.generatedAt);

  const root = dsl.root as DSLStackNode;
  expect("root type is VStack", root.type, "VStack");
  expect("root spacing is 24", root.spacing, 24);

  // Background color mapped to token
  expect("root background is 'background' token", root.background, "background");

  // Children present
  expectTrue("root has children", root.children.length > 0);

  // Find image node
  const imgNode = root.children.find((c) => c.type === "Image") as DSLImageNode | undefined;
  expectNotNull("logo Image node exists", imgNode);
  expect("imageRef matches", imgNode?.imageRef, "img_logo_ref_abc123");
  expect("scaleMode is fit", imgNode?.scaleMode, "fit");

  // Find header stack → text nodes
  const headerStack = root.children.find(
    (c) => c.type === "VStack" && c.name === "Header"
  ) as DSLStackNode | undefined;
  expectNotNull("Header VStack exists", headerStack);
  expect("Header spacing is 8", headerStack?.spacing, 8);

  const titleNode = headerStack?.children[0] as DSLTextNode | undefined;
  expect("title text value", titleNode?.value, "Welcome back");
  expect("title style token → title (from Heading/H2 style)", titleNode?.style, "title");
  expect("title is bold", titleNode?.bold, true);
  expect("title align is center", titleNode?.align, "center");

  const subtitleNode = headerStack?.children[1] as DSLTextNode | undefined;
  expect("subtitle text value", subtitleNode?.value, "Sign in to continue");
  expect("subtitle style → callout (16pt in mock)", subtitleNode?.style, "callout");

  // Find primary button
  const buttonNode = root.children.find((c) => c.type === "Button") as DSLButtonNode | undefined;
  expectNotNull("Button node exists", buttonNode);
  expect("button title extracted from child", buttonNode?.title, "Sign in");
  expect("button style is primary", buttonNode?.style, "primary");
  expect("button cornerRadius", buttonNode?.cornerRadius, 14);

  // Padding on root node
  expect("root padding.top", root.padding?.top, 60);
  expect("root padding.leading", root.padding?.leading, 24);

  // Spacer present
  const spacer = root.children.find((c) => c.type === "Spacer");
  expectNotNull("Spacer node present", spacer);

  // Divider present
  const divider = root.children.find((c) => c.type === "Divider");
  expectNotNull("Divider node present", divider);
}

// ── Error cases ──────────────────────────────
console.log("\n── Error handling ───────────────────────────");

const notFound = parseFigmaScreen(MOCK_FIGMA_LOGIN_SCREEN, "999:FAKE");
expect("missing nodeId → NODE_NOT_FOUND", notFound.success ? null : notFound.code, "NODE_NOT_FOUND");

const badInput = parseFigmaScreen({} as any, "10:1");
expect("missing document → INVALID_INPUT", badInput.success ? null : badInput.code, "INVALID_INPUT");

// ── Determinism test ─────────────────────────
console.log("\n── Determinism ──────────────────────────────");

const run1 = parseFigmaScreen(MOCK_FIGMA_LOGIN_SCREEN, LOGIN_SCREEN_NODE_ID);
const run2 = parseFigmaScreen(MOCK_FIGMA_LOGIN_SCREEN, LOGIN_SCREEN_NODE_ID);

if (run1.success && run2.success) {
  // Compare everything except generatedAt timestamp
  const normalize = (d: typeof run1.dsl) => ({ ...d, generatedAt: "NORMALIZED" });
  expect(
    "same input → same output (determinism)",
    JSON.stringify(normalize(run1.dsl)),
    JSON.stringify(normalize(run2.dsl))
  );
}

// ── ScreenImagesExtractor ────────────────────
console.log("\n── ScreenImagesExtractor ────────────────────");

expectTrue("matchesVersionPrefix 0.1.1 exact", matchesVersionPrefix("0.1.1", "0.1.1"));
expectTrue(
  "matchesVersionPrefix 0.1.1 prefix with suffix",
  matchesVersionPrefix("0.1.1 Splash", "0.1.1")
);
expectTrue(
  "matchesVersionPrefix rejects 0.1.10 as 0.1.1",
  !matchesVersionPrefix("0.1.10", "0.1.1")
);
const illTree: FigmaNode = {
  id: "x:1",
  name: "Screen",
  type: "FRAME",
  children: [
    { id: "x:2", name: "illustration", type: "GROUP", children: [] },
  ],
};
const ill = findIllustrationLayer(illTree);
expectTrue("findIllustrationLayer nested", ill?.id === "x:2");

const imageTree: FigmaNode = {
  id: "y:1",
  name: "0.1.2",
  type: "FRAME",
  children: [{ id: "y:2", name: "image", type: "GROUP", children: [] }],
};
const illImage = findIllustrationLayer(imageTree);
expectTrue("findIllustrationLayer names image", illImage?.id === "y:2");

expectTrue(
  "matchesIllustrationLikeName Image",
  matchesIllustrationLikeName("Image")
);
expectTrue(
  "matchesIllustrationLikeName img",
  matchesIllustrationLikeName("img")
);
expectTrue(
  "matchesIllustrationLikeName rejects foo",
  !matchesIllustrationLikeName("foo")
);

// ── figmaFileKey ──────────────────────────────
console.log("\n── figmaFileKey ──────────────────────────────");

expect(
  "parse file key from /design/ URL",
  parseFigmaFileKey(
    "https://www.figma.com/design/MLciSB0UUhP4JKE9nKiJd7/CashMate"
  ),
  "MLciSB0UUhP4JKE9nKiJd7"
);
expect(
  "parse file key raw",
  parseFigmaFileKey("AbCdEfGhIjKlMnOpQrStUv"),
  "AbCdEfGhIjKlMnOpQrStUv"
);
expect(
  "parse node-id with hyphen",
  parseNodeIdFromFigmaUrl(
    "https://www.figma.com/design/x/y?node-id=4001-642"
  ),
  "4001:642"
);
expect(
  "parse node-id encoded",
  parseNodeIdFromFigmaUrl(
    "https://www.figma.com/design/x/y?node-id=4001%3A642"
  ),
  "4001:642"
);

// ── AppStoreIconExtractor ─────────────────────
console.log("\n── AppStoreIconExtractor ─────────────────────");

expectTrue(
  "matchesAppIconLayer exact",
  matchesAppIconLayer("App Icon without alpha", "app icon without alpha")
);
expectTrue(
  "matchesAppIconLayer with extra text",
  matchesAppIconLayer("Cover / App Icon without alpha", "app icon without alpha")
);

// ── IconExtractor ─────────────────────────────
console.log("\n── IconExtractor ────────────────────────────");

const iconsSectionFlat: FigmaNode = {
  id: "1:1",
  name: "Icons",
  type: "FRAME",
  children: [
    { id: "1:2", name: "Home", type: "COMPONENT" },
    { id: "1:3", name: "Settings", type: "FRAME" },
  ],
};

const iconsSectionNested: FigmaNode = {
  id: "2:1",
  name: "Icons",
  type: "FRAME",
  children: [
    {
      id: "2:2",
      name: "icons",
      type: "GROUP",
      children: [
        { id: "2:10", name: "star", type: "VECTOR" },
        { id: "2:11", name: "heart", type: "VECTOR" },
      ],
    },
  ],
};

const iconsSectionSectionWrap: FigmaNode = {
  id: "3:1",
  name: "Icons",
  type: "FRAME",
  children: [
    {
      id: "3:2",
      name: "Library",
      type: "SECTION",
      children: [
        {
          id: "3:3",
          name: "Icons",
          type: "GROUP",
          children: [{ id: "3:10", name: "check", type: "COMPONENT" }],
        },
      ],
    },
  ],
};

const flat = collectIconNodes(iconsSectionFlat);
expect(
  "flat Icons: direct children",
  flat.map((i) => i.nodeId).sort(),
  ["1:2", "1:3"]
);

const nested = collectIconNodes(iconsSectionNested);
expect(
  "nested Icons → group icons",
  nested.map((i) => i.fileName).sort(),
  ["heart", "star"]
);

const wrapped = collectIconNodes(iconsSectionSectionWrap);
expect(
  "Icons → wrapper → group named Icons normalizes to icons",
  wrapped.map((i) => i.nodeId),
  ["3:10"]
);

const iconsSectionComponentSet: FigmaNode = {
  id: "4:1",
  name: "Icons",
  type: "FRAME",
  children: [
    {
      id: "4:2",
      name: "Glyphs",
      type: "COMPONENT_SET",
      children: [
        { id: "4:10", name: "close", type: "COMPONENT" },
        { id: "4:11", name: "menu", type: "COMPONENT" },
      ],
    },
  ],
};

const fromSet = collectIconNodes(iconsSectionComponentSet);
expect(
  "Icons → COMPONENT_SET → components",
  fromSet.map((i) => i.fileName).sort(),
  ["close", "menu"]
);

const iconsEmojiName: FigmaNode = {
  id: "5:1",
  name: "Icons",
  type: "FRAME",
  children: [{ id: "5:99", name: "⭐️", type: "COMPONENT" }],
};

const emojiIcon = collectIconNodes(iconsEmojiName);
expect(
  "emoji-only name → fileName from node id",
  emojiIcon.length === 1 && emojiIcon[0].fileName === "node_5_99",
  true
);

expect(
  "stripSharedLeadingTokens removes shared ic_ prefix",
  stripSharedLeadingTokens(["ic_home", "ic_star", "ic_settings"]).join(","),
  "home,star,settings"
);

expect(
  "stripSharedLeadingTokens single name unchanged",
  stripSharedLeadingTokens(["ic_only"]).join(","),
  "ic_only"
);

expect(
  "stripSharedLeadingTokens stops when one name has no more shared token",
  stripSharedLeadingTokens(["ic_home", "ic"]).join(","),
  "ic_home,ic"
);

const collisionIcons = [
  { nodeId: "9:1", figmaName: "IC / A", fileName: "ic_a" },
  { nodeId: "9:2", figmaName: "IC / A alt", fileName: "ic_a" },
];
applyIconFileNameShortening(collisionIcons);
expect(
  "applyIconFileNameShortening strips prefix then dedupes",
  collisionIcons.map((i) => i.fileName).sort().join(","),
  "a,a_2"
);

console.log("\n── ColorExtractor ───────────────────────────");

const colorsLayerMock: FigmaFileResponse = {
  name: "Mock",
  styles: {
    "S:c1": { key: "c1", name: "Semantic/Alert", styleType: "FILL" },
    "S:c2": { key: "c2", name: "legacy/accent/foo", styleType: "FILL" },
    "S:c3": { key: "c3", name: "Other/OnlyOutsideColors", styleType: "FILL" },
  },
  components: {},
  document: {
    id: "0:0",
    name: "Document",
    type: "DOCUMENT",
    children: [
      {
        id: "1:0",
        name: "UI Kit",
        type: "CANVAS",
        children: [
          {
            id: "2:0",
            name: "Colors",
            type: "FRAME",
            children: [
              {
                id: "2:1",
                name: "sw1",
                type: "RECTANGLE",
                fills: [
                  { type: "SOLID", visible: true, color: { r: 1, g: 0, b: 0, a: 1 } },
                ],
                styles: { fill: "S:c1" },
              },
              {
                id: "2:2",
                name: "sw2",
                type: "RECTANGLE",
                fills: [
                  { type: "SOLID", visible: true, color: { r: 0, g: 1, b: 0, a: 1 } },
                ],
                styles: { fill: "S:c2" },
              },
            ],
          },
          {
            id: "3:0",
            name: "Elsewhere",
            type: "FRAME",
            children: [
              {
                id: "3:1",
                name: "sw3",
                type: "RECTANGLE",
                fills: [
                  { type: "SOLID", visible: true, color: { r: 0, g: 0, b: 1, a: 1 } },
                ],
                styles: { fill: "S:c3" },
              },
            ],
          },
        ],
      },
    ],
  },
};

const fromColorsLayer = extractColors(colorsLayerMock, {
  colorPrefixes: ["legacy/"],
});
expect(
  "extractColors from Colors layer ignores prefix whitelist",
  fromColorsLayer.map((t) => t.figmaName).sort().join(","),
  "Semantic/Alert,legacy/accent/foo"
);

const noColorsNameMock: FigmaFileResponse = {
  ...colorsLayerMock,
  document: {
    ...colorsLayerMock.document,
    children: [
      {
        id: "1:0",
        name: "UI Kit",
        type: "CANVAS",
        children: [
          {
            id: "2:0",
            name: "Tokens",
            type: "FRAME",
            children: (colorsLayerMock.document.children![0] as FigmaNode).children![0]
              .children!,
          },
        ],
      },
    ],
  },
};
const withPrefixOnly = extractColors(noColorsNameMock, { colorPrefixes: ["Semantic/"] });
expect(
  "extractColors without Colors block applies colorPrefixes",
  withPrefixOnly.map((t) => t.styleId).join(","),
  "S:c1"
);

// ── Summary ──────────────────────────────────
console.log(`\n─────────────────────────────────────────────`);
console.log(`Tests: ${passed + failed} total  |  ✅ ${passed} passed  |  ❌ ${failed} failed`);
if (failed > 0) process.exit(1);
