# Chrome Web Store listing (Turkish)

Texts to paste into the Chrome Web Store Developer Dashboard. The short description
("Summary") comes from `extDescription` in `_locales/tr/messages.json`.

## Store listing

**Name:** BetterSABIS

**Summary (max 132 characters, from the manifest):**
SABİS için resmi olmayan eklenti: tüm ödevler, sınavlar ve kısa sınavlar geri sayımla tek listede; yeni ödev ve sınav uyarıları.

**Category:** Education (Eğitim)

**Language:** Türkçe

**Description:**

```
BetterSABIS, Sakarya Üniversitesi öğrencileri için SABİS'e eksik özellikleri ekler.
Tüm derslerinizin ödevleri, sınavları ve kısa sınavları tek bir listede, geri sayımla.

ÖDEVLER
• Tüm derslerin ödev teslim tarihleri tek listede, canlı geri sayımla
• Tamamlandı olarak işaretleme
• Teslimden 24 saat önce hatırlatma ve araç çubuğunda yaklaşan teslim sayısı
• Yeni ödev eklendiğinde bildirim

SINAVLAR VE KISA SINAVLAR
• Sınav Takvimi'ndeki tüm sınavlar: tür, tarih, saat, derslik ve sıra numarası
• Sınavın yeri veya saati değişince bildirim
• Derslerin Sınavlar sekmesindeki kısa sınavlar ve yeni kısa sınav bildirimi

SABİS İÇİNDE
• Sol menüye "Ödevler ve Sınavlar" sayfası eklenir
• Özet kartlar, aranabilir tablo, aylık takvim ve son değişiklikler
• Bugünkü dersleriniz, derslik bilgisiyle
• "Takvime ekle": ödev, sınav ve dersleri Google Takvim, Outlook veya telefonunuza ekleyin (.ics)

GİZLİLİK
• Tüm veriler yalnızca kendi tarayıcınızda saklanır; hiçbir sunucuya gönderilmez
• Şifreniz hiçbir zaman okunmaz; SABİS'e kendiniz giriş yaparsınız
• Açık kaynak: https://github.com/Nannati/bettersabis

NASIL KULLANILIR
1. SABİS'e giriş yapın
2. Eklenti simgesine veya SABİS menüsündeki "Ödevler ve Sınavlar"a tıklayın
3. "Güncelle"ye basın. Sonrasında liste, SABİS açıkken birkaç saatte bir kendiliğinden güncellenir

Bu eklenti resmi değildir; Sakarya Üniversitesi veya BAUM ile bir bağlantısı yoktur.
SABİS sayfalarını değiştirirse eklenti güncellenene kadar bazı özellikler çalışmayabilir.
```

**Screenshots (1280×800):** `docs/store/screenshot-1-page.png` (the page inside SABİS) and
`docs/store/screenshot-2-popup.png` (the popup, light and dark). They use made-up courses and homework.

**Icon:** `icons/icon128.png`

## Privacy practices

**Single purpose:**
SABİS'teki (Sakarya Üniversitesi öğrenci bilgi sistemi) ödev, sınav ve kısa sınavları geri sayımla
tek bir listede göstermek ve yaklaşan teslimler ile değişiklikler için hatırlatma yapmak.

**Permission justifications:**

| Permission | Justification |
|---|---|
| `storage` | Ödev, sınav ve ders programını yalnızca kullanıcının tarayıcısında saklamak için. Hiçbir veri dışarı gönderilmez. |
| `alarms` | Her 15 dakikada bir rozet sayısını ve hatırlatmaları güncellemek, ve SABİS açıksa birkaç saatte bir otomatik güncelleme yapmak için. |
| `notifications` | Teslimden 24 saat önce hatırlatma, yeni ödev ve sınav yeri/saati değişikliği bildirimleri için. |
| Host: `obs.sabis.sakarya.edu.tr` | Ödev, sınav ve ders programını SABİS sayfalarından okumak ve SABİS menüsüne "Ödevler ve Sınavlar" sayfasını eklemek için. |
| Host: `esinav.sabis.sakarya.edu.tr` | Yalnızca kullanıcının kendisinin açtığı kısa sınav bilgi sayfalarından sınav tarih ve saatini okumak için. Sayfada hiçbir şeye tıklanmaz. |

**Remote code:** No. All code is in the package.

**Data usage:** The extension reads course, homework and exam information from SABİS pages and stores
it only in `chrome.storage.local`. It is never transmitted off the device. Check the three
certifications (no selling, no unrelated use, no creditworthiness use).
In the data type list, follow the dashboard's current definition of "collected": if it counts data
that stays on the device, tick **Website content**; otherwise tick nothing.

**Privacy policy URL:** https://github.com/Nannati/bettersabis/blob/main/PRIVACY.md
(works once the repository is public).
