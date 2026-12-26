// ============================================================
// admin.js - وحدة التحكم الرئيسية بلوحة إدارة متجر Power Tech
// ============================================================

const VIEW_TITLES = {
    overview: "نظرة عامة",
    products: "إدارة المنتجات",
    categories: "التصنيفات والصور",
    kits: "الحقائب التعليمية",
    orders: "الطلبات المؤرشفة",
    coupons: "أكواد الخصم والفرق",
    settings: "الإعدادات والربط"
};

document.addEventListener("DOMContentLoaded", () => {
    initLockScreen();
    initNavigation();
    initConfirmDeleteModal();
    initProductsModule();
    initCategoriesModule();
    initKitsModule();
    initOrdersModule();
    initCouponsModule();
    initSettingsModule();
    loadAppsScriptPreview();

    document.getElementById("btnRefreshAll")?.addEventListener("click", () => syncAllDashboardData(false));

    bootstrapAdminSession();
});

function isPinAuthError(err) {
    const msg = String(err && err.message ? err.message : err || "");
    return msg.includes("رمز الحماية") || msg.includes("PIN");
}

function setLockOverlayMode(mode, errorText = "") {
    const overlay = document.getElementById("adminLockOverlay");
    const shell = document.getElementById("adminShell");
    const checkingEl = document.getElementById("lockCheckingState");
    const formEl = document.getElementById("adminLockForm");
    const errStateEl = document.getElementById("lockErrorState");
    const lockAlert = document.getElementById("lockErrorAlert");
    const connErrText = document.getElementById("lockConnectionErrorText");

    if (!overlay || !shell) return;

    if (mode === "unlocked") {
        overlay.classList.add("d-none");
        shell.classList.remove("is-locked");
        return;
    }

    shell.classList.add("is-locked");
    overlay.classList.remove("d-none");
    checkingEl?.classList.toggle("d-none", mode !== "checking");
    formEl?.classList.toggle("d-none", mode !== "pin");
    errStateEl?.classList.toggle("d-none", mode !== "error");

    if (mode === "pin") {
        if (lockAlert) {
            if (errorText) {
                lockAlert.textContent = errorText;
                lockAlert.classList.remove("d-none");
            } else {
                lockAlert.classList.add("d-none");
            }
        }
        setTimeout(() => document.getElementById("lockPinInput")?.focus(), 60);
    } else if (mode === "error" && connErrText) {
        connErrText.textContent = errorText || "تعذر الاتصال بخادم Google Apps Script.";
    }
}

function updateLockButtonsVisibility() {
    const showLockBtn = Boolean(adminState.requiresPin);
    document.getElementById("btnSidebarLockDashboard")?.classList.toggle("d-none", !showLockBtn);
    document.getElementById("btnMobileLockDashboard")?.classList.toggle("d-none", !showLockBtn);
    document.getElementById("btnTopbarLockDashboard")?.classList.toggle("d-none", !showLockBtn);
}

function initLockScreen() {
    const pinInput = document.getElementById("lockPinInput");
    const toggleBtn = document.getElementById("btnToggleLockPin");
    const formEl = document.getElementById("adminLockForm");
    const lockCard = document.querySelector(".admin-lock-card");

    toggleBtn?.addEventListener("click", () => {
        if (!pinInput) return;
        const isPass = pinInput.type === "password";
        pinInput.type = isPass ? "text" : "password";
        toggleBtn.innerHTML = isPass ? '<i class="fas fa-eye-slash"></i>' : '<i class="fas fa-eye"></i>';
    });

    document.getElementById("btnRetryLockConnection")?.addEventListener("click", async () => {
        await bootstrapAdminSession();
    });

    formEl?.addEventListener("submit", async e => {
        e.preventDefault();
        const enteredPin = pinInput ? pinInput.value : "";
        const apiUrl = getAdminSettings().apiUrl;

        const unlockBtn = document.getElementById("btnUnlockAdmin");
        const oldHtml = unlockBtn ? unlockBtn.innerHTML : "";
        if (unlockBtn) {
            unlockBtn.disabled = true;
            unlockBtn.innerHTML = `<span class="spinner-border spinner-border-sm me-2"></span> جاري التحقق...`;
        }

        saveAdminSettings({ apiUrl, adminPin: enteredPin });
        const settingApiInput = document.getElementById("settingApiUrl");
        const settingPinInput = document.getElementById("settingAdminPin");
        if (settingApiInput) settingApiInput.value = apiUrl;
        if (settingPinInput) settingPinInput.value = enteredPin;

        try {
            const loaded = await syncAllDashboardData(false, { allowThrowOnAuthError: true });
            if (loaded) {
                if (pinInput) pinInput.value = "";
                setLockOverlayMode("unlocked");
            }
        } catch (err) {
            clearAdminSessionPin();
            if (settingPinInput) settingPinInput.value = "";
            setLockOverlayMode("pin", err.message || "رمز الحماية غير صحيح");
            if (lockCard) {
                lockCard.classList.remove("shake");
                void lockCard.offsetWidth;
                lockCard.classList.add("shake");
            }
        } finally {
            if (unlockBtn) {
                unlockBtn.disabled = false;
                unlockBtn.innerHTML = oldHtml;
            }
        }
    });
}

async function bootstrapAdminSession() {
    setLockOverlayMode("checking");
    try {
        const ping = await apiGet("ping");

        if (Array.isArray(ping)) {
            adminState.requiresPin = false;
            adminState.driveAuthorized = null;
            updateLockButtonsVisibility();
            setLockOverlayMode("unlocked");
            await syncAllDashboardData(false);
            return;
        }

        adminState.requiresPin = true;
        if (typeof ping?.driveAuthorized === "boolean") {
            adminState.driveAuthorized = ping.driveAuthorized;
        }
        updateLockButtonsVisibility();

        if (ping && ping.pinConfigured === false) {
            setLockOverlayMode("locked", "لم يتم ضبط رمز الحماية (ADMIN_PIN) في Script Properties على الخادم. يرجى إعداده أولاً.");
            return;
        }

        const existingPin = getAdminSettings().adminPin;
        if (existingPin) {
            try {
                const ok = await syncAllDashboardData(true, { allowThrowOnAuthError: true });
                if (ok) {
                    setLockOverlayMode("unlocked");
                    return;
                }
            } catch (authErr) {
                clearAdminSessionPin();
                const settingPinInput = document.getElementById("settingAdminPin");
                if (settingPinInput) settingPinInput.value = "";
                setLockOverlayMode("pin", "انتهت الجلسة أو تغيّر رمز الحماية، يرجى إدخاله مجدداً.");
                return;
            }
        }

        setLockOverlayMode("pin");
    } catch (err) {
        setLockOverlayMode("error", err.message || "تعذر الاتصال بخادم المتجر.");
    }
}

function lockDashboard() {
    clearAdminSessionPin();
    const settingPinInput = document.getElementById("settingAdminPin");
    if (settingPinInput) settingPinInput.value = "";

    // إغلاق أي نافذة منبثقة مفتوحة قبل إظهار شاشة القفل
    document.querySelectorAll(".modal.show").forEach(modalEl => {
        bootstrap.Modal.getInstance(modalEl)?.hide();
    });

    // مسح البيانات الحساسة من الذاكرة والواجهة عند قفل اللوحة
    adminState.products = [];
    adminState.categories = [];
    adminState.kits = [];
    adminState.orders = [];
    adminState.coupons = [];
    updateAllDashboardViews();

    setLockOverlayMode("pin", "تم قفل لوحة التحكم. أدخل رمز الحماية للمتابعة.");
}

function initNavigation() {
    const navButtons = document.querySelectorAll(".sidebar-link[data-view]");
    navButtons.forEach(btn => {
        btn.addEventListener("click", () => {
            switchView(btn.getAttribute("data-view"));
        });
    });
}

function switchView(viewName) {
    if (!VIEW_TITLES[viewName]) return;

    document.querySelectorAll(".admin-view").forEach(sec => sec.classList.add("d-none"));
    const target = document.getElementById(`view-${viewName}`);
    if (target) target.classList.remove("d-none");

    document.querySelectorAll(".sidebar-link[data-view]").forEach(btn => {
        btn.classList.toggle("active", btn.getAttribute("data-view") === viewName);
    });

    const titleEl = document.getElementById("pageTitle");
    if (titleEl) titleEl.textContent = VIEW_TITLES[viewName];
}

async function syncAllDashboardData(silent = false, options = {}) {
    setConnectionStatus("loading", "جاري المزامنة...");
    const refreshBtn = document.getElementById("btnRefreshAll");
    if (refreshBtn) refreshBtn.disabled = true;

    try {
        const res = await fetchAllAdminData();

        // دعم الوضع القديم (إذا كان الرابط لا يزال يستخدم السكربت السابق الذي يرجع مصفوفة فقط)
        if (Array.isArray(res)) {
            adminState.products = res;
            adminState.categories = [];
            adminState.kits = [];
            adminState.legacyMode = true;
            adminState.spreadsheetName = "Google Sheet (وضع القراءة القديم)";
            adminState.productsSheetName = "Products";
            adminState.driveAuthorized = null;
            setConnectionStatus("connected", "متصل (قراءة فقط — يلزم نشر Code.gs)");
            if (!silent) {
                showAdminToast("تم جلب المنتجات، يرجى نشر Code.gs الجديد لتفعيل التعديل والحقائب والصور", "warning");
            }
        } else if (Array.isArray(res.data) && !res.products) {
            adminState.products = res.data;
            adminState.categories = [];
            adminState.kits = [];
            adminState.legacyMode = true;
            setConnectionStatus("connected", "متصل (وضع القراءة القديم)");
        } else {
            adminState.products = Array.isArray(res.products) ? res.products : [];
            adminState.categories = Array.isArray(res.categories) ? res.categories : [];
            adminState.kits = Array.isArray(res.kits) ? res.kits : [];
            adminState.orders = Array.isArray(res.orders) ? res.orders : [];
            adminState.coupons = Array.isArray(res.coupons) ? res.coupons : [];
            adminState.spreadsheetName = res.spreadsheetName || "Google Sheets";
            adminState.productsSheetName = res.productsSheetName || "Products";
            if (typeof res.requiresPin === "boolean") {
                adminState.requiresPin = res.requiresPin;
                updateLockButtonsVisibility();
            }
            adminState.driveAuthorized = typeof res.driveAuthorized === "boolean" ? res.driveAuthorized : null;
            adminState.legacyMode = false;
            setConnectionStatus("connected", "متصل بـ Google Sheets");
            if (!silent) {
                showAdminToast("تمت مزامنة بيانات المتجر بنجاح", "success");
            }
        }

        updateAllDashboardViews();
        return true;
    } catch (err) {
        setConnectionStatus("error", "تعذر الاتصال");
        updateDiagnosticsUI(err.message);
        if (isPinAuthError(err)) {
            if (options.allowThrowOnAuthError) {
                throw err;
            }
            clearAdminSessionPin();
            setLockOverlayMode("pin", err.message || "رمز الحماية غير صحيح");
            return false;
        }
        if (!silent) {
            showAdminToast("تعذر الاتصال بـ Google Sheets: " + err.message, "error");
        }
        return false;
    } finally {
        if (refreshBtn) refreshBtn.disabled = false;
    }
}

function updateAllDashboardViews() {
    refreshCategorySuggestions();
    populateProductFilters();
    renderOverviewDashboard();
    renderProductsTable();
    renderCategoriesView();
    renderKitsGrid();
    renderOrdersTable();
    renderCouponsTable();
    updateSidebarBadges();
    updateDiagnosticsUI();
}

function updateSidebarBadges() {
    const pCount = document.getElementById("navProductsCount");
    const cCount = document.getElementById("navCategoriesCount");
    const kCount = document.getElementById("navKitsCount");
    const oCount = document.getElementById("navOrdersCount");
    const cpCount = document.getElementById("navCouponsCount");

    if (pCount) pCount.textContent = adminState.products.length;
    if (cCount) cCount.textContent = buildMergedCategoryRecords().length;
    if (kCount) kCount.textContent = adminState.kits.length;
    if (oCount) {
        const newOrders = adminState.orders.filter(o => String(o.status || "جديد").trim() === "جديد").length;
        oCount.textContent = newOrders > 0 ? newOrders : adminState.orders.length;
    }
    if (cpCount) cpCount.textContent = adminState.coupons.length;
}

function renderOverviewDashboard() {
    const kpisEl = document.getElementById("overviewKpis");
    const lowStockBody = document.getElementById("lowStockTableBody");
    const breakdownEl = document.getElementById("mainCategoryBreakdown");
    const currency = getCurrencySymbol();

    const totalProducts = adminState.products.length;
    const outOfStock = adminState.products.filter(p => (Number(p.stock) || 0) <= 0);
    const lowStock = adminState.products.filter(p => {
        const s = Number(p.stock) || 0;
        return s > 0 && s <= 5;
    });
    const totalInventoryValue = adminState.products.reduce((sum, p) => {
        return sum + ((Number(p.price) || 0) * Math.max(0, Number(p.stock) || 0));
    }, 0);

    if (kpisEl) {
        const cards = [
            { title: "إجمالي المنتجات", val: totalProducts, icon: "fa-microchip", color: "primary", sub: "في جدول Products" },
            { title: "نفدت الكمية", val: outOfStock.length, icon: "fa-ban", color: "danger", sub: "مخزون = 0" },
            { title: "مخزون منخفض", val: lowStock.length, icon: "fa-triangle-exclamation", color: "warning", sub: "1 إلى 5 قطع" },
            { title: "الحقائب التعليمية", val: adminState.kits.length, icon: "fa-boxes-stacked", color: "success", sub: `قيمة المخزون: ${totalInventoryValue.toFixed(0)} ${currency}` }
        ];

        kpisEl.innerHTML = cards.map(c => `
            <div class="col-xl-3 col-sm-6">
                <div class="kpi-card d-flex align-items-center justify-content-between">
                    <div>
                        <div class="text-muted small fw-bold mb-1">${c.title}</div>
                        <div class="fs-3 fw-bold mb-1">${c.val}</div>
                        <div class="small text-muted">${escapeHtml(c.sub)}</div>
                    </div>
                    <div class="kpi-icon bg-${c.color} bg-opacity-10 text-${c.color}">
                        <i class="fas ${c.icon}"></i>
                    </div>
                </div>
            </div>
        `).join("");
    }

    if (lowStockBody) {
        const alerts = [...outOfStock, ...lowStock].slice(0, 8);
        if (alerts.length === 0) {
            lowStockBody.innerHTML = `<tr><td colspan="4" class="text-center text-success py-4"><i class="fas fa-check-circle me-1"></i> جميع المنتجات متوفرة بمخزون جيد!</td></tr>`;
        } else {
            lowStockBody.innerHTML = alerts.map(p => {
                const s = Number(p.stock) || 0;
                const safeId = escapeHtml(p.id);
                return `
                <tr>
                    <td>
                        <div class="fw-bold small">${escapeHtml(p.name)}</div>
                        <small class="text-muted font-monospace">${safeId}</small>
                    </td>
                    <td class="small">${escapeHtml(p.subCategory || p.mainCategory || "-")}</td>
                    <td><span class="badge ${s <= 0 ? "bg-danger" : "bg-warning text-dark"}">${s}</span></td>
                    <td>
                        <button type="button" class="btn btn-sm btn-outline-primary rounded-pill py-0 px-2" onclick="openProductForm(${jsArg(p.id)})">
                            تحديث
                        </button>
                    </td>
                </tr>`;
            }).join("");
        }
    }

    if (breakdownEl) {
        const counts = {};
        adminState.products.forEach(p => {
            const key = String(p.mainCategory || "غير مصنف").trim() || "غير مصنف";
            counts[key] = (counts[key] || 0) + 1;
        });
        const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
        if (entries.length === 0) {
            breakdownEl.innerHTML = `<span class="text-muted">لا توجد بيانات بعد.</span>`;
        } else {
            breakdownEl.innerHTML = entries.map(([name, count]) => {
                const pct = totalProducts ? Math.round((count / totalProducts) * 100) : 0;
                return `
                <div class="mb-2">
                    <div class="d-flex justify-content-between mb-1">
                        <span class="fw-semibold">${escapeHtml(name)}</span>
                        <span class="text-muted">${count} (${pct}%)</span>
                    </div>
                    <div class="progress" style="height:6px;">
                        <div class="progress-bar" style="width:${pct}%"></div>
                    </div>
                </div>`;
            }).join("");
        }
    }
}

/* ========================
 * الإعدادات و Code.gs
 * ======================== */

function initSettingsModule() {
    const settings = getAdminSettings();
    const urlInput = document.getElementById("settingApiUrl");
    const pinInput = document.getElementById("settingAdminPin");
    if (urlInput) urlInput.value = settings.apiUrl;
    if (pinInput) pinInput.value = settings.adminPin;

    document.getElementById("settingsForm")?.addEventListener("submit", async e => {
        e.preventDefault();
        saveAdminSettings({
            apiUrl: urlInput.value,
            adminPin: pinInput.value
        });
        showAdminToast("تم حفظ الإعدادات", "info");
        await syncAllDashboardData(false);
    });

    document.getElementById("btnResetApiUrl")?.addEventListener("click", () => {
        const def = resetAdminApiUrl();
        if (urlInput) urlInput.value = def;
        showAdminToast("تمت استعادة رابط Google Apps Script الافتراضي", "info");
    });

    document.getElementById("btnTestConnection")?.addEventListener("click", async () => {
        saveAdminSettings({ apiUrl: urlInput.value, adminPin: pinInput.value });
        setConnectionStatus("loading", "جاري اختبار الاتصال...");
        try {
            const ping = await apiGet("ping");
            if (Array.isArray(ping)) {
                setConnectionStatus("connected", "متصل (سكربت قديم)");
                showAdminToast("الرابط يعمل، لكنه لا يزال بالسكربت القديم. انشر Code.gs الجديد للتحكم الكامل.", "warning");
                return;
            }
            setConnectionStatus("connected", "الاتصال ناجح");
            updateDiagnosticsUI(null, ping);
            showAdminToast(`تم الاتصال بنجاح بملف: ${ping.spreadsheetName || "Google Sheets"}`, "success");
        } catch (err) {
            setConnectionStatus("error", "فشل الاختبار");
            updateDiagnosticsUI(err.message);
            showAdminToast("فشل اختبار الاتصال: " + err.message, "error");
        }
    });
}

function updateDiagnosticsUI(errorMsg = null, pingInfo = null) {
    const el = document.getElementById("settingsDiagnostics");
    if (!el) return;

    if (errorMsg) {
        el.innerHTML = `<div class="alert alert-danger py-2 px-3 mb-0">${escapeHtml(errorMsg)}</div>`;
        return;
    }

    const sheetsList = pingInfo && Array.isArray(pingInfo.sheets) ? pingInfo.sheets.join("، ") : "";
    const pinActive = pingInfo && typeof pingInfo.requiresPin === "boolean"
        ? pingInfo.requiresPin
        : adminState.requiresPin;
    const driveAuth = pingInfo && typeof pingInfo.driveAuthorized === "boolean"
        ? pingInfo.driveAuthorized
        : adminState.driveAuthorized;
    const driveStatusHtml = driveAuth === true
        ? `<li>• رفع الصور (Google Drive): <strong class="text-success">مفعّل</strong></li>`
        : driveAuth === false
            ? `<li>• رفع الصور (Google Drive): <strong class="text-danger">غير مفعّل — افتح Apps Script وشغّل <code>authorizePermissions</code> ثم أعد النشر بإصدار جديد</strong></li>`
            : "";
    el.innerHTML = `
        <ul class="list-unstyled mb-0">
            <li>• اسم الملف: <strong>${escapeHtml(pingInfo?.spreadsheetName || adminState.spreadsheetName || "-")}</strong></li>
            <li>• ورقة المنتجات: <strong>${escapeHtml(adminState.productsSheetName || "Products")}</strong></li>
            ${sheetsList ? `<li>• الأوراق الموجودة: <strong>${escapeHtml(sheetsList)}</strong></li>` : ""}
            <li>• الحماية بالرمز (ADMIN_PIN): ${pinActive ? `<strong class="text-success">مفعّلة</strong>` : `<strong class="text-warning">غير مفعّلة (أضف ADMIN_PIN في Script Properties بـ Apps Script)</strong>`}</li>
            ${driveStatusHtml}
            <li>• عدد المنتجات: <strong>${adminState.products.length}</strong> | التصنيفات المحفوظة: <strong>${adminState.categories.length}</strong> | الحقائب: <strong>${adminState.kits.length}</strong></li>
            ${adminState.legacyMode ? `<li class="text-warning fw-bold mt-1">⚠ السكربت المنشور حالياً قديم (للقراءة فقط)؛ يرجى تحديثه بكود Code.gs المجاور.</li>` : ""}
        </ul>`;
}

async function loadAppsScriptPreview() {
    const previewEl = document.getElementById("appsScriptCodePreview");
    const copyBtn = document.getElementById("btnCopyAppsScript");
    if (!previewEl) return;

    let scriptText = "";
    try {
        const res = await fetch("google-apps-script/Code.gs");
        if (res.ok) {
            scriptText = await res.text();
            previewEl.textContent = scriptText;
        } else {
            throw new Error("HTTP " + res.status);
        }
    } catch (e) {
        previewEl.textContent = "// افتح الملف google-apps-script/Code.gs من مجلد المشروع لنسخ الكود الكامل.\n// (يحتاج المتصفح إلى خادم محلي مثل Live Server لقراءة الملفات تلقائياً عند استخدام fetch)";
    }

    if (copyBtn) {
        copyBtn.addEventListener("click", async () => {
            if (!scriptText) {
                showAdminToast("افتح ملف google-apps-script/Code.gs وانسخه مباشرة", "warning");
                return;
            }
            try {
                await navigator.clipboard.writeText(scriptText);
                showAdminToast("تم نسخ كود Code.gs إلى الحافظة بنجاح!", "success");
            } catch (err) {
                showAdminToast("تعذر النسخ التلقائي، يمكنك تحديد الكود ونسخه يدوياً", "warning");
            }
        });
    }
}
