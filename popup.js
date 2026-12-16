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

// Settings: a gear next to "Güncelle" opens a panel with a switch for each feature
// (settings.js). The panel takes the place of the list until "Geri" or the gear is pressed.
// Each switch shows its name; what it does is in its tooltip.
const Settings = BetterSabisSettings;
const SETTING_GROUPS = [
  ['settingsGroupSabis', ['menuPage', 'grades', 'transcript']],
  ['settingsGroupSync', ['autoSync', 'quizzes']],
  ['settingsGroupNotify', ['reminders', 'alerts', 'badge']],
];
const settingText = (key) => t(`setting${key[0].toUpperCase()}${key.slice(1)}`);
const settingDesc = (key) => t(`setting${key[0].toUpperCase()}${key.slice(1)}Desc`);
const GEAR = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6.55 3.32 L6.61 1.14 L9.39 1.14 L9.45 3.32 L11.33 4.41 L13.25 3.37 L14.64 5.77 L12.78 6.91 L12.78 9.09 L14.64 10.23 L13.25 12.63 L11.33 11.59 L9.45 12.68 L9.39 14.86 L6.61 14.86 L6.55 12.68 L4.67 11.59 L2.75 12.63 L1.36 10.23 L3.22 9.09 L3.22 6.91 L1.36 5.77 L2.75 3.37 L4.67 4.41Z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><circle cx="8" cy="8" r="2" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>';
const BACK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 4L6 8l4 4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';

async function mountSettings() {
  const app = document.querySelector('.app');
  const header = app && app.querySelector('header');
  if (!header) return;
  const openLink = app.querySelector('footer .open-sabis');

  const gear = document.createElement('button');
  gear.className = 'settings-open';
  gear.innerHTML = GEAR;
  gear.title = t('settingsButton');
  gear.setAttribute('aria-label', t('settingsButton'));
  gear.setAttribute('aria-expanded', 'false');
  header.append(gear);

  const panel = document.createElement('section');
  panel.className = 'settings';
  panel.innerHTML = `<div class="settings-head"><button class="settings-back">${BACK}</button><h2></h2></div>`;
  const back = panel.querySelector('.settings-back');
  back.append(t('settingsBack'));
  panel.querySelector('h2').textContent = t('settingsTitle');

  const on = await Settings.load();
  if (openLink) openLink.hidden = !on.menuPage;
  for (const [title, keys] of SETTING_GROUPS) {
    const h = document.createElement('h3');
    h.textContent = t(title);
    const group = document.createElement('div');
    group.className = 'settings-group';
    for (const key of keys) {
      const row = document.createElement('label');
      row.className = 'setting';
      row.innerHTML = '<span class="setting-name"></span><input type="checkbox" role="switch">';
      row.querySelector('.setting-name').textContent = settingText(key);
      row.title = settingDesc(key);
      const box = row.querySelector('input');
      box.checked = on[key];
      box.addEventListener('change', () => {
        Settings.set(key, box.checked).catch(() => {});
        if (key === 'menuPage' && openLink) openLink.hidden = !box.checked;
      });
      group.append(row);
    }
    panel.append(h, group);
  }
  const note = document.createElement('p');
  note.className = 'settings-note';
  note.textContent = t('settingsNote');
  panel.append(note);
  header.after(panel);

  const show = (open) => {
    app.classList.toggle('show-settings', open);
    gear.setAttribute('aria-expanded', String(open));
  };
  gear.addEventListener('click', () => show(!app.classList.contains('show-settings')));
  back.addEventListener('click', () => show(false));
}

mountSettings().catch(() => {});
