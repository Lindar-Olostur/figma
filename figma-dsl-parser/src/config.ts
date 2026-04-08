import * as fs from "fs";
import * as path from "path";

const configPath = path.resolve(__dirname, "../figma.config.json");

if (!fs.existsSync(configPath)) {
  console.error("❌ Файл figma.config.json не найден в корне проекта");
  process.exit(1);
}

const raw = JSON.parse(fs.readFileSync(configPath, "utf-8"));

export const CONFIG = {
  figmaToken:        raw.figmaToken        ?? "",
  fileKey:           raw.fileKey           ?? "",
  nodeId:            raw.nodeId            ?? "",
  xcassetsPath:      raw.xcassetsPath      || "./output/Assets.xcassets",
  swiftPath:         raw.swiftPath         || "./output/Sources/Tokens/Color+Tokens.swift",
  colorPrefixes:     (raw.colorPrefixes    as string[]) ?? [],
  fontFamilies:      (raw.fontFamilies     as string[]) ?? [],
  iconsSectionName:  raw.iconsSectionName  ?? "Icons",
};
