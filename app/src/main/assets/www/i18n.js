/* Parlour Diary: text in English and Hindi, plus starter data. */
'use strict';

const I18N = {
  en: {
    navHome: 'Home', navCustomers: 'Customers', navAppts: 'Bookings', navReports: 'Reports', navMore: 'More',
    welcome: 'Welcome to Parlour Diary', welcomeSub: 'Record every customer, expense and product sale, in one tap.',
    chooseLang: 'Language', shopName: 'Parlour name', shopNamePh: 'e.g. Shree Beauty Parlour',
    welcomeNote: 'A starter list of common services with sample prices will be added. You can change any price later in More → Services.',
    start: 'Start', restoreExisting: 'I have a backup file. Restore it', setupDone: 'All set! Tap "New Bill" when a customer comes.',

    todayEarn: "Today's earnings", todayExp: 'Expenses', todayProfit: 'Profit', thisMonth: 'This month',
    earned: 'Earned', spent: 'Spent', profit: 'Profit', earnings: 'Earnings', expenses: 'Expenses',
    newBill: 'New Bill', addExpense: 'Add Expense', addAppt: 'New Booking', todayAppts: "Today's bookings", seeAll: 'See all',
    todayEntries: "Today's entries", bills: 'bills', noEntriesToday: 'Nothing recorded today yet.',
    backupOld: 'Last backup was on {d}. Take a backup now so no data is lost.', backupNever: 'No backup yet. Take a backup so your records are safe.',
    backupNow: 'Backup', lowStockBanner: '{n} product(s) running low',

    walkIn: 'Walk-in customer', tapAddCustomer: 'Tap to choose or add a customer (optional)', oldDue: 'Old due',
    services: 'Services', products: 'Products', packages: 'Packages', otherItem: 'Other', search: 'Search',
    thisBill: 'This bill', tapToAdd: 'Tap a service above to add it.', discount: 'Discount', total: 'Total',
    cash: 'Cash', pending: 'Udhaar', paidNowPh: 'Amount paid now (leave empty if nothing)', saveBill: 'Save Bill',
    editBill: 'Edit Bill', remove: 'Remove', left: 'left', noServices: 'No services yet. Add them in More → Services.',
    noProducts: 'No products yet.', addProducts: 'Add products', usePackage: 'Use from package', sellPackage: 'Sell a package',
    sessions: 'sessions', sessionsLeft: '{n} left', noPackages: 'No packages yet. Add them in More → Packages.',
    fromPackage: 'package', noSessionsLeft: 'No sessions left in this package', advanceAdjust: 'Advance already paid',
    stockNegative: 'Stock of {n} is finished. Update stock later.',
    needCustomerDue: 'Choose the customer to keep udhaar', needCustomerPkg: 'Choose the customer for a package',
    itemName: 'Item name', itemNamePh: 'e.g. Saree draping', saveAsService: 'Save to my services list', add: 'Add',
    billSaved: 'Bill saved', sendReceiptWa: 'Send bill on WhatsApp', nextCustomer: 'Next customer', close: 'Close',
    discardBill: 'Leave this bill without saving?', discard: 'Leave',
    customer: 'Customer', paid: 'Paid', due: 'Due', thankYou: 'Thank you! Visit again 🌸', receipt: 'Bill',
    edit: 'Edit', delete: 'Delete', deleteBillQ: 'Delete this bill?', billDeleted: 'Bill deleted', deleted: 'Deleted', undo: 'Undo',

    chooseCustomer: 'Choose customer', searchNamePhone: 'Search name or phone', newCustomer: 'New customer',
    name: 'Name', phone: 'Phone', addAndSelect: 'Add', noCustomersYet: 'No customers found.',
    customersCount: '{n} customers', totalToCollect: 'Total udhaar to collect', showDues: 'Show', showAll: 'Show all',
    lastVisit: 'Last visit', totalSpent: 'Total spent', visits: 'Visits', daysAgo: '{n} days ago', yesterday: 'Yesterday',
    pendingAmount: 'Udhaar', receivePayment: 'Payment received', remind: 'Remind', notes: 'Notes',
    notesPh: 'Skin type, allergies, preferred products…', bought: 'Bought', completed: 'Completed', upcoming: 'Upcoming',
    visitHistory: 'Visit history', noVisits: 'No visits yet.', deleteCustomer: 'Delete customer',
    deleteCustomerQ: 'Delete this customer? Their old bills stay in reports.', editCustomer: 'Edit customer',
    duePaid: 'Udhaar paid', enterName: 'Please enter a name', enterAmount: 'Please enter an amount', paymentSaved: 'Payment saved',
    msgVisit: '💬 "Time for your next visit"', msgHello: '💬 Just say Namaste',
    tplVisit: 'Namaste {name} 🌸\nIt has been a while! Time for your next visit at {shop}. Reply to book a time.',
    tplHello: 'Namaste {name} 🌸\n— {shop}',
    tplDue: 'Namaste {name},\nA gentle reminder that {amt} is pending at {shop}. Please pay when convenient. Thank you! 🌸',
    tplAppt: 'Namaste {name} 🌸\nReminder of your booking at {shop}:\n📅 {date}, {time}\n💇 {service}\nSee you soon!',

    goToday: 'Go to today', today: 'Today', noAppts: 'No bookings for this day.', editAppt: 'Edit booking',
    date: 'Date', time: 'Time', service: 'Service', advanceTaken: 'Advance taken', mode: 'Paid by', advance: 'Advance',
    booking: 'Booking', startBill: 'Customer came, make bill', sendReminder: 'Reminder', call: 'Call', done: 'Done',
    deleteApptQ: 'Delete this booking?',

    p_day: 'Day', p_week: 'Week', p_month: 'Month', p_year: 'Year',
    unpaidInPeriod: 'Udhaar from these bills still to collect', earningsChart: 'Earnings', showTable: 'Table', showChart: 'Chart',
    tapBar: 'Tap a bar to see that day', noDataPeriod: 'Nothing recorded in this period.',
    topServices: 'Top services', productSales: 'Product sales', whereMoneyWent: 'Where the money went',
    timesDone: 'done {n} times', unitsSold: '{n} sold', exportExcel: 'Export to Excel',
    exportNote: 'Creates a file for the period above that opens in Excel or Google Sheets.', sales: 'Sales',

    servicesPrices: 'Services & prices', servicesCount: '{n} services', productsStock: 'Products & stock',
    productsCount: '{n} products', allExpenses: 'All expenses', packagesHint: 'e.g. 5 facials for ₹2500',
    backupRestore: 'Backup & restore', lastBackup: 'Last backup', neverBackedUp: 'Never backed up',
    settings: 'Settings', settingsHint: 'Language, PIN lock, text size', help: 'How to use',
    dataOnPhone: 'Your data stays on this phone',
    addService: 'Add service', editService: 'Edit service', serviceName: 'Service name', price: 'Price', category: 'Category', other: 'Other',
    addProduct: 'Add product', editProduct: 'Edit product', productName: 'Product name', sellPrice: 'Selling price (1 piece)', profitPerPiece: 'Profit per piece', marginHint: 'Enter both prices to see your profit per piece',
    costPrice: 'Buying price (1 piece)', inStock: 'Stock now', lowAlertAt: 'Warn when stock is', units: 'units', stockValue: 'Stock value',
    sell: 'Sell', cost: 'Cost', stock: 'Stock', addStock: 'Add stock', qtyBought: 'Quantity bought', totalPaid: 'Total paid',
    addToExpenses: 'Also add this to expenses', stockAdded: 'Stock updated', enterQty: 'Please enter quantity',
    entries: 'Entries', noExpenses: 'No expenses this month.', editExpense: 'Edit expense', amount: 'Amount', note: 'Note',
    packagesExplain: 'Sell a bundle (e.g. 5 facials) once, then use one session at each visit from the bill screen.',
    addPackage: 'Add package', editPackage: 'Edit package', packageName: 'Package name', packageNamePh: 'e.g. 5 Facials',
    activeCustPackages: 'Customers with packages',

    backupNowTitle: 'Take a backup', shareBackup: 'Send backup to WhatsApp / Drive / Email', saveBackupFile: 'Save backup file',
    backupExplain: 'Send the backup file to yourself on WhatsApp or save it to Google Drive. If this phone is lost, you can restore everything from it.',
    backupMsg: 'Parlour Diary backup {d}', backupSaved: 'Backup saved', restore: 'Restore',
    restoreExplain: 'Open a backup file to bring back all records. This replaces the data on this phone.',
    restoreFromFile: 'Open backup file', autoCopies: 'Automatic daily copies',
    autoCopiesExplain: 'The app keeps a copy of each day (last 30 days) on this phone. Use one if something went wrong.',
    googleBackup: 'Google backup',
    googleBackupExplain: 'If "Backup by Google One" is on in your phone settings, Android also saves this app\'s data to your Google account automatically.',
    badBackup: 'This is not a Parlour Diary backup file', restoreConfirm: 'Restore this backup ({s} bills, {c} customers)? Current data on this phone will be replaced.',
    restored: 'Backup restored',

    language: 'Language', bigText: 'Bigger text', pinLock: 'PIN lock', pinOn: 'The app asks for your 4-digit PIN when opened.',
    pinOff: 'Add a 4-digit PIN so nobody else can open your records.', setPin: 'Set PIN', changePin: 'Change PIN', removePin: 'Remove PIN',
    removePinQ: 'Remove the PIN lock?', expenseCats: 'Expense types', newCategory: 'New type', removeCatQ: 'Remove "{c}"?',
    enterPin: 'Enter PIN', newPin: 'Choose a 4-digit PIN', confirmPin: 'Enter the same PIN again', wrongPin: 'Wrong PIN, try again',
    pinMismatch: 'PINs did not match. Try again.', pinSaved: 'PIN saved',
    scanBarcode: 'Scan barcode', barcode: 'Barcode', barcodePh: 'Scan or type (optional)', typeBarcode: 'Type the barcode number', ok: 'OK',
    scanAdded: 'Added {n}', scanNext: 'Scan next', scanNotFound: 'No product has barcode {c}. Add it as a new product?', addNew: 'Add new',
    scanError: 'Scanner not available. Update "Google Play services" or type the barcode.', barcodeUsed: 'This barcode is already used for {n}',
    inStockNow: '{n} in stock',
    stockHistory: 'Stock history', allProducts: 'All products', history: 'History', soldTo: 'Sold to {n}', restocked: 'New stock added',
    stockCorrected: 'Stock corrected', openingStock: 'Product added', startingStock: 'Stock before history started', leftAfter: '{n} left',
    paidAmt: 'Paid {a}', inExpenses: 'added to expenses', profitOnProducts: 'Profit on products', beforeDiscount: 'before discount',
    soldThisMonth: 'Sold this month', profitThisMonth: 'Profit this month', inStockLbl: 'In stock', noStockHistory: 'No stock movements yet.',
    changedInEdit: 'Changed by hand in Edit product', deleteStockEntryQ: 'Delete this stock entry?',
    deleteStockEntryNote: 'Deleting changes the stock back. If this purchase was added to expenses, that expense is removed too.',
    nLowTitle: 'Running low: {n}', nLowText: 'Only {s} left. Buy more soon.', nOutTitle: 'Finished: {n}', nOutText: 'No stock left. Buy more before the next customer asks.',
    notifTitle: 'Low stock alerts', notifBlocked: 'Notifications are turned off for this app.', allow: 'Allow',
    notifInstant: 'Notify me as soon as a product runs low', notifDaily: 'Daily reminder of products running low', at: 'Reminder time',
    notifHint: 'The warning level is set for each product ("Warn when stock is" in Products & stock).',
    testNotif: 'Send a test notification', nTestTitle: 'Parlour Diary', nTestText: 'Notifications are working 🌸',
    yes: 'Yes', cancel: 'Cancel', save: 'Save', saved: 'Saved', saveFailed: 'Could not save! Please take a backup.',

    helpHtml: `
      <p><b>💇 When a customer comes</b><br>Tap <b>New Bill</b> → tap each service done (tap twice for 2) → choose <b>Cash</b>, <b>UPI</b> or <b>Udhaar</b> → <b>Save Bill</b>. Choosing the customer is optional, but it builds her visit history.</p>
      <p><b>🧴 Selling a product</b><br>In the bill, open the <b>Products</b> tab. Stock goes down by itself. Add new stock in More → Products & stock.</p>
      <p><b>➖ Spending money</b><br>Tap <b>Add Expense</b> on Home, type the amount and pick the type (rent, electricity, …).</p>
      <p><b>⏳ Udhaar</b><br>Choose <b>Udhaar</b> when saving a bill. When she pays, open the customer → <b>Payment received</b>. Customers tab shows the total to collect.</p>
      <p><b>📅 Bookings</b><br>Add bridal or other bookings with an advance. On the day, open the booking → <b>Customer came, make bill</b>. The advance is already taken off.</p>
      <p><b>📊 Reports</b><br>See earnings, expenses and profit for any day, week, month or year, plus top services and product sales. Export to Excel.</p>
      <p><b>☁️ Backup</b><br>Once a week: More → Backup → <b>Send backup to WhatsApp / Drive</b>. The app reminds you on Home.</p>
      <p><b>✏️ Mistake?</b><br>Tap any entry to edit or delete it. After deleting, tap <b>Undo</b> to bring it back.</p>`
  },

  hi: {
    navHome: 'होम', navCustomers: 'ग्राहक', navAppts: 'बुकिंग', navReports: 'हिसाब', navMore: 'और',
    welcome: 'पार्लर डायरी में आपका स्वागत है', welcomeSub: 'हर ग्राहक, खर्च और सामान की बिक्री, एक टैप में लिखें।',
    chooseLang: 'भाषा', shopName: 'पार्लर का नाम', shopNamePh: 'जैसे: श्री ब्यूटी पार्लर',
    welcomeNote: 'आम सर्विस की एक सूची और नमूना कीमतें जोड़ दी जाएंगी। कोई भी कीमत बाद में और → सर्विस में बदल सकते हैं।',
    start: 'शुरू करें', restoreExisting: 'मेरे पास बैकअप फ़ाइल है, वापस लाएं', setupDone: 'सब तैयार! ग्राहक आए तो "नया बिल" दबाएं।',

    todayEarn: 'आज की कमाई', todayExp: 'खर्च', todayProfit: 'मुनाफ़ा', thisMonth: 'इस महीने',
    earned: 'कमाई', spent: 'खर्च', profit: 'मुनाफ़ा', earnings: 'कमाई', expenses: 'खर्च',
    newBill: 'नया बिल', addExpense: 'खर्च जोड़ें', addAppt: 'नई बुकिंग', todayAppts: 'आज की बुकिंग', seeAll: 'सब देखें',
    todayEntries: 'आज की एंट्री', bills: 'बिल', noEntriesToday: 'आज अभी तक कुछ नहीं लिखा।',
    backupOld: 'पिछला बैकअप {d} को था। अभी बैकअप लें ताकि डेटा सुरक्षित रहे।', backupNever: 'अभी तक बैकअप नहीं लिया। अपना हिसाब सुरक्षित रखने के लिए बैकअप लें।',
    backupNow: 'बैकअप', lowStockBanner: '{n} सामान ख़त्म होने वाले हैं',

    walkIn: 'आम ग्राहक', tapAddCustomer: 'ग्राहक चुनने या जोड़ने के लिए दबाएं (ज़रूरी नहीं)', oldDue: 'पुराना बाकी',
    services: 'सर्विस', products: 'सामान', packages: 'पैकेज', otherItem: 'अन्य', search: 'खोजें',
    thisBill: 'यह बिल', tapToAdd: 'ऊपर सर्विस दबाकर जोड़ें।', discount: 'छूट', total: 'कुल',
    cash: 'नकद', pending: 'उधार', paidNowPh: 'अभी दिए पैसे (कुछ नहीं दिया तो खाली छोड़ें)', saveBill: 'बिल सेव करें',
    editBill: 'बिल बदलें', remove: 'हटाएं', left: 'बचे', noServices: 'कोई सर्विस नहीं। और → सर्विस में जोड़ें।',
    noProducts: 'कोई सामान नहीं।', addProducts: 'सामान जोड़ें', usePackage: 'पैकेज से इस्तेमाल करें', sellPackage: 'पैकेज बेचें',
    sessions: 'बार', sessionsLeft: '{n} बचे', noPackages: 'कोई पैकेज नहीं। और → पैकेज में जोड़ें।',
    fromPackage: 'पैकेज', noSessionsLeft: 'इस पैकेज में कुछ नहीं बचा', advanceAdjust: 'पहले दिया एडवांस',
    stockNegative: '{n} का स्टॉक ख़त्म है। बाद में स्टॉक अपडेट करें।',
    needCustomerDue: 'उधार के लिए ग्राहक चुनें', needCustomerPkg: 'पैकेज के लिए ग्राहक चुनें',
    itemName: 'नाम', itemNamePh: 'जैसे: साड़ी ड्रेपिंग', saveAsService: 'मेरी सर्विस सूची में जोड़ें', add: 'जोड़ें',
    billSaved: 'बिल सेव हुआ', sendReceiptWa: 'WhatsApp पर बिल भेजें', nextCustomer: 'अगला ग्राहक', close: 'बंद करें',
    discardBill: 'बिना सेव किए बिल छोड़ें?', discard: 'छोड़ें',
    customer: 'ग्राहक', paid: 'दिए', due: 'बाकी', thankYou: 'धन्यवाद! फिर आइए 🌸', receipt: 'बिल',
    edit: 'बदलें', delete: 'मिटाएं', deleteBillQ: 'यह बिल मिटाएं?', billDeleted: 'बिल मिटाया', deleted: 'मिटाया', undo: 'वापस',

    chooseCustomer: 'ग्राहक चुनें', searchNamePhone: 'नाम या फ़ोन से खोजें', newCustomer: 'नया ग्राहक',
    name: 'नाम', phone: 'फ़ोन', addAndSelect: 'जोड़ें', noCustomersYet: 'कोई ग्राहक नहीं मिला।',
    customersCount: '{n} ग्राहक', totalToCollect: 'कुल उधार लेना है', showDues: 'देखें', showAll: 'सब देखें',
    lastVisit: 'पिछली बार', totalSpent: 'कुल खर्च किया', visits: 'बार आईं', daysAgo: '{n} दिन पहले', yesterday: 'कल',
    pendingAmount: 'उधार', receivePayment: 'पैसे मिले', remind: 'याद दिलाएं', notes: 'नोट',
    notesPh: 'स्किन टाइप, एलर्जी, पसंद का सामान…', bought: 'खरीदा', completed: 'पूरा', upcoming: 'आने वाली',
    visitHistory: 'पिछली विज़िट', noVisits: 'अभी कोई विज़िट नहीं।', deleteCustomer: 'ग्राहक मिटाएं',
    deleteCustomerQ: 'यह ग्राहक मिटाएं? पुराने बिल हिसाब में रहेंगे।', editCustomer: 'ग्राहक बदलें',
    duePaid: 'उधार चुकाया', enterName: 'कृपया नाम लिखें', enterAmount: 'कृपया रकम लिखें', paymentSaved: 'पैसे जमा हुए',
    msgVisit: '💬 "अगली विज़िट का समय"', msgHello: '💬 सिर्फ़ नमस्ते',
    tplVisit: 'नमस्ते {name} 🌸\nकाफ़ी दिन हो गए! {shop} में आपकी अगली विज़िट का समय हो गया है। समय बुक करने के लिए जवाब दें।',
    tplHello: 'नमस्ते {name} 🌸\n— {shop}',
    tplDue: 'नमस्ते {name},\n{shop} में आपके {amt} बाकी हैं। सुविधा से दे दीजिए। धन्यवाद! 🌸',
    tplAppt: 'नमस्ते {name} 🌸\n{shop} में आपकी बुकिंग की याद:\n📅 {date}, {time}\n💇 {service}\nजल्द मिलते हैं!',

    goToday: 'आज पर जाएं', today: 'आज', noAppts: 'इस दिन कोई बुकिंग नहीं।', editAppt: 'बुकिंग बदलें',
    date: 'तारीख', time: 'समय', service: 'सर्विस', advanceTaken: 'एडवांस लिया', mode: 'कैसे दिया', advance: 'एडवांस',
    booking: 'बुकिंग', startBill: 'ग्राहक आ गईं, बिल बनाएं', sendReminder: 'याद दिलाएं', call: 'कॉल', done: 'हो गया',
    deleteApptQ: 'यह बुकिंग मिटाएं?',

    p_day: 'दिन', p_week: 'हफ़्ता', p_month: 'महीना', p_year: 'साल',
    unpaidInPeriod: 'इन बिलों का उधार अभी बाकी', earningsChart: 'कमाई', showTable: 'टेबल', showChart: 'चार्ट',
    tapBar: 'उस दिन का हिसाब देखने के लिए बार दबाएं', noDataPeriod: 'इस समय में कुछ नहीं लिखा।',
    topServices: 'सबसे ज़्यादा सर्विस', productSales: 'सामान की बिक्री', whereMoneyWent: 'पैसा कहाँ गया',
    timesDone: '{n} बार', unitsSold: '{n} बिके', exportExcel: 'Excel में निकालें',
    exportNote: 'ऊपर चुने समय की फ़ाइल बनाता है जो Excel या Google Sheets में खुलती है।', sales: 'बिक्री',

    servicesPrices: 'सर्विस और कीमत', servicesCount: '{n} सर्विस', productsStock: 'सामान और स्टॉक',
    productsCount: '{n} सामान', allExpenses: 'सारे खर्च', packagesHint: 'जैसे: 5 फेशियल ₹2500 में',
    backupRestore: 'बैकअप और रीस्टोर', lastBackup: 'पिछला बैकअप', neverBackedUp: 'कभी बैकअप नहीं लिया',
    settings: 'सेटिंग', settingsHint: 'भाषा, पिन लॉक, अक्षर का आकार', help: 'कैसे इस्तेमाल करें',
    dataOnPhone: 'आपका डेटा इसी फ़ोन में रहता है',
    addService: 'सर्विस जोड़ें', editService: 'सर्विस बदलें', serviceName: 'सर्विस का नाम', price: 'कीमत', category: 'प्रकार', other: 'अन्य',
    addProduct: 'सामान जोड़ें', editProduct: 'सामान बदलें', productName: 'सामान का नाम', sellPrice: 'बेचने की कीमत (1 नग)', profitPerPiece: 'एक नग पर मुनाफ़ा', marginHint: 'मुनाफ़ा देखने के लिए दोनों कीमतें लिखें',
    costPrice: 'खरीद की कीमत (1 नग)', inStock: 'अभी स्टॉक', lowAlertAt: 'इतना बचे तो बताएं', units: 'नग', stockValue: 'स्टॉक की कीमत',
    sell: 'बिक्री', cost: 'खरीद', stock: 'स्टॉक', addStock: 'स्टॉक जोड़ें', qtyBought: 'कितने खरीदे', totalPaid: 'कुल कितने पैसे दिए',
    addToExpenses: 'इसे खर्च में भी जोड़ें', stockAdded: 'स्टॉक अपडेट हुआ', enterQty: 'कृपया संख्या लिखें',
    entries: 'एंट्री', noExpenses: 'इस महीने कोई खर्च नहीं।', editExpense: 'खर्च बदलें', amount: 'रकम', note: 'नोट',
    packagesExplain: 'एक बार पैकेज बेचें (जैसे 5 फेशियल), फिर हर विज़िट पर बिल में से एक इस्तेमाल करें।',
    addPackage: 'पैकेज जोड़ें', editPackage: 'पैकेज बदलें', packageName: 'पैकेज का नाम', packageNamePh: 'जैसे: 5 फेशियल',
    activeCustPackages: 'पैकेज वाले ग्राहक',

    backupNowTitle: 'बैकअप लें', shareBackup: 'बैकअप WhatsApp / Drive / ईमेल पर भेजें', saveBackupFile: 'बैकअप फ़ाइल सेव करें',
    backupExplain: 'बैकअप फ़ाइल WhatsApp पर खुद को भेजें या Google Drive में रखें। फ़ोन खो जाए तो सब कुछ इससे वापस आ जाएगा।',
    backupMsg: 'पार्लर डायरी बैकअप {d}', backupSaved: 'बैकअप सेव हुआ', restore: 'वापस लाएं',
    restoreExplain: 'सारा हिसाब वापस लाने के लिए बैकअप फ़ाइल खोलें। इससे इस फ़ोन का डेटा बदल जाएगा।',
    restoreFromFile: 'बैकअप फ़ाइल खोलें', autoCopies: 'रोज़ की अपने-आप कॉपी',
    autoCopiesExplain: 'ऐप हर दिन की एक कॉपी (पिछले 30 दिन) इसी फ़ोन में रखता है। कुछ गड़बड़ हो तो इसका इस्तेमाल करें।',
    googleBackup: 'Google बैकअप',
    googleBackupExplain: 'अगर फ़ोन की सेटिंग में "Backup by Google One" चालू है, तो Android इस ऐप का डेटा आपके Google अकाउंट में अपने-आप भी रखता है।',
    badBackup: 'यह पार्लर डायरी की बैकअप फ़ाइल नहीं है', restoreConfirm: 'यह बैकअप वापस लाएं ({s} बिल, {c} ग्राहक)? इस फ़ोन का अभी का डेटा बदल जाएगा।',
    restored: 'बैकअप वापस आ गया',

    language: 'भाषा', bigText: 'बड़े अक्षर', pinLock: 'पिन लॉक', pinOn: 'ऐप खोलते समय 4 अंकों का पिन पूछेगा।',
    pinOff: '4 अंकों का पिन लगाएं ताकि कोई और आपका हिसाब न खोल सके।', setPin: 'पिन लगाएं', changePin: 'पिन बदलें', removePin: 'पिन हटाएं',
    removePinQ: 'पिन लॉक हटाएं?', expenseCats: 'खर्च के प्रकार', newCategory: 'नया प्रकार', removeCatQ: '"{c}" हटाएं?',
    enterPin: 'पिन डालें', newPin: '4 अंकों का पिन चुनें', confirmPin: 'वही पिन फिर डालें', wrongPin: 'गलत पिन, फिर कोशिश करें',
    pinMismatch: 'पिन मेल नहीं खाए। फिर कोशिश करें।', pinSaved: 'पिन सेव हुआ',
    scanBarcode: 'बारकोड स्कैन करें', barcode: 'बारकोड', barcodePh: 'स्कैन करें या लिखें (ज़रूरी नहीं)', typeBarcode: 'बारकोड नंबर लिखें', ok: 'ठीक है',
    scanAdded: '{n} जोड़ा', scanNext: 'अगला स्कैन', scanNotFound: 'बारकोड {c} किसी सामान का नहीं है। नया सामान जोड़ें?', addNew: 'नया जोड़ें',
    scanError: 'स्कैनर नहीं चला। "Google Play services" अपडेट करें या बारकोड लिखें।', barcodeUsed: 'यह बारकोड पहले से {n} का है',
    inStockNow: '{n} स्टॉक में',
    stockHistory: 'स्टॉक का हिसाब', allProducts: 'सारे सामान', history: 'हिसाब', soldTo: '{n} को बेचा', restocked: 'नया स्टॉक आया',
    stockCorrected: 'स्टॉक ठीक किया', openingStock: 'सामान जोड़ा', startingStock: 'हिसाब शुरू होने से पहले का स्टॉक', leftAfter: '{n} बचे',
    paidAmt: '{a} दिए', inExpenses: 'खर्च में जोड़ा', profitOnProducts: 'सामान पर मुनाफ़ा', beforeDiscount: 'छूट से पहले',
    soldThisMonth: 'इस महीने बिके', profitThisMonth: 'इस महीने मुनाफ़ा', inStockLbl: 'स्टॉक में', noStockHistory: 'अभी कोई स्टॉक का लेन-देन नहीं।',
    changedInEdit: 'सामान बदलें में हाथ से बदला', deleteStockEntryQ: 'यह स्टॉक एंट्री मिटाएं?',
    deleteStockEntryNote: 'मिटाने पर स्टॉक वापस बदल जाएगा। अगर यह खरीद खर्च में जोड़ी थी, तो वह खर्च भी हट जाएगा।',
    nLowTitle: 'कम बचा: {n}', nLowText: 'सिर्फ़ {s} बचे हैं। जल्दी और मँगवाएं।', nOutTitle: 'ख़त्म: {n}', nOutText: 'स्टॉक ख़त्म हो गया। अगला ग्राहक माँगे उससे पहले मँगवाएं।',
    notifTitle: 'कम स्टॉक की सूचना', notifBlocked: 'इस ऐप की सूचनाएं बंद हैं।', allow: 'चालू करें',
    notifInstant: 'सामान कम होते ही सूचना दें', notifDaily: 'कम सामान की रोज़ याद दिलाएं', at: 'याद दिलाने का समय',
    notifHint: 'हर सामान की चेतावनी की संख्या "सामान और स्टॉक" में "इतना बचे तो बताएं" से तय होती है।',
    testNotif: 'टेस्ट सूचना भेजें', nTestTitle: 'पार्लर डायरी', nTestText: 'सूचनाएं काम कर रही हैं 🌸',
    yes: 'हाँ', cancel: 'रद्द', save: 'सेव करें', saved: 'सेव हुआ', saveFailed: 'सेव नहीं हुआ! कृपया बैकअप लें।',

    helpHtml: `
      <p><b>💇 ग्राहक आए तो</b><br><b>नया बिल</b> दबाएं → जो सर्विस की वो दबाएं (2 बार के लिए दो बार दबाएं) → <b>नकद</b>, <b>UPI</b> या <b>उधार</b> चुनें → <b>बिल सेव करें</b>। ग्राहक चुनना ज़रूरी नहीं, पर इससे उनका पूरा रिकॉर्ड बनता है।</p>
      <p><b>🧴 सामान बेचना</b><br>बिल में <b>सामान</b> टैब खोलें। स्टॉक अपने-आप कम होगा। नया स्टॉक और → सामान और स्टॉक में जोड़ें।</p>
      <p><b>➖ पैसे खर्च किए</b><br>होम पर <b>खर्च जोड़ें</b> दबाएं, रकम लिखें और प्रकार चुनें (किराया, बिजली…)।</p>
      <p><b>⏳ उधार</b><br>बिल सेव करते समय <b>उधार</b> चुनें। पैसे मिलें तो ग्राहक खोलें → <b>पैसे मिले</b>। ग्राहक टैब में कुल उधार दिखता है।</p>
      <p><b>📅 बुकिंग</b><br>ब्राइडल या दूसरी बुकिंग एडवांस के साथ लिखें। उस दिन बुकिंग खोलें → <b>ग्राहक आ गईं, बिल बनाएं</b>। एडवांस अपने-आप कट जाएगा।</p>
      <p><b>📊 हिसाब</b><br>किसी भी दिन, हफ़्ते, महीने या साल की कमाई, खर्च और मुनाफ़ा देखें। Excel में भी निकाल सकते हैं।</p>
      <p><b>☁️ बैकअप</b><br>हफ़्ते में एक बार: और → बैकअप → <b>WhatsApp / Drive पर भेजें</b>। होम पर ऐप याद दिलाएगा।</p>
      <p><b>✏️ गलती हो गई?</b><br>किसी भी एंट्री को दबाकर बदलें या मिटाएं। मिटाने के बाद <b>वापस</b> दबाकर लौटा सकते हैं।</p>`
  }
};

/* Starter data. Prices are only samples; the owner edits them in More → Services. */
const SEEDS = {
  en: {
    services: [
      ['Eyebrows threading', 30, 'Threading'], ['Upper lip', 20, 'Threading'], ['Forehead', 20, 'Threading'],
      ['Chin', 20, 'Threading'], ['Full face threading', 100, 'Threading'],
      ['Waxing: Full arms', 200, 'Waxing'], ['Waxing: Full legs', 350, 'Waxing'], ['Waxing: Underarms', 80, 'Waxing'],
      ['Facial', 600, 'Skin'], ['Cleanup', 300, 'Skin'], ['Bleach', 250, 'Skin'], ['De-tan', 300, 'Skin'],
      ['Haircut', 200, 'Hair'], ['Hair spa', 600, 'Hair'], ['Head massage', 200, 'Hair'], ['Hair colour', 800, 'Hair'],
      ['Manicure', 350, 'Hands & feet'], ['Pedicure', 450, 'Hands & feet'],
      ['Mehendi', 300, 'Makeup & mehendi'], ['Party makeup', 1500, 'Makeup & mehendi'], ['Bridal makeup', 8000, 'Makeup & mehendi']
    ],
    expenseCats: ['Rent', 'Electricity', 'Product purchase', 'Staff salary', 'Water', 'Tea & snacks', 'Transport', 'Repairs', 'Other'],
    packages: [['5 Facials', 5, 2500], ['4 Cleanups', 4, 1000]]
  },
  hi: {
    services: [
      ['आईब्रो थ्रेडिंग', 30, 'थ्रेडिंग'], ['अपर लिप', 20, 'थ्रेडिंग'], ['फोरहेड', 20, 'थ्रेडिंग'],
      ['चिन', 20, 'थ्रेडिंग'], ['फुल फेस थ्रेडिंग', 100, 'थ्रेडिंग'],
      ['वैक्सिंग: फुल आर्म्स', 200, 'वैक्सिंग'], ['वैक्सिंग: फुल लेग्स', 350, 'वैक्सिंग'], ['वैक्सिंग: अंडरआर्म्स', 80, 'वैक्सिंग'],
      ['फेशियल', 600, 'स्किन'], ['क्लीनअप', 300, 'स्किन'], ['ब्लीच', 250, 'स्किन'], ['डी-टैन', 300, 'स्किन'],
      ['हेयरकट', 200, 'बाल'], ['हेयर स्पा', 600, 'बाल'], ['हेड मसाज', 200, 'बाल'], ['हेयर कलर', 800, 'बाल'],
      ['मैनीक्योर', 350, 'हाथ-पैर'], ['पेडीक्योर', 450, 'हाथ-पैर'],
      ['मेहंदी', 300, 'मेकअप और मेहंदी'], ['पार्टी मेकअप', 1500, 'मेकअप और मेहंदी'], ['ब्राइडल मेकअप', 8000, 'मेकअप और मेहंदी']
    ],
    expenseCats: ['किराया', 'बिजली', 'सामान खरीद', 'स्टाफ़ सैलरी', 'पानी', 'चाय-नाश्ता', 'आना-जाना', 'मरम्मत', 'अन्य'],
    packages: [['5 फेशियल', 5, 2500], ['4 क्लीनअप', 4, 1000]]
  }
};
