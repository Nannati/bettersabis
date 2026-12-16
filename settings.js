// BetterSABIS — settings: which features are on. Shared by the content scripts, the popup
// and the background worker. Saved in this browser only (chrome.storage.local, `settings`);
// a feature without a saved choice is on.

(function (root) {
  const DEFAULTS = {
    menuPage: true,   // "Ödevler ve Sınavlar" in SABİS's menu, and its full page
    grades: true,     // weighted score and term average on Seçilen Dersler
    transcript: true, // "what if" letters on the Transkript page
    autoSync: true,   // sync by itself at most every 3 hours while SABİS is open
    quizzes: true,    // read quizzes (kısa sınav) and their dates on the exam site
    reminders: true,  // a notification 24 hours before a deadline or exam
    alerts: true,     // notifications for new homework, exams and quizzes, and exam changes
    badge: true,      // the count on the toolbar icon
  };

  // The settings, with the defaults filled in.
  async function load() {
    const { settings } = await chrome.storage.local.get('settings');
    return { ...DEFAULTS, ...(settings || {}) };
  }

  // Changes one setting and keeps the others.
  async function set(key, value) {
    const current = await load();
    await chrome.storage.local.set({ settings: { ...current, [key]: !!value } });
  }

  root.BetterSabisSettings = { DEFAULTS, load, set };
})(typeof self !== 'undefined' ? self : this);
