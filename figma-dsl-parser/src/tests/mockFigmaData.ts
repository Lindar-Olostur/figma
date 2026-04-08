// ─────────────────────────────────────────────
// Mock Figma JSON — "Login Screen"
//
// Represents a typical mobile login screen with:
//   - Logo image
//   - Title + subtitle text
//   - Email + password fields (represented as frames)
//   - Primary CTA button
//   - Text link
//
// This JSON simulates what Figma GET /v1/files/:key returns.
// ─────────────────────────────────────────────

import type { FigmaFileResponse } from "../types/figma.types";

export const MOCK_FIGMA_LOGIN_SCREEN: FigmaFileResponse = {
  name: "MyApp Design System",
  styles: {
    // Text styles
    "S:abc001": { key: "abc001", name: "Heading/H2", styleType: "TEXT" },
    "S:abc002": { key: "abc002", name: "Body/Default", styleType: "TEXT" },
    "S:abc003": { key: "abc003", name: "Caption/Default", styleType: "TEXT" },
    "S:abc004": { key: "abc004", name: "Label/Large", styleType: "TEXT" },
    // Color styles
    "S:col001": { key: "col001", name: "Colors/Primary", styleType: "FILL" },
    "S:col002": { key: "col002", name: "Colors/Background", styleType: "FILL" },
    "S:col003": { key: "col003", name: "Colors/Secondary", styleType: "FILL" },
    "S:col004": { key: "col004", name: "Colors/On Background", styleType: "FILL" },
  },
  components: {},
  document: {
    id: "0:0",
    name: "Document",
    type: "DOCUMENT",
    children: [
      {
        id: "1:0",
        name: "iOS",
        type: "CANVAS",
        children: [
          // ── Screen root ──
          {
            id: "10:1",
            name: "Login Screen",
            type: "FRAME",
            layoutMode: "VERTICAL",
            itemSpacing: 24,
            paddingTop: 60,
            paddingBottom: 40,
            paddingLeft: 24,
            paddingRight: 24,
            absoluteBoundingBox: { x: 0, y: 0, width: 390, height: 844 },
            fills: [
              {
                type: "SOLID",
                visible: true,
                color: { r: 1, g: 1, b: 1, a: 1 },
              },
            ],
            styles: { fill: "S:col002" },
            children: [

              // ── Logo ──
              {
                id: "10:2",
                name: "Logo",
                type: "RECTANGLE",
                absoluteBoundingBox: { x: 155, y: 80, width: 80, height: 80 },
                fills: [
                  {
                    type: "IMAGE",
                    visible: true,
                    imageRef: "img_logo_ref_abc123",
                    scaleMode: "FIT",
                  },
                ],
              },

              // ── Header text group ──
              {
                id: "10:3",
                name: "Header",
                type: "FRAME",
                layoutMode: "VERTICAL",
                itemSpacing: 8,
                paddingTop: 0,
                paddingBottom: 0,
                paddingLeft: 0,
                paddingRight: 0,
                fills: [],
                children: [
                  {
                    id: "10:4",
                    name: "Title",
                    type: "TEXT",
                    characters: "Welcome back",
                    fills: [
                      {
                        type: "SOLID",
                        visible: true,
                        color: { r: 0.1, g: 0.1, b: 0.1, a: 1 },
                      },
                    ],
                    styles: { text: "S:abc001", fill: "S:col004" },
                    style: {
                      fontFamily: "Inter",
                      fontSize: 28,
                      fontWeight: 700,
                      textAlignHorizontal: "CENTER",
                    },
                  },
                  {
                    id: "10:5",
                    name: "Subtitle",
                    type: "TEXT",
                    characters: "Sign in to continue",
                    fills: [
                      {
                        type: "SOLID",
                        visible: true,
                        color: { r: 0.45, g: 0.45, b: 0.45, a: 1 },
                      },
                    ],
                    styles: { text: "S:abc002" },
                    style: {
                      fontFamily: "Inter",
                      fontSize: 16,
                      fontWeight: 400,
                      textAlignHorizontal: "CENTER",
                    },
                  },
                ],
              },

              // ── Form fields group ──
              {
                id: "10:6",
                name: "Form",
                type: "FRAME",
                layoutMode: "VERTICAL",
                itemSpacing: 16,
                paddingTop: 0,
                paddingBottom: 0,
                paddingLeft: 0,
                paddingRight: 0,
                fills: [],
                children: [
                  // Email field
                  {
                    id: "10:7",
                    name: "Input/Email",
                    type: "FRAME",
                    layoutMode: "HORIZONTAL",
                    itemSpacing: 8,
                    paddingTop: 14,
                    paddingBottom: 14,
                    paddingLeft: 16,
                    paddingRight: 16,
                    cornerRadius: 12,
                    fills: [
                      {
                        type: "SOLID",
                        visible: true,
                        color: { r: 0.96, g: 0.96, b: 0.97, a: 1 },
                      },
                    ],
                    children: [
                      {
                        id: "10:7a",
                        name: "EmailLabel",
                        type: "TEXT",
                        characters: "Email address",
                        fills: [
                          {
                            type: "SOLID",
                            visible: true,
                            color: { r: 0.6, g: 0.6, b: 0.6, a: 1 },
                          },
                        ],
                        styles: { text: "S:abc002" },
                        style: {
                          fontFamily: "Inter",
                          fontSize: 16,
                          fontWeight: 400,
                          textAlignHorizontal: "LEFT",
                        },
                      },
                    ],
                  },
                  // Password field
                  {
                    id: "10:8",
                    name: "Input/Password",
                    type: "FRAME",
                    layoutMode: "HORIZONTAL",
                    itemSpacing: 8,
                    paddingTop: 14,
                    paddingBottom: 14,
                    paddingLeft: 16,
                    paddingRight: 16,
                    cornerRadius: 12,
                    fills: [
                      {
                        type: "SOLID",
                        visible: true,
                        color: { r: 0.96, g: 0.96, b: 0.97, a: 1 },
                      },
                    ],
                    children: [
                      {
                        id: "10:8a",
                        name: "PasswordLabel",
                        type: "TEXT",
                        characters: "Password",
                        fills: [
                          {
                            type: "SOLID",
                            visible: true,
                            color: { r: 0.6, g: 0.6, b: 0.6, a: 1 },
                          },
                        ],
                        styles: { text: "S:abc002" },
                        style: {
                          fontFamily: "Inter",
                          fontSize: 16,
                          fontWeight: 400,
                          textAlignHorizontal: "LEFT",
                        },
                      },
                    ],
                  },
                ],
              },

              // ── Spacer ──
              {
                id: "10:9",
                name: "Spacer",
                type: "FRAME",
                layoutMode: "VERTICAL",
                fills: [],
                children: [],
              },

              // ── Primary CTA button ──
              {
                id: "10:10",
                name: "Button/Primary",
                type: "FRAME",
                layoutMode: "HORIZONTAL",
                itemSpacing: 8,
                paddingTop: 16,
                paddingBottom: 16,
                paddingLeft: 24,
                paddingRight: 24,
                cornerRadius: 14,
                fills: [
                  {
                    type: "SOLID",
                    visible: true,
                    color: { r: 0.22, g: 0.44, b: 1, a: 1 },
                  },
                ],
                styles: { fill: "S:col001" },
                children: [
                  {
                    id: "10:10a",
                    name: "ButtonLabel",
                    type: "TEXT",
                    characters: "Sign in",
                    fills: [
                      {
                        type: "SOLID",
                        visible: true,
                        color: { r: 1, g: 1, b: 1, a: 1 },
                      },
                    ],
                    style: {
                      fontFamily: "Inter",
                      fontSize: 17,
                      fontWeight: 600,
                      textAlignHorizontal: "CENTER",
                    },
                  },
                ],
              },

              // ── Divider ──
              {
                id: "10:11",
                name: "Divider",
                type: "RECTANGLE",
                absoluteBoundingBox: { x: 24, y: 700, width: 342, height: 1 },
                fills: [
                  {
                    type: "SOLID",
                    visible: true,
                    color: { r: 0.87, g: 0.87, b: 0.89, a: 1 },
                  },
                ],
              },

              // ── Forgot password link ──
              {
                id: "10:12",
                name: "ForgotPasswordLink",
                type: "TEXT",
                characters: "Forgot password?",
                fills: [
                  {
                    type: "SOLID",
                    visible: true,
                    color: { r: 0.22, g: 0.44, b: 1, a: 1 },
                  },
                ],
                styles: { text: "S:abc004", fill: "S:col001" },
                style: {
                  fontFamily: "Inter",
                  fontSize: 15,
                  fontWeight: 500,
                  textAlignHorizontal: "CENTER",
                },
              },

              // ── Invisible/hidden element — should be ignored ──
              {
                id: "10:99",
                name: "HiddenAnnotation",
                type: "TEXT",
                visible: false,
                characters: "Dev note: update copy",
                fills: [],
                style: { fontSize: 12 },
              },
            ],
          },
        ],
      },
    ],
  },
};

export const LOGIN_SCREEN_NODE_ID = "10:1";
