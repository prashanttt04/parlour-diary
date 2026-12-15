# Parlour Diary: Android app

An offline Android app for a beauty parlour run by one owner. It records services (threading, facial…), product sales and stock, expenses, udhaar (credit), customers, bookings and packages, and shows reports.

## Install on Mom's phone
1. Download `ParlourDiary.apk` from the [Releases page](../../releases/latest), or from the repository root, and copy it to the phone. Sending it to yourself on WhatsApp works, as does a USB cable or Google Drive.
2. Tap it on the phone. Android asks to **allow installing from this source**; allow it once.
3. Open **Parlour Diary**, choose English or हिंदी, type the parlour name and tap **Start**.
4. Go to **More → Services & prices** and correct the sample prices to her real prices.
5. Optional: **More → Settings → Set PIN**.

## Build
Requirements: Android SDK (`local.properties` points to it) and a JDK 17+ (Android Studio's bundled `jbr` works).

```bash
export JAVA_HOME="/c/Program Files/Android/Android Studio/jbr"
./gradlew assembleRelease     # -> app/build/outputs/apk/release/app-release.apk
```
Or open this folder in Android Studio and press **Run**.

## How it's built
| Part | Where |
|---|---|
| Native shell (WebView, storage, file save/share, WhatsApp links, Back button) | `app/src/main/java/com/parlourdiary/app/MainActivity.java` |
| File sharing provider (backups and Excel exports to WhatsApp, Drive) | `ShareProvider.java` |
| Low-stock notifications and daily check alarm | `Notifier.java`, `StockAlarmReceiver.java` |
| All screens and logic | `app/src/main/assets/www/app.js` |
| English and Hindi text, starter service list | `app/src/main/assets/www/i18n.js` |
| Look and feel | `app/src/main/assets/www/style.css` |

- **No ads, no account, no server.** Data is stored in the app's private storage (`data.json`) and never uploaded. The internet permission is there only so Google Play services can download the barcode scanner module.
- **Barcode scanning** uses Google's code scanner (`play-services-code-scanner`). It needs no camera permission because Google Play services shows the camera screen. USB and Bluetooth barcode scanners also work: they type the code into the bill's search box and press Enter.
- **Data safety:**
  - Every save is atomic.
  - A daily snapshot is kept for 30 days.
  - She can take a manual backup to WhatsApp or Drive, and the app reminds her weekly.
  - Android Auto Backup saves the data to her Google account.
- **Signing:** the release build is signed with the debug key so it installs directly. **Keep building on this same computer:** if the signing key changes, an update can't install over the old app, and she would have to uninstall it (losing data unless she has a backup). For a Play Store release, create a proper release keystore.

## Features (roadmap phases 1–4)
- One-tap billing: services, products, packages, other items, discount, Cash / UPI / Udhaar (full or part payment)
- WhatsApp bill, booking reminder, udhaar reminder and "time for your next visit" messages
- Expenses with categories; restocking can add an expense automatically
- Product stock with low-stock alerts, stock value and profit per piece
- **Stock history** for each product, and for all products together: every sale, restock and correction, with the stock left after each. Restocks and corrections can be deleted and undone.
- **Low-stock phone notifications:**
  - An instant alert when a sale brings a product down to its warning level, and again when it runs out.
  - A daily reminder at a chosen time listing everything that's low, even if the app isn't opened.
  - Set up in More → Settings. Uses `POST_NOTIFICATIONS`, and `RECEIVE_BOOT_COMPLETED` to keep the daily reminder after a restart.
- **Profit per sale:** each product line in a bill shows buying price, selling price and profit. Profit uses the buying price at the time of the sale, so later price changes don't alter old profits.
- **Barcode scanning:**
  - Scan a product into the bill.
  - Scan an unknown code to create a new product.
  - Scan in the stock screen to add stock.
- Customers: visit history, total spent, notes (skin type, allergies), udhaar, packages
- Bookings with advance payment; the advance is deducted from the final bill
- Reports: day, week, month or year; earnings, expenses and profit; chart or table; top services; product sales; cash vs UPI; export to Excel (CSV)
- Hindi and English, bigger-text mode, PIN lock (re-locks after 1 minute in the background), undo after delete
