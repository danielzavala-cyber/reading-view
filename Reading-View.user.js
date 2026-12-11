// ==UserScript==
// @name         Reading View
// @namespace    urn:reading-view:page-comfort
// @version      1.0.2
// @updateURL    https://danielzavala-cyber.github.io/reading-view/Reading-View.user.js
// @downloadURL  https://danielzavala-cyber.github.io/reading-view/Reading-View.user.js
// @description  A small reading panel with page colors, larger print, and optional site preferences.
// @match        https://*/*
// @match        http://*/*
// @run-at       document-start
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_registerMenuCommand
// ==/UserScript==

(() => {
  'use strict';

  function createPageRenderer(doc = document) {
      const win = doc.defaultView;
      const root = doc.documentElement;
      const panel = '[data-rv-ui-host], [data-reading-view-panel]';
      const paint = 'data-rv-reading-surface';
      const surfaces = [
          'body', 'button', 'article', 'aside', 'header', 'footer', 'main', 'nav', 'section', 'div',
          'p', 'span', 'a', 'ul', 'ol', 'li', 'dl', 'dt', 'dd', 'blockquote', 'pre',
          'table', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th', 'fieldset', 'form',
          'label', 'details', 'summary', 'dialog', 'menu', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'
      ].join(',');
      const artwork = [
          panel, 'svg', 'math', 'canvas', 'picture', 'video', '[role="img"]',
          '[role="meter"]', '[role="progressbar"]', '[role="slider"]',
          '[role="checkbox"]', '[role="radio"]', '[role="switch"]',
          '.swatch', '.color-swatch', '.status-dot', '.badge', '.legend-key', 'mark'
      ].join(',');
      const palettes = {
          dark: {
              scheme: 'dark', paper: '#181b20', surface: '#242930', ink: '#edf0f4',
              secondary: '#b9c3cf', link: '#a4ceff', line: '#8995a5', focus: '#ffda70'
          },
          contrast: {
              scheme: 'dark', paper: '#070a0e', surface: '#10161c', ink: '#ffffff',
              secondary: '#d5dae0', link: '#ffe266', line: '#d5dae0', focus: '#75e9ff'
          },
          light: {
              scheme: 'light', paper: '#ffffff', surface: '#f4f6f8', ink: '#18212b',
              secondary: '#455461', link: '#16468b', line: '#617080', focus: '#7036a0'
          }
      };
      const controls = [
          'button', '[role="button"]', 'select', 'option', 'optgroup', 'textarea',
          'input:not([type])',
          ...['text', 'search', 'email', 'password', 'url', 'tel', 'number', 'date',
              'time', 'month', 'week', 'datetime-local', 'button', 'submit', 'reset']
              .map(type => 'input[type="' + type + '"]')
      ].join(',');
      const textNodes = surfaces + ',b,strong,em,i,small,big,code,kbd,samp,caption,figcaption,legend,time,sub,sup,u,s,ins,del,font';
      const safeText = ':not(:where(' + artwork + ', :is(' + artwork + ') *))';
      const links = 'a:any-link, [role="link"]';
      const statusSymbols = [
          '.activity-completion', '.completion-icon', '.completion-indicator', '.completion',
          '.fa-lock', '.fa-circle-o', '.fa-regular.fa-circle', '[data-action="toggle-manual-completion"]',
          'svg[data-icon="lock"]', 'svg[data-icon="circle"]'
      ].join(',');
      let sheet = null;
      let styleNode = null;
      let observer = null;
      let previous = '';
      let frame = 0;
      let fullScan = false;
      const branches = new Set();
      const changed = new Set();

      function writeRules(rules) {
          if (!rules) {
              if (sheet) doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter(item => item !== sheet);
              if (styleNode) styleNode.remove();
              sheet = null;
              styleNode = null;
              return;
          }
          if (!styleNode) {
              try {
                  if (!sheet) {
                      const candidate = new win.CSSStyleSheet();
                      candidate.replaceSync(rules);
                      doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, candidate];
                      sheet = candidate;
                  } else {
                      sheet.replaceSync(rules);
                  }
                  return;
              } catch (_) {
                  // Some document types and older browsers use an ordinary style element.
              }
          }
          if (!styleNode) styleNode = doc.createElement('style');
          styleNode.textContent = rules;
          if (!styleNode.isConnected) (doc.head || root).append(styleNode);
      }

      function colorRules(c) {
          return `
              :root, body {
                  forced-color-adjust: none !important;
                  color-scheme: only ${c.scheme} !important;
                  background-color: ${c.paper} !important;
                  color: ${c.ink} !important;
                  accent-color: ${c.link} !important;
              }
              :where(${textNodes})${safeText} {
                  color: ${c.ink} !important;
                  text-shadow: none !important;
              }
              [${paint}]:not(body) { background-color: ${c.surface} !important; }
              [${paint}="gradient"] { background-image: none !important; }
              :where(${links}), :where(${links}) :where(span,b,strong,i,em,small,font) {
                  color: ${c.link} !important;
              }
              :where(${links}) {
                  text-decoration-line: underline !important;
                  text-underline-offset: .14em !important;
              }
              :where(${controls}), dialog, [popover], [role="dialog"], [role="menu"], [role="listbox"] {
                  color: ${c.ink} !important;
                  background-color: ${c.surface} !important;
                  border-color: ${c.line} !important;
              }
              :where(button,[role="button"]) :where(span,b,strong,i,em,small,font) { color: inherit !important; }
              :where(button, [role="button"], input[type="button"], input[type="submit"], input[type="reset"]) {
                  color: ${c.link} !important;
                  outline: 1px solid ${c.line} !important;
                  outline-offset: -1px !important;
              }
              :where(button:disabled, select:disabled, textarea:disabled, input:disabled, [aria-disabled="true"]),
              :where(button:disabled, [aria-disabled="true"]) :where(span,b,strong,i,small,font) {
                  color: ${c.secondary} !important;
              }
              :where(input,textarea)::placeholder { color: ${c.secondary} !important; opacity: 1 !important; }
              :where(${statusSymbols}) {
                  color: ${c.ink} !important;
                  border-color: ${c.line} !important;
              }
              :where(${statusSymbols}) :where([fill="#000" i], [fill="#000000" i], [fill="black" i]),
              :where(${statusSymbols}):is([fill="#000" i], [fill="#000000" i], [fill="black" i]) {
                  fill: currentColor !important;
              }
              :where(img.icon[src*="/lock" i], img.icon[alt="locked" i], img.icon[alt="lock" i]) {
                  filter: brightness(0)${c.scheme === 'dark' ? ' invert(1)' : ''} !important;
              }
              :where(hr, th, td, fieldset) { border-color: ${c.line} !important; }
              :where([aria-selected="true"],[aria-pressed="true"],[aria-current="page"]) {
                  box-shadow: inset 0 -3px ${c.link} !important;
              }
              :focus-visible {
                  outline: 3px solid ${c.focus} !important;
                  outline-offset: 2px !important;
              }
              ::selection { background-color: ${c.link} !important; color: ${c.paper} !important; }
          `;
      }

      // Keep transparent layers transparent and preserve URL-backed illustrations.
      // Read the computed styles as a batch before marking painted surfaces.
      function markSurfaces(nodes) {
          const updates = [];
          for (const node of nodes) {
              if (!node.isConnected || node.hasAttribute(paint) || node.closest(artwork + ',' + statusSymbols)) continue;
              if (node.localName === 'span' && !node.firstElementChild && !node.textContent.trim()) continue;
              const css = win.getComputedStyle(node);
              const image = css.backgroundImage;
              if (image !== 'none' && !image.includes('gradient(')) continue;
              if (image.includes('url(') || image.includes('image-set(')) continue;
              const color = css.backgroundColor;
              const gradient = image.includes('gradient(');
              const clear = color === 'transparent' ||
                  /^rgba\([^)]*,\s*0(?:\.0+)?\s*\)$/.test(color) || /\/\s*0(?:\.0+)?%?\s*\)$/.test(color);
              if (gradient || !clear) {
                  updates.push([node, gradient ? 'gradient' : 'color']);
              }
          }
          for (const [node, kind] of updates) node.setAttribute(paint, kind);
      }

      function flush() {
          frame = 0;
          const nodes = new Set();
          if (fullScan) {
              fullScan = false;
              branches.clear();
              changed.clear();
              for (const item of root.querySelectorAll('[' + paint + ']')) item.removeAttribute(paint);
              markSurfaces(root.querySelectorAll(surfaces));
              return;
          }
          for (const node of changed) {
              if (!node.isConnected || !node.matches(surfaces) || node.closest(artwork)) continue;
              if (node.hasAttribute(paint)) node.removeAttribute(paint);
              nodes.add(node);
          }
          for (const branch of branches) {
              if (!branch.isConnected || branch.closest(artwork)) continue;
              if (branch.matches(surfaces)) nodes.add(branch);
              for (const child of branch.querySelectorAll(surfaces)) nodes.add(child);
          }
          branches.clear();
          changed.clear();
          markSurfaces(nodes);
      }

      function scheduleScan() {
          if (!frame) frame = win.requestAnimationFrame(flush);
      }

      function stylesheetChanged() {
          fullScan = true;
          scheduleScan();
      }

      function stylesheetLoaded(event) {
          if (event.target?.matches?.('link[rel~="stylesheet" i]')) stylesheetChanged();
      }

      function watchSurfaces() {
          if (observer) return;
          markSurfaces(root.querySelectorAll(surfaces));
          observer = new win.MutationObserver(records => {
              for (const record of records) {
                  if (record.target === styleNode) continue;
                  if (record.target.localName === 'style' ||
                      (record.type === 'attributes' && record.target.localName === 'link')) {
                      fullScan = true;
                      break;
                  }
                  if (record.type === 'attributes') {
                      changed.add(record.target);
                      continue;
                  }
                  for (const added of record.addedNodes) {
                      if (added.nodeType !== 1 || added === styleNode) continue;
                      if (added.localName === 'style') fullScan = true;
                      else branches.add(added);
                  }
                  for (const removed of record.removedNodes) {
                      if (removed !== styleNode && removed.matches?.('style, link[rel~="stylesheet" i]')) fullScan = true;
                  }
              }
              if (fullScan || branches.size || changed.size) scheduleScan();
          });
          observer.observe(root, {childList: true, subtree: true, attributes: true,
              attributeFilter: ['style', 'class', 'open', 'disabled', 'media']});
          // Pages often finish loading their own CSS after the saved reading mode starts.
          doc.addEventListener('load', stylesheetLoaded, true);
          if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', stylesheetChanged, {once: true});
      }

      function stopWatching() {
          if (!observer) return;
          observer.disconnect();
          observer = null;
          doc.removeEventListener('load', stylesheetLoaded, true);
          doc.removeEventListener('DOMContentLoaded', stylesheetChanged);
          fullScan = false;
          if (frame) win.cancelAnimationFrame(frame);
          frame = 0;
          branches.clear();
          changed.clear();
          for (const node of root.querySelectorAll('[' + paint + ']')) node.removeAttribute(paint);
      }

      function apply({mode, size}) {
          const key = mode + '/' + size;
          if (key === previous) return;
          const colors = Object.hasOwn(palettes, mode) ? palettes[mode] : null;
          const zoom = win === win.top ? ([1, 1.25, 1.5][size] || 1) : 1;
          let rules = zoom === 1 ? '' : `
              :root { zoom: ${zoom} !important; }
              :is(${panel}) { zoom: ${1 / zoom} !important; }
          `;
          if (colors) rules += colorRules(colors);
          else stopWatching();
          // Screen-only styling leaves printing governed by the source document.
          writeRules(rules ? '@layer readingViewUser { @media screen {' + rules + '} }' : '');
          if (colors) watchSurfaces();
          previous = key;
      }

      function destroy() {
          stopWatching();
          writeRules('');
          previous = '';
      }

      return {apply, destroy};
  }

  function startReadingFrames() {
      const topPage = window === window.top;
      // A same-origin parent can style our document directly. An embedded script
      // still relays preferences to its own children across origin boundaries.
      const ownsDocuments = topPage || window.frameElement === null;
      const renderers = new WeakMap();
      const waitingForRoot = new WeakSet();
      const peers = new WeakMap();
      const probe = "reading-view/v1/probe";
      const ready = "reading-view/v1/ready";
      const update = "reading-view/v1/appearance";
      let current = null;

      function valid(mode, size) {
          return ["original", "dark", "contrast", "light"].includes(mode)
              && [0, 1, 2].includes(size);
      }

      function onFrameLoad(event) {
          const el = event.target;
          if (el.localName === "iframe" || el.localName === "frame") {
              renderTree(el.contentDocument);
          }
      }

      function renderTree(doc) {
          if (!doc || !current || !["text/html", "application/xhtml+xml"].includes(doc.contentType)) return;
          const active = current.mode !== "original" || current.size !== 0;
          let renderer = renderers.get(doc);
          if (!active && !renderer) return;

          if (!doc.documentElement) {
              if (!waitingForRoot.has(doc)) {
                  waitingForRoot.add(doc);
                  const observer = new MutationObserver(() => {
                      if (!doc.documentElement) return;
                      observer.disconnect();
                      waitingForRoot.delete(doc);
                      renderTree(doc);
                  });
                  observer.observe(doc, {childList: true});
              }
              return;
          }

          if (active) {
              if (!renderer) {
                  renderer = createPageRenderer(doc);
                  renderers.set(doc, renderer);
                  // Capture the iframe's load, including later navigation and srcdoc.
                  doc.addEventListener("load", onFrameLoad, true);
              }
              renderer.apply(current);
          } else {
              doc.removeEventListener("load", onFrameLoad, true);
              renderer.destroy();
              renderers.delete(doc);
          }

          for (const el of doc.querySelectorAll("iframe, frame")) {
              renderTree(el.contentDocument);
          }
      }

      function sendAppearance(peer, origin) {
          if (!current) return;
          peer.postMessage({type: update, mode: current.mode, size: current.size}, origin);
      }

      function apply({mode, size}) {
          if (!valid(mode, size) || (current?.mode === mode && current.size === size)) return;
          current = {mode, size};
          if (ownsDocuments) renderTree(document);
          for (let i = 0; i < window.frames.length; i++) {
              const child = window.frames[i];
              const origin = peers.get(child);
              if (origin) sendAppearance(child, origin);
          }
      }

      window.addEventListener("message", event => {
          if (!event.isTrusted) return;
          const data = event.data;
          if (data?.type === update && !topPage && event.source === window.parent) {
              apply({mode: data.mode, size: data.size});
          } else if (data?.type === probe && !topPage && event.source === window.parent) {
              window.parent.postMessage({type: ready}, "*");
          } else if (data?.type === ready && event.source) {
              for (let i = 0; i < window.frames.length; i++) {
                  if (event.source !== window.frames[i]) continue;
                  const origin = event.origin === "null" ? "*" : event.origin;
                  peers.set(event.source, origin);
                  sendAppearance(event.source, origin);
                  break;
              }
          }
      });

      // A manager can inject into an existing document after its frames started.
      for (let i = 0; i < window.frames.length; i++) {
          window.frames[i].postMessage({type: probe}, "*");
      }
      if (!topPage) {
          window.parent.postMessage({type: ready}, "*");
          return null;
      }
      return {apply};
  }

  function createReadingPanel({getState, changeMode, changeSize, toggleRemember, resetPage}) {
    const host = document.createElement('div');
    host.id = 'reading-view-panel-host';
    host.setAttribute('data-rv-ui-host', '');
    host.setAttribute('data-reading-view-panel', '');
    host.lang = 'en';
    host.dir = 'ltr';
    const shadow = host.attachShadow({mode: 'open'});

    const css = `
      :host {
        display: block !important;
        position: fixed !important;
        top: auto !important;
        right: auto !important;
        bottom: max(16px, env(safe-area-inset-bottom)) !important;
        left: env(safe-area-inset-left, 0px) !important;
        width: max-content !important;
        height: auto !important;
        min-width: 0 !important;
        min-height: 0 !important;
        max-width: calc(100vw - 8px) !important;
        margin: 0 !important;
        padding: 0 !important;
        border: 0 !important;
        background: transparent !important;
        overflow: visible !important;
        box-shadow: none !important;
        z-index: 2147483647 !important;
        opacity: 1 !important;
        visibility: visible !important;
        transform: none !important;
        pointer-events: none !important;
        isolation: isolate !important;
        forced-color-adjust: auto !important;
        text-size-adjust: 100%;
      }
      .shell {
        --surface: #1e252b;
        --control: #293239;
        --ink: #f4f5f1;
        --muted: #c4ced0;
        --edge: #738089;
        --accent: #ffda84;
        font: 400 16px/1.4 "Segoe UI", system-ui, sans-serif;
        font-synthesis: none;
        letter-spacing: normal;
        word-spacing: normal;
        text-transform: none;
        text-align: left;
        text-shadow: none;
        white-space: normal;
        writing-mode: horizontal-tb;
        color-scheme: dark;
        color: var(--ink);
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 8px;
      }
      *, *::before, *::after { box-sizing: border-box; }
      [hidden] { display: none !important; }
      button, input { font: inherit; }
      button { cursor: pointer; color: inherit; }
      button:focus-visible, label:has(input:focus-visible) {
        outline: 3px solid var(--accent);
        outline-offset: 2px;
      }
      .tab, .panel { pointer-events: auto; }
      .tab {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        min-height: 42px;
        padding: 6px 13px 6px 9px;
        border: 1px solid var(--edge);
        border-left: 0;
        border-radius: 0 22px 22px 0;
        background: var(--surface);
        color: var(--ink);
        font-size: 15px;
        font-weight: 650;
        box-shadow: 0 2px 8px #0004;
      }
      .tab .glyph { color: var(--accent); font-size: 18px; font-weight: 650; }
      .tab:focus-visible { outline-offset: -4px; }
      .panel {
        width: min(324px, calc(100vw - 16px));
        max-height: calc(100vh - 82px);
        max-height: calc(100dvh - 82px - env(safe-area-inset-bottom));
        overflow: auto;
        overscroll-behavior: contain;
        margin-left: 8px;
        padding: 15px;
        color: var(--ink);
        background: var(--surface);
        border: 1px solid var(--edge);
        border-radius: 14px;
        box-shadow: 0 4px 22px #0005;
      }
      .panel header { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
      h2 { margin: 0; font: 650 19px/1.25 "Segoe UI", system-ui, sans-serif; }
      .close {
        width: 32px; height: 32px; line-height: 1; padding: 0; border: 1px solid transparent;
        border-radius: 6px; background: transparent; color: var(--muted); font-size: 25px;
      }
      .close:hover, .reset:hover, .save:hover { background: var(--control); color: var(--ink); }
      fieldset { padding: 0; margin: 14px 0 0; min-width: 0; border: 0; }
      legend { padding: 0; color: var(--muted); font-size: 14px; font-weight: 600; }
      .choices { display: grid; gap: 6px; margin-top: 6px; }
      .modes { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .sizes { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      .choice {
        display: flex; align-items: center; justify-content: flex-start; gap: 6px;
        position: relative; padding: 7px; min-height: 39px; margin: 0;
        color: var(--ink); background: var(--control); border: 1px solid var(--edge);
        border-radius: 7px; font-size: 14px; line-height: 1.25; cursor: pointer;
      }
      .choice:has(:checked) { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); }
      .choice input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
      .sizes .choice { justify-content: center; }
      .chosen { color: var(--accent); font-size: 13px; font-weight: 800; line-height: 1; }
      input:not(:checked) ~ .chosen { display: none; }
      .swatch {
        width: 17px; height: 17px; flex-shrink: 0; border: 1px solid #939ca1;
        border-radius: 4px; display: grid; place-items: center;
        font: 700 12px/1 system-ui, sans-serif; forced-color-adjust: none;
      }
      .swatch.original { background: linear-gradient(120deg, #f9fbfc 50%, #384048 50%); }
      .swatch.dark { background: #26313a; color: #f0f4fa; }
      .swatch.contrast { background: #07090c; color: #ffe06d; }
      .swatch.light { background: #fff; color: #1b2430; }
      .site-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; }
      .scope {
        margin: 14px 0 7px; padding-top: 11px; border-top: 1px solid var(--edge);
        color: var(--muted); font-size: 14px; overflow-wrap: anywhere;
      }
      .save {
        font-size: 14px; font-weight: 600; padding: 6px 9px; min-height: 34px;
        background: transparent; border: 1px solid var(--edge); border-radius: 6px;
      }
      .reset {
        color: var(--muted); background: transparent; border: 0;
        text-decoration: underline; text-underline-offset: 3px; border-radius: 4px;
        padding: 4px 2px; min-height: 32px; font-size: 14px;
      }
      @media (forced-colors: active) {
        .shell {
          --surface: Canvas; --control: ButtonFace; --ink: CanvasText;
          --muted: CanvasText; --edge: ButtonText; --accent: Highlight;
          color-scheme: light dark;
        }
        .choice:has(:checked) { border: 2px solid Highlight; padding: 6px; }
        .tab .glyph, .chosen { color: ButtonText; }
      }
      @media (max-width: 275px) {
        .modes { grid-template-columns: 1fr; }
        .sizes { gap: 3px; }
        .sizes .choice { flex-wrap: wrap; }
      }
      @media (prefers-reduced-motion: no-preference) {
        .panel:not([hidden]) { animation: reading-view-enter 140ms ease-out; }
        @keyframes reading-view-enter { from { transform: translateX(-7px); opacity: 0; } }
      }
      @media print { :host { display: none !important; } }
    `;

    function element(tag, className, text) {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (text !== undefined) node.textContent = text;
      return node;
    }

    try {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(css);
      shadow.adoptedStyleSheets = [sheet];
    } catch {
      shadow.append(element('style', '', css));
    }

    const shell = element('div', 'shell');
    const tab = element('button', 'tab');
    tab.type = 'button';
    tab.setAttribute('aria-expanded', 'false');
    tab.setAttribute('aria-controls', 'reading-panel');
    tab.setAttribute('aria-haspopup', 'dialog');
    const glyph = element('span', 'glyph', 'Aa');
    glyph.setAttribute('aria-hidden', 'true');
    tab.append(glyph, element('span', '', 'Reading view'));

    const panel = element('section', 'panel');
    panel.id = 'reading-panel';
    panel.hidden = true;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-labelledby', 'reading-title');
    const header = element('header');
    const title = element('h2', '', 'Reading view');
    title.id = 'reading-title';
    const close = element('button', 'close', '×');
    close.type = 'button';
    close.setAttribute('aria-label', 'Close reading view');
    header.append(title, close);
    panel.append(header);

    const modes = [
      ['original', 'Original', "Use the site's own colors and your Windows theme."],
      ['dark', 'Dark', 'Soft dark background with light text.'],
      ['light', 'Light', 'Use a light page background, even with Windows Night sky.'],
      ['contrast', 'High contrast', 'Black background, white text, and yellow links.']
    ];
    const sizes = [[0, 'Normal'], [1, 'Larger'], [2, 'Largest']];

    function addChoiceGroup(name, label, options, select, showSwatch) {
      const group = element('fieldset');
      const choices = element('div', 'choices ' + name);
      group.append(element('legend', '', label), choices);
      const inputs = new Map();
      for (const [value, caption, hint] of options) {
        const card = element('label', 'choice');
        const radio = element('input');
        radio.type = 'radio';
        if (hint) {
          card.title = hint;
          radio.setAttribute('aria-description', hint);
        }
        radio.name = 'reading-' + name;
        radio.value = String(value);
        radio.addEventListener('change', () => {
          if (radio.checked) {
            select(value);
            refresh();
          }
        });
        inputs.set(value, radio);
        card.append(radio);
        if (showSwatch) {
          const swatch = element('span', 'swatch ' + value, value === 'original' ? '' : 'a');
          swatch.setAttribute('aria-hidden', 'true');
          card.append(swatch);
        }
        const check = element('span', 'chosen', '✓');
        check.setAttribute('aria-hidden', 'true');
        card.append(element('span', '', caption), check);
        choices.append(card);
      }
      panel.append(group);
      return inputs;
    }

    const modeInputs = addChoiceGroup('modes', 'Page colors', modes, changeMode, true);
    const sizeInputs = addChoiceGroup('sizes', 'Page size', sizes, changeSize, false);
    const scope = element('p', 'scope');
    scope.setAttribute('role', 'status');
    const actions = element('div', 'site-actions');
    const save = element('button', 'save');
    save.type = 'button';
    const reset = element('button', 'reset');
    reset.type = 'button';
    actions.append(save, reset);
    panel.append(scope, actions);
    shell.append(panel, tab);
    shadow.append(shell);
    function placePanel() {
      let container = document.fullscreenElement;
      // An open shadow tree can expose the actual fullscreen wrapper.
      while (container?.shadowRoot?.fullscreenElement) container = container.shadowRoot.fullscreenElement;
      const media = 'audio, video, iframe, frame, img, object, embed, picture, canvas, input, textarea, select';
      if (!container || container.namespaceURI !== 'http://www.w3.org/1999/xhtml' || container.matches(media)) {
        container = document.documentElement;
      }
      if (host.parentNode !== container) {
        const focused = shadow.activeElement;
        container.append(host);
        focused?.focus({preventScroll: true});
      }
    }
    placePanel();
    document.addEventListener('fullscreenchange', placePanel, true);

    function refresh() {
      const state = getState();
      for (const [mode, input] of modeInputs) input.checked = mode === state.mode;
      for (const [size, input] of sizeInputs) input.checked = size === state.size;
      const status = state.remember ? 'Saved for ' + state.site : 'Changes apply to this page.';
      if (scope.textContent !== status) scope.textContent = status;
      save.textContent = state.remember ? 'Forget site setting' : 'Save for this site';
      reset.textContent = state.hasSaved ? 'Use site setting' : 'Reset page';
      reset.hidden = state.remember || (!state.hasSaved && state.mode === 'original' && state.size === 0);
    }

    function open() {
      refresh();
      panel.hidden = false;
      tab.setAttribute('aria-expanded', 'true');
      const selected = modeInputs.get(getState().mode);
      (selected || close).focus({preventScroll: true});
    }
    function hide(restoreFocus) {
      panel.hidden = true;
      tab.setAttribute('aria-expanded', 'false');
      if (restoreFocus) tab.focus({preventScroll: true});
    }
    tab.addEventListener('click', () => panel.hidden ? open() : hide(true));
    close.addEventListener('click', () => hide(true));
    save.addEventListener('click', () => {
      toggleRemember(!getState().remember);
      refresh();
    });
    reset.addEventListener('click', () => {
      resetPage();
      refresh();
      if (reset.hidden) save.focus({preventScroll: true});
    });
    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || panel.hidden) return;
      const inside = event.composedPath().includes(host);
      hide(inside);
      if (inside) {
        event.stopPropagation();
        event.preventDefault();
      }
    }, true);
    document.addEventListener('pointerdown', event => {
      if (!panel.hidden && !event.composedPath().includes(host)) hide(false);
    }, true);
    refresh();
    return {refresh, open};
  }

  // Each tab has a temporary view. Only an explicit save writes a site preference.
  if (document.contentType !== 'text/html' && document.contentType !== 'application/xhtml+xml') return;
  const frames = startReadingFrames();
  if (!frames) return;

  const key = 'reading-view.site.v1.' + location.origin;
  const defaultView = { mode: 'original', size: 0 };
  const modes = ['original', 'dark', 'contrast', 'light'];

  function readSavedView() {
    const value = GM_getValue(key, null);
    if (!value || !modes.includes(value.mode) || ![0, 1, 2].includes(value.size)) return null;
    return { mode: value.mode, size: value.size };
  }

  let saved = readSavedView();
  let current = saved || defaultView;
  let panel;
  let currentPage = pageAddress();

  function getState() {
    return {
      ...current,
      site: location.host,
      hasSaved: Boolean(saved),
      remember: Boolean(saved && current.mode === saved.mode && current.size === saved.size)
    };
  }

  function apply(view) {
    current = view;
    frames.apply(current);
    panel?.refresh();
  }

  function toggleRemember(remember) {
    if (remember) {
      GM_setValue(key, { ...current });
      saved = { ...current };
    } else {
      GM_deleteValue(key);
      saved = null;
    }
    panel.refresh();
  }

  // A jump to an anchor stays on the same page. Hash-routed apps use #/ or #!/.
  function pageAddress() {
    const route = /^#!?\//.test(location.hash) ? location.hash : '';
    return location.pathname + location.search + route;
  }

  function syncNavigation() {
    const nextPage = pageAddress();
    if (nextPage === currentPage) return;
    currentPage = nextPage;
    saved = readSavedView();
    apply(saved || defaultView);
  }

  function mount() {
    if (panel) return;
    panel = createReadingPanel({
      getState,
      changeMode: mode => apply({ ...current, mode }),
      changeSize: size => apply({ ...current, size }),
      toggleRemember,
      resetPage: () => apply(saved || defaultView)
    });
    GM_registerMenuCommand('Open Reading view', () => panel.open());
    if (typeof GM_info !== 'undefined' && GM_info.scriptHandler === 'Tampermonkey' &&
        location.origin === "https://danielzavala-cyber.github.io" && ["/reading-view/", "/reading-view/index.html"].includes(location.pathname)) {
      document.documentElement.setAttribute('data-reading-view-userscript', GM_info.script.version);
    }
  }

  apply(current);
  window.navigation?.addEventListener('currententrychange', syncNavigation);
  window.addEventListener('hashchange', syncNavigation);
  window.addEventListener('popstate', syncNavigation);
  window.addEventListener('pageshow', event => {
    if (event.persisted) {
      currentPage = pageAddress();
      saved = readSavedView();
      apply(saved || defaultView);
    }
  });
  // A save in a different tab can change which site setting is available here.
  window.addEventListener('focus', () => {
    saved = readSavedView();
    panel?.refresh();
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount, { once: true });
  } else {
    mount();
  }
})();
