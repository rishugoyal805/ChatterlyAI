import test from "node:test";
import assert from "node:assert/strict";
import {
  detectPreviewKind,
  extractWebBundleFromMarkdown,
  sanitizePreviewHtml,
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

test("sanitizePreviewHtml blocks meta-refresh redirects, nested frames, and local 404 assets", () => {
  const nasty = `
    <head>
      <base href="https://evil.example/" />
      <meta http-equiv="refresh" content="0;url=/dashboard" />
      <link rel="stylesheet" href="styles.css" />
      <link rel="stylesheet" href="https://cdn.example.com/app.css" />
    </head>
    <body>
      <iframe src="/ask-doubt"></iframe>
      <script src="app.js"></script>
      <script src="https://cdn.example.com/lib.js"></script>
    </body>
  `;
  const cleaned = sanitizePreviewHtml(nasty);
  assert.doesNotMatch(cleaned, /http-equiv\s*=\s*["']?refresh/i);
  assert.doesNotMatch(cleaned, /<base\b/i);
  assert.doesNotMatch(cleaned, /href="styles\.css"/i);
  assert.match(cleaned, /https:\/\/cdn\.example\.com\/app\.css/);
  assert.doesNotMatch(cleaned, /src="app\.js"/i);
  assert.match(cleaned, /https:\/\/cdn\.example\.com\/lib\.js/);
  assert.match(cleaned, /src="about:blank"/i);
  assert.doesNotMatch(cleaned, /src="\/ask-doubt"/i);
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
  assert.match(doc, /<base href="about:blank"/i);
  assert.match(doc, /frame-src 'none'/i);
  assert.match(doc, /#btn \{ padding: 8px; \}/);
  assert.match(doc, /btn\.onclick/);
  assert.match(doc, /Form submitted in sandbox/);
  assert.match(doc, /Navigation prevented in sandbox/);
});

test("buildCombinedHtmlDocument injects isolation headers and escapes scripts cleanly", () => {
  const fullHtml =
    '<!DOCTYPE html><html><head><title>Login</title></head><body><form><a href="/login">Go</a><button type="submit">Login</button></form></body></html>';
  const doc = buildCombinedHtmlDocument({
    html: fullHtml,
    css: "h1 { color: green; }",
    js: "console.log('</script>');",
  });
  assert.match(doc, /<base href="about:blank" target="_self" \/>/);
  assert.match(doc, /<style>\nh1 \{ color: green; \}\n<\/style>\n<\/head>/);
  assert.match(doc, /<\\\/script>/);
  assert.doesNotMatch(doc, /console\.log\('<\/script>'\)/);
});

test("prepareReactPreviewCode strips imports, stubs icon components, and resolves defaults", () => {
  const sample1 = `
    import React, { useState } from 'react';
    import { Mail, Lock as LockIcon } from 'lucide-react';
    export default function LoginForm() {
      const [email, setEmail] = useState('');
      return <div><Mail size={16} /><LockIcon /><input value={email} onChange={(e) => setEmail(e.target.value)} /></div>;
    }
  `;
  const res1 = prepareReactPreviewCode(sample1);
  assert.equal(res1.componentName, "LoginForm");
  assert.deepEqual(res1.iconNames, ["Mail", "LockIcon"]);
  assert.doesNotMatch(res1.code, /^\s*import\s/m);
  assert.doesNotMatch(res1.code, /export\s+default/);

  const reactDoc = buildReactPreviewDocument({ jsx: sample1, previewId: "r1" });
  assert.match(reactDoc, /<base href="about:blank"/);
  assert.match(reactDoc, /const Mail =/);
  assert.match(reactDoc, /const LockIcon =/);
  assert.match(reactDoc, /Babel\.transform/);
});

test("buildSvgPreviewDocument, buildCssPreviewDocument, and parseCsvPreview handle edge cases safely", () => {
  const svgDoc = buildSvgPreviewDocument(
    '<svg viewBox="0 0 24 24" onload="alert(1)"><script>alert(1)</script><circle cx="12" cy="12" r="10"/></svg>'
  );
  assert.match(svgDoc, /<circle cx="12"/);
  assert.doesNotMatch(svgDoc, /<script>/i);
  assert.doesNotMatch(svgDoc, /onload=/i);

  const loginCssDoc = buildCssPreviewDocument({ css: ".login-container input { width: 100%; }" });
  assert.match(loginCssDoc, /<form class="login-container/);

  const cardCssDoc = buildCssPreviewDocument({ css: ".card { border-radius: 12px; }" });
  assert.match(cardCssDoc, /class="card panel box tile"/);

  const csv = parseCsvPreview('Name,Role,Note\n"Alice, A.",Admin,"Line ""One"""\nBob,User,Ok', 50);
  assert.deepEqual(csv.headers, ["Name", "Role", "Note"]);
  assert.equal(csv.totalRows, 2);
  assert.equal(csv.rows[0][0], "Alice, A.");
  assert.equal(csv.rows[0][2], 'Line "One"');
  assert.equal(csv.truncated, false);
});
