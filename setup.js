
(() => {
  'use strict';
  const stages = {
    extension: ['Add Tampermonkey', 'Step 1 of 3'],
    permission: ['Allow user scripts', 'Step 2 of 3'],
    script: ['Install Reading View', 'Step 3 of 3'],
    verify: ['Check the installation', 'Reading View setup'],
    ready: ['You’re ready to read', 'Setup complete']
  };
  const id = value => document.getElementById(value);
  const previous = {permission: 'extension', script: 'permission', verify: 'script'};
  let stage;
  let checkOnReturn = false;
  let leftForInstaller = false;

  function show(name, focus = true) {
    stage = name;
    for (const section of Object.keys(stages)) id(section).hidden = section !== name;
    id('heading').textContent = stages[name][0];
    id('progress').textContent = stages[name][1];
    id('notice').textContent = '';
    id('back').hidden = !(name in previous) || name === 'verify';
    // The fragment keeps a manual reload on the same step.
    history.replaceState(null, '', '#' + name);
    if (focus) id('heading').focus({preventScroll: true});
  }

  function panelButton() {
    if (!document.documentElement.getAttribute('data-reading-view-userscript')) return null;
    for (const host of document.querySelectorAll('#reading-view-panel-host[data-rv-ui-host][data-reading-view-panel]')) {
      const tab = host.shadowRoot?.querySelector('button.tab[aria-controls="reading-panel"]');
      if (tab) return tab;
    }
    return null;
  }

  function confirm() {
    if (!panelButton()) return false;
    if (stage !== 'ready') show('ready', stage === 'verify');
    observer.disconnect();
    return true;
  }

  id('store-link').addEventListener('click', () => setTimeout(() => { if (stage === 'extension') show('permission'); }, 0));
  id('has-extension').addEventListener('click', () => show('permission'));
  id('allowed').addEventListener('click', () => show('script'));
  id('retry').addEventListener('click', () => show('script'));
  id('back').addEventListener('click', () => show(previous[stage]));
  id('copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(id('address').value);
      id('notice').textContent = 'Copied. Open a new tab and paste the settings address.';
    } catch {
      id('address').focus();
      id('address').select();
      id('notice').textContent = 'Press Ctrl+C to copy the selected address.';
    }
  });

  id('install-link').addEventListener('click', () => {
    checkOnReturn = true;
    leftForInstaller = false;
    // Let Chrome handle the native link before hiding it.
    setTimeout(() => {
      if (stage !== 'script') return;
      show('verify', false);
      returned();
    }, 0);
  });

  function returned() {
    if (!checkOnReturn || !leftForInstaller || stage !== 'verify' || document.hidden || !document.hasFocus()) return;
    checkOnReturn = false;
    if (!confirm()) location.reload();
  }

  window.addEventListener('blur', () => { if (checkOnReturn) leftForInstaller = true; });
  window.addEventListener('focus', returned);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && checkOnReturn) leftForInstaller = true;
    else returned();
  });
  id('reload').addEventListener('click', () => { if (!confirm()) location.reload(); });
  id('try').addEventListener('click', () => {
    const button = panelButton();
    if (button && button.getAttribute('aria-expanded') !== 'true') button.click();
  });

  const initial = location.hash.slice(1);
  show(Object.hasOwn(stages, initial) && initial !== 'ready' ? initial : 'extension', false);
  const observer = new MutationObserver(confirm);
  observer.observe(document.documentElement, {
    childList: true, attributes: true, attributeFilter: ['data-reading-view-userscript']
  });
  confirm();
})();
