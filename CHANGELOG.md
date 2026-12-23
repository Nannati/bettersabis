# Changelog

All notable changes to this project are listed here.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.10.0] - 2026-12-23

### Added

- Own tasks (*Görev ekle*): add an item such as "Final için çalış" to the list, in the popup or on
  the *Ödevler ve Sınavlar* page, with a date and time. Tasks have the same countdown, tick, badge and
  calendar export as homework, and their own tab. The reminder comes 24 hours before, or 1 hour before
  for a task added on the last day. Click a task to change or delete it.
- *Mezuniyet* on the *Transkript*: the AKTS completed out of the program's total (240 for four years,
  120 for ön lisans), the average next to the 2,00 needed, and the courses still to pass. It follows
  the letters tried on the page.
- *Tahmini harf notu* on *Seçilen Dersler*: once all of a course's scores are in, or typed in, the
  letter that the directive's standard table gives for the total, until SABİS publishes the real one.
  It is FD at best with a Final below 40. The real letter can differ, since most courses are graded
  relative to the class.

## [1.9.0] - 2026-12-23

### Added

- "What if" on *Seçilen Dersler*: until a course's letter is out, its scores can be typed over and
  the weighted score changes at once. After a failing letter it works for the *Bütünleme* too.
  Nothing is saved: *Gerçek notlara dön*, or a page refresh, brings back the real scores.
- A warning when the Final (or *Bütünleme*) typed in is below 40: under the directive of 12.09.2025
  the course is then failed whatever the total is.
- *Açıklanan notu ekle* on the *Transkript*: puts in the letters already announced on *Seçilen
  Dersler* that are not in the transcript yet. A course not found there by the same name (often
  an elective) is listed, to pick by hand.
- *Gelecek hafta* in the list, between *Bu hafta* and *Daha sonra*.

### Fixed

- *Bu hafta* counted the next seven days, so on a Tuesday it included the next Monday. It is now
  the calendar week, Monday to Sunday, in the list and in the summary tile.

## [1.8.0] - 2026-12-16

### Added

- Grades on *Seçilen Dersler*: under each course's grade table, the weighted score so far
  (for example 37,3 / 50 while the Final is still to come) and the letter grade.
- Once SABİS publishes the letters, a bar above the courses shows the term average with each
  course's AKTS, the way Sakarya's regulation computes it (AA 4 … FD 0,5, FF 0). It works for
  past terms too, with the year and term picker.
- Each course's AKTS is read once from its course page. Only when SABİS gives none (a course
  without a group) can it be typed in.
- "What if" on the *Transkript* page: each letter becomes a list, also for courses not taken
  yet (ALMADI). Pick another letter and every term's *Dönem Sonu* and *Genel* rows are worked out
  again, with the changed values highlighted and the overall average before → after above the
  terms. Nothing is saved: a button, or a page refresh, brings back the real letters.
- Settings: *Ayarlar* in the popup's footer turns each feature on or off: the *Ödevler ve
  Sınavlar* page in SABİS, the grade helper, the transcript what-if, automatic sync, quizzes,
  reminders, new-item alerts and the toolbar badge. All are on by default. Turning quizzes off
  also deletes the saved quizzes.

### Changed

- A calmer popup: *Güncelle* and *Ayarlar* are icon buttons at the top right, the summary is
  just "2 ödev · 1 sınav", an exam shows only its room and seat (the whole place is in its
  tooltip), the next class reads "Yarın 09:00 · Derslik 1102 · Course name", and the footer says "29 dk önce" and *Tüm sayfa*.

### Removed

- *Tamamlanan ve geçmiş* in the popup: it lists only what is still to do. Done and past items are
  still on the *Ödevler ve Sınavlar* page.

## [1.7.1] - 2026-12-12

### Changed

- Homework can no longer be ticked or unticked after its deadline: the circle stays as it was
  when the deadline passed.

### Fixed

- Sync found no courses ("Seçilen Dersler sayfasında ders bulunamadı"), because SABİS now opens
  each course on *Seçilen Dersler* from a card instead of a link. Both forms are read now.
- *Dönem ilerlemesi* counted homework whose deadline passed without being done. It now counts
  only homework that is done or still open.
- Opening a course from another year or term (with the year picker on *Seçilen Dersler*) added
  its old homework to the list. Only the current term's courses are kept now, and sync removes
  homework and quizzes of other courses.

## [1.7.0] - 2026-12-11

### Added
- Quizzes (*kısa sınav*): sync also reads each course's *Sınavlar* tab, and a
  *Yeni kısa sınav* alert shows when a teacher adds one.
- Quiz dates are read from the exam site (`esinav.sabis`) when you open a quiz's page or the
  *Sınav Listesi* page yourself. Dated quizzes count like exams: countdown, badge, reminder,
  *Takvime ekle*. Quizzes without a date are listed under the table with a link to their page.
- *Takvime ekle* also adds the rest of the term's classes from *Ders Programı*, with rooms
  and without reminders.
- The popup shows the *Yeni* / *Yer değişti* / *Saat değişti* tags too.

### Changed
- Summary tiles: *Sonraki teslim* with a dot that follows the time left and the course name;
  the exam tile shows *İngilizce III · 1. Oturum* with the place on its own line.
- The page header no longer repeats the counts shown in the tiles.
- The popup's footer link is now *Tüm sayfayı aç*: it opens the *Ödevler ve Sınavlar* page
  inside SABİS instead of the course list.

## [1.6.0] - 2026-12-11

### Added
- Class schedule from *Ders Programı*, read during sync or when the page is opened.
- *Bugünkü dersler* card on the *Ödevler ve Sınavlar* page: today's classes with rooms and
  the current class marked *şimdi*; after the last class, the next day with classes.
- The popup shows the class going on now, or the next one.

## [1.5.0] - 2026-12-11

### Added
- The *Ödevler ve Sınavlar* page now uses the whole screen: summary tiles (nearest
  deadline, next exam, this week, term progress), a table with place and date columns,
  search, filter counts, a month calendar that filters by day, and a list of recent changes.
- *Takvime ekle*: download every upcoming deadline and exam as an `.ics` file, with a
  reminder one day before.
- Exam change alerts: a notification when a new exam appears or when an exam's date, time,
  room or seat changes. Changed and new items get a tag in the table for 3 days.

### Fixed
- Roman numerals in course names stay as they are ("İngilizce III", not "İngilizce Iıı").

## [1.4.0] - 2026-12-11

### Added
- Automatic sync: while a SABİS tab is open and you are logged in, the list refreshes
  itself at most every 3 hours. After a failed try it waits 10 minutes.
- New homework alert: a desktop notification when a sync finds homework that wasn't
  there before (one summary notification when there are more than 3). The first sync
  and newly added courses stay quiet.

### Fixed
- When the extension is reloaded or updated while SABİS is open, the page no longer
  throws "Extension context invalidated" every second. It stops and asks you to reload
  the page instead.

## [1.3.0] - 2026-12-11

### Added
- *Ödevler ve Sınavlar* item in SABİS's left menu, right under *Sınav Takvimi*. It opens
  the list as a wide page inside SABİS, with a red badge for items due within 3 days.

### Changed
- The list is now one shared module (`list-view.js`, `list-view.css`) used by both the
  popup and the page inside SABİS.
- The chosen filter is kept in extension storage, so the popup and the page share it.

## [1.2.1] - 2026-12-10

### Changed
- Renamed the project from SABİS+ to **BetterSABIS**, because another extension
  already uses the name "SABIS PLUS". The repository moved to `Nannati/bettersabis`.
- New "B" mark in the header and the app icon.

## [1.2.0] - 2026-12-10

### Changed
- Redesigned popup: a calmer, neutral look where colour only marks urgency;
  items grouped by day (*Bugün*, *Yarın*, *Bu hafta*, *Daha sonra*); round checkboxes;
  shorter countdowns; course names in normal case instead of capitals; icons instead of emojis.
- New app icon.

### Added
- Dark mode that follows the system setting.

## [1.1.0] - 2026-12-10

### Added
- Exams from the *Sınav Takvimi* page in the same list as homework, with the exam
  type, countdown to the start time, room and seat number.
- Filters for all items, homework only or exams only.
- Exams in the toolbar badge, and a reminder 24 hours before each exam.
- Parser tests (`npm test`) with made-up pages that have the same structure as SABİS.

## [1.0.0] - 2026-12-10

### Added
- Homework deadlines from every course in one list, with live countdowns.
- One-click sync of all courses, and auto-update when a course's *Ödevler* tab is opened.
- Mark as done, toolbar badge and a reminder 24 hours before each deadline.
- Turkish interface via `chrome.i18n`.

[Unreleased]: https://github.com/Nannati/bettersabis/compare/v1.10.0...HEAD
[1.10.0]: https://github.com/Nannati/bettersabis/compare/v1.9.0...v1.10.0
[1.9.0]: https://github.com/Nannati/bettersabis/compare/v1.8.0...v1.9.0
[1.8.0]: https://github.com/Nannati/bettersabis/compare/v1.7.1...v1.8.0
[1.7.1]: https://github.com/Nannati/bettersabis/compare/v1.7.0...v1.7.1
[1.7.0]: https://github.com/Nannati/bettersabis/compare/v1.6.0...v1.7.0
[1.6.0]: https://github.com/Nannati/bettersabis/compare/v1.5.0...v1.6.0
[1.5.0]: https://github.com/Nannati/bettersabis/compare/v1.4.0...v1.5.0
[1.4.0]: https://github.com/Nannati/bettersabis/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/Nannati/bettersabis/compare/v1.2.1...v1.3.0
[1.2.1]: https://github.com/Nannati/bettersabis/compare/v1.2.0...v1.2.1
[1.2.0]: https://github.com/Nannati/bettersabis/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/Nannati/bettersabis/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/Nannati/bettersabis/releases/tag/v1.0.0
