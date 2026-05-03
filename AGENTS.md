# Project Instructions

##Purpose & context
Lindar is an iOS developer building an automated pipeline that converts Figma design data into SwiftUI code, with the goal of replacing manual design-to-code workflows. The project is TypeScript-based and developed using Cursor. Success looks like a fully automated system that handles the entire journey from Figma file → production-ready SwiftUI, eliminating manual steps like transferring colors, downloading fonts, and exporting icons.
Lindar's existing Figma files follow a consistent structure: pages include Cover, Main Design, UI Kit (Colors, Typography, Bars, Icons, Buttons, Input Fields), and Draft.
Established naming conventions critical to the pipeline:

Button frames: Button/*, Btn*, or CTA*
Text Styles: Heading/H2, Body/Default pattern
Color Styles: Colors/Primary pattern
Figma node IDs use colon separator (4001:642), not the hyphen format shown in URLs (4001-1681)
File key is extracted from the URL path segment


##Current state
Two major phases are implemented:

###Phase 1 — Figma → DSL Parser Pipeline (implemented)

Four isolated TypeScript modules: FigmaNodeParser, LayoutResolver, StyleMapper, DSLBuilder
Public API: parseFigmaScreen(figmaJson, nodeId) → DSLScreen (see index.ts); optional parseFigmaScreenFromNodesEndpoint for /files/:key/nodes responses
Entry: npm run run — loads file via API when figma.config.json (or env) provides fileKey, token, and nodeId; prints DSL JSON to stdout
Validation: manual checks against real Figma exports; API responses are cast as needed where TypeScript strict typing is awkward (e.g. response.json())

Known fixes retained in code (previously surfaced during parser hardening):
- Font size boundary off-by-one in mapFontSizeToToken (comparison operator)
- Priority in resolveTextStyle: font-size inference no longer overrides a valid named text style — resolvedFromName flag

There is no committed automated test suite in this repo; regressions are caught by exercising npm run run and real files.

###Phase 0 — Bootstrap System (implemented)

Single entry: bootstrap.ts — npm run bootstrap (interactive setup: npm run configure or bootstrap flags as wired in interactiveSetup.ts)

Delivers:
- ColorExtractor.ts — named fill styles from document tree; XcassetsExporter.ts — .colorset + Color+Tokens.swift
- TypographyExtractor.ts + exporters/SwiftTypographyExporter.ts — text styles → Font+Tokens.swift; logs PostScript names (font files are not downloaded automatically)
- IconExtractor.ts — SVG export via Figma images API into xcassets
- AppStoreIconExtractor.ts — 1024 App Store icon asset
- ScreenImagesExtractor.ts — large PNGs from Main Design into Images
- PageLocator.ts — pages by normalized name alias

Configuration: figma.config.json at figma-dsl-parser package root (token, fileKey, nodeId, paths); env overrides FIGMA_TOKEN, FIGMA_FILE_KEY, FIGMA_NODE_ID. Paths and options: xcassetsPath, swiftPath, iconsSectionName, appIconLayerName, screenImagesPngScale, colorPrefixes, etc. (see config.ts). Generated assets go to output/ (gitignored) unless paths override defaults.

On the horizon

- Install/bundle font binaries in the iOS project (pipeline lists PostScript names; obtaining and adding font files is still manual)
- Deeper automation: Lottie, extra illustration taxonomies, validation layer, SwiftUI codegen from DSL
- Optional: reintroduce a small automated test suite if the parser or bootstrap gains churn

Key learnings & principles

The only reliable free-API approach to get both color name and value from Figma is traversing the document tree for nodes with named fill styles — the styles endpoint alone does not return color values on free plans
Consistent Figma naming conventions are a prerequisite for reliable automated token mapping; establishing these conventions early prevents downstream parsing failures
Real-file runs surface issues (like TypeScript's unknown return type on response.json()) that stubs alone may miss
Isolating parser logic into small, single-responsibility modules keeps behavior understandable and safe to change

##Tools & resources

Languages/runtime: TypeScript, Node.js (installed via Homebrew)
IDE/automation: Cursor
Target platform: iOS / SwiftUI
Design tool: Figma (free plan)
Build/run: npm run check-api (Figma API smoke test), npm run bootstrap (assets + tokens), npm run run (DSL for one nodeId), npm run configure (interactive figma.config.json)

# PROJECT: Figma → SwiftUI Automation Pipeline

## Objective

Build a deterministic pipeline that converts Figma design data into production-ready SwiftUI code via an intermediate structured JSON DSL.

The system must eliminate manual UI translation from design to code.

---

## Core Architecture

Pipeline:

Figma API → Parser → UI DSL → Code Generator → SwiftUI (MVVM)

Each stage must be isolated, testable, and replaceable.

---

## Principles

1. Determinism over “AI creativity”
   - Same input must always produce the same output

2. Data-first approach
   - UI is treated as structured data, not visual interpretation

3. Strict layering
   - No stage should leak responsibility into another

4. Controlled abstraction
   - Use predefined UI components, not raw SwiftUI everywhere

5. 80/20 coverage
   - Focus on typical mobile layouts
   - Ignore rare edge cases initially

---

## Modules

### 1. Figma Integration Layer

Responsibility:
- Fetch raw JSON via Figma API

Rules:
- No transformation logic here
- No business logic
- Just data retrieval

---

### 2. Parser Layer

Responsibility:
- Convert raw Figma JSON into normalized internal representation

Includes:
- Node filtering
- Tree traversal
- Basic data extraction

Output:
- Intermediate structured nodes (NOT final DSL yet)

---

### 3. Layout Resolver

Responsibility:
- Convert Figma layout concepts into UI layout model

Mapping:
- VERTICAL → VStack
- HORIZONTAL → HStack
- none → ZStack / absolute

Must:
- infer hierarchy correctly
- normalize spacing/padding

---

### 4. Style System Mapper

Responsibility:
- Convert raw styles into design tokens

Rules:
- No raw font sizes in final output
- Map to semantic tokens (title, body, caption)
- Colors → named tokens

---

### 5. DSL Builder

Responsibility:
- Produce final UI DSL JSON

Requirements:
- recursive structure
- minimal and clean
- no Figma-specific fields

---

### 6. Code Generator (future phase)

Responsibility:
- Convert DSL → SwiftUI

Constraints:
- Must use predefined components (AppText, PrimaryButton, etc.)
- Must follow MVVM

---

## UI DSL Specification (v1)

Supported elements:

- VStack
- HStack
- ZStack
- Text
- Image
- Button
- Container

Required properties:

- type
- children (if container)
- spacing (if stack)
- padding
- style (token-based)

---

## Non-Goals (IMPORTANT)

- Pixel-perfect reproduction
- Full Figma feature support
- Complex animations
- Business logic generation
- Navigation flow generation (for now)

---

## Input Requirements (Design Side)

To ensure pipeline stability:

- Use Auto Layout ONLY
- No absolute positioning unless necessary
- Use consistent spacing
- Use text styles (no random font sizes)
- Use color styles (tokens)

Designs that violate this will produce degraded output.

---

## Testing Strategy

Current practice: manual validation — npm run bootstrap and npm run run against production-like Figma files; compare DSL JSON and asset output.

When extending the parser or bootstrap, prefer:

- occasional targeted scripts or checks against saved Figma JSON fixtures
- golden rule: same input → identical JSON output (once a baseline is established)

A full unit/snapshot test harness is optional and not present in the tree today.

---

## Iteration Plan

Phase 1:
- Basic parser (Text + simple stacks)

Phase 2:
- Full layout support (nested stacks)

Phase 3:
- Style mapping

Phase 4:
- DSL stabilization

Phase 5:
- SwiftUI generator

---

## Definition of Done

System can:

- take a Figma screen
- produce DSL JSON
- generate SwiftUI screen
- require only minor manual fixes

---

## Key Risk

Garbage input from design → garbage output

Mitigation:
- enforce design rules
- introduce validation layer later

---

## Long-Term Vision

- Multi-agent pipeline
- Automatic PR generation
- Full MVP generation from Figma + spec

---

## Instruction for all agents

- Do NOT skip layers
- Do NOT mix parsing with generation
- Do NOT introduce randomness
- Always prefer explicit mapping over inference
- Keep output minimal and structured