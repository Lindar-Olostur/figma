import * as fs from "fs";
import * as path from "path";

export const CONFIG_PATH = path.resolve(__dirname, "../figma.config.json");

export interface FigmaParserConfig {
  figmaToken: string;
  fileKey: string;
  nodeId: string;
  xcassetsPath: string;
  swiftPath: string;
  colorPrefixes: string[];
  fontFamilies: string[];
  iconsSectionName: string;
  appIconLayerName: string;
  screenImagesPngScale: number;
}

function readRaw(): Record<string, unknown> {
  if (!fs.existsSync(CONFIG_PATH)) {
    return {};
  }
  return JSON.parse(fs.readFileSync(CONFIG_PATH, "utf-8")) as Record<string, unknown>;
}

function buildConfig(raw: Record<string, unknown>): FigmaParserConfig {
  return {
    figmaToken:
      String(raw.figmaToken ?? process.env.FIGMA_TOKEN ?? "").trim(),
    fileKey:
      String(raw.fileKey ?? process.env.FIGMA_FILE_KEY ?? "").trim(),
    nodeId: String(
      raw.nodeId ?? process.env.FIGMA_NODE_ID ?? ""
    ).trim(),
    xcassetsPath:
      String(raw.xcassetsPath ?? "").trim() || "./output/Assets.xcassets",
    swiftPath:
      String(raw.swiftPath ?? "").trim() ||
      "./output/Sources/Tokens/Color+Tokens.swift",
    colorPrefixes: (raw.colorPrefixes as string[]) ?? [],
    fontFamilies: (raw.fontFamilies as string[]) ?? [],
    iconsSectionName: String(raw.iconsSectionName ?? "").trim() || "Icons",
    appIconLayerName:
      String(raw.appIconLayerName ?? "").trim() || "app icon without alpha",
    screenImagesPngScale:
      typeof raw.screenImagesPngScale === "number"
        ? raw.screenImagesPngScale
        : Number(raw.screenImagesPngScale) || 2,
  };
}

export function loadConfig(): FigmaParserConfig {
  return buildConfig(readRaw());
}

export const CONFIG: FigmaParserConfig = loadConfig();

export function reloadConfig(): void {
  const next = loadConfig();
  Object.assign(CONFIG, next);
}

export function writeConfigFile(
  updates: Record<string, unknown>
): void {
  const raw = fs.existsSync(CONFIG_PATH) ? readRaw() : {};
  const merged = { ...raw, ...updates };
  fs.writeFileSync(
    CONFIG_PATH,
    `${JSON.stringify(merged, null, 2)}\n`,
    "utf-8"
  );
  reloadConfig();
}
