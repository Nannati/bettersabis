# Chrome Web Store listing (Turkish)

Texts to paste into the Chrome Web Store Developer Dashboard. The short description
("Summary") comes from `extDescription` in `_locales/tr/messages.json`.

## Store listing

**Name:** BetterSABIS

**Summary (max 132 characters, from the manifest):**
SABİS için resmi olmayan eklenti: ödev, sınav ve kısa sınavlar geri sayımla tek listede; not ortalaması ve transkript hesaplama.

**Category:** Education (Eğitim)

**Language:** Türkçe

**Description:**

```
Ödev, sınav ve kısa sınavlarınız tek listede, geri sayımla.

[TR]

BetterSABIS - Sakarya Üniversitesi öğrencileri için SABİS'e eksik özellikleri ekler.

📚 ÖDEVLER
- Tüm derslerin teslim tarihleri tek listede, canlı geri sayımla
- Teslimden 24 saat önce hatırlatma, yeni ödev bildirimi

📝 SINAVLAR
- Sınav takvimi: tarih, saat, derslik ve sıra numarası
- Kısa sınavlar ve sınav yeri/saati değişince bildirim

✅ KENDİ GÖREVLERİNİZ
- "Final için çalış" gibi görevler ekleyin: aynı liste, geri sayım ve hatırlatma

📅 SABİS İÇİNDE
- Menüde "Ödevler ve Sınavlar" sayfası ve bugünkü dersleriniz
- Takvime ekle: Google Takvim, Outlook veya telefonunuz

🎓 NOTLAR
- Seçilen Dersler'de her dersin ağırlıklı puanı ve dönem ortalaması (AKTS ile)
- Final notunu deneyin: puanınız ve tahmini harf notunuz hemen hesaplanır (üniversitenin standart tablosuna göre, çan hariç)
- Transkript'te harf notlarını değiştirip genel ortalamanın nasıl değişeceğini görün
- Mezuniyet: tamamladığınız AKTS ve geçmeniz gereken dersler

⚙️ AYARLAR
- Her özelliği açılır pencereden açıp kapatabilirsiniz

🔒 GİZLİLİK
- Veriler yalnızca tarayıcınızda kalır, hiçbir yere gönderilmez; notlarınız saklanmaz
- Şifreniz okunmaz; açık kaynak: github.com/Nannati/bettersabis

Resmi değildir; Sakarya Üniversitesi ile bağlantısı yoktur.

[EN]

BetterSABIS - adds the missing features to SABİS for Sakarya University students.

📚 HOMEWORK
- Every course's deadlines in one list, with live countdowns
- A reminder 24 hours before each deadline, alerts for new homework

📝 EXAMS
- Exam calendar: date, time, room and seat number
- Quizzes, and alerts when an exam's room or time changes

✅ YOUR OWN TASKS
- Add tasks such as "study for the final": same list, countdown and reminder

📅 INSIDE SABİS
- An "Ödevler ve Sınavlar" page in the menu, with today's classes
- Add to calendar: Google Calendar, Outlook or your phone

🎓 GRADES
- Each course's weighted score and the term average (by AKTS) on Seçilen Dersler
- Try a Final score: your total and estimated letter are worked out at once (by the university's standard table, without the class curve)
- On the Transkript, change letters to see how your overall average would change
- Graduation: the AKTS you have completed and the courses you still have to pass

⚙️ SETTINGS
- Turn each feature on or off from the popup

🔒 PRIVACY
- Your data stays in your browser and is never sent anywhere; grades are not stored
- Your password is never read; open source: github.com/Nannati/bettersabis

Unofficial; not affiliated with Sakarya University.
```

**Screenshots (1280×800):** `docs/store/screenshot-1-page.png` (the page inside SABİS),
`docs/store/screenshot-2-popup.png` (the popup, light and dark) and
`docs/store/screenshot-3-grades.png` (the transcript "what if"). They use made-up courses, homework and grades.

**Icon:** `icons/icon128.png`

**Small promo tile (440×280):** `docs/store/promo-tile-440x280.png`

Upload the screenshots to both *Localized screenshots* (Turkish) and *Global screenshots*.
No promo video and no marquee tile.

## Privacy practices

**Single purpose:**
SABİS'i (Sakarya Üniversitesi öğrenci bilgi sistemi) öğrenciler için daha kullanışlı hale getirmek:
ödev, sınav ve kısa sınavları geri sayımla tek listede göstermek, hatırlatma yapmak ve SABİS'te
görülen notlardan ortalama hesaplamak.

**Permission justifications:**

| Permission | Justification |
|---|---|
| `storage` | Ödev, sınav ve ders programını, derslerin AKTS değerlerini, kullanıcının eklediği görevleri ve ayarları yalnızca kullanıcının tarayıcısında saklamak için. Notlar saklanmaz. Hiçbir veri dışarı gönderilmez. |
| `alarms` | Her 15 dakikada bir rozet sayısını ve hatırlatmaları güncellemek, ve SABİS açıksa birkaç saatte bir otomatik güncelleme yapmak için. |
| `notifications` | Teslim, sınav ve görevlerden önce hatırlatma, yeni ödev ve sınav yeri/saati değişikliği bildirimleri için. |
| Host: `obs.sabis.sakarya.edu.tr` | Ödev, sınav ve ders programını SABİS sayfalarından okumak, SABİS menüsüne "Ödevler ve Sınavlar" sayfasını eklemek, Seçilen Dersler ve Transkript sayfalarında ortalama, tahmini harf notu ve mezuniyet durumunu hesaplamak için. |
| Host: `esinav.sabis.sakarya.edu.tr` | Yalnızca kullanıcının kendisinin açtığı kısa sınav bilgi sayfalarından sınav tarih ve saatini okumak için. Sayfada hiçbir şeye tıklanmaz. |

**Remote code:** No. All code is in the package.

**Data usage:** The extension reads course, homework and exam information from SABİS pages and stores
it only in `chrome.storage.local`, with the tasks the user adds. Grades are read from SABİS's grade
pages to work out averages and are never stored; only each course's AKTS is. It is never transmitted off the device. Check the three
certifications (no selling, no unrelated use, no creditworthiness use).
In the data type list, follow the dashboard's current definition of "collected": if it counts data
that stays on the device, tick **Website content**; otherwise tick nothing.

**Privacy policy URL:** https://github.com/Nannati/bettersabis/blob/main/PRIVACY.md
(works once the repository is public).
