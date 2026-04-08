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
###Phase 1 — Figma → DSL Parser Pipeline (complete with tests):

Four isolated TypeScript modules: FigmaNodeParser, LayoutResolver, StyleMapper, DSLBuilder
Public API: parseFigmaScreen(figmaJson, nodeId) → DSLScreen
Validated against a real Figma file; response.json() cast to any to resolve TypeScript strict typing issue
66 unit tests written; two bugs caught and fixed:

Font size boundary off-by-one in mapFontSizeToToken (corrected comparison operator)
Priority logic error in resolveTextStyle where font-size inference could override a valid named style resolving to "body" — fixed via resolvedFromName boolean flag



###Phase 0 — Bootstrap System (first piece implemented):

ColorExtractor.ts: traverses Figma document tree to extract named fill styles with RGBA values (reliable free-API approach)
XcassetsExporter.ts: writes .colorset folders with Contents.json in sRGB format; generates Color+Tokens.swift extension
PageLocator.ts: finds pages by normalized name alias
bootstrap.ts: entry point using env vars (FIGMA_TOKEN, FIGMA_FILE_KEY, XCASSETS_PATH, SWIFT_PATH), run via npm run bootstrap


On the horizon
Phase 0 Bootstrap is partially complete — colors are handled, but the manual workflow also involves:

Font downloading
Icon export
Illustration and asset downloads (launch screen, onboarding, paywalls, empty states, Lottie animations)

These asset categories are natural next targets for automation within the bootstrap system.

Key learnings & principles

The only reliable free-API approach to get both color name and value from Figma is traversing the document tree for nodes with named fill styles — the styles endpoint alone does not return color values on free plans
Consistent Figma naming conventions are a prerequisite for reliable automated token mapping; establishing these conventions early prevents downstream parsing failures
Real-file testing surfaces issues (like TypeScript's unknown return type on response.json()) not caught by mock data
Isolating parser logic into small, single-responsibility modules makes unit testing and bug isolation tractable


##Tools & resources

Languages/runtime: TypeScript, Node.js (installed via Homebrew)
IDE/automation: Cursor
Target platform: iOS / SwiftUI
Design tool: Figma (free plan)
Build/run: npm run bootstrap for Phase 0 entry point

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

Each module must have:

- unit tests with mocked Figma JSON
- snapshot tests for DSL output

Golden rule:
Same input → identical JSON output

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