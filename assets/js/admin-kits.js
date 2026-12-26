// ============================================================
// admin-kits.js - منشئ وإدارة الحقائب التعليمية (Educational_Kits)
// ============================================================

let kitImagePicker = null;
let selectedKitItems = []; // [{ id, name, price, unit, image, quantity }]

function initKitsModule() {
    kitImagePicker = createImagePicker("kitImagePicker");

    const searchInput = document.getElementById("kitSearchInput");
    if (searchInput) searchInput.addEventListener("input", renderKitsGrid);

    const prodSearch = document.getElementById("kitProductSearch");
    const prodCat = document.getElementById("kitProductCatFilter");
    if (prodSearch) prodSearch.addEventListener("input", renderKitSelectableProducts);
    if (prodCat) prodCat.addEventListener("change", renderKitSelectableProducts);

    const priceInput = document.getElementById("kitPrice");
    if (priceInput) priceInput.addEventListener("input", updateKitTotalsSummary);

    const form = document.getElementById("kitBuilderForm");
    if (form) form.addEventListener("submit", handleKitFormSubmit);
}

function parseKitItems(itemsRaw) {
    if (Array.isArray(itemsRaw)) return itemsRaw;
    if (!itemsRaw) return [];
    try {
        const parsed = JSON.parse(itemsRaw);
        return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
        return [];
    }
}

function suggestNextKitId() {
    const nums = adminState.kits.map(k => {
        const m = String(k.kitId || "").match(/(\d+)$/);
        return m ? parseInt(m[1], 10) : 0;
    });
    const next = (nums.length ? Math.max(...nums) : 0) + 1;
    return `KIT-${String(next).padStart(3, "0")}`;
}

function renderKitsGrid() {
    const container = document.getElementById("kitsGridContainer");
    if (!container) return;

    const term = (document.getElementById("kitSearchInput")?.value || "").trim().toLowerCase();
    const currency = getCurrencySymbol();

    const filtered = adminState.kits.filter(k => {
        if (!term) return true;
        return `${k.kitId} ${k.name} ${k.courseLevel} ${k.description}`.toLowerCase().includes(term);
    });

    if (filtered.length === 0) {
        container.innerHTML = `
            <div class="col-12">
                <div class="admin-card p-5 text-center text-muted">
                    <i class="fas fa-boxes-stacked fa-2x mb-2 d-block"></i>
                    لا توجد حقائب تعليمية بعد. اضغط على «إنشاء حقيبة جديدة» لتجميع أول حقيبة.
                </div>
            </div>`;
        return;
    }

    container.innerHTML = filtered.map(kit => {
        const items = parseKitItems(kit.itemsJson);
        const totalQty = items.reduce((s, it) => s + (Number(it.quantity) || 1), 0);
        const individualSum = items.reduce((s, it) => s + ((Number(it.price) || 0) * (Number(it.quantity) || 1)), 0);
        const kitPrice = Number(kit.price) || 0;
        const savings = individualSum - kitPrice;
        const safeId = escapeHtml(kit.kitId);

        return `
        <div class="col-xl-4 col-md-6">
            <div class="admin-card h-100 d-flex flex-column overflow-hidden">
                <div class="p-3 bg-light border-bottom d-flex gap-3 align-items-center">
                    <img src="${escapeHtml(kit.image || PLACEHOLDER_IMG)}" onerror="this.src='${PLACEHOLDER_IMG}'" class="cat-thumb-sm" style="width:64px;height:64px;" alt="${escapeHtml(kit.name)}">
                    <div class="min-w-0 flex-grow-1">
                        <div class="d-flex justify-content-between align-items-start gap-2">
                            <h6 class="fw-bold mb-1 text-truncate">${escapeHtml(kit.name)}</h6>
                            <span class="badge bg-light text-dark border font-monospace">${safeId}</span>
                        </div>
                        <div class="d-flex flex-wrap gap-1">
                            ${kit.courseLevel ? `<span class="badge bg-info bg-opacity-10 text-dark">${escapeHtml(kit.courseLevel)}</span>` : ""}
                            <span class="badge bg-primary bg-opacity-10 text-primary">${items.length} صنف (${totalQty} قطعة)</span>
                        </div>
                    </div>
                </div>
                <div class="p-3 flex-grow-1 d-flex flex-column">
                    <p class="small text-muted mb-3">${escapeHtml(kit.description || "بدون وصف")}</p>
                    <div class="small mb-3">
                        <div class="fw-bold mb-1">المحتويات:</div>
                        <ul class="list-unstyled mb-0 text-muted">
                            ${items.slice(0, 4).map(it => `<li>• ${Number(it.quantity) || 1}× ${escapeHtml(it.name)}</li>`).join("")}
                            ${items.length > 4 ? `<li class="text-primary">+ ${items.length - 4} منتجات أخرى...</li>` : ""}
                        </ul>
                    </div>
                    <div class="mt-auto border-top pt-3 d-flex justify-content-between align-items-center">
                        <div>
                            <div class="fw-bold fs-5 text-primary">${kitPrice.toFixed(2)} ${escapeHtml(currency)}</div>
                            <div class="small text-muted">
                                مجموع المفرد: ${individualSum.toFixed(2)} ${escapeHtml(currency)}
                                ${savings > 0 ? `<span class="text-success fw-bold ms-1">(توفير ${savings.toFixed(2)})</span>` : ""}
                            </div>
                        </div>
                        <div class="d-flex gap-1">
                            <button type="button" class="btn btn-sm btn-outline-primary rounded-pill" onclick="openKitBuilder(${jsArg(kit.kitId)})">
                                <i class="fas fa-pen"></i>
                            </button>
                            <button type="button" class="btn btn-sm btn-outline-danger rounded-pill" onclick="confirmDeleteKit(${jsArg(kit.kitId)}, ${jsArg(kit.name)})">
                                <i class="fas fa-trash"></i>
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>`;
    }).join("");
}

function openKitBuilder(kitId = null) {
    const existing = kitId ? adminState.kits.find(k => String(k.kitId) === String(kitId)) : null;
    const isEdit = Boolean(existing);

    document.getElementById("kitModalTitle").textContent = isEdit ? `تعديل الحقيبة: ${existing.name}` : "إنشاء حقيبة تعليمية جديدة";
    const saveKitBtn = document.getElementById("btnSaveKit");
    if (saveKitBtn) {
        saveKitBtn.innerHTML = isEdit
            ? `<i class="fas fa-save me-1"></i> حفظ تعديلات الحقيبة`
            : `<i class="fas fa-plus me-1"></i> إضافة الحقيبة التعليمية`;
    }
    document.getElementById("kitOriginalId").value = isEdit ? existing.kitId : "";
    document.getElementById("kitId").value = isEdit ? existing.kitId : suggestNextKitId();
    document.getElementById("kitCourseLevel").value = isEdit ? (existing.courseLevel || "") : "";
    document.getElementById("kitName").value = isEdit ? (existing.name || "") : "";
    document.getElementById("kitPrice").value = isEdit ? (existing.price ?? 0) : "";
    document.getElementById("kitOldPrice").value = isEdit && existing.oldPrice !== "" ? existing.oldPrice : "";
    document.getElementById("kitStock").value = isEdit ? (existing.stock ?? 0) : 10;
    document.getElementById("kitDescription").value = isEdit ? (existing.description || "") : "";

    kitImagePicker.setValue(isEdit ? (existing.image || "") : "");
    const galleryEl = document.getElementById("kitGalleryImages");
    if (galleryEl) galleryEl.value = isEdit ? (existing.images || "") : "";

    // استعادة الأصناف المختارة وتحديث بياناتها من المنتجات الحالية إن أمكن
    const rawItems = isEdit ? parseKitItems(existing.itemsJson) : [];
    selectedKitItems = rawItems.map(it => {
        const live = adminState.products.find(p => String(p.id) === String(it.id));
        return {
            id: String(it.id),
            name: live ? live.name : it.name,
            price: live ? (Number(live.price) || 0) : (Number(it.price) || 0),
            unit: live ? (live.unit || "قطعة") : (it.unit || "قطعة"),
            image: live ? (live.image || "") : (it.image || ""),
            quantity: Math.max(1, Number(it.quantity) || 1)
        };
    });

    const catValues = getUniqueSortedValues(adminState.products.flatMap(p => [p.mainCategory, p.subCategory]));
    populateSelectOptions(document.getElementById("kitProductCatFilter"), catValues, "كل الأقسام");
    document.getElementById("kitProductSearch").value = "";

    renderKitSelectableProducts();
    renderKitSelectedItems();
    bootstrap.Modal.getOrCreateInstance(document.getElementById("kitBuilderModal")).show();
}

function renderKitSelectableProducts() {
    const container = document.getElementById("kitAvailableProductsList");
    if (!container) return;

    const term = (document.getElementById("kitProductSearch")?.value || "").trim().toLowerCase();
    const cat = document.getElementById("kitProductCatFilter")?.value || "";
    const currency = getCurrencySymbol();

    const filtered = adminState.products.filter(p => {
        if (cat && String(p.mainCategory || "").trim() !== cat && String(p.subCategory || "").trim() !== cat) {
            return false;
        }
        if (term) {
            return `${p.id} ${p.name} ${p.subCategory} ${p.Specificcategory}`.toLowerCase().includes(term);
        }
        return true;
    });

    if (filtered.length === 0) {
        container.innerHTML = `<div class="p-4 text-center text-muted small">لا توجد منتجات مطابقة في المخزون.</div>`;
        return;
    }

    container.innerHTML = filtered.map(p => {
        const selected = selectedKitItems.find(it => String(it.id) === String(p.id));
        const safeId = escapeHtml(p.id);
        return `
        <div class="kit-selectable-item ${selected ? "selected" : ""}">
            <input class="form-check-input mt-0" type="checkbox" ${selected ? "checked" : ""} onchange="toggleKitProductSelection(${jsArg(p.id)}, this.checked)">
            <img src="${escapeHtml(p.image || PLACEHOLDER_IMG)}" onerror="this.src='${PLACEHOLDER_IMG}'" class="product-thumb" style="width:38px;height:38px;" alt="">
            <div class="flex-grow-1 min-w-0">
                <div class="fw-bold small text-truncate">${escapeHtml(p.name)}</div>
                <div class="text-muted" style="font-size:0.76rem;">
                    ID: ${safeId} • ${escapeHtml(p.price || 0)} ${escapeHtml(currency)} / ${escapeHtml(p.unit || "قطعة")} • المخزون: ${Number(p.stock) || 0}
                </div>
            </div>
            ${selected
                ? `<span class="badge bg-primary rounded-pill">×${selected.quantity}</span>`
                : `<button type="button" class="btn btn-sm btn-outline-primary rounded-pill py-0 px-2" onclick="toggleKitProductSelection(${jsArg(p.id)}, true)">إضافة</button>`
            }
        </div>`;
    }).join("");
}

function toggleKitProductSelection(productId, shouldAdd) {
    const idx = selectedKitItems.findIndex(it => String(it.id) === String(productId));
    if (shouldAdd) {
        if (idx === -1) {
            const p = adminState.products.find(prod => String(prod.id) === String(productId));
            if (!p) return;
            selectedKitItems.push({
                id: String(p.id),
                name: p.name || "",
                price: Number(p.price) || 0,
                unit: p.unit || "قطعة",
                image: p.image || "",
                quantity: 1
            });
        } else {
            selectedKitItems[idx].quantity += 1;
        }
    } else if (idx !== -1) {
        selectedKitItems.splice(idx, 1);
    }
    renderKitSelectableProducts();
    renderKitSelectedItems();
}

function updateKitItemQuantity(productId, newQty) {
    const item = selectedKitItems.find(it => String(it.id) === String(productId));
    if (!item) return;
    const parsed = parseInt(newQty, 10);
    if (!parsed || parsed <= 0) {
        selectedKitItems = selectedKitItems.filter(it => String(it.id) !== String(productId));
        renderKitSelectableProducts();
    } else {
        item.quantity = parsed;
    }
    renderKitSelectedItems();
}

function renderKitSelectedItems() {
    const container = document.getElementById("kitSelectedItemsList");
    if (!container) return;
    const currency = getCurrencySymbol();

    if (selectedKitItems.length === 0) {
        container.innerHTML = `<div class="text-center text-muted small py-3">اختر منتجات من القائمة أعلاه لإضافتها للحقيبة.</div>`;
    } else {
        container.innerHTML = selectedKitItems.map(it => {
            const safeId = escapeHtml(it.id);
            const lineTotal = (Number(it.price) || 0) * (Number(it.quantity) || 1);
            return `
            <div class="d-flex align-items-center gap-2 bg-white border rounded-3 p-2 mb-2">
                <img src="${escapeHtml(it.image || PLACEHOLDER_IMG)}" onerror="this.src='${PLACEHOLDER_IMG}'" style="width:32px;height:32px;object-fit:contain;" alt="">
                <div class="flex-grow-1 min-w-0">
                    <div class="small fw-bold text-truncate">${escapeHtml(it.name)}</div>
                    <div class="text-muted" style="font-size:0.75rem;">${(Number(it.price) || 0).toFixed(2)} ${escapeHtml(currency)} • المجموع: ${lineTotal.toFixed(2)}</div>
                </div>
                <div class="stock-quick-control">
                    <button type="button" onclick="updateKitItemQuantity(${jsArg(it.id)}, ${it.quantity + 1})">+</button>
                    <input type="number" min="1" value="${it.quantity}" style="width:42px;border:none;text-align:center;background:transparent;font-weight:bold;" onchange="updateKitItemQuantity(${jsArg(it.id)}, this.value)">
                    <button type="button" onclick="updateKitItemQuantity(${jsArg(it.id)}, ${it.quantity - 1})">-</button>
                </div>
                <button type="button" class="btn btn-sm btn-link text-danger p-1" onclick="toggleKitProductSelection(${jsArg(it.id)}, false)" title="إزالة">
                    <i class="fas fa-trash"></i>
                </button>
            </div>`;
        }).join("");
    }

    updateKitTotalsSummary();
}

function updateKitTotalsSummary() {
    const totalCount = selectedKitItems.reduce((sum, it) => sum + (Number(it.quantity) || 1), 0);
    const individualSum = selectedKitItems.reduce((sum, it) => sum + ((Number(it.price) || 0) * (Number(it.quantity) || 1)), 0);
    const kitPrice = Number(document.getElementById("kitPrice")?.value || 0);
    const currency = getCurrencySymbol();

    document.getElementById("kitSelectedCountBadge").textContent = `${selectedKitItems.length} صنف (${totalCount} قطعة)`;
    document.getElementById("kitIndividualSum").textContent = `${individualSum.toFixed(2)} ${currency}`;
    document.getElementById("kitBundlePriceDisplay").textContent = `${kitPrice.toFixed(2)} ${currency}`;

    const savingsEl = document.getElementById("kitSavingsDisplay");
    if (individualSum > 0 && kitPrice > 0) {
        const diff = individualSum - kitPrice;
        const pct = Math.round((diff / individualSum) * 100);
        if (diff >= 0) {
            savingsEl.className = "fw-bold text-success";
            savingsEl.textContent = `توفير للعميل: ${diff.toFixed(2)} ${currency} (${pct}%)`;
        } else {
            savingsEl.className = "fw-bold text-warning";
            savingsEl.textContent = `سعر الحقيبة أعلى من المفرد بـ ${Math.abs(diff).toFixed(2)} ${currency}`;
        }
    } else {
        savingsEl.textContent = "";
    }
}

async function handleKitFormSubmit(e) {
    e.preventDefault();
    if (selectedKitItems.length === 0) {
        showAdminToast("يرجى اختيار منتج واحد على الأقل داخل الحقيبة", "warning");
        return;
    }

    const kitPayload = {
        originalKitId: document.getElementById("kitOriginalId").value.trim(),
        kitId: document.getElementById("kitId").value.trim(),
        name: document.getElementById("kitName").value.trim(),
        courseLevel: document.getElementById("kitCourseLevel").value.trim(),
        price: Number(document.getElementById("kitPrice").value || 0),
        oldPrice: document.getElementById("kitOldPrice").value === "" ? "" : Number(document.getElementById("kitOldPrice").value),
        stock: Number(document.getElementById("kitStock").value || 0),
        description: document.getElementById("kitDescription").value.trim(),
        image: kitImagePicker.getValue(),
        images: (document.getElementById("kitGalleryImages")?.value || "").trim(),
        status: "active",
        itemsJson: JSON.stringify(selectedKitItems)
    };

    const btn = document.getElementById("btnSaveKit");
    const oldHtml = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<span class="spinner-border spinner-border-sm me-1"></span> جاري الحفظ...`;

    try {
        await apiPost("upsertKit", { kit: kitPayload });
        showAdminToast("تم حفظ الحقيبة التعليمية في Google Sheets بنجاح", "success");
        bootstrap.Modal.getOrCreateInstance(document.getElementById("kitBuilderModal")).hide();
        await syncAllDashboardData(true);
    } catch (err) {
        showAdminToast(err.message, "error");
    } finally {
        btn.disabled = false;
        btn.innerHTML = oldHtml;
    }
}

function confirmDeleteKit(kitId, name) {
    openConfirmDelete(`هل أنت متأكد من حذف الحقيبة التعليمية "${name}"؟`, async () => {
        try {
            await apiPost("deleteKit", { kitId });
            showAdminToast("تم حذف الحقيبة التعليمية", "success");
            await syncAllDashboardData(true);
        } catch (err) {
            showAdminToast("فشل حذف الحقيبة: " + err.message, "error");
        }
    });
}
