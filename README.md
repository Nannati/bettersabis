# BetterSABIS

A Chrome extension that adds the missing features to
[SABİS](https://obs.sabis.sakarya.edu.tr/), Sakarya University's student information system.

It collects your homework deadlines from every course, your exams and quizzes into
**one list with live countdowns**, right in SABİS's own menu and in the toolbar, and shows
today's classes. On SABİS itself, deadlines are spread across each course's *Ödevler*
(Homework) tab, so you have to open every course to see what is due.

<p align="center">
  <img src="docs/screenshot.png" alt="BetterSABIS popup, light theme" width="320">
  &nbsp;
  <img src="docs/screenshot-dark.png" alt="BetterSABIS popup, dark theme" width="320">
  <br><sub>Popup with sample data, in the light and dark theme</sub>
</p>

<p align="center">
  <img src="docs/screenshot-page.png" alt="The Ödevler ve Sınavlar page inside SABİS" width="720">
  <br><sub>The same list as a page inside SABİS, under <i>Ödevler ve Sınavlar</i> in the menu</sub>
</p>

The extension's interface is in **Turkish**, since most SABİS users are Turkish
speakers. The code and documentation are in English.

## Features

### Homework deadlines

- **All courses, one list:** every assignment, grouped by day (*Bugün*, *Yarın*, *Bu hafta*, *Daha sonra*)
- **Countdown:** red under 2 days, amber under a week
- **One-click sync:** reads the homework of all courses on *Seçilen Dersler* at once
- **Automatic sync:** while SABİS is open, the list refreshes itself at most every 3 hours, so you don't have to press *Güncelle*
- **New homework alert:** a desktop notification as soon as a sync finds homework that wasn't there before
- **Auto-update:** opening a course's *Ödevler* tab also refreshes that course
- **Mark as done:** tick the circle and the assignment moves to *Tamamlanan ve geçmiş* (done and past)
- **Badge:** the toolbar icon shows how many assignments are due within 3 days
- **Reminders:** a desktop notification 24 hours before each deadline

### Exams

- **Exam calendar in the same list:** every exam from *Sınav Takvimi*, with its type
  (*Ara Sınav*, *Final*, *Bütünleme*), countdown to the start time, room and seat number
- **Filters:** show everything, only homework (*Ödevler*) or only exams (*Sınavlar*)
- **Reminders:** exams count in the badge and get a notification 24 hours before
- **Auto-update:** opening the *Sınav Takvimi* page also refreshes the exams
- **Change alerts:** a notification when a new exam appears, or when an exam's date, time,
  room or seat changes
- **Quizzes (*kısa sınav*):** sync reads each course's *Sınavlar* tab, so online quizzes
  that are not in *Sınav Takvimi* show up too, with a *Yeni kısa sınav* alert. SABİS often
  leaves their dates empty there; the date is read when you open the quiz's page on the
  exam site (`esinav.sabis`) yourself, without starting it, or its *Sınav Listesi* page.
  Then the quiz gets a countdown, a reminder and a calendar entry like any exam.

### Class schedule

- **Today's classes:** the *Ödevler ve Sınavlar* page shows today's classes from *Ders Programı*,
  with the room and the class going on now marked *şimdi*. After the last class it shows the next day with classes.
- **Next class in the popup:** one line such as *Sonraki ders: 13:00 · Web Programlama · Derslik 1102*
- **In your calendar:** *Takvime ekle* also adds the rest of the term's classes, with their rooms
  (without reminders)
- Read during sync, or when you open *Ders Programı*. SABİS lists every class meeting of the term by date,
  so holidays and make-up classes are right too.

### Inside SABİS

- **Menu item:** *Ödevler ve Sınavlar* is added to SABİS's left menu, right under *Sınav Takvimi*
- **Full page that uses the whole screen:**
  - **Summary tiles:** the next deadline and next exam with live countdowns, what is due this week, and how much homework is done this term
  - **Table** with the course, place and seat, date and time left, plus **search** and filter counts
  - **Month calendar:** dots on deadline and exam days; click a day to show only that day
  - **Recent changes:** new homework, new exams, and exam room or time changes, with *Yeni* / *Yer değişti* / *Saat değişti* tags in the table and in the popup
  - **Add to calendar:** download every upcoming deadline, exam and class as an `.ics` file for Google Calendar, Outlook or your phone, with a reminder a day before each deadline and exam
- **From the popup:** *Tüm sayfayı aç* opens this page
- **Menu badge:** a red number shows how many items are due within 3 days
- Nothing changes on the SABİS server: the item exists only in your browser

### Design

- Clean, neutral interface; colour is used only for urgency
- **Dark mode** in the popup, following your system setting (the page inside SABİS stays light, like SABİS)

## Installation

The Chrome Web Store version is on its way. Until then, install it from source:

1. Download this repository (**Code → Download ZIP**) and unzip it, or clone it:
   ```bash
   git clone https://github.com/Nannati/bettersabis.git
   ```
2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and select the project folder (the one containing `manifest.json`).
5. Pin the extension from the puzzle-piece menu.

## Usage

1. Log in to SABİS as usual.
2. Click **Ödevler ve Sınavlar** in the SABİS menu, or the extension icon in the toolbar, and press **Güncelle** (Sync).
3. If you installed the extension while SABİS was already open, reload the SABİS tab first.

After the first sync, the list keeps itself up to date whenever you use SABİS.

## How it works

| File | Role |
|---|---|
| `content.js` | Runs on SABİS pages. Reads the *Ödevler* and *Sınavlar* tabs, the *Sınav Takvimi* and the *Ders Programı*; on sync, loads each course's homework and quiz tabs the same way the SABİS page does, then the exam calendar and the class schedule. Adds the *Ödevler ve Sınavlar* menu item and its page. |
| `quiz.js` | Quiz helpers shared by every part: matches a quiz from a course's *Sınavlar* tab with its dates from the exam site. |
| `esinav.js` | Runs on the exam site (`esinav.sabis.sakarya.edu.tr`). Only reads the quiz info and *Sınav Listesi* pages you open, for their start and end times. It never clicks anything there. |
| `list-view.js` / `list-view.css` | The list in the popup, plus the helpers the SABİS page shares with it. |
| `page-view.js` / `page-view.css` | The *Ödevler ve Sınavlar* page inside SABİS, and the `.ics` export. It is drawn in a shadow root, so SABİS's styles and the extension's never mix. |
| `background.js` | Service worker. Updates the badge, sends reminders and alerts (new homework, new quizzes, exam changes), and every 15 minutes asks an open SABİS tab to sync if the last sync is over 3 hours old. |
| `popup.html` / `popup.js` / `popup.css` | The popup you see when you click the icon. |
| `manifest.json` | Chrome extension manifest (Manifest V3). |
| `_locales/tr/messages.json` | All interface texts (Turkish). |
| `tests/` | Parser tests with made-up pages that have the same structure as SABİS. |

Data is stored with `chrome.storage.local`, so it stays in your browser.

## Translations

All user-facing texts live in `_locales/<language>/messages.json` and are loaded with
the [`chrome.i18n`](https://developer.chrome.com/docs/extensions/reference/api/i18n) API.
Turkish (`tr`) is the default. To add another language, copy `_locales/tr/` to a new
folder such as `_locales/en/` and translate the `message` values. Chrome picks the
language that matches the browser and falls back to Turkish.

## Development

The extension itself has no build step and no dependencies: edit the files and press
**↻ reload** on the extension in `chrome://extensions`.

The page parsers have tests that run with Node.js 20 or newer:

```bash
npm test
```

To package it for the Chrome Web Store (creates `dist/bettersabis-<version>.zip` with only the
files the extension uses):

```bash
npm run build
```

The store listing texts and screenshots are in [`docs/store/`](docs/store/listing.md).

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/)
(`feat:`, `fix:`, `test:`, `docs:`, `chore:`).

## Privacy

Full policy: [PRIVACY.md](PRIVACY.md) (Turkish and English).

- The extension only runs on `obs.sabis.sakarya.edu.tr` and the exam site `esinav.sabis.sakarya.edu.tr`.
- On the exam site it only reads the pages you open yourself. It never opens, starts or clicks anything there.
- It **never** reads, stores or sends your password. You log in to SABİS yourself.
- Homework and exam data stays **in your browser only**. Nothing is sent to any other server.
- Sync makes a few requests to SABİS, one course at a time with a short pause between them, to keep the load on the university's server light. Automatic sync runs at most once every 3 hours, and only while you have SABİS open and are logged in.

## Roadmap

- [x] Homework deadlines with countdowns
- [x] Turkish interface
- [x] Exams in the same list
- [x] *Ödevler ve Sınavlar* page in the SABİS menu
- [x] Automatic sync and new homework alerts
- [x] Calendar view and "Add to calendar" (.ics)
- [x] Exam change alerts
- [x] Today's classes from *Ders Programı*
- [x] Quizzes (*kısa sınav*) and classes in the calendar export
- [ ] Chrome Web Store release
- [ ] Settings to turn each feature on or off
- [ ] English interface option

## Feedback

Found a bug, or did SABİS change a page and something stopped working? Please
[open an issue](https://github.com/Nannati/bettersabis/issues). A screenshot helps, but
crop out your name and student details first.

## Disclaimer

This is an independent student project. It is not affiliated with or endorsed by
Sakarya University or BAUM. SABİS may change its pages at any time, which can break
the extension until it is updated.

## License

[MIT](LICENSE) © 2026 Natnael Nigussu Tilahun
