// ============================================================
// admin-shared.js - الحالة المشتركة ومكونات الواجهة القابلة لإعادة الاستخدام
// ============================================================

const adminState = {
    products: [],
    categories: [],
    kits: [],
    orders: [],
    coupons: [],
    spreadsheetName: "",
    productsSheetName: "",
    legacyMode: false,
    requiresPin: false,
    driveAuthorized: null
};

const PLACEHOLDER_IMG = "https://via.placeholder.com/160x160?text=No+Image";

/**
 * تحويل قيمة نصية إلى وسيط JS آمن داخل سمات onclick في HTML.
 */
function jsArg(value) {
    return escapeHtml(JSON.stringify(String(value ?? "")));
}

function showAdminToast(message, type = "info") {
    const container = document.getElementById("adminToastContainer");
    if (!container) return;

    const iconMap = {
        success: "fa-check-circle",
        error: "fa-circle-xmark",
        warning: "fa-triangle-exclamation",
        info: "fa-circle-info"
    };

    const toast = document.createElement("div");
    toast.className = `admin-toast ${type}`;
    toast.innerHTML = `<i class="fas ${iconMap[type] || iconMap.info}"></i><span>${escapeHtml(message)}</span>`;
    container.appendChild(toast);

    setTimeout(() => {
        toast.style.opacity = "0";
        toast.style.transform = "translateY(10px)";
        toast.style.transition = "all 0.25s ease";
        setTimeout(() => toast.remove(), 250);
    }, 3500);
}

function setConnectionStatus(state, text) {
    const pill = document.getElementById("connectionStatusPill");
    const label = document.getElementById("connectionStatusText");
    if (!pill || !label) return;
    pill.className = `status-pill ${state}`;
    label.textContent = text;
}

function getUniqueSortedValues(list) {
    return Array.from(new Set(
        list.map(v => String(v || "").trim()).filter(Boolean)
    )).sort((a, b) => a.localeCompare(b, "ar"));
}

function populateSelectOptions(selectEl, values, defaultLabel) {
    if (!selectEl) return;
    const prev = selectEl.value;
    selectEl.innerHTML = `<option value="">${escapeHtml(defaultLabel)}</option>` +
        values.map(v => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join("");
    if (values.includes(prev)) {
        selectEl.value = prev;
    }
}

function populateDatalistOptions(datalistId, values) {
    const dl = document.getElementById(datalistId);
    if (!dl) return;
    dl.innerHTML = values.map(v => `<option value="${escapeHtml(v)}">`).join("");
}

function refreshCategorySuggestions() {
    const mains = getUniqueSortedValues([
        "الإلكترونيات",
        "المعدات والأدوات",
        ...adminState.products.map(p => p.mainCategory),
        ...adminState.categories.filter(c => c.level === "mainCategory").map(c => c.name),
        ...adminState.categories.map(c => c.parentMain)
    ]);
    const subs = getUniqueSortedValues([
        ...adminState.products.map(p => p.subCategory),
        ...adminState.categories.filter(c => c.level === "subCategory").map(c => c.name),
        ...adminState.categories.map(c => c.parentSub)
    ]);
    const specs = getUniqueSortedValues([
        ...adminState.products.map(p => p.Specificcategory),
        ...adminState.categories.filter(c => c.level === "Specificcategory").map(c => c.name)
    ]);

    populateDatalistOptions("mainCatDatalist", mains);
    populateDatalistOptions("subCatDatalist", subs);
    populateDatalistOptions("specCatDatalist", specs);
    return { mains, subs, specs };
}

/**
 * التحقق مما إذا كان الخطأ ناتجاً عن نقص صلاحيات Google Drive في Apps Script.
 */
function isDrivePermissionError(err) {
    const msg = String((err && err.message) || err || "");
    return (
        msg.includes("DriveApp") ||
        msg.includes("auth/drive") ||
        msg.includes("DRIVE_AUTH_REQUIRED") ||
        msg.includes("صلاحيات Google Drive") ||
        msg.includes("ليس لديك إذن")
    );
}

/**
 * إغلاق أي نافذة منبثقة والانتقال إلى تبويب إعدادات Apps Script.
 */
function goToAppsScriptSettings() {
    document.querySelectorAll(".modal.show").forEach(modalEl => {
        bootstrap.Modal.getInstance(modalEl)?.hide();
    });
    if (typeof switchView === "function") {
        switchView("settings");
    }
}

/**
 * نافذة تأكيد حذف موحدة.
 */
let pendingDeleteCallback = null;
function openConfirmDelete(message, onConfirm) {
    const msgEl = document.getElementById("confirmDeleteMessage");
    if (msgEl) msgEl.textContent = message;
    pendingDeleteCallback = onConfirm;
    bootstrap.Modal.getOrCreateInstance(document.getElementById("confirmDeleteModal")).show();
}

function initConfirmDeleteModal() {
    const btn = document.getElementById("btnConfirmDeleteAction");
    if (!btn) return;
    btn.addEventListener("click", async () => {
        if (!pendingDeleteCallback) return;
        const originalHtml = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = `<span class="spinner-border spinner-border-sm me-1"></span> جاري الحذف...`;
        try {
            await pendingDeleteCallback();
        } catch (err) {
            showAdminToast("فشلت عملية الحذف: " + (err && err.message ? err.message : err), "error");
        } finally {
            bootstrap.Modal.getOrCreateInstance(document.getElementById("confirmDeleteModal")).hide();
            btn.disabled = false;
            btn.innerHTML = originalHtml;
            pendingDeleteCallback = null;
        }
    });
}

/**
 * مكون موحد لاختيار/رفع/معاينة الصورة (يُستخدم في المنتجات والتصنيفات والحقائب).
 */
function createImagePicker(containerId) {
    const container = document.getElementById(containerId);
    if (!container) return null;

    const uid = `${containerId}_${Math.random().toString(36).slice(2, 7)}`;
    container.innerHTML = `
        <div class="image-picker-box">
            <div class="d-flex flex-column flex-sm-row gap-3 align-items-sm-center">
                <div class="image-preview-frame">
                    <img id="${uid}_preview" src="${PLACEHOLDER_IMG}" alt="معاينة الصورة">
                </div>
                <div class="flex-grow-1">
                    <div class="btn-group btn-group-sm mb-2" role="group">
                        <button type="button" class="btn btn-primary" id="${uid}_tabUrl">
                            <i class="fas fa-link me-1"></i> رابط صورة
                        </button>
                        <button type="button" class="btn btn-outline-primary" id="${uid}_tabUpload">
                            <i class="fas fa-cloud-upload-alt me-1"></i> رفع من الجهاز (Drive)
                        </button>
                    </div>

                    <div id="${uid}_urlPanel">
                        <div class="input-group input-group-sm">
                            <input type="url" id="${uid}_urlInput" class="form-control" dir="ltr" placeholder="https://example.com/image.png">
                            <button type="button" class="btn btn-outline-danger" id="${uid}_clearBtn" title="إزالة الصورة">
                                <i class="fas fa-times"></i>
                            </button>
                        </div>
                    </div>

                    <div id="${uid}_uploadPanel" class="d-none">
                        <div class="d-flex align-items-center gap-2 flex-wrap">
                            <input type="file" id="${uid}_fileInput" class="form-control form-control-sm" accept="image/*">
                            <span id="${uid}_uploadStatus" class="small text-muted"></span>
                        </div>
                        <div class="form-text small">تُرفع الصورة إلى Google Drive ويُوضع رابطها تلقائياً هنا.</div>
                    </div>
                </div>
            </div>
        </div>
    `;

    const previewImg = document.getElementById(`${uid}_preview`);
    const urlInput = document.getElementById(`${uid}_urlInput`);
    const fileInput = document.getElementById(`${uid}_fileInput`);
    const uploadStatus = document.getElementById(`${uid}_uploadStatus`);
    const tabUrl = document.getElementById(`${uid}_tabUrl`);
    const tabUpload = document.getElementById(`${uid}_tabUpload`);
    const urlPanel = document.getElementById(`${uid}_urlPanel`);
    const uploadPanel = document.getElementById(`${uid}_uploadPanel`);
    const clearBtn = document.getElementById(`${uid}_clearBtn`);

    function updatePreview(url) {
        const clean = String(url || "").trim();
        previewImg.src = clean || PLACEHOLDER_IMG;
    }

    previewImg.addEventListener("error", () => {
        if (previewImg.src !== PLACEHOLDER_IMG) {
            previewImg.src = PLACEHOLDER_IMG;
        }
    });

    urlInput.addEventListener("input", () => updatePreview(urlInput.value));

    clearBtn.addEventListener("click", () => {
        urlInput.value = "";
        fileInput.value = "";
        uploadStatus.textContent = "";
        updatePreview("");
    });

    function switchTab(mode) {
        const isUrl = mode === "url";
        urlPanel.classList.toggle("d-none", !isUrl);
        uploadPanel.classList.toggle("d-none", isUrl);
        tabUrl.className = `btn ${isUrl ? "btn-primary" : "btn-outline-primary"}`;
        tabUpload.className = `btn ${!isUrl ? "btn-primary" : "btn-outline-primary"}`;
    }

    tabUrl.addEventListener("click", () => switchTab("url"));
    tabUpload.addEventListener("click", () => switchTab("upload"));

    fileInput.addEventListener("change", async () => {
        const file = fileInput.files && fileInput.files[0];
        if (!file) return;

        // معاينة محلية فورية أثناء الرفع
        const localUrl = URL.createObjectURL(file);
        previewImg.src = localUrl;
        uploadStatus.innerHTML = `<span class="text-primary"><span class="spinner-border spinner-border-sm me-1"></span> جاري الرفع لـ Drive...</span>`;

        try {
            const driveUrl = await uploadImageToDrive(file);
            urlInput.value = driveUrl;
            updatePreview(driveUrl);
            uploadStatus.innerHTML = `<span class="text-success"><i class="fas fa-check me-1"></i> تم الرفع بنجاح</span>`;
            showAdminToast("تم رفع الصورة إلى Google Drive بنجاح", "success");
        } catch (err) {
            if (isDrivePermissionError(err)) {
                const detailsHtml = err && err.details
                    ? `<div class="mt-1 text-muted font-monospace" dir="ltr" style="font-size:0.75rem;">${escapeHtml(err.details)}</div>`
                    : "";
                uploadStatus.innerHTML = `
                    <div class="alert alert-warning py-2 px-3 mt-2 mb-0 small w-100">
                        <div class="fw-bold mb-1"><i class="fas fa-shield-halved me-1"></i> يلزم تفعيل صلاحية Google Drive في السكربت</div>
                        <div>افتح محرر <strong>Apps Script</strong>، الصق كود <code>Code.gs</code> المحدّث، شغّل الدالة <code>authorizePermissions</code> ووافق على الأذونات، ثم انشر <strong>إصداراً جديداً (New version)</strong> بوضع <code>Execute as: Me</code>.</div>
                        ${detailsHtml}
                        <button type="button" class="btn btn-sm btn-outline-dark mt-2" onclick="goToAppsScriptSettings()">
                            <i class="fas fa-sliders me-1"></i> فتح الإعدادات وكود السكربت
                        </button>
                    </div>`;
                showAdminToast("صلاحية Google Drive غير مفعّلة في Apps Script", "error");
            } else {
                uploadStatus.innerHTML = `<span class="text-danger">${escapeHtml(err.message)}</span>`;
                showAdminToast("فشل رفع الصورة: " + err.message, "error");
            }
        } finally {
            URL.revokeObjectURL(localUrl);
        }
    });

    return {
        getValue() {
            return urlInput.value.trim();
        },
        setValue(url) {
            urlInput.value = String(url || "").trim();
            fileInput.value = "";
            uploadStatus.textContent = "";
            switchTab("url");
            updatePreview(urlInput.value);
        }
    };
}
