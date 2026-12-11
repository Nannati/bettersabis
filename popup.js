// BetterSABIS — toolbar popup. The list itself lives in list-view.js (shared with the
// "Ödevler ve Sınavlar" page inside SABİS); this file only wires it to browser tabs.

const SABIS = 'https://obs.sabis.sakarya.edu.tr';
const t = (key, ...subs) => chrome.i18n.getMessage(key, subs.map(String)) || key;

// Sync runs in an open SABİS tab, where the user is logged in.
async function syncInSabisTab() {
  const tabs = await chrome.tabs.query({ url: `${SABIS}/*` });
  if (!tabs.length) {
    await chrome.tabs.create({ url: `${SABIS}/Ders` });
    return { info: t('statusOpenedSabis') };
  }
  try {
    return await chrome.tabs.sendMessage(tabs[0].id, { type: 'sabis-sync' });
  } catch {
    return { ok: false, error: t('statusReloadTab') };
  }
}

BetterSabisList.mount(document.body, {
  variant: 'popup',
  title: t('extName'),
  showOpenSabis: true,
  open: (url) => chrome.tabs.create({ url }),
  sync: syncInSabisTab,
});
