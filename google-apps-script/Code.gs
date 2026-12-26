/**
 * ============================================================
 * Power Tech Store - Google Apps Script Web App Backend
 * ============================================================
 * يدعم:
 * 1. جدول المنتجات الرئيسي (Products) بنفس أسماء الأعمدة الـ 14 حرفياً
 * 2. جدول التصنيفات وصورها (Categories) مع تحديث المنتجات عند إعادة التسمية
 * 3. جدول الحقائب التعليمية (Educational_Kits)
 * 4. رفع الصور إلى Google Drive وإرجاع رابط عرض مباشر
 *
 * خطوات النشر:
 * 1. افتح ملف Google Sheets الخاص بالمتجر -> Extensions -> Apps Script
 * 2. الصق هذا الكود واحفظه (وإذا كان لديك ملف appsscript.json مخصصاً فاستخدم الصلاحيات في google-apps-script/appsscript.json).
 * 3. مهم جداً لتفعيل رفع الصور: اختر الدالة authorizePermissions من الشريط العلوي واضغط Run، ثم وافق على صلاحيات Sheets و Google Drive.
 * 4. (اختياري) من Project Settings -> Script Properties أضف:
 *    - ADMIN_PIN : رمز حماية للوحة التحكم (اتركه غير موجود إذا لا تريد رمزاً)
 *    - DRIVE_FOLDER_ID : معرف مجلد Google Drive لحفظ الصور (يُنشأ مجلد تلقائياً إذا تُرك فارغاً)
 * 5. اضغط Deploy -> New deployment -> Web app (أو لتحديث نفس الرابط: Deploy -> Manage deployments -> Edit -> New version -> Deploy)
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 6. انسخ رابط Web App وضعه في لوحة التحكم (أو في config.js).
 */

const PRODUCT_COLUMNS = [
  "id",
  "mainCategory",
  "subCategory",
  "Specificcategory",
  "name",
  "stock",
  "oldPrice",
  "price",
  "unit",
  "image",
  "description",
  "rating",
  "badge",
  "Technical_Table"
];

const CATEGORY_COLUMNS = [
  "key",
  "level",
  "name",
  "parentMain",
  "parentSub",
  "image",
  "updatedAt"
];

const KIT_COLUMNS = [
  "kitId",
  "name",
  "courseLevel",
  "description",
  "price",
  "oldPrice",
  "stock",
  "image",
  "images",
  "status",
  "itemsJson",
  "updatedAt"
];

const ORDER_COLUMNS = [
  "orderId",
  "createdAt",
  "customerName",
  "customerPhone",
  "customerAddress",
  "itemsJson",
  "itemsSummary",
  "couponCode",
  "discountAmount",
  "totalAmount",
  "currency",
  "status",
  "notes",
  "updatedAt"
];

const COUPON_COLUMNS = [
  "code",
  "teamName",
  "teamPin",
  "discountPercent",
  "pointsPerOrder",
  "pointsPerCurrency",
  "maxUses",
  "applicableProductIds",
  "active",
  "updatedAt"
];

const REVIEW_COLUMNS = [
  "reviewId",
  "orderId",
  "productId",
  "productName",
  "customerName",
  "rating",
  "comment",
  "createdAt"
];

const DEFAULT_PRODUCTS_SHEET = "Products";
const CATEGORIES_SHEET = "Categories";
const KITS_SHEET = "Educational_Kits";
const ORDERS_SHEET = "Orders";
const COUPONS_SHEET = "Coupons";
const REVIEWS_SHEET = "Reviews";
const DEFAULT_DRIVE_FOLDER_NAME = "PowerTech_Store_Images";

/**
 * دالة التهيئة ومنح الصلاحيات:
 * شغّل هذه الدالة يدوياً مرة واحدة من محرر Apps Script (Run) قبل نشر أو تحديث تطبيق الويب
 * لمنح صلاحيات Google Sheets و Google Drive اللازمة لرفع الصور.
 */
function authorizePermissions() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const folder = getOrCreateUploadFolder();
  Logger.log("تم منح الصلاحيات بنجاح — الجدول: " + ss.getName() + " | مجلد الصور: " + folder.getName());
  return {
    ok: true,
    spreadsheetName: ss.getName(),
    folderName: folder.getName(),
    folderId: folder.getId()
  };
}

function doGet(e) {
  try {
    const params = (e && e.parameter) ? e.parameter : {};
    const action = params.action || "products";

    if (action === "ping") {
      return jsonResponse({
        ok: true,
        requiresPin: true,
        pinConfigured: Boolean(getScriptPin()),
        driveAuthorized: checkDriveAuthorization()
      });
    }

    if (action === "products") {
      const cached = getCachedJson("store_products");
      if (cached) return jsonResponse(cached);
      const products = readProducts();
      const payload = { ok: true, status: "success", data: products };
      setCachedJson("store_products", payload, 300);
      return jsonResponse(payload);
    }

    if (action === "categories") {
      const cached = getCachedJson("store_categories");
      if (cached) return jsonResponse(cached);
      const categories = readSheetObjects(CATEGORIES_SHEET, CATEGORY_COLUMNS, false);
      const payload = { ok: true, data: categories };
      setCachedJson("store_categories", payload, 300);
      return jsonResponse(payload);
    }

    if (action === "kits") {
      const cached = getCachedJson("store_kits");
      if (cached) return jsonResponse(cached);
      const kits = readSheetObjects(KITS_SHEET, KIT_COLUMNS, false);
      const payload = { ok: true, data: kits };
      setCachedJson("store_kits", payload, 300);
      return jsonResponse(payload);
    }

    if (action === "highlights") {
      const cached = getCachedJson("store_highlights");
      if (cached) return jsonResponse(cached);
      const payload = buildProductHighlightsPayload();
      setCachedJson("store_highlights", payload, 300);
      return jsonResponse(payload);
    }

    if (action === "validateCoupon") {
      if (!checkRateLimit("coupon_check", 1)) {
        return jsonResponse({ ok: false, error: "يرجى المحاولة بعد لحظة." });
      }
      return jsonResponse(validateCouponCode(params.code || ""));
    }

    if (action === "reviews") {
      return jsonResponse(getProductReviews(params.productId || ""));
    }

    if (action === "all") {
      return jsonResponse({ ok: false, error: "يرجى استخدام POST للمصادقة الآمنة." });
    }

    return jsonResponse({ ok: false, error: "إجراء GET غير مدعوم: " + action });
  } catch (err) {
    return jsonResponse({ ok: false, error: err.message || String(err) });
  }
}

function buildAllDashboardPayload() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const productsSheet = getProductsSheet(ss);
  const products = readSheetObjectsBySheet(productsSheet, PRODUCT_COLUMNS);
  const categories = readSheetObjects(CATEGORIES_SHEET, CATEGORY_COLUMNS, false);
  const kits = readSheetObjects(KITS_SHEET, KIT_COLUMNS, false);
  const orders = readSheetObjects(ORDERS_SHEET, ORDER_COLUMNS, false);
  const coupons = readSheetObjects(COUPONS_SHEET, COUPON_COLUMNS, false);

  return {
    ok: true,
    spreadsheetName: ss.getName(),
    productsSheetName: productsSheet.getName(),
    requiresPin: Boolean(getScriptPin()),
    driveAuthorized: checkDriveAuthorization(),
    products: products,
    categories: categories,
    kits: kits,
    orders: orders,
    coupons: coupons
  };
}

function doPost(e) {
  let lock = null;
  try {
    const rawBody = e && e.postData && e.postData.contents ? e.postData.contents : "{}";
    const body = JSON.parse(rawBody);
    const action = body.action || "";

    // طلب إنشاء طلب جديد وبوابة الفرق وتتبع الطلبات والتقييمات متاحة بدون ADMIN_PIN؛ باقي العمليات محمية بالرمز
    const publicPostActions = ["createOrder", "partnerStats", "trackOrder", "submitReview"];
    if (publicPostActions.indexOf(action) === -1) {
      if (!checkPinLockout()) {
        return jsonResponse({ ok: false, error: "تم تجاوز عدد محاولات الدخول المسموحة. يرجى الانتظار 5 دقائق." });
      }
      if (!isAuthorized(body.pin || "")) {
        recordPinFailure();
        return jsonResponse({ ok: false, error: "رمز الحماية (PIN) غير صحيح أو غير مضبوط على الخادم" });
      }
      clearPinFailures();
    }

    const readOnlyOrUploadActions = ["uploadImage", "verifyPin", "all", "partnerStats", "trackOrder"];
    if (readOnlyOrUploadActions.indexOf(action) === -1) {
      lock = LockService.getScriptLock();
      if (!lock.tryLock(15000)) {
        return jsonResponse({ ok: false, error: "الخادم مشغول بعملية أخرى، يرجى المحاولة بعد لحظة." });
      }
    }

    switch (action) {
      case "createOrder": {
        const phoneKey = String((body.customer && body.customer.phone) || body.customerPhone || "").trim();
        if (phoneKey && !checkRateLimit("order_" + phoneKey, 10)) {
          return jsonResponse({ ok: false, error: "يرجى الانتظار بضع ثوانٍ قبل إرسال طلب جديد." });
        }
        const res = createOrder(body);
        if (res && res.ok) clearStoreCache();
        return jsonResponse(res);
      }

      case "trackOrder": {
        const trackKey = String(body.orderId || "").trim().toUpperCase();
        if (trackKey && !checkRateLimit("track_" + trackKey, 2)) {
          return jsonResponse({ ok: false, error: "يرجى الانتظار لحظة قبل إعادة المحاولة." });
        }
        return jsonResponse(trackCustomerOrder(body));
      }

      case "submitReview": {
        const revKey = String(body.orderId || "") + "_" + String(body.productId || "");
        if (revKey !== "_" && !checkRateLimit("rev_" + revKey, 10)) {
          return jsonResponse({ ok: false, error: "يرجى الانتظار قليلاً قبل إرسال تقييم آخر." });
        }
        const revRes = submitProductReview(body);
        if (revRes && revRes.ok) clearStoreCache();
        return jsonResponse(revRes);
      }

      case "partnerStats": {
        const pCode = String(body.code || "").trim().toUpperCase();
        if (pCode && !checkRateLimit("partner_" + pCode, 2)) {
          return jsonResponse({ ok: false, error: "يرجى الانتظار لحظة قبل إعادة المحاولة." });
        }
        return jsonResponse(getPartnerStats(body));
      }

      case "upsertCoupon": {
        const res = upsertCoupon(body.coupon || {});
        if (res && res.ok) clearStoreCache();
        return jsonResponse(res);
      }

      case "deleteCoupon": {
        const res = deleteCoupon(body.code);
        if (res && res.ok) clearStoreCache();
        return jsonResponse(res);
      }

      case "updateOrderStatus": {
        const res = updateOrderStatus(body);
        if (res && res.ok) clearStoreCache();
        return jsonResponse(res);
      }

      case "deleteOrder": {
        const res = deleteOrder(body.orderId);
        if (res && res.ok) clearStoreCache();
        return jsonResponse(res);
      }

      case "verifyPin":
        return jsonResponse({ ok: true, requiresPin: true });

      case "all":
        return jsonResponse(buildAllDashboardPayload());

      case "createProduct": {
        const res = createProduct(body.product || {});
        if (res && res.ok) clearStoreCache();
        return jsonResponse(res);
      }

      case "updateProduct": {
        const res = updateProduct(body.originalId, body.product || {});
        if (res && res.ok) clearStoreCache();
        return jsonResponse(res);
      }

      case "deleteProduct": {
        const res = deleteByKey(getProductsSheet(SpreadsheetApp.getActiveSpreadsheet()), "id", body.id);
        if (res && res.ok) clearStoreCache();
        return jsonResponse(res);
      }

      case "upsertCategory": {
        const res = upsertCategory(body.category || {});
        if (res && res.ok) clearStoreCache();
        return jsonResponse(res);
      }

      case "renameCategory": {
        const res = renameCategory(body);
        if (res && res.ok) clearStoreCache();
        return jsonResponse(res);
      }

      case "deleteCategory": {
        const res = deleteCategory(body.key);
        if (res && res.ok) clearStoreCache();
        return jsonResponse(res);
      }

      case "upsertKit": {
        const res = upsertKit(body.kit || {});
        if (res && res.ok) clearStoreCache();
        return jsonResponse(res);
      }

      case "deleteKit": {
        const res = deleteKit(body.kitId);
        if (res && res.ok) clearStoreCache();
        return jsonResponse(res);
      }

      case "uploadImage":
        return jsonResponse(uploadImageToDrive(body));

      default:
        return jsonResponse({ ok: false, error: "إجراء POST غير مدعوم: " + action });
    }
  } catch (err) {
    return jsonResponse({ ok: false, error: err.message || String(err) });
  } finally {
    if (lock) {
      try {
        lock.releaseLock();
      } catch (e) {
        // تجاهل خطأ تحرير القفل
      }
    }
  }
}

/* ========================
 * مساعدات قراءة الأوراق
 * ======================== */

function getProductsSheet(ss) {
  let sheet = ss.getSheetByName(DEFAULT_PRODUCTS_SHEET);
  if (sheet) return sheet;

  // البحث عن أول ورقة تحتوي على الأعمدة الأساسية للمنتجات
  const sheets = ss.getSheets();
  for (let i = 0; i < sheets.length; i++) {
    const candidate = sheets[i];
    if (candidate.getLastColumn() >= 3) {
      const headers = candidate.getRange(1, 1, 1, candidate.getLastColumn()).getValues()[0];
      if (headers.indexOf("id") !== -1 && headers.indexOf("name") !== -1) {
        return candidate;
      }
    }
  }
  return ensureSheetWithHeaders(ss, DEFAULT_PRODUCTS_SHEET, PRODUCT_COLUMNS);
}

function ensureSheetWithHeaders(ss, sheetName, columns) {
  let sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
    sheet.getRange(1, 1, 1, columns.length).setValues([columns]);
    sheet.setFrozenRows(1);
  } else if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, columns.length).setValues([columns]);
    sheet.setFrozenRows(1);
  } else if (sheet.getLastColumn() >= 1) {
    // إضافة أي أعمدة جديدة مفقودة تلقائياً للأوراق الموجودة مسبقاً
    const existingHeaders = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(h => String(h).trim());
    const missing = columns.filter(col => existingHeaders.indexOf(col) === -1);
    if (missing.length > 0) {
      sheet.getRange(1, existingHeaders.length + 1, 1, missing.length).setValues([missing]);
    }
  }
  return sheet;
}

function readProducts() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = getProductsSheet(ss);
  return readSheetObjectsBySheet(sheet, PRODUCT_COLUMNS);
}

function readSheetObjects(sheetName, expectedColumns, createIfMissing) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    if (!createIfMissing) return [];
    sheet = ensureSheetWithHeaders(ss, sheetName, expectedColumns);
  }
  return readSheetObjectsBySheet(sheet, expectedColumns);
}

function readSheetObjectsBySheet(sheet, expectedColumns) {
  const lastRow = sheet.getLastRow();
  const lastCol = sheet.getLastColumn();
  if (lastRow < 2 || lastCol < 1) return [];

  const values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  const headers = values[0].map(h => String(h).trim());
  const rows = [];

  for (let r = 1; r < values.length; r++) {
    const rowArr = values[r];
    const hasAnyValue = rowArr.some(cell => cell !== "" && cell !== null && cell !== undefined);
    if (!hasAnyValue) continue;

    const obj = {};
    for (let c = 0; c < headers.length; c++) {
      if (headers[c]) {
        obj[headers[c]] = rowArr[c];
      }
    }
    // ضمان وجود المفاتيح المتوقعة على الأقل بقيم فارغة
    for (let k = 0; k < expectedColumns.length; k++) {
      const col = expectedColumns[k];
      if (!(col in obj)) obj[col] = "";
    }
    rows.push(obj);
  }
  return rows;
}

function getHeaderMap(sheet, fallbackColumns) {
  const lastCol = sheet.getLastColumn();
  if (lastCol < 1) {
    sheet.getRange(1, 1, 1, fallbackColumns.length).setValues([fallbackColumns]);
    return { headers: fallbackColumns.slice(), map: indexMap(fallbackColumns) };
  }
  const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(h => String(h).trim());
  return { headers: headers, map: indexMap(headers) };
}

function indexMap(headers) {
  const map = {};
  for (let i = 0; i < headers.length; i++) {
    if (headers[i]) map[headers[i]] = i;
  }
  return map;
}

function findRowIndexByColumn(sheet, colName, targetValue) {
  const lastRow = sheet.getLastRow();
  const lastCol = sheet.getLastColumn();
  if (lastRow < 2 || lastCol < 1) return -1;

  const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(h => String(h).trim());
  const colIdx = headers.indexOf(colName);
  if (colIdx === -1) return -1;

  const colValues = sheet.getRange(2, colIdx + 1, lastRow - 1, 1).getValues();
  const targetStr = String(targetValue).trim();
  for (let i = 0; i < colValues.length; i++) {
    if (String(colValues[i][0]).trim() === targetStr) {
      return i + 2; // 1-based row index
    }
  }
  return -1;
}

function sanitizeSheetCell(value) {
  if (typeof value !== "string") return value;
  return /^[=+\-@\t\r]/.test(value) ? ("'" + value) : value;
}

function buildRowForSheet(headers, obj, existingRowValues) {
  const row = existingRowValues ? existingRowValues.slice() : new Array(headers.length).fill("");
  for (let i = 0; i < headers.length; i++) {
    const col = headers[i];
    if (col && Object.prototype.hasOwnProperty.call(obj, col)) {
      row[i] = sanitizeSheetCell(obj[col]);
    }
  }
  return row;
}

function deleteByKey(sheet, keyCol, keyValue) {
  if (keyValue === undefined || keyValue === null || String(keyValue).trim() === "") {
    return { ok: false, error: "المعرف مطلوب للحذف" };
  }
  const rowIndex = findRowIndexByColumn(sheet, keyCol, keyValue);
  if (rowIndex === -1) {
    return { ok: false, error: "لم يتم العثور على السجل المطلوب حذفه" };
  }
  sheet.deleteRow(rowIndex);
  return { ok: true, deletedId: keyValue };
}

/* ========================
 * عمليات المنتجات (Products)
 * ======================== */

function createProduct(product) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = getProductsSheet(ss);
  const { headers } = getHeaderMap(sheet, PRODUCT_COLUMNS);

  const idStr = String(product.id || "").trim();
  if (!idStr) {
    return { ok: false, error: "معرف المنتج (id) مطلوب" };
  }
  if (findRowIndexByColumn(sheet, "id", idStr) !== -1) {
    return { ok: false, error: "يوجد منتج آخر بنفس المعرف: " + idStr };
  }

  const normalized = normalizeProductPayload(product, idStr);
  const row = buildRowForSheet(headers, normalized, null);
  sheet.appendRow(row);
  return { ok: true, product: normalized };
}

function updateProduct(originalId, product) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = getProductsSheet(ss);
  const { headers } = getHeaderMap(sheet, PRODUCT_COLUMNS);

  const lookupId = String(originalId || product.id || "").trim();
  const rowIndex = findRowIndexByColumn(sheet, "id", lookupId);
  if (rowIndex === -1) {
    return { ok: false, error: "المنتج غير موجود للتحديث: " + lookupId };
  }

  const newId = String(product.id || lookupId).trim();
  if (newId !== lookupId && findRowIndexByColumn(sheet, "id", newId) !== -1) {
    return { ok: false, error: "المعرف الجديد مستخدم لمنتج آخر: " + newId };
  }

  const existingRow = sheet.getRange(rowIndex, 1, 1, headers.length).getValues()[0];
  const normalized = normalizeProductPayload(product, newId);
  const updatedRow = buildRowForSheet(headers, normalized, existingRow);
  sheet.getRange(rowIndex, 1, 1, headers.length).setValues([updatedRow]);

  if (newId !== lookupId) {
    syncProductIdInKits(ss, lookupId, newId, normalized.name);
  }

  return { ok: true, product: normalized };
}

function syncProductIdInKits(ss, oldProductId, newProductId, newProductName) {
  const kitsSheet = ss.getSheetByName(KITS_SHEET);
  if (!kitsSheet || kitsSheet.getLastRow() < 2 || kitsSheet.getLastColumn() < 1) return;

  const headers = kitsSheet.getRange(1, 1, 1, kitsSheet.getLastColumn()).getValues()[0].map(h => String(h).trim());
  const itemsIdx = headers.indexOf("itemsJson");
  if (itemsIdx === -1) return;

  const numRows = kitsSheet.getLastRow() - 1;
  const colRange = kitsSheet.getRange(2, itemsIdx + 1, numRows, 1);
  const values = colRange.getValues();
  let changed = false;

  for (let i = 0; i < values.length; i++) {
    const raw = String(values[i][0] || "").trim();
    if (!raw || raw.charAt(0) !== "[") continue;
    try {
      const items = JSON.parse(raw);
      if (!Array.isArray(items)) continue;
      let rowModified = false;
      for (let j = 0; j < items.length; j++) {
        if (String(items[j].id || "").trim() === oldProductId) {
          items[j].id = newProductId;
          if (newProductName) items[j].name = newProductName;
          rowModified = true;
        }
      }
      if (rowModified) {
        values[i][0] = JSON.stringify(items);
        changed = true;
      }
    } catch (e) {
      // تجاهل السجلات ذات التنسيق غير JSON
    }
  }

  if (changed) {
    colRange.setValues(values);
  }
}

function normalizeProductPayload(product, idValue) {
  return {
    id: idValue,
    mainCategory: String(product.mainCategory || "").trim(),
    subCategory: String(product.subCategory || "").trim(),
    Specificcategory: String(product.Specificcategory || "").trim(),
    name: String(product.name || "").trim(),
    stock: product.stock === "" || product.stock === null || product.stock === undefined ? 0 : Number(product.stock),
    oldPrice: product.oldPrice === "" || product.oldPrice === null || product.oldPrice === undefined ? "" : Number(product.oldPrice),
    price: product.price === "" || product.price === null || product.price === undefined ? 0 : Number(product.price),
    unit: String(product.unit || "").trim(),
    image: String(product.image || "").trim(),
    description: String(product.description || "").trim(),
    rating: product.rating === "" || product.rating === null || product.rating === undefined ? "" : Number(product.rating),
    badge: String(product.badge || "").trim(),
    Technical_Table: String(product.Technical_Table || "").trim()
  };
}

/* ========================
 * عمليات التصنيفات والصور
 * ======================== */

function upsertCategory(cat) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ensureSheetWithHeaders(ss, CATEGORIES_SHEET, CATEGORY_COLUMNS);
  const { headers } = getHeaderMap(sheet, CATEGORY_COLUMNS);

  const level = String(cat.level || "").trim();
  const name = String(cat.name || "").trim();
  const parentMain = String(cat.parentMain || "").trim();
  const parentSub = String(cat.parentSub || "").trim();

  if (!level || !name) {
    return { ok: false, error: "المستوى والاسم مطلوبان للتصنيف" };
  }

  const key = String(cat.key || makeCategoryKey(level, name, parentMain, parentSub));
  const payload = {
    key: key,
    level: level,
    name: name,
    parentMain: parentMain,
    parentSub: parentSub,
    image: String(cat.image || "").trim(),
    updatedAt: new Date().toISOString()
  };

  const rowIndex = findRowIndexByColumn(sheet, "key", key);
  if (rowIndex === -1) {
    sheet.appendRow(buildRowForSheet(headers, payload, null));
  } else {
    const existingRow = sheet.getRange(rowIndex, 1, 1, headers.length).getValues()[0];
    sheet.getRange(rowIndex, 1, 1, headers.length).setValues([buildRowForSheet(headers, payload, existingRow)]);
  }

  return { ok: true, category: payload };
}

function renameCategory(body) {
  const level = String(body.level || "").trim();
  const oldName = String(body.oldName || "").trim();
  const newName = String(body.newName || "").trim();
  const parentMain = String(body.parentMain || "").trim();
  const parentSub = String(body.parentSub || "").trim();
  const newImage = body.image !== undefined ? String(body.image || "").trim() : undefined;
  const oldKey = String(body.oldKey || makeCategoryKey(level, oldName, parentMain, parentSub));

  if (!level || !oldName || !newName) {
    return { ok: false, error: "بيانات إعادة التسمية غير مكتملة" };
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const productsSheet = getProductsSheet(ss);
  const lastRow = productsSheet.getLastRow();
  const lastCol = productsSheet.getLastColumn();
  let updatedProductsCount = 0;

  if (lastRow >= 2 && lastCol >= 1) {
    const headers = productsSheet.getRange(1, 1, 1, lastCol).getValues()[0].map(h => String(h).trim());
    const mainIdx = headers.indexOf("mainCategory");
    const subIdx = headers.indexOf("subCategory");
    const specIdx = headers.indexOf("Specificcategory");
    const dataRange = productsSheet.getRange(2, 1, lastRow - 1, lastCol);
    const rows = dataRange.getValues();
    let changed = false;

    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      if (level === "mainCategory" && mainIdx !== -1 && String(row[mainIdx]).trim() === oldName) {
        row[mainIdx] = newName;
        changed = true;
        updatedProductsCount++;
      } else if (
        level === "subCategory" &&
        subIdx !== -1 &&
        String(row[subIdx]).trim() === oldName &&
        (!parentMain || (mainIdx !== -1 && String(row[mainIdx]).trim() === parentMain))
      ) {
        row[subIdx] = newName;
        changed = true;
        updatedProductsCount++;
      } else if (
        level === "Specificcategory" &&
        specIdx !== -1 &&
        String(row[specIdx]).trim() === oldName &&
        (!parentMain || (mainIdx !== -1 && String(row[mainIdx]).trim() === parentMain)) &&
        (!parentSub || (subIdx !== -1 && String(row[subIdx]).trim() === parentSub))
      ) {
        row[specIdx] = newName;
        changed = true;
        updatedProductsCount++;
      }
    }
    if (changed) {
      dataRange.setValues(rows);
    }
  }

  // تحديث سجل التصنيفات في ورقة Categories وأبنائه
  const catSheet = ensureSheetWithHeaders(ss, CATEGORIES_SHEET, CATEGORY_COLUMNS);
  const allCats = readSheetObjectsBySheet(catSheet, CATEGORY_COLUMNS);
  let preservedImage = "";
  const updatedCats = [];

  for (let i = 0; i < allCats.length; i++) {
    const c = allCats[i];
    if (c.key === oldKey) {
      preservedImage = c.image || "";
      continue;
    }
    if (level === "mainCategory" && c.parentMain === oldName) {
      c.parentMain = newName;
      c.key = makeCategoryKey(c.level, c.name, c.parentMain, c.parentSub);
    } else if (level === "subCategory" && c.parentSub === oldName && (!parentMain || c.parentMain === parentMain)) {
      c.parentSub = newName;
      c.key = makeCategoryKey(c.level, c.name, c.parentMain, c.parentSub);
    }
    updatedCats.push(c);
  }

  const newKey = makeCategoryKey(level, newName, parentMain, parentSub);
  updatedCats.push({
    key: newKey,
    level: level,
    name: newName,
    parentMain: parentMain,
    parentSub: parentSub,
    image: newImage !== undefined ? newImage : preservedImage,
    updatedAt: new Date().toISOString()
  });

  rewriteSheet(catSheet, CATEGORY_COLUMNS, updatedCats);
  return { ok: true, updatedProductsCount: updatedProductsCount, newKey: newKey };
}

function deleteCategory(key) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const catSheet = ensureSheetWithHeaders(ss, CATEGORIES_SHEET, CATEGORY_COLUMNS);
  return deleteByKey(catSheet, "key", key);
}

function makeCategoryKey(level, name, parentMain, parentSub) {
  return [level || "", parentMain || "", parentSub || "", name || ""].join("::");
}

function rewriteSheet(sheet, columns, objects) {
  sheet.clearContents();
  const rows = [columns];
  for (let i = 0; i < objects.length; i++) {
    rows.push(buildRowForSheet(columns, objects[i], null));
  }
  sheet.getRange(1, 1, rows.length, columns.length).setValues(rows);
  sheet.setFrozenRows(1);
}

/* ========================
 * عمليات الحقائب التعليمية
 * ======================== */

function upsertKit(kit) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ensureSheetWithHeaders(ss, KITS_SHEET, KIT_COLUMNS);
  const { headers } = getHeaderMap(sheet, KIT_COLUMNS);

  const kitId = String(kit.kitId || "").trim();
  if (!kitId) {
    return { ok: false, error: "معرف الحقيبة (kitId) مطلوب" };
  }

  const originalKitId = String(kit.originalKitId || "").trim();
  let rowIndex = -1;

  if (!originalKitId) {
    if (findRowIndexByColumn(sheet, "kitId", kitId) !== -1) {
      return { ok: false, error: "يوجد حقيبة أخرى بنفس المعرف: " + kitId };
    }
  } else {
    rowIndex = findRowIndexByColumn(sheet, "kitId", originalKitId);
    if (rowIndex === -1) {
      return { ok: false, error: "الحقيبة غير موجودة للتحديث: " + originalKitId };
    }
    if (kitId !== originalKitId && findRowIndexByColumn(sheet, "kitId", kitId) !== -1) {
      return { ok: false, error: "المعرف الجديد مستخدم لحقيبة أخرى: " + kitId };
    }
  }

  const payload = {
    kitId: kitId,
    name: String(kit.name || "").trim(),
    courseLevel: String(kit.courseLevel || "").trim(),
    description: String(kit.description || "").trim(),
    price: Number(kit.price) || 0,
    oldPrice: kit.oldPrice === "" || kit.oldPrice === null || kit.oldPrice === undefined ? "" : Number(kit.oldPrice),
    stock: kit.stock === "" || kit.stock === null || kit.stock === undefined ? 0 : Number(kit.stock),
    image: String(kit.image || "").trim(),
    images: String(kit.images || "").trim(),
    status: String(kit.status || "active").trim(),
    itemsJson: typeof kit.itemsJson === "string" ? kit.itemsJson : JSON.stringify(kit.items || []),
    updatedAt: new Date().toISOString()
  };

  if (rowIndex === -1) {
    sheet.appendRow(buildRowForSheet(headers, payload, null));
  } else {
    const existingRow = sheet.getRange(rowIndex, 1, 1, headers.length).getValues()[0];
    sheet.getRange(rowIndex, 1, 1, headers.length).setValues([buildRowForSheet(headers, payload, existingRow)]);
  }

  return { ok: true, kit: payload };
}

function deleteKit(kitId) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ensureSheetWithHeaders(ss, KITS_SHEET, KIT_COLUMNS);
  return deleteByKey(sheet, "kitId", kitId);
}

/* ========================
 * أرشفة الطلبات وخصم المخزون (Orders)
 * ======================== */

function buildSheetIndex(sheet) {
  const lastRow = sheet.getLastRow();
  const lastCol = sheet.getLastColumn();
  if (lastRow < 2 || lastCol < 1) {
    return { headers: [], rows: [], idColIdx: -1, stockColIdx: -1, priceColIdx: -1, nameColIdx: -1 };
  }
  const allValues = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  const headers = allValues[0].map(h => String(h).trim());
  return {
    headers: headers,
    rows: allValues.slice(1),
    idColIdx: headers.indexOf("id") !== -1 ? headers.indexOf("id") : headers.indexOf("kitId"),
    stockColIdx: headers.indexOf("stock"),
    priceColIdx: headers.indexOf("price"),
    nameColIdx: headers.indexOf("name")
  };
}

function createOrder(body) {
  const customer = body.customer || {};
  const customerName = String(customer.name || body.customerName || "").trim();
  const customerPhone = String(customer.phone || body.customerPhone || "").trim();
  const customerAddress = String(customer.address || body.customerAddress || "").trim();
  const allowedCurrencies = ["₪"];
  const rawCurrency = String(body.currency || "₪").trim();
  const currency = allowedCurrencies.indexOf(rawCurrency) !== -1 ? rawCurrency : "₪";
  const rawItems = Array.isArray(body.items) ? body.items : [];

  if (!customerName || !customerPhone || !customerAddress) {
    return { ok: false, error: "يرجى تعبئة الاسم ورقم الجوال والعنوان لإتمام الطلب." };
  }
  if (rawItems.length === 0) {
    return { ok: false, error: "سلة المشتريات فارغة." };
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const productsSheet = getProductsSheet(ss);
  const prodData = buildSheetIndex(productsSheet);
  const prodRowById = {};
  for (let i = 0; i < prodData.rows.length; i++) {
    const pid = prodData.idColIdx !== -1 ? String(prodData.rows[i][prodData.idColIdx] || "").trim() : "";
    if (pid) prodRowById[pid] = i;
  }

  const kitsSheet = ss.getSheetByName(KITS_SHEET);
  const kitData = kitsSheet ? buildSheetIndex(kitsSheet) : null;
  const kitRowById = {};
  if (kitData) {
    for (let i = 0; i < kitData.rows.length; i++) {
      const kid = kitData.idColIdx !== -1 ? String(kitData.rows[i][kitData.idColIdx] || "").trim() : "";
      if (kid) kitRowById[kid] = i;
    }
  }

  const verifiedItems = [];
  const productDeductions = {};
  const kitDeductions = {};
  let computedTotal = 0;

  for (let i = 0; i < rawItems.length; i++) {
    const req = rawItems[i] || {};
    const reqId = String(req.id || "").trim();
    const qty = Math.max(1, parseInt(req.quantity, 10) || 1);
    const isKit = Boolean(req.isKit);
    const isModified = Boolean(req.isModified);
    const isPcb = Boolean(req.isPcb);

    if (isPcb) {
      const itemName = String(req.name || "خدمة تصميم/طباعة PCB").trim();
      const unitPrice = 0; // تسعير طلبات PCB يتم بعد مراجعة التصميم وليس من العميل
      const lineTotal = 0;
      verifiedItems.push({
        id: reqId || "PCB-SERVICE",
        name: itemName,
        quantity: qty,
        price: 0,
        lineTotal: lineTotal,
        isKit: false,
        isPcb: true,
        pcbSpecs: (req.pcbSpecs && typeof req.pcbSpecs === "object") ? req.pcbSpecs : {}
      });
    } else if (isKit) {
      const baseKitId = reqId.indexOf("__custom__") !== -1 ? reqId.split("__custom__")[0] : reqId;
      let unitPrice = 0;
      let itemName = String(req.name || "حقيبة تعليمية").trim();
      const reqKitItems = Array.isArray(req.kitItems) ? req.kitItems : [];

      if (isModified && reqKitItems.length > 0) {
        let customUnitSum = 0;
        for (let k = 0; k < reqKitItems.length; k++) {
          const comp = reqKitItems[k];
          const compId = String(comp.id || "").trim();
          const compQty = Math.max(1, parseInt(comp.qty, 10) || 1);
          const totalNeeded = compQty * qty;

          if (!compId || !Object.prototype.hasOwnProperty.call(prodRowById, compId)) {
            return { ok: false, error: "أحد مكونات الحقيبة غير موجود في قاعدة البيانات: " + (comp.name || compId) };
          }
          const pRowIdx = prodRowById[compId];
          const pRow = prodData.rows[pRowIdx];
          const avail = prodData.stockColIdx !== -1 ? (Number(pRow[prodData.stockColIdx]) || 0) : 0;
          const alreadyDeducted = productDeductions[compId] || 0;
          if (avail - alreadyDeducted < totalNeeded) {
            const pName = prodData.nameColIdx !== -1 ? pRow[prodData.nameColIdx] : comp.name;
            return { ok: false, error: "الكمية المتاحة من \"" + pName + "\" غير كافية (المتاح: " + Math.max(0, avail - alreadyDeducted) + ")." };
          }
          productDeductions[compId] = alreadyDeducted + totalNeeded;
          const liveCompPrice = prodData.priceColIdx !== -1 ? (Number(pRow[prodData.priceColIdx]) || 0) : 0;
          customUnitSum += liveCompPrice * compQty;
        }
        unitPrice = customUnitSum;
      } else if (Object.prototype.hasOwnProperty.call(kitRowById, baseKitId) && kitData) {
        const kRowIdx = kitRowById[baseKitId];
        const kRow = kitData.rows[kRowIdx];
        const avail = kitData.stockColIdx !== -1 ? (Number(kRow[kitData.stockColIdx]) || 0) : 0;
        const alreadyDeducted = kitDeductions[baseKitId] || 0;
        if (avail - alreadyDeducted < qty) {
          const kName = kitData.nameColIdx !== -1 ? kRow[kitData.nameColIdx] : itemName;
          return { ok: false, error: "نفدت الكمية المتاحة من الحقيبة \"" + kName + "\" (المتاح: " + Math.max(0, avail - alreadyDeducted) + ")." };
        }
        kitDeductions[baseKitId] = alreadyDeducted + qty;
        if (kitData.priceColIdx !== -1 && Number(kRow[kitData.priceColIdx]) > 0) {
          unitPrice = Number(kRow[kitData.priceColIdx]);
        }
        if (kitData.nameColIdx !== -1 && kRow[kitData.nameColIdx]) {
          itemName = String(kRow[kitData.nameColIdx]);
        }
      } else if (Object.prototype.hasOwnProperty.call(prodRowById, baseKitId)) {
        const pRowIdx = prodRowById[baseKitId];
        const pRow = prodData.rows[pRowIdx];
        const avail = prodData.stockColIdx !== -1 ? (Number(pRow[prodData.stockColIdx]) || 0) : 0;
        const alreadyDeducted = productDeductions[baseKitId] || 0;
        if (avail - alreadyDeducted < qty) {
          return { ok: false, error: "الكمية المتاحة من \"" + itemName + "\" غير كافية." };
        }
        productDeductions[baseKitId] = alreadyDeducted + qty;
        if (prodData.priceColIdx !== -1) {
          unitPrice = Number(pRow[prodData.priceColIdx]) || 0;
        }
      } else {
        return { ok: false, error: "الحقيبة غير موجودة في قاعدة البيانات: " + itemName };
      }

      const lineTotal = Number((unitPrice * qty).toFixed(2));
      computedTotal += lineTotal;
      verifiedItems.push({
        id: reqId,
        name: itemName,
        quantity: qty,
        price: Number(unitPrice.toFixed(2)),
        lineTotal: lineTotal,
        isKit: true,
        isModified: isModified,
        kitItems: reqKitItems
      });
    } else {
      if (!reqId || !Object.prototype.hasOwnProperty.call(prodRowById, reqId)) {
        return { ok: false, error: "المنتج غير موجود في قاعدة البيانات: " + (req.name || reqId) };
      }
      const pRowIdx = prodRowById[reqId];
      const pRow = prodData.rows[pRowIdx];
      const avail = prodData.stockColIdx !== -1 ? (Number(pRow[prodData.stockColIdx]) || 0) : 0;
      const alreadyDeducted = productDeductions[reqId] || 0;
      const pName = prodData.nameColIdx !== -1 ? String(pRow[prodData.nameColIdx] || req.name || reqId) : String(req.name || reqId);

      if (avail - alreadyDeducted < qty) {
        return { ok: false, error: "الكمية المطلوبة من \"" + pName + "\" غير متوفرة (المتاح: " + Math.max(0, avail - alreadyDeducted) + ")." };
      }
      productDeductions[reqId] = alreadyDeducted + qty;
      const unitPrice = prodData.priceColIdx !== -1 ? (Number(pRow[prodData.priceColIdx]) || 0) : (Number(req.price) || 0);
      const lineTotal = Number((unitPrice * qty).toFixed(2));
      computedTotal += lineTotal;

      verifiedItems.push({
        id: reqId,
        name: pName,
        quantity: qty,
        price: Number(unitPrice.toFixed(2)),
        lineTotal: lineTotal,
        isKit: false
      });
    }
  }

  const nowIso = new Date().toISOString();
  const datePart = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || "GMT+2", "yyyyMMdd");
  const randPart = String(Math.floor(1000 + Math.random() * 9000));
  const orderId = "ORD-" + datePart + "-" + randPart;

  // التحقق من كود الخصم إن وُجد وحساب الخصم (يدعم جميع المنتجات أو منتجات محددة)
  const rawCouponCode = String(body.couponCode || "").trim().toUpperCase();
  let appliedCouponCode = "";
  let discountAmount = 0;
  if (rawCouponCode) {
    const couponCheck = validateCouponCode(rawCouponCode);
    if (couponCheck.ok) {
      appliedCouponCode = couponCheck.code;
      const allowedIds = Array.isArray(couponCheck.applicableProductIds) ? couponCheck.applicableProductIds : [];
      let eligibleTotal = computedTotal;
      if (allowedIds.length > 0) {
        eligibleTotal = verifiedItems.reduce((sum, it) => {
          const itemId = String(it.id || "").trim();
          const baseId = itemId.indexOf("__custom__") !== -1 ? itemId.split("__custom__")[0] : itemId;
          return (allowedIds.indexOf(itemId) !== -1 || allowedIds.indexOf(baseId) !== -1)
            ? sum + (Number(it.lineTotal) || 0)
            : sum;
        }, 0);
      }
      discountAmount = Number((eligibleTotal * (couponCheck.discountPercent / 100)).toFixed(2));
    }
  }
  const finalTotalAmount = Math.max(0, Number((computedTotal - discountAmount).toFixed(2)));

  const itemsSummary = verifiedItems.map(it => it.quantity + "× " + it.name).join(" | ");
  const orderPayload = {
    orderId: orderId,
    createdAt: nowIso,
    customerName: customerName,
    customerPhone: customerPhone,
    customerAddress: customerAddress,
    itemsJson: JSON.stringify(verifiedItems),
    itemsSummary: itemsSummary,
    couponCode: appliedCouponCode,
    discountAmount: discountAmount,
    totalAmount: finalTotalAmount,
    currency: currency,
    status: "جديد",
    notes: String(body.notes || "").trim(),
    updatedAt: nowIso
  };

  const ordersSheet = ensureSheetWithHeaders(ss, ORDERS_SHEET, ORDER_COLUMNS);
  const { headers } = getHeaderMap(ordersSheet, ORDER_COLUMNS);

  const prevProdStocks = {};
  const prevKitStocks = {};
  try {
    // تطبيق خصم المخزون على جدول المنتجات
    if (prodData.stockColIdx !== -1 && Object.keys(productDeductions).length > 0) {
      Object.keys(productDeductions).forEach(pid => {
        const idx = prodRowById[pid];
        const cur = Number(prodData.rows[idx][prodData.stockColIdx]) || 0;
        prevProdStocks[pid] = cur;
        prodData.rows[idx][prodData.stockColIdx] = Math.max(0, cur - productDeductions[pid]);
      });
      productsSheet.getRange(2, 1, prodData.rows.length, prodData.headers.length).setValues(prodData.rows);
    }

    // تطبيق خصم المخزون على جدول الحقائب
    if (kitsSheet && kitData && kitData.stockColIdx !== -1 && Object.keys(kitDeductions).length > 0) {
      Object.keys(kitDeductions).forEach(kid => {
        const idx = kitRowById[kid];
        const cur = Number(kitData.rows[idx][kitData.stockColIdx]) || 0;
        prevKitStocks[kid] = cur;
        kitData.rows[idx][kitData.stockColIdx] = Math.max(0, cur - kitDeductions[kid]);
      });
      kitsSheet.getRange(2, 1, kitData.rows.length, kitData.headers.length).setValues(kitData.rows);
    }

    ordersSheet.appendRow(buildRowForSheet(headers, orderPayload, null));
  } catch (writeErr) {
    // تراجع عن خصم المخزون في حال فشل حفظ الطلب
    if (prodData.stockColIdx !== -1 && Object.keys(prevProdStocks).length > 0) {
      Object.keys(prevProdStocks).forEach(pid => {
        prodData.rows[prodRowById[pid]][prodData.stockColIdx] = prevProdStocks[pid];
      });
      productsSheet.getRange(2, 1, prodData.rows.length, prodData.headers.length).setValues(prodData.rows);
    }
    if (kitsSheet && kitData && kitData.stockColIdx !== -1 && Object.keys(prevKitStocks).length > 0) {
      Object.keys(prevKitStocks).forEach(kid => {
        kitData.rows[kitRowById[kid]][kitData.stockColIdx] = prevKitStocks[kid];
      });
      kitsSheet.getRange(2, 1, kitData.rows.length, kitData.headers.length).setValues(kitData.rows);
    }
    throw writeErr;
  }

  return {
    ok: true,
    order: orderPayload,
    items: verifiedItems
  };
}

function updateOrderStatus(body) {
  const orderId = String(body.orderId || "").trim();
  const newStatus = String(body.status || "").trim();
  if (!orderId || !newStatus) {
    return { ok: false, error: "معرف الطلب والحالة مطلوبان" };
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ensureSheetWithHeaders(ss, ORDERS_SHEET, ORDER_COLUMNS);
  const { headers } = getHeaderMap(sheet, ORDER_COLUMNS);
  const rowIndex = findRowIndexByColumn(sheet, "orderId", orderId);
  if (rowIndex === -1) {
    return { ok: false, error: "الطلب غير موجود: " + orderId };
  }

  const existingRow = sheet.getRange(rowIndex, 1, 1, headers.length).getValues()[0];
  const updates = {
    status: newStatus,
    updatedAt: new Date().toISOString()
  };
  if (body.notes !== undefined) {
    updates.notes = String(body.notes || "").trim();
  }

  const updatedRow = buildRowForSheet(headers, updates, existingRow);
  sheet.getRange(rowIndex, 1, 1, headers.length).setValues([updatedRow]);
  return { ok: true, orderId: orderId, status: newStatus };
}

function deleteOrder(orderId) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ensureSheetWithHeaders(ss, ORDERS_SHEET, ORDER_COLUMNS);
  return deleteByKey(sheet, "orderId", orderId);
}

function buildProductHighlightsPayload() {
  const orders = readSheetObjects(ORDERS_SHEET, ORDER_COLUMNS, false);
  const totalSold = {};
  const trendSold = {};
  const sevenDaysAgo = Date.now() - (7 * 24 * 60 * 60 * 1000);

  for (let i = 0; i < orders.length; i++) {
    const order = orders[i];
    if (String(order.status || "").trim() === "ملغي") continue;

    const orderTime = new Date(order.createdAt || "").getTime();
    const isRecent = !isNaN(orderTime) && orderTime >= sevenDaysAgo;

    let items = [];
    try {
      items = JSON.parse(order.itemsJson || "[]");
    } catch (e) {
      items = [];
    }
    if (!Array.isArray(items)) continue;

    for (let j = 0; j < items.length; j++) {
      const it = items[j] || {};
      const qty = Math.max(1, parseInt(it.quantity, 10) || 1);

      if (it.isKit && Array.isArray(it.kitItems) && it.kitItems.length > 0) {
        for (let k = 0; k < it.kitItems.length; k++) {
          const comp = it.kitItems[k] || {};
          const cid = String(comp.id || "").trim();
          if (!cid) continue;
          const compQty = Math.max(1, parseInt(comp.qty, 10) || 1) * qty;
          totalSold[cid] = (totalSold[cid] || 0) + compQty;
          if (isRecent) trendSold[cid] = (trendSold[cid] || 0) + compQty;
        }
      } else {
        const pid = String(it.id || "").trim();
        if (!pid) continue;
        totalSold[pid] = (totalSold[pid] || 0) + qty;
        if (isRecent) trendSold[pid] = (trendSold[pid] || 0) + qty;
      }
    }
  }

  function sortIdsByMap(mapObj) {
    return Object.keys(mapObj)
      .sort((a, b) => mapObj[b] - mapObj[a])
      .slice(0, 8);
  }

  return {
    ok: true,
    bestSellerIds: sortIdsByMap(totalSold),
    trendingIds: sortIdsByMap(trendSold)
  };
}

/* ========================
 * أكواد الخصم وبوابة الفرق الطلابية (Coupons)
 * ======================== */

function isCouponActiveFlag(val) {
  if (val === false) return false;
  const s = String(val === undefined || val === null ? "true" : val).trim().toLowerCase();
  return s !== "false" && s !== "0" && s !== "no" && s !== "inactive" && s !== "معطل";
}

function validateCouponCode(rawCode) {
  const code = String(rawCode || "").trim().toUpperCase();
  if (!code) {
    return { ok: false, error: "يرجى إدخال كود الخصم." };
  }
  const coupons = readSheetObjects(COUPONS_SHEET, COUPON_COLUMNS, false);
  for (let i = 0; i < coupons.length; i++) {
    const c = coupons[i];
    if (String(c.code || "").trim().toUpperCase() === code) {
      if (!isCouponActiveFlag(c.active)) {
        return { ok: false, error: "كود الخصم هذا غير مفعل حالياً." };
      }
      const maxUses = Math.max(0, parseInt(c.maxUses, 10) || 0);
      if (maxUses > 0) {
        const orders = readSheetObjects(ORDERS_SHEET, ORDER_COLUMNS, false);
        let usedCount = 0;
        for (let j = 0; j < orders.length; j++) {
          if (String(orders[j].couponCode || "").trim().toUpperCase() === code && String(orders[j].status || "").trim() !== "ملغي") {
            usedCount++;
          }
        }
        if (usedCount >= maxUses) {
          return { ok: false, error: "تم استنفاد الحد الأقصى لاستخدام كود الخصم هذا." };
        }
      }
      const discountPercent = Math.min(100, Math.max(0, Number(c.discountPercent) || 0));
      const rawIds = String(c.applicableProductIds || "").trim();
      const applicableProductIds = rawIds
        ? rawIds.split(/[\s,،]+/).map(s => s.trim()).filter(Boolean)
        : [];
      return {
        ok: true,
        code: code,
        teamName: String(c.teamName || "").trim(),
        discountPercent: discountPercent,
        applicableProductIds: applicableProductIds
      };
    }
  }
  return { ok: false, error: "كود الخصم غير صحيح." };
}

function upsertCoupon(coupon) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ensureSheetWithHeaders(ss, COUPONS_SHEET, COUPON_COLUMNS);
  const { headers } = getHeaderMap(sheet, COUPON_COLUMNS);

  const code = String(coupon.code || "").trim().toUpperCase();
  if (!code) {
    return { ok: false, error: "كود الخصم مطلوب" };
  }

  const originalCode = String(coupon.originalCode || code).trim().toUpperCase();
  const rowIndex = findRowIndexByColumn(sheet, "code", originalCode);

  if (rowIndex === -1 && findRowIndexByColumn(sheet, "code", code) !== -1) {
    return { ok: false, error: "يوجد كود خصم آخر بنفس الرمز: " + code };
  }
  if (rowIndex !== -1 && code !== originalCode && findRowIndexByColumn(sheet, "code", code) !== -1) {
    return { ok: false, error: "الكود الجديد مستخدم مسبقاً: " + code };
  }

  const payload = {
    code: code,
    teamName: String(coupon.teamName || "").trim(),
    teamPin: String(coupon.teamPin || "").trim(),
    discountPercent: Math.min(100, Math.max(0, Number(coupon.discountPercent) || 0)),
    pointsPerOrder: Math.max(0, Number(coupon.pointsPerOrder) || 0),
    pointsPerCurrency: Math.max(0, Number(coupon.pointsPerCurrency) || 0),
    maxUses: Math.max(0, parseInt(coupon.maxUses, 10) || 0),
    applicableProductIds: String(coupon.applicableProductIds || "").trim(),
    active: coupon.active === false || String(coupon.active).toLowerCase() === "false" ? "false" : "true",
    updatedAt: new Date().toISOString()
  };

  if (rowIndex === -1) {
    sheet.appendRow(buildRowForSheet(headers, payload, null));
  } else {
    const existingRow = sheet.getRange(rowIndex, 1, 1, headers.length).getValues()[0];
    sheet.getRange(rowIndex, 1, 1, headers.length).setValues([buildRowForSheet(headers, payload, existingRow)]);
  }
  return { ok: true, coupon: payload };
}

function deleteCoupon(code) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ensureSheetWithHeaders(ss, COUPONS_SHEET, COUPON_COLUMNS);
  return deleteByKey(sheet, "code", String(code || "").trim().toUpperCase());
}

function getPartnerStats(body) {
  const code = String(body.code || "").trim().toUpperCase();
  const teamPin = String(body.teamPin || "").trim();
  if (!code || !teamPin) {
    return { ok: false, error: "يرجى إدخال كود الفريق ورمز الدخول." };
  }

  const coupons = readSheetObjects(COUPONS_SHEET, COUPON_COLUMNS, false);
  let target = null;
  for (let i = 0; i < coupons.length; i++) {
    if (String(coupons[i].code || "").trim().toUpperCase() === code) {
      target = coupons[i];
      break;
    }
  }
  if (!target) {
    return { ok: false, error: "كود الفريق غير موجود." };
  }
  if (String(target.teamPin || "").trim() !== teamPin) {
    return { ok: false, error: "رمز الدخول غير صحيح." };
  }

  const orders = readSheetObjects(ORDERS_SHEET, ORDER_COLUMNS, false);
  const matchingOrders = [];
  let totalSales = 0;

  for (let i = 0; i < orders.length; i++) {
    const o = orders[i];
    if (String(o.couponCode || "").trim().toUpperCase() !== code) continue;
    if (String(o.status || "").trim() === "ملغي") continue;

    const amt = Number(o.totalAmount) || 0;
    totalSales += amt;
    matchingOrders.push({
      orderId: o.orderId,
      createdAt: o.createdAt,
      totalAmount: amt,
      currency: o.currency || "₪",
      status: o.status || "جديد"
    });
  }

  matchingOrders.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));

  const pointsPerOrder = Math.max(0, Number(target.pointsPerOrder) || 0);
  const pointsPerCurrency = Math.max(0, Number(target.pointsPerCurrency) || 0);
  const maxUses = Math.max(0, parseInt(target.maxUses, 10) || 0);
  const ordersCount = matchingOrders.length;
  const totalPoints = ordersCount * pointsPerOrder;
  const earnedMoney = pointsPerCurrency > 0 ? Number((totalPoints / pointsPerCurrency).toFixed(2)) : 0;

  return {
    ok: true,
    code: code,
    teamName: String(target.teamName || code).trim(),
    discountPercent: Number(target.discountPercent) || 0,
    pointsPerOrder: pointsPerOrder,
    pointsPerCurrency: pointsPerCurrency,
    maxUses: maxUses,
    active: isCouponActiveFlag(target.active),
    ordersCount: ordersCount,
    totalPoints: totalPoints,
    earnedMoney: earnedMoney,
    totalSales: Number(totalSales.toFixed(2)),
    recentOrders: matchingOrders.slice(0, 20)
  };
}

/* ========================
 * تتبع الطلبات وتقييمات العملاء (Reviews)
 * ======================== */

function normalizePhoneDigits(phone) {
  return String(phone || "").replace(/[^\d]/g, "");
}

function phonesMatch(p1, p2) {
  const d1 = normalizePhoneDigits(p1);
  const d2 = normalizePhoneDigits(p2);
  if (!d1 || !d2) return false;
  if (d1 === d2) return true;
  // مطابقة آخر 9 أرقام لتجاوز اختلاف مفتاح الدولة (05... مقابل 9705...)
  return d1.length >= 9 && d2.length >= 9 && d1.slice(-9) === d2.slice(-9);
}

function trackCustomerOrder(body) {
  const orderId = String(body.orderId || "").trim().toUpperCase();
  const phone = String(body.phone || "").trim();
  if (!orderId || !phone) {
    return { ok: false, error: "يرجى إدخال رقم الطلب ورقم الجوال." };
  }

  const orders = readSheetObjects(ORDERS_SHEET, ORDER_COLUMNS, false);
  let found = null;
  for (let i = 0; i < orders.length; i++) {
    if (String(orders[i].orderId || "").trim().toUpperCase() === orderId) {
      found = orders[i];
      break;
    }
  }
  if (!found || !phonesMatch(found.customerPhone, phone)) {
    return { ok: false, error: "لم يتم العثور على طلب مطابق لرقم الطلب والجوال المدخلين." };
  }

  let items = [];
  try {
    items = JSON.parse(found.itemsJson || "[]");
  } catch (e) {
    items = [];
  }

  const reviews = readSheetObjects(REVIEWS_SHEET, REVIEW_COLUMNS, false)
    .filter(r => String(r.orderId || "").trim().toUpperCase() === orderId);

  return {
    ok: true,
    order: {
      orderId: found.orderId,
      createdAt: found.createdAt,
      customerName: found.customerName,
      status: found.status || "جديد",
      totalAmount: Number(found.totalAmount) || 0,
      currency: found.currency || "₪",
      couponCode: found.couponCode || "",
      discountAmount: Number(found.discountAmount) || 0,
      items: Array.isArray(items) ? items : [],
      notes: found.notes || ""
    },
    reviewedProductIds: reviews.map(r => String(r.productId || "").trim())
  };
}

function getProductReviews(productId) {
  const pid = String(productId || "").trim();
  if (!pid) return { ok: true, data: [] };

  const all = readSheetObjects(REVIEWS_SHEET, REVIEW_COLUMNS, false);
  const matching = all
    .filter(r => String(r.productId || "").trim() === pid)
    .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))
    .map(r => ({
      reviewId: r.reviewId,
      productId: r.productId,
      productName: r.productName,
      customerName: r.customerName,
      rating: r.rating,
      comment: r.comment,
      createdAt: r.createdAt
    }));

  return { ok: true, data: matching };
}

function submitProductReview(body) {
  const orderId = String(body.orderId || "").trim().toUpperCase();
  const phone = String(body.phone || "").trim();
  const productId = String(body.productId || "").trim();
  const rating = Math.min(5, Math.max(1, Number(body.rating) || 5));
  const comment = String(body.comment || "").trim();

  if (!orderId || !phone || !productId) {
    return { ok: false, error: "بيانات التقييم غير مكتملة." };
  }

  const orders = readSheetObjects(ORDERS_SHEET, ORDER_COLUMNS, false);
  let targetOrder = null;
  for (let i = 0; i < orders.length; i++) {
    if (String(orders[i].orderId || "").trim().toUpperCase() === orderId) {
      targetOrder = orders[i];
      break;
    }
  }
  if (!targetOrder || !phonesMatch(targetOrder.customerPhone, phone)) {
    return { ok: false, error: "تعذر التحقق من ملكية الطلب." };
  }
  if (String(targetOrder.status || "").trim() !== "مكتمل") {
    return { ok: false, error: "يمكن تقييم المنتجات فقط بعد اكتمال الطلب." };
  }

  let orderItems = [];
  try {
    orderItems = JSON.parse(targetOrder.itemsJson || "[]");
  } catch (e) {
    orderItems = [];
  }
  const productInOrder = Array.isArray(orderItems) && orderItems.some(it => {
    const itemId = String(it && it.id || "").trim();
    const baseId = itemId.indexOf("__custom__") !== -1 ? itemId.split("__custom__")[0] : itemId;
    return itemId === productId || baseId === productId;
  });
  if (!productInOrder) {
    return { ok: false, error: "هذا المنتج غير موجود ضمن عناصر الطلب المحدد." };
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const revSheet = ensureSheetWithHeaders(ss, REVIEWS_SHEET, REVIEW_COLUMNS);
  const existingReviews = readSheetObjectsBySheet(revSheet, REVIEW_COLUMNS);

  const duplicate = existingReviews.some(r =>
    String(r.orderId || "").trim().toUpperCase() === orderId &&
    String(r.productId || "").trim() === productId
  );
  if (duplicate) {
    return { ok: false, error: "لقد قمت بتقييم هذا المنتج مسبقاً ضمن هذا الطلب." };
  }

  const reviewPayload = {
    reviewId: "REV-" + Date.now(),
    orderId: orderId,
    productId: productId,
    productName: String(body.productName || "").trim(),
    customerName: String(targetOrder.customerName || "عميل").trim(),
    rating: rating,
    comment: comment,
    createdAt: new Date().toISOString()
  };

  const { headers } = getHeaderMap(revSheet, REVIEW_COLUMNS);
  revSheet.appendRow(buildRowForSheet(headers, reviewPayload, null));

  // تحديث متوسط التقييم في ورقة المنتجات
  const productReviews = existingReviews.concat([reviewPayload])
    .filter(r => String(r.productId || "").trim() === productId);
  const avg = productReviews.reduce((s, r) => s + (Number(r.rating) || 0), 0) / productReviews.length;
  const roundedAvg = Math.round(avg * 10) / 10;

  const productsSheet = getProductsSheet(ss);
  const pRowIdx = findRowIndexByColumn(productsSheet, "id", productId);
  if (pRowIdx !== -1) {
    const pMap = getHeaderMap(productsSheet, PRODUCT_COLUMNS);
    const ratingColIdx = pMap.map["rating"];
    if (ratingColIdx !== undefined) {
      productsSheet.getRange(pRowIdx, ratingColIdx + 1).setValue(roundedAvg);
    }
  }

  return { ok: true, review: reviewPayload, newAverageRating: roundedAvg };
}

/* ========================
 * رفع الصور إلى Google Drive
 * ======================== */

function isDriveAuthErrorMessage(msg) {
  const text = String(msg || "");
  return (
    text.indexOf("DriveApp") !== -1 ||
    text.indexOf("auth/drive") !== -1 ||
    text.indexOf("permission") !== -1 ||
    text.indexOf("إذن") !== -1 ||
    text.indexOf("Authorization") !== -1
  );
}

function checkDriveAuthorization() {
  try {
    const authInfo = ScriptApp.getAuthorizationInfo(ScriptApp.AuthMode.FULL);
    if (authInfo && authInfo.getAuthorizationStatus() === ScriptApp.AuthorizationStatus.REQUIRED) {
      return false;
    }
    DriveApp.getFoldersByName(DEFAULT_DRIVE_FOLDER_NAME).hasNext();
    return true;
  } catch (e) {
    return false;
  }
}

function uploadImageToDrive(body) {
  const base64Data = String(body.base64 || "");
  const mimeType = String(body.mimeType || "image/png").toLowerCase().trim();
  const fileName = String(body.fileName || ("powertech_" + Date.now() + ".png")).replace(/[^\w.\-]/g, "_");
  const allowedMimeTypes = ["image/png", "image/jpeg", "image/jpg", "image/webp", "image/gif"];
  const maxBytes = 5 * 1024 * 1024; // 5 MB

  if (!base64Data) {
    return { ok: false, error: "بيانات الصورة فارغة" };
  }
  if (allowedMimeTypes.indexOf(mimeType) === -1) {
    return { ok: false, error: "نوع الملف غير مدعوم. المسموح: PNG, JPG, WEBP, GIF." };
  }

  try {
    const cleanBase64 = base64Data.indexOf(",") !== -1 ? base64Data.split(",")[1] : base64Data;
    const decoded = Utilities.base64Decode(cleanBase64);
    if (decoded.length > maxBytes) {
      return { ok: false, error: "حجم الصورة يتجاوز الحد الأقصى المسموح (5 ميجابايت)." };
    }
    const blob = Utilities.newBlob(decoded, mimeType, fileName);

    const folder = getOrCreateUploadFolder();
    const file = folder.createFile(blob);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

    const fileId = file.getId();
    // رابط thumbnail عالي الدقة يعمل بشكل مستقر داخل وسوم <img> في المتصفحات
    const directUrl = "https://drive.google.com/thumbnail?id=" + fileId + "&sz=w1000";

    return {
      ok: true,
      fileId: fileId,
      url: directUrl,
      fallbackUrl: "https://lh3.googleusercontent.com/d/" + fileId
    };
  } catch (err) {
    const msg = err && err.message ? err.message : String(err);
    if (isDriveAuthErrorMessage(msg)) {
      return {
        ok: false,
        errorCode: "DRIVE_AUTH_REQUIRED",
        error: "صلاحيات Google Drive غير مفعّلة في السكربت: افتح محرر Apps Script وشغّل الدالة authorizePermissions، ووافق على الصلاحيات، ثم أعد النشر بإصدار جديد (Execute as: Me).",
        details: msg
      };
    }
    return { ok: false, error: msg };
  }
}

function getOrCreateUploadFolder() {
  const props = PropertiesService.getScriptProperties();
  const configuredId = props.getProperty("DRIVE_FOLDER_ID");
  if (configuredId) {
    try {
      return DriveApp.getFolderById(configuredId.trim());
    } catch (e) {
      // المتابعة للإنشاء التلقائي إذا كان المعرف غير صالح
    }
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const existing = DriveApp.getFoldersByName(DEFAULT_DRIVE_FOLDER_NAME);
    if (existing.hasNext()) {
      return existing.next();
    }
    return DriveApp.createFolder(DEFAULT_DRIVE_FOLDER_NAME);
  } finally {
    lock.releaseLock();
  }
}

/* ========================
 * الأمان واستجابة JSON
 * ======================== */

function getScriptPin() {
  const propPin = PropertiesService.getScriptProperties().getProperty("ADMIN_PIN");
  if (propPin && String(propPin).trim()) {
    return String(propPin).trim();
  }
  if (typeof ADMIN_PIN !== "undefined" && ADMIN_PIN !== null && String(ADMIN_PIN).trim()) {
    return String(ADMIN_PIN).trim();
  }
  return "";
}

function isAuthorized(providedPin) {
  const expected = getScriptPin();
  if (!expected) return false;
  return String(providedPin || "") === String(expected);
}

function checkPinLockout() {
  try {
    const cache = CacheService.getScriptCache();
    const lockedUntil = Number(cache.get("pin_locked_until") || 0);
    return Date.now() >= lockedUntil;
  } catch (e) {
    return true;
  }
}

function recordPinFailure() {
  try {
    const cache = CacheService.getScriptCache();
    const count = (Number(cache.get("pin_fail_count") || 0)) + 1;
    cache.put("pin_fail_count", String(count), 300);
    if (count >= 5) {
      cache.put("pin_locked_until", String(Date.now() + 300000), 300);
    }
  } catch (e) {
    // تجاهل
  }
}

function clearPinFailures() {
  try {
    CacheService.getScriptCache().removeAll(["pin_fail_count", "pin_locked_until"]);
  } catch (e) {
    // تجاهل
  }
}

function getCachedJson(key) {
  try {
    const raw = CacheService.getScriptCache().get(key);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

function setCachedJson(key, obj, ttlSeconds) {
  try {
    CacheService.getScriptCache().put(key, JSON.stringify(obj), ttlSeconds || 300);
  } catch (e) {
    // تجاهل في حال تجاوز حجم الكاش المسموح (100KB)
  }
}

function clearStoreCache() {
  try {
    CacheService.getScriptCache().removeAll([
      "store_products",
      "store_categories",
      "store_kits",
      "store_highlights"
    ]);
  } catch (e) {
    // تجاهل
  }
}

function checkRateLimit(key, cooldownSeconds) {
  try {
    const cache = CacheService.getScriptCache();
    if (cache.get("rl_" + key)) return false;
    cache.put("rl_" + key, "1", cooldownSeconds || 10);
    return true;
  } catch (e) {
    return true;
  }
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
