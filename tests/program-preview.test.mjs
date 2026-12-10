import test from "node:test";
import assert from "node:assert/strict";
import {
  detectPreviewKind,
  extractWebBundleFromMarkdown,
  buildCombinedHtmlDocument,
  buildSvgPreviewDocument,
  buildCssPreviewDocument,
  prepareReactPreviewCode,
  buildReactPreviewDocument,
  parseCsvPreview,
} from "../lib/program-preview.js";

test("detectPreviewKind classifies web, diagram, runtime, and data languages", () => {
  assert.equal(detectPreviewKind("html", "<h1>Hi</h1>"), "html");
  assert.equal(detectPreviewKind("css", "body { color: red; }"), "css");
  assert.equal(detectPreviewKind("jsx", "export default function App() {}"), "react");
  assert.equal(detectPreviewKind("tsx", "const App = () => <div />;"), "react");
  assert.equal(detectPreviewKind("svg", "<svg></svg>"), "svg");
  assert.equal(detectPreviewKind("xml", '<svg viewBox="0 0 10 10"></svg>'), "svg");
  assert.equal(detectPreviewKind("xml", "<note><to>You</to></note>"), "");
  assert.equal(detectPreviewKind("csv", "a,b\n1,2"), "csv");
  assert.equal(detectPreviewKind("json", '{"ok":true}'), "json");
  assert.equal(detectPreviewKind("python", "print(1)"), "python");
  assert.equal(detectPreviewKind("javascript", "console.log(1)"), "js");
  assert.equal(detectPreviewKind("mermaid", "graph TD; A-->B;"), "mermaid");
});

test("extractWebBundleFromMarkdown bundles multi-block HTML, CSS, and JS snippets", () => {
  const md = [
    "Here is a counter widget:",
    "```html\n<div id=\"app\"><button id=\"btn\">0</button></div>\n```",
    "```css\n#btn { padding: 8px; }\n```",
    "```js\nlet n = 0; btn.onclick = () => btn.textContent = ++n;\n```",
  ].join("\n\n");

  const bundle = extractWebBundleFromMarkdown(md);
  assert.equal(bundle.htmlBlocks.length, 1);
  assert.equal(bundle.cssBlocks.length, 1);
  assert.equal(bundle.jsBlocks.length, 1);
  assert.equal(bundle.hasMultiFileWeb, true);

  const doc = buildCombinedHtmlDocument({
    html: bundle.combinedHtml,
    css: bundle.combinedCss,
    js: bundle.combinedJs,
    previewId: "p1",
  });
  assert.match(doc, /<!doctype html>/i);
  assert.match(doc, /#btn \{ padding: 8px; \}/);
  assert.match(doc, /btn\.onclick/);
  assert.match(doc, /chatterly-preview/);
});

test("buildCombinedHtmlDocument injects sibling CSS/JS safely into full HTML documents", () => {
  const fullHtml = "<!DOCTYPE html><html><head><title>Site</title></head><body><h1>Hi</h1></body></html>";
  const doc = buildCombinedHtmlDocument({
    html: fullHtml,
    css: "h1 { color: green; }",
    js: "console.log('</script>');",
  });
  assert.match(doc, /<style>\nh1 \{ color: green; \}\n<\/style>\n<\/head>/);
  assert.match(doc, /<\\\/script>/);
  assert.doesNotMatch(doc, /console\.log\('<\/script>'\)/);
});

test("prepareReactPreviewCode strips imports and resolves default and fallback components", () => {
  const sample1 = `
    import React, { useState } from 'react';
    export default function Counter() {
      const [n, setN] = useState(0);
      return <button onClick={() => setN(n + 1)}>{n}</button>;
    }
  `;
  const res1 = prepareReactPreviewCode(sample1);
  assert.equal(res1.componentName, "Counter");
  assert.doesNotMatch(res1.code, /^\s*import\s/m);
  assert.doesNotMatch(res1.code, /export\s+default/);

  const sample2 = `
    const Widget = () => <div className="p-4 flex bg-white">Hello</div>;
  `;
  const res2 = prepareReactPreviewCode(sample2);
  assert.equal(res2.componentName, "Widget");

  const reactDoc = buildReactPreviewDocument({ jsx: sample2, previewId: "r1" });
  assert.match(reactDoc, /tailwindcss\.com/);
  assert.match(reactDoc, /Babel\.transform/);
});

test("buildSvgPreviewDocument, buildCssPreviewDocument, and parseCsvPreview handle snippets safely", () => {
  const svgDoc = buildSvgPreviewDocument('<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/></svg>');
  assert.match(svgDoc, /<circle cx="12"/);

  const cssDoc = buildCssPreviewDocument({ css: ".card { border-radius: 12px; }" });
  assert.match(cssDoc, /class="card panel box tile"/);

  const csv = parseCsvPreview('Name,Role,Note\n"Alice, A.",Admin,"Line ""One"""\nBob,User,Ok', 50);
  assert.deepEqual(csv.headers, ["Name", "Role", "Note"]);
  assert.equal(csv.totalRows, 2);
  assert.equal(csv.rows[0][0], "Alice, A.");
  assert.equal(csv.rows[0][2], 'Line "One"');
  assert.equal(csv.truncated, false);
});
