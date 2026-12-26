// ============================================================
// admin-products.js - إدارة المنتجات (CRUD) ومحرر المواصفات التقنية
// ============================================================

let productImagePicker = null;
let techRawMode = false;

function initProductsModule() {
    productImagePicker = createImagePicker("productImagePicker");

    ["prodSearchInput", "prodFilterStock"].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener("input", renderProductsTable);
    });

    const mainFilter = document.getElementById("prodFilterMain");
    const subFilter = document.getElementById("prodFilterSub");
    const specFilter = document.getElementById("prodFilterSpec");

    if (mainFilter) {
        mainFilter.addEventListener("change", () => {
            updateProductFilterCascades();
            renderProductsTable();
        });
    }
    if (subFilter) {
        subFilter.addEventListener("change", () => {
            updateProductSpecFilter();
            renderProductsTable();
        });
    }
    if (specFilter) {
        specFilter.addEventListener("change", renderProductsTable);
    }

    const suggestBtn = document.getElementById("btnSuggestProdId");
    if (suggestBtn) {
        suggestBtn.addEventListener("click", () => {
            document.getElementById("prodId").value = suggestNextProductId();
        });
    }

    const addTechBtn = document.getElementById("btnAddTechRow");
    if (addTechBtn) {
        addTechBtn.addEventListener("click", () => addTechSpecRow("", ""));
    }

    const toggleRawBtn = document.getElementById("btnToggleTechRaw");
    if (toggleRawBtn) {
        toggleRawBtn.addEventListener("click", toggleTechRawMode);
    }

    const form = document.getElementById("productEditorForm");
    if (form) {
        form.addEventListener("submit", handleProductFormSubmit);
    }
}

function suggestNextProductId() {
    const ids = adminState.products.map(p => String(p.id || "").trim()).filter(Boolean);
    let maxNum = 0;
    ids.forEach(id => {
        if (/^\d+$/.test(id)) {
            const n = parseInt(id, 10);
            if (n > maxNum) maxNum = n;
        }
    });
    if (maxNum > 0) return String(maxNum + 1);
    return String(ids.length + 1);
}

function populateProductFilters() {
    const mains = getUniqueSortedValues(adminState.products.map(p => p.mainCategory));
    populateSelectOptions(document.getElementById("prodFilterMain"), mains, "كل التصنيفات الرئيسية");
    updateProductFilterCascades();
}

function updateProductFilterCascades() {
    const selectedMain = document.getElementById("prodFilterMain")?.value || "";
    const matching = selectedMain
        ? adminState.products.filter(p => String(p.mainCategory || "").trim() === selectedMain)
        : adminState.products;

    const subs = getUniqueSortedValues(matching.map(p => p.subCategory));
    populateSelectOptions(document.getElementById("prodFilterSub"), subs, "كل التصنيفات الفرعية");
    updateProductSpecFilter();
}

function updateProductSpecFilter() {
    const selectedMain = document.getElementById("prodFilterMain")?.value || "";
    const selectedSub = document.getElementById("prodFilterSub")?.value || "";
    const matching = adminState.products.filter(p => {
        const mOk = !selectedMain || String(p.mainCategory || "").trim() === selectedMain;
        const sOk = !selectedSub || String(p.subCategory || "").trim() === selectedSub;
        return mOk && sOk;
    });
    const specs = getUniqueSortedValues(matching.map(p => p.Specificcategory));
    populateSelectOptions(document.getElementById("prodFilterSpec"), specs, "كل التصنيفات المخصصة");
}

function getFilteredProducts() {
    const term = (document.getElementById("prodSearchInput")?.value || "").trim().toLowerCase();
    const mainVal = document.getElementById("prodFilterMain")?.value || "";
    const subVal = document.getElementById("prodFilterSub")?.value || "";
    const specVal = document.getElementById("prodFilterSpec")?.value || "";
    const stockVal = document.getElementById("prodFilterStock")?.value || "";

    return adminState.products.filter(p => {
        if (mainVal && String(p.mainCategory || "").trim() !== mainVal) return false;
        if (subVal && String(p.subCategory || "").trim() !== subVal) return false;
        if (specVal && String(p.Specificcategory || "").trim() !== specVal) return false;

        const stock = Number(p.stock) || 0;
        if (stockVal === "out" && stock > 0) return false;
        if (stockVal === "low" && (stock <= 0 || stock > 5)) return false;
        if (stockVal === "in" && stock <= 5) return false;

        if (term) {
            const hay = `${p.id} ${p.name} ${p.description} ${p.mainCategory} ${p.subCategory} ${p.Specificcategory}`.toLowerCase();
            if (!hay.includes(term)) return false;
        }
        return true;
    });
}

function renderProductsTable() {
    const tbody = document.getElementById("productsTableBody");
    const summaryEl = document.getElementById("productsFilterSummary");
    if (!tbody) return;

    const filtered = getFilteredProducts();
    const currency = getCurrencySymbol();

    if (summaryEl) {
        summaryEl.textContent = `عرض ${filtered.length} من أصل ${adminState.products.length} منتج`;
    }

    if (filtered.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="8" class="text-center py-5 text-muted">
                    <i class="fas fa-box-open fa-2x mb-2 d-block"></i>
                    لا توجد منتجات مطابقة لمعايير البحث الحالية.
                </td>
            </tr>`;
        return;
    }

    tbody.innerHTML = filtered.map(p => {
        const stock = Number(p.stock) || 0;
        const stockClass = stock <= 0 ? "bg-danger" : (stock <= 5 ? "bg-warning text-dark" : "bg-success");
        const stockLabel = stock <= 0 ? "نفدت الكمية" : (stock <= 5 ? "منخفض" : "متوفر");
        const safeId = escapeHtml(p.id);

        return `
        <tr>
            <td>
                <img src="${escapeHtml(p.image || PLACEHOLDER_IMG)}" onerror="this.src='${PLACEHOLDER_IMG}'" class="product-thumb" alt="${escapeHtml(p.name)}">
            </td>
            <td><span class="badge bg-light text-dark border font-monospace">${safeId}</span></td>
            <td>
                <div class="fw-bold">${escapeHtml(p.name || "بدون اسم")}</div>
                <small class="text-muted">${escapeHtml(p.unit || "قطعة")}</small>
            </td>
            <td>
                <div class="d-flex flex-wrap gap-1">
                    ${p.mainCategory ? `<span class="badge bg-primary bg-opacity-10 text-primary">${escapeHtml(p.mainCategory)}</span>` : ""}
                    ${p.subCategory ? `<span class="badge bg-info bg-opacity-10 text-dark">${escapeHtml(p.subCategory)}</span>` : ""}
                    ${p.Specificcategory ? `<span class="badge bg-secondary bg-opacity-10 text-secondary">${escapeHtml(p.Specificcategory)}</span>` : ""}
                </div>
            </td>
            <td>
                <div class="fw-bold text-primary">${escapeHtml(p.price || 0)} ${escapeHtml(currency)}</div>
                ${p.oldPrice ? `<small class="text-muted text-decoration-line-through">${escapeHtml(p.oldPrice)} ${escapeHtml(currency)}</small>` : ""}
            </td>
            <td>
                <div class="d-flex align-items-center gap-2 flex-wrap">
                    <div class="stock-quick-control">
                        <button type="button" title="زيادة المخزون" onclick="quickAdjustStock(${jsArg(p.id)}, 1)">+</button>
                        <span class="px-1 fw-bold">${stock}</span>
                        <button type="button" title="إنقاص المخزون" onclick="quickAdjustStock(${jsArg(p.id)}, -1)">-</button>
                    </div>
                    <span class="badge ${stockClass}">${stockLabel}</span>
                </div>
            </td>
            <td>
                ${p.badge ? `<span class="badge bg-danger rounded-pill me-1">${escapeHtml(p.badge)}</span>` : ""}
                ${p.rating ? `<span class="small text-warning fw-bold"><i class="fas fa-star"></i> ${escapeHtml(p.rating)}</span>` : `<span class="text-muted small">-</span>`}
            </td>
            <td class="text-center text-nowrap">
                <button type="button" class="btn btn-sm btn-outline-primary rounded-pill" onclick="openProductForm(${jsArg(p.id)})" title="تعديل">
                    <i class="fas fa-pen"></i>
                </button>
                <button type="button" class="btn btn-sm btn-outline-secondary rounded-pill" onclick="duplicateProduct(${jsArg(p.id)})" title="تكرار">
                    <i class="fas fa-copy"></i>
                </button>
                <button type="button" class="btn btn-sm btn-outline-danger rounded-pill" onclick="confirmDeleteProduct(${jsArg(p.id)})" title="حذف">
                    <i class="fas fa-trash"></i>
                </button>
            </td>
        </tr>`;
    }).join("");
}

const stockUpdateInFlight = new Set();

async function quickAdjustStock(productId, delta) {
    const key = String(productId);
    if (stockUpdateInFlight.has(key)) return;

    const product = adminState.products.find(p => String(p.id) === key);
    if (!product) return;

    const currentStock = Number(product.stock) || 0;
    const nextStock = Math.max(0, currentStock + delta);
    if (nextStock === currentStock) return;

    stockUpdateInFlight.add(key);
    const updatedPayload = Object.assign({}, product, { stock: nextStock });
    try {
        await apiPost("updateProduct", {
            originalId: product.id,
            product: updatedPayload
        });
        product.stock = nextStock;
        renderProductsTable();
        renderOverviewDashboard();
        showAdminToast(`تم تحديث مخزون [${product.name}] إلى ${nextStock}`, "success");
    } catch (err) {
        showAdminToast("فشل تحديث المخزون: " + err.message, "error");
    } finally {
        stockUpdateInFlight.delete(key);
    }
}

function openProductForm(productId = null, prefill = null) {
    refreshCategorySuggestions();
    const product = prefill || (productId ? adminState.products.find(p => String(p.id) === String(productId)) : null);
    if (productId && !prefill && !product) {
        showAdminToast("تعذر العثور على المنتج المطلوب.", "error");
        return;
    }
    const isEdit = Boolean(productId && !prefill && product);

    document.getElementById("productModalTitle").textContent = isEdit ? `تعديل المنتج: ${product.name || productId}` : "إضافة منتج جديد";
    document.getElementById("prodOriginalId").value = isEdit ? String(product.id) : "";
    document.getElementById("prodId").value = isEdit ? String(product.id) : suggestNextProductId();
    document.getElementById("prodName").value = product ? (product.name || "") : "";
    document.getElementById("prodUnit").value = product ? (product.unit || "") : "قطعة";
    document.getElementById("prodMainCat").value = product ? (product.mainCategory || "") : "";
    document.getElementById("prodSubCat").value = product ? (product.subCategory || "") : "";
    document.getElementById("prodSpecCat").value = product ? (product.Specificcategory || "") : "";
    document.getElementById("prodPrice").value = product && product.price !== "" ? product.price : "";
    document.getElementById("prodOldPrice").value = product && product.oldPrice !== "" ? product.oldPrice : "";
    document.getElementById("prodStock").value = (product && product.stock !== "" && product.stock !== undefined && product.stock !== null) ? product.stock : 0;
    document.getElementById("prodRating").value = product && product.rating !== "" ? product.rating : "";
    document.getElementById("prodBadge").value = product ? (product.badge || "") : "";
    document.getElementById("prodDescription").value = product ? (product.description || "") : "";

    productImagePicker.setValue(product ? (product.image || "") : "");

    // تجهيز محرر المواصفات التقنية
    techRawMode = false;
    document.getElementById("techRowsContainer").classList.remove("d-none");
    document.getElementById("techRawContainer").classList.add("d-none");
    document.getElementById("btnToggleTechRaw").textContent = "تبديل للوضع النصي";
    loadTechnicalTableRows(product ? (product.Technical_Table || "") : "");

    bootstrap.Modal.getOrCreateInstance(document.getElementById("productEditorModal")).show();
}

function duplicateProduct(productId) {
    const product = adminState.products.find(p => String(p.id) === String(productId));
    if (!product) return;
    const copy = Object.assign({}, product, {
        id: suggestNextProductId(),
        name: `${product.name || "منتج"} (نسخة)`
    });
    openProductForm(null, copy);
}

/* ========================
 * محرر Technical_Table
 * ======================== */

function parseTechnicalString(rawText) {
    const text = String(rawText || "").trim();
    if (!text) return [];

    // دعم JSON اختيارياً إذا كان مخزناً بصيغة JSON
    if (text.startsWith("{") || text.startsWith("[")) {
        try {
            const parsed = JSON.parse(text);
            if (Array.isArray(parsed)) {
                return parsed.map(item => ({
                    key: String(item.key || item.name || item.label || "").trim(),
                    val: String(item.value || item.val || "").trim()
                })).filter(r => r.key || r.val);
            }
            if (parsed && typeof parsed === "object") {
                return Object.keys(parsed).map(k => ({ key: k, val: String(parsed[k] ?? "") }));
            }
        } catch (e) {
            // المتابعة كتحليل نصي قياسي
        }
    }

    return text.split("|").map(part => {
        const idx = part.indexOf(":");
        if (idx === -1) {
            return { key: part.trim(), val: "" };
        }
        return {
            key: part.slice(0, idx).trim(),
            val: part.slice(idx + 1).trim()
        };
    }).filter(r => r.key || r.val);
}

function loadTechnicalTableRows(rawText) {
    const container = document.getElementById("techRowsContainer");
    container.innerHTML = "";
    const rows = parseTechnicalString(rawText);
    if (rows.length === 0) {
        addTechSpecRow("", "");
    } else {
        rows.forEach(r => addTechSpecRow(r.key, r.val));
    }
    document.getElementById("prodTechnicalRaw").value = rawText;
}

function addTechSpecRow(key = "", val = "") {
    const container = document.getElementById("techRowsContainer");
    const row = document.createElement("div");
    row.className = "tech-spec-row";
    row.innerHTML = `
        <input type="text" class="form-control form-control-sm tech-key-input" placeholder="اسم المواصفة (مثال: الجهد)" value="${escapeHtml(key)}">
        <input type="text" class="form-control form-control-sm tech-val-input" placeholder="القيمة (مثال: 5V)" value="${escapeHtml(val)}">
        <button type="button" class="btn btn-sm btn-outline-danger" title="حذف الصف">
            <i class="fas fa-times"></i>
        </button>
    `;
    row.querySelector("button").addEventListener("click", () => {
        row.remove();
        if (container.children.length === 0) {
            addTechSpecRow("", "");
        }
    });
    container.appendChild(row);
}

function serializeTechRowsToText() {
    const rows = Array.from(document.querySelectorAll("#techRowsContainer .tech-spec-row"));
    return rows.map(r => {
        const k = r.querySelector(".tech-key-input").value.trim().replace(/\|/g, "/");
        const v = r.querySelector(".tech-val-input").value.trim().replace(/\|/g, "/");
        if (!k && !v) return "";
        return `${k}: ${v}`;
    }).filter(Boolean).join(" | ");
}

function toggleTechRawMode() {
    const rowsEl = document.getElementById("techRowsContainer");
    const rawEl = document.getElementById("techRawContainer");
    const btn = document.getElementById("btnToggleTechRaw");
    const rawInput = document.getElementById("prodTechnicalRaw");

    if (!techRawMode) {
        rawInput.value = serializeTechRowsToText();
        rowsEl.classList.add("d-none");
        rawEl.classList.remove("d-none");
        btn.textContent = "تبديل لمحرر الصفوف";
        techRawMode = true;
    } else {
        loadTechnicalTableRows(rawInput.value);
        rawEl.classList.add("d-none");
        rowsEl.classList.remove("d-none");
        btn.textContent = "تبديل للوضع النصي";
        techRawMode = false;
    }
}

async function handleProductFormSubmit(e) {
    e.preventDefault();
    const originalId = document.getElementById("prodOriginalId").value.trim();
    const techValue = techRawMode
        ? document.getElementById("prodTechnicalRaw").value.trim()
        : serializeTechRowsToText();

    const productPayload = {
        id: document.getElementById("prodId").value.trim(),
        mainCategory: document.getElementById("prodMainCat").value.trim(),
        subCategory: document.getElementById("prodSubCat").value.trim(),
        Specificcategory: document.getElementById("prodSpecCat").value.trim(),
        name: document.getElementById("prodName").value.trim(),
        stock: Number(document.getElementById("prodStock").value || 0),
        oldPrice: document.getElementById("prodOldPrice").value === "" ? "" : Number(document.getElementById("prodOldPrice").value),
        price: Number(document.getElementById("prodPrice").value || 0),
        unit: document.getElementById("prodUnit").value.trim(),
        image: productImagePicker.getValue(),
        description: document.getElementById("prodDescription").value.trim(),
        rating: document.getElementById("prodRating").value === "" ? "" : Number(document.getElementById("prodRating").value),
        badge: document.getElementById("prodBadge").value.trim(),
        Technical_Table: techValue
    };

    const btn = document.getElementById("btnSaveProduct");
    const oldHtml = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<span class="spinner-border spinner-border-sm me-1"></span> جاري الحفظ...`;

    try {
        if (originalId) {
            await apiPost("updateProduct", { originalId, product: productPayload });
            showAdminToast("تم تحديث المنتج وحفظه في Google Sheets", "success");
        } else {
            await apiPost("createProduct", { product: productPayload });
            showAdminToast("تمت إضافة المنتج الجديد إلى Google Sheets", "success");
        }

        bootstrap.Modal.getOrCreateInstance(document.getElementById("productEditorModal")).hide();
        await syncAllDashboardData(true);
    } catch (err) {
        showAdminToast(err.message, "error");
    } finally {
        btn.disabled = false;
        btn.innerHTML = oldHtml;
    }
}

function confirmDeleteProduct(productId) {
    const product = adminState.products.find(p => String(p.id) === String(productId));
    const label = product ? `${product.name} (${product.id})` : productId;
    openConfirmDelete(`هل أنت متأكد من حذف المنتج "${label}" نهائياً من Google Sheets؟`, async () => {
        try {
            await apiPost("deleteProduct", { id: productId });
            showAdminToast("تم حذف المنتج بنجاح", "success");
            await syncAllDashboardData(true);
        } catch (err) {
            showAdminToast("فشل حذف المنتج: " + err.message, "error");
        }
    });
}
