/**
 * Client-side utilities for building isolated sandboxed previews of AI-generated
 * websites (HTML/CSS/JS bundles), React/JSX components, SVGs, standalone CSS,
 * and structured CSV/JSON data — with zero server/free-tier overhead.
 */

const FENCE_RE = /```([a-zA-Z0-9_-]*)[ \t]*\r?\n([\s\S]*?)```/g;

export function detectPreviewKind(lang = "", codeText = "") {
  const normalized = String(lang || "").trim().toLowerCase();
  const body = String(codeText || "").trim();

  if (normalized === "html" || normalized === "htm") return "html";
  if (normalized === "svg" || (normalized === "xml" && /<svg[\s>]/i.test(body))) {
    return "svg";
  }
  if (normalized === "css") return "css";
  if (normalized === "jsx" || normalized === "tsx" || normalized === "react") {
    return "react";
  }
  if (normalized === "mermaid") return "mermaid";
  if (normalized === "js" || normalized === "javascript") return "js";
  if (normalized === "python" || normalized === "py") return "python";
  if (normalized === "csv") return "csv";
  if (normalized === "json") return "json";
  return "";
}

export function extractWebBundleFromMarkdown(markdown = "") {
  const htmlBlocks = [];
  const cssBlocks = [];
  const jsBlocks = [];
  const reactBlocks = [];
  const svgBlocks = [];

  const text = String(markdown || "");
  FENCE_RE.lastIndex = 0;
  let match;
  while ((match = FENCE_RE.exec(text)) !== null) {
    const lang = match[1] || "";
    const code = (match[2] || "").trim();
    if (!code) continue;
    const kind = detectPreviewKind(lang, code);
    if (kind === "html") htmlBlocks.push(code);
    else if (kind === "css") cssBlocks.push(code);
    else if (kind === "js") jsBlocks.push(code);
    else if (kind === "react") reactBlocks.push(code);
    else if (kind === "svg") svgBlocks.push(code);
  }

  // Prefer full HTML document if multiple HTML snippets appear in one explanation
  const primaryHtml =
    htmlBlocks.find((b) => /<!doctype|<html[\s>]/i.test(b)) ||
    htmlBlocks[htmlBlocks.length - 1] ||
    "";

  return {
    htmlBlocks,
    cssBlocks,
    jsBlocks,
    reactBlocks,
    svgBlocks,
    combinedHtml: primaryHtml || htmlBlocks.join("\n"),
    combinedCss: cssBlocks.join("\n\n"),
    combinedJs: jsBlocks.join("\n\n"),
    hasMultiFileWeb:
      htmlBlocks.length > 0 && (cssBlocks.length > 0 || jsBlocks.length > 0),
  };
}

function escapeInlineScriptContent(js = "") {
  return String(js).replace(/<\/script/gi, "<\\/script");
}

function escapeInlineStyleContent(css = "") {
  return String(css).replace(/<\/style/gi, "<\\/style");
}

function isExternalAssetUrl(url = "") {
  const val = String(url || "").trim();
  return /^(https?:\/\/|\/\/|data:|blob:)/i.test(val);
}

/**
 * Prevents AI-generated HTML from accidentally loading or redirecting to
 * ChatterlyAI's parent routes inside the preview iframe.
 */
export function sanitizePreviewHtml(rawHtml = "") {
  let html = String(rawHtml || "");

  // Strip <meta http-equiv="refresh"> and untrusted <base> tags
  html = html.replace(/<meta\b[^>]*http-equiv\s*=\s*["']?refresh["']?[^>]*>/gi, "");
  html = html.replace(/<base\b[^>]*>/gi, "");

  // Neutralize nested frames/objects so generated snippets cannot embed the host app
  html = html.replace(
    /<(iframe|frame|object|embed)\b([^>]*)>/gi,
    (_m, tag, attrs) => {
      const cleaned = attrs
        .replace(/\bsrc\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, 'src="about:blank"')
        .replace(/\bdata\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, 'data="about:blank"');
      return `<${tag}${cleaned}>`;
    }
  );

  // Strip local relative stylesheet links & script src references (e.g. style.css / app.js)
  // that would 404 against the Next.js server and fail inside srcdoc
  html = html.replace(
    /<link\b([^>]*\brel\s*=\s*["']?stylesheet["']?[^>]*)>/gi,
    (full, attrs) => {
      const hrefMatch = attrs.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const href = hrefMatch?.[1] || hrefMatch?.[2] || hrefMatch?.[3] || "";
      return isExternalAssetUrl(href) ? full : "";
    }
  );
  html = html.replace(
    /<script\b([^>]*\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*)>\s*<\/script>/gi,
    (full, _attrs, q1, q2, q3) => {
      const src = q1 || q2 || q3 || "";
      return isExternalAssetUrl(src) ? full : "";
    }
  );

  return html;
}

export function buildPreviewBridgeScript(previewId = "") {
  const safeId = JSON.stringify(String(previewId || "chatterly"));
  return `(function(){
    var PID = ${safeId};
    function fmt(v){
      try {
        if (v instanceof Error) return v.stack || v.message || String(v);
        return typeof v === "object" && v !== null ? JSON.stringify(v, null, 2) : String(v);
      } catch(e) { return String(v); }
    }
    function emit(level, args){
      try {
        var msg = Array.prototype.slice.call(args).map(fmt).join(" ");
        parent.postMessage({ source: "chatterly-preview", previewId: PID, level: level, text: msg }, "*");
      } catch(e) {}
    }
    var origLog = console.log, origWarn = console.warn, origErr = console.error;
    console.log = function(){ emit("log", arguments); if (origLog) origLog.apply(console, arguments); };
    console.warn = function(){ emit("warn", arguments); if (origWarn) origWarn.apply(console, arguments); };
    console.error = function(){ emit("error", arguments); if (origErr) origErr.apply(console, arguments); };
    window.addEventListener("error", function(ev){
      emit("error", [ev && (ev.message || (ev.error && ev.error.message)) || "Runtime error"]);
    });
    window.addEventListener("unhandledrejection", function(ev){
      emit("error", ["Unhandled promise rejection:", ev && ev.reason]);
    });
    // Prevent anchor clicks inside about:srcdoc from navigating to parent app routes
    document.addEventListener("click", function(ev){
      if (ev.defaultPrevented) return;
      var target = ev.target && ev.target.closest ? ev.target.closest("a[href]") : null;
      if (!target) return;
      var rawHref = (target.getAttribute("href") || "").trim();
      if (rawHref.charAt(0) === "#") {
        ev.preventDefault();
        if (rawHref.length > 1) {
          var id = rawHref.slice(1);
          var el = document.getElementById(id) || document.querySelector('[name="' + id.replace(/"/g, '\\"') + '"]');
          if (el && el.scrollIntoView) el.scrollIntoView({ behavior: "smooth" });
        }
        return;
      }
      ev.preventDefault();
      if (!/^javascript:\\s*void/i.test(rawHref)) {
        emit("log", ["Navigation prevented in sandbox:", rawHref || "(empty link)"]);
      }
    }, false);
    // Prevent unhandled form submissions from reloading or navigating to host routes
    document.addEventListener("submit", function(ev){
      if (ev.defaultPrevented) return;
      ev.preventDefault();
      var summary = [];
      try {
        var elements = ev.target && ev.target.elements ? ev.target.elements : [];
        for (var i = 0; i < elements.length; i++) {
          var field = elements[i];
          if (!field.name) continue;
          var val = field.type === "password" ? "••••" : (field.value || "");
          summary.push(field.name + "=" + val);
        }
      } catch(e) {}
      emit("log", ["Form submitted in sandbox" + (summary.length ? ": " + summary.join(", ") : "")]);
    }, false);
  })();`;
}

export function buildCombinedHtmlDocument({
  html = "",
  css = "",
  js = "",
  previewId = "",
} = {}) {
  const rawHtml = sanitizePreviewHtml(String(html || "").trim());
  const rawCss = String(css || "").trim();
  const rawJs = String(js || "").trim();

  const safetyMeta = `<base href="about:blank" target="_self" />
<meta http-equiv="Content-Security-Policy" content="frame-src 'none'; form-action 'none'; object-src 'none';" />`;
  const bridgeTag = `<script>${buildPreviewBridgeScript(previewId)}</script>`;
  const styleTag = rawCss
    ? `<style>\n${escapeInlineStyleContent(rawCss)}\n</style>`
    : "";
  const scriptTag = rawJs
    ? `<script>\n${escapeInlineScriptContent(rawJs)}\n</script>`
    : "";

  if (/<!doctype|<html[\s>]/i.test(rawHtml)) {
    let doc = rawHtml;
    const headTop = `${safetyMeta}\n${bridgeTag}`;
    if (/<head[^>]*>/i.test(doc)) {
      doc = doc.replace(/<head([^>]*)>/i, `<head$1>\n${headTop}`);
    } else if (/<html[^>]*>/i.test(doc)) {
      doc = doc.replace(/<html([^>]*)>/i, `<html$1>\n<head>\n${headTop}\n</head>`);
    } else {
      doc = `${headTop}\n${doc}`;
    }

    if (styleTag) {
      if (/<\/head>/i.test(doc)) {
        doc = doc.replace(/<\/head>/i, `${styleTag}\n</head>`);
      } else {
        doc = `${styleTag}\n${doc}`;
      }
    }
    if (scriptTag) {
      if (/<\/body>/i.test(doc)) {
        doc = doc.replace(/<\/body>/i, `${scriptTag}\n</body>`);
      } else {
        doc = `${doc}\n${scriptTag}`;
      }
    }
    return doc;
  }

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
${safetyMeta}
${bridgeTag}
<style>
  *, *::before, *::after { box-sizing: border-box; }
  html, body { min-height: 100%; }
  body { margin: 0; padding: 20px; font-family: system-ui, -apple-system, sans-serif; color: #111827; background: #ffffff; line-height: 1.5; }
</style>
${styleTag}
</head>
<body>
${rawHtml}
${scriptTag}
</body>
</html>`;
}

export function buildSvgPreviewDocument(svgCode = "") {
  const sanitized = String(svgCode || "")
    .trim()
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<base href="about:blank" />
<style>
  html, body { margin: 0; padding: 24px; min-height: 100%; display: flex; align-items: center; justify-content: center; background: #faf8f4; }
  svg { max-width: 100%; max-height: 82vh; height: auto; }
</style>
</head>
<body>
${sanitized}
</body>
</html>`;
}

export function buildCssPreviewDocument({ css = "", previewId = "" } = {}) {
  const rawCss = String(css || "");
  const snippetParts = [];

  if (/\bform\b|\binput\b|\.login\b|\.auth/i.test(rawCss)) {
    snippetParts.push(
      `<form class="login-container auth-card card"><h2 style="margin-top:0">Login Preview</h2><label>Email</label><input type="email" placeholder="you@example.com" /><label>Password</label><input type="password" placeholder="Password" /><button class="btn primary" type="submit">Sign In</button></form>`
    );
  } else if (/\.(card|panel|box|tile)\b/i.test(rawCss)) {
    snippetParts.push(
      `<div class="card panel box tile"><h2>Preview Card</h2><p>Styled cleanly with your generated CSS.</p><button class="btn primary">Action</button></div>`
    );
  } else if (/\.(loader|spinner)\b/i.test(rawCss)) {
    snippetParts.push(`<div class="loader spinner" aria-label="Loading"></div>`);
  } else {
    snippetParts.push(
      `<div class="container wrapper">\n  <header class="navbar header">Header / Nav</header>\n  <main class="content">\n    <h1>Heading Preview</h1>\n    <p>Paragraph text rendered with your stylesheet.</p>\n    <button class="btn button">Button</button>\n    <span class="badge tag">Badge</span>\n  </main>\n</div>`
    );
  }

  return buildCombinedHtmlDocument({
    html: snippetParts.join("\n"),
    css: rawCss,
    previewId,
  });
}

export function prepareReactPreviewCode(rawCode = "") {
  let code = String(rawCode || "").trim();

  // Capture icon/symbol imports from icon libraries so stub components prevent ReferenceError
  const iconNames = new Set();
  code = code.replace(
    /^\s*import\s+(?:([\w$]+)\s*,\s*)?(?:\{\s*([^}]+)\s*\})?\s*from\s+['"](lucide-react|react-icons(?:\/[^'"]+)?)['"]\s*;?\s*$/gm,
    (_m, defName, namedGroup) => {
      if (defName) iconNames.add(defName.trim());
      if (namedGroup) {
        namedGroup.split(",").forEach((item) => {
          const aliasMatch = item.trim().match(/(?:[\w$]+\s+as\s+)?([A-Za-z_$][\w$]*)$/);
          if (aliasMatch) iconNames.add(aliasMatch[1]);
        });
      }
      return "";
    }
  );

  // Strip remaining ES module imports safely.
  code = code.replace(
    /^\s*import\s+(?:[\s\S]*?\s+from\s+)?['"][^'"]+['"]\s*;?\s*$/gm,
    ""
  );

  let exportedName = "";
  const defaultFnMatch = code.match(
    /export\s+default\s+(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/
  );
  const defaultClassMatch = code.match(/export\s+default\s+class\s+([A-Za-z_$][\w$]*)/);
  const defaultVarMatch = code.match(/export\s+default\s+([A-Za-z_$][\w$]*)\s*;?/);

  if (defaultFnMatch) {
    exportedName = defaultFnMatch[1];
    code = code.replace(/export\s+default\s+(?:async\s+)?function\s+/, "function ");
  } else if (defaultClassMatch) {
    exportedName = defaultClassMatch[1];
    code = code.replace(/export\s+default\s+class\s+/, "class ");
  } else if (/export\s+default\s+/.test(code)) {
    if (defaultVarMatch && !/^(function|class|\(|async)/.test(defaultVarMatch[1])) {
      exportedName = defaultVarMatch[1];
      code = code.replace(/export\s+default\s+[A-Za-z_$][\w$]*\s*;?/, "");
    } else {
      code = code.replace(/export\s+default\s+/, "const __ChatterlyDefaultExport__ = ");
      exportedName = "__ChatterlyDefaultExport__";
    }
  }

  code = code.replace(/^\s*export\s+(?=(const|let|var|function|class|type|interface)\b)/gm, "");

  if (!exportedName) {
    if (/\b(function|const|let|class)\s+App\b/.test(code)) {
      exportedName = "App";
    } else {
      const candidates = [...code.matchAll(/(?:function|const|class)\s+([A-Z][\w$]*)\b/g)];
      if (candidates.length > 0) {
        exportedName = candidates[candidates.length - 1][1];
      }
    }
  }

  return {
    code: code.trim(),
    componentName: exportedName || "App",
    iconNames: Array.from(iconNames),
  };
}

export function buildReactPreviewDocument({
  jsx = "",
  css = "",
  previewId = "",
} = {}) {
  const { code, componentName, iconNames } = prepareReactPreviewCode(jsx);
  const encodedSource = JSON.stringify(code).replace(/</g, "\\u003c");
  const safeComponent = JSON.stringify(componentName);
  const iconStubs = iconNames
    .map(
      (name) =>
        `const ${name} = (props) => React.createElement("span", { ...props, "aria-hidden": true, style: Object.assign({ display: "inline-flex", alignItems: "center", justifyContent: "center", width: (props && props.size) || 16, height: (props && props.size) || 16, fontSize: "0.75em", opacity: 0.75 }, props && props.style) }, "◆");`
    )
    .join("\n");
  const encodedIconStubs = JSON.stringify(iconStubs).replace(/</g, "\\u003c");
  const bridge = buildPreviewBridgeScript(previewId);
  const safeCss = escapeInlineStyleContent(css || "");

  const looksLikeTailwind =
    /className\s*=\s*["'`][^"'`]*(flex|grid|bg-|text-|p-|px-|py-|m-|rounded|shadow|border)/i.test(
      jsx
    );

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<base href="about:blank" target="_self" />
<meta http-equiv="Content-Security-Policy" content="frame-src 'none'; form-action 'none'; object-src 'none';" />
<script>${bridge}</script>
<style>
  *, *::before, *::after { box-sizing: border-box; }
  html, body { min-height: 100%; }
  body { margin: 0; padding: 20px; font-family: system-ui, -apple-system, sans-serif; color: #111827; background: #ffffff; }
  #__err { color: #b91c1c; background: #fef2f2; border: 1px solid #fecaca; padding: 10px 12px; border-radius: 8px; font-family: monospace; font-size: 12px; white-space: pre-wrap; }
</style>
${safeCss ? `<style>\n${safeCss}\n</style>` : ""}
${looksLikeTailwind ? '<script src="https://cdn.tailwindcss.com"></script>' : ""}
<script crossorigin src="https://unpkg.com/react@18/umd/react.production.min.js"></script>
<script crossorigin src="https://unpkg.com/react-dom@18/umd/react-dom.production.min.js"></script>
<script src="https://unpkg.com/@babel/standalone/babel.min.js"></script>
</head>
<body>
<div id="root"></div>
<script>
(function(){
  var rootEl = document.getElementById("root");
  function showError(msg){
    rootEl.innerHTML = '<div id="__err"></div>';
    document.getElementById("__err").textContent = String(msg);
  }
  if (!window.React || !window.ReactDOM || !window.Babel) {
    showError("Could not load browser React/Babel runtime (check network or offline blocker).");
    return;
  }
  try {
    var rawSrc = ${encodedSource};
    var iconPrelude = ${encodedIconStubs};
    var prelude = "const { useState, useEffect, useRef, useMemo, useCallback, useReducer, useContext, createContext, Fragment } = React;\\n" + (iconPrelude ? iconPrelude + "\\n" : "");
    var epilogue = "\\nreturn typeof " + ${safeComponent} + " !== 'undefined' ? " + ${safeComponent} + " : null;";
    var compiled = Babel.transform(prelude + rawSrc + epilogue, {
      presets: ["react", "typescript"],
      filename: "Preview.tsx"
    }).code;
    var factory = new Function("React", "ReactDOM", compiled);
    var Comp = factory(window.React, window.ReactDOM);
    if (!Comp) {
      showError("No React component export found. Wrap your JSX in a component function (e.g. function App() { ... }).");
      return;
    }
    var r = window.ReactDOM.createRoot(rootEl);
    r.render(window.React.createElement(Comp));
  } catch (err) {
    showError(err && err.message ? err.message : String(err));
  }
})();
</script>
</body>
</html>`;
}

export function parseCsvPreview(csvText = "", maxRows = 50) {
  const input = String(csvText || "").replace(/\r\n/g, "\n").trim();
  if (!input) return { headers: [], rows: [], totalRows: 0, truncated: false };

  const records = [];
  let row = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    const next = input[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n") {
      row.push(cell.trim());
      if (row.some((v) => v !== "")) records.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((v) => v !== "")) records.push(row);

  if (records.length === 0) {
    return { headers: [], rows: [], totalRows: 0, truncated: false };
  }

  const headers = records[0];
  const dataRows = records.slice(1);
  const truncated = dataRows.length > maxRows;

  return {
    headers,
    rows: dataRows.slice(0, maxRows),
    totalRows: dataRows.length,
    truncated,
  };
}
