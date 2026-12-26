// ============================================================
// admin-categories.js - إدارة التصنيفات الهرمية والصور المخصصة
// ============================================================

let categoryImagePicker = null;
let currentCategoryViewMode = "tree";

function initCategoriesModule() {
    categoryImagePicker = createImagePicker("categoryImagePicker");

    const searchInput = document.getElementById("catSearchInput");
    if (searchInput) {
        searchInput.addEventListener("input", renderCategoriesView);
    }

    const modeBtns = document.querySelectorAll("#catViewModeGroup button[data-cat-mode]");
    modeBtns.forEach(btn => {
        btn.addEventListener("click", () => {
            modeBtns.forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            currentCategoryViewMode = btn.getAttribute("data-cat-mode") || "tree";
            renderCategoriesView();
        });
    });

    const levelSelect = document.getElementById("catLevel");
    if (levelSelect) {
        levelSelect.addEventListener("change", updateCategoryModalParentVisibility);
    }

    const form = document.getElementById("categoryEditorForm");
    if (form) {
        form.addEventListener("submit", handleCategoryFormSubmit);
    }
}

function makeCatKey(level, name, parentMain = "", parentSub = "") {
    return [level || "", parentMain || "", parentSub || "", name || ""].join("::");
}

/**
 * دمج التصنيفات المستخرجة من جدول المنتجات مع بيانات الصور والتصنيفات المحفوظة في ورقة Categories.
 */
function buildMergedCategoryRecords() {
    const metaMap = new Map();
    adminState.categories.forEach(c => {
        const key = c.key || makeCatKey(c.level, c.name, c.parentMain, c.parentSub);
        metaMap.set(key, Object.assign({}, c, { key }));
    });

    const recordsMap = new Map();

    function ensureRecord(level, name, parentMain = "", parentSub = "") {
        const cleanName = String(name || "").trim();
        if (!cleanName) return null;
        const cleanMain = String(parentMain || "").trim();
        const cleanSub = String(parentSub || "").trim();
        const key = makeCatKey(level, cleanName, cleanMain, cleanSub);

        if (!recordsMap.has(key)) {
            const meta = metaMap.get(key);
            recordsMap.set(key, {
                key,
                level,
                name: cleanName,
                parentMain: cleanMain,
                parentSub: cleanSub,
                image: meta ? (meta.image || "") : "",
                isPersisted: Boolean(meta),
                productCount: 0
            });
        }
        return recordsMap.get(key);
    }

    // إضافة التصنيفات المحفوظة في ورقة Categories حتى لو كان عدد منتجاتها 0
    metaMap.forEach(meta => {
        ensureRecord(meta.level, meta.name, meta.parentMain, meta.parentSub);
    });

    // احتساب عدد المنتجات في كل مستوى
    adminState.products.forEach(p => {
        const main = String(p.mainCategory || "").trim();
        const sub = String(p.subCategory || "").trim();
        const spec = String(p.Specificcategory || "").trim();

        if (main) {
            const rMain = ensureRecord("mainCategory", main, "", "");
            if (rMain) rMain.productCount++;
        }
        if (sub) {
            const rSub = ensureRecord("subCategory", sub, main, "");
            if (rSub) rSub.productCount++;
        }
        if (spec) {
            const rSpec = ensureRecord("Specificcategory", spec, main, sub);
            if (rSpec) rSpec.productCount++;
        }
    });

    return Array.from(recordsMap.values());
}

function renderCategoriesView() {
    const container = document.getElementById("categoriesContainer");
    if (!container) return;

    const records = buildMergedCategoryRecords();
    const term = (document.getElementById("catSearchInput")?.value || "").trim().toLowerCase();
    const filtered = term
        ? records.filter(r => `${r.name} ${r.parentMain} ${r.parentSub}`.toLowerCase().includes(term))
        : records;

    if (filtered.length === 0) {
        container.innerHTML = `
            <div class="admin-card p-5 text-center text-muted">
                <i class="fas fa-sitemap fa-2x mb-2 d-block"></i>
                لا توجد تصنيفات مطابقة حالياً. أضف تصنيفاً جديداً للبدء.
            </div>`;
        return;
    }

    if (currentCategoryViewMode === "tree") {
        renderCategoryTree(container, records, term);
    } else {
        renderCategoryLevelCards(container, filtered.filter(r => r.level === currentCategoryViewMode));
    }
}

function renderCategoryTree(container, allRecords, term) {
    const mains = allRecords.filter(r => r.level === "mainCategory");
    const subs = allRecords.filter(r => r.level === "subCategory");
    const specs = allRecords.filter(r => r.level === "Specificcategory");

    // تتبع التصنيفات المخصصة التي تم عرضها داخل الشجرة حتى لا يختفي أي تصنيف يتيم
    const renderedSpecKeys = new Set();

    // فرعيات بدون تصنيف رئيسي مطابق
    const orphanSubs = subs.filter(s => !s.parentMain || !mains.some(m => m.name === s.parentMain));

    let html = mains.map(main => {
        const childSubs = subs.filter(s => s.parentMain === main.name);
        const directSpecs = specs.filter(sp => sp.parentMain === main.name && !sp.parentSub);

        directSpecs.forEach(sp => renderedSpecKeys.add(sp.key));
        const subWithSpecs = childSubs.map(sub => {
            const childSpecs = specs.filter(sp => sp.parentSub === sub.name && (!sp.parentMain || sp.parentMain === main.name));
            childSpecs.forEach(sp => renderedSpecKeys.add(sp.key));
            return { sub, childSpecs };
        });

        if (term) {
            const matchSelf = main.name.toLowerCase().includes(term);
            const matchChild = childSubs.some(s => s.name.toLowerCase().includes(term)) ||
                directSpecs.some(sp => sp.name.toLowerCase().includes(term)) ||
                subWithSpecs.some(entry => entry.childSpecs.some(sp => sp.name.toLowerCase().includes(term)));
            if (!matchSelf && !matchChild) return "";
        }

        const subsHtml = subWithSpecs.map(({ sub, childSpecs }) => renderSubBranchHtml(sub, childSpecs)).join("");

        const directSpecsHtml = directSpecs.length
            ? `<div class="cat-sub-block bg-light bg-opacity-50">
                <div class="small text-muted mb-2">تصنيفات مخصصة مباشرة:</div>
                <div class="d-flex flex-wrap gap-2">${directSpecs.map(renderSpecChipHtml).join("")}</div>
               </div>`
            : "";

        return `
        <div class="cat-tree-main">
            <div class="cat-tree-header">
                <div class="d-flex align-items-center gap-3">
                    <img src="${escapeHtml(main.image || PLACEHOLDER_IMG)}" onerror="this.src='${PLACEHOLDER_IMG}'" class="cat-thumb-sm" alt="${escapeHtml(main.name)}">
                    <div>
                        <div class="fw-bold fs-6">${escapeHtml(main.name)}</div>
                        <span class="badge bg-primary bg-opacity-10 text-primary">تصنيف رئيسي</span>
                        <button type="button" class="btn btn-link btn-sm p-0 ms-2 text-decoration-none" onclick="jumpToProductsCategory('mainCategory', ${jsArg(main.name)})">
                            ${main.productCount} منتج
                        </button>
                    </div>
                </div>
                <div class="d-flex gap-2">
                    <button type="button" class="btn btn-sm btn-outline-success rounded-pill" onclick="openCategoryForm(null, 'subCategory', ${jsArg(main.name)})">
                        <i class="fas fa-plus me-1"></i> فرعي
                    </button>
                    <button type="button" class="btn btn-sm btn-outline-primary rounded-pill" onclick="openCategoryForm(${jsArg(main.key)})">
                        <i class="fas fa-pen me-1"></i> تعديل / صورة
                    </button>
                    ${main.isPersisted ? `<button type="button" class="btn btn-sm btn-outline-danger rounded-pill" onclick="confirmDeleteCategory(${jsArg(main.key)}, ${jsArg(main.name)})"><i class="fas fa-trash"></i></button>` : ""}
                </div>
            </div>
            ${subsHtml || directSpecsHtml ? subsHtml + directSpecsHtml : `<div class="p-3 small text-muted">لا توجد تصنيفات فرعية تابعة بعد.</div>`}
        </div>`;
    }).join("");

    const orphanSubEntries = orphanSubs.map(sub => {
        const childSpecs = specs.filter(sp => sp.parentSub === sub.name && !renderedSpecKeys.has(sp.key));
        childSpecs.forEach(sp => renderedSpecKeys.add(sp.key));
        return { sub, childSpecs };
    }).filter(({ sub, childSpecs }) => {
        if (!term) return true;
        return sub.name.toLowerCase().includes(term) ||
            (sub.parentMain || "").toLowerCase().includes(term) ||
            childSpecs.some(sp => sp.name.toLowerCase().includes(term));
    });

    const orphanSpecs = specs.filter(sp => {
        if (renderedSpecKeys.has(sp.key)) return false;
        if (!term) return true;
        return `${sp.name} ${sp.parentMain} ${sp.parentSub}`.toLowerCase().includes(term);
    });

    if (orphanSubEntries.length || orphanSpecs.length) {
        html += `
        <div class="cat-tree-main">
            <div class="cat-tree-header">
                <div class="fw-bold text-secondary">تصنيفات فرعية / مخصصة غير مرتبطة بتصنيف رئيسي</div>
            </div>
            ${orphanSubEntries.map(({ sub, childSpecs }) => renderSubBranchHtml(sub, childSpecs)).join("")}
            ${orphanSpecs.length ? `<div class="cat-sub-block d-flex flex-wrap gap-2">${orphanSpecs.map(renderSpecChipHtml).join("")}</div>` : ""}
        </div>`;
    }

    container.innerHTML = html || `<div class="admin-card p-4 text-center text-muted">لا توجد نتائج مطابقة.</div>`;
}

function renderSubBranchHtml(sub, childSpecs) {
    return `
    <div class="cat-sub-block">
        <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2">
            <div class="d-flex align-items-center gap-2">
                <img src="${escapeHtml(sub.image || PLACEHOLDER_IMG)}" onerror="this.src='${PLACEHOLDER_IMG}'" class="cat-thumb-sm" style="width:34px;height:34px;" alt="${escapeHtml(sub.name)}">
                <div>
                    <span class="fw-bold">${escapeHtml(sub.name)}</span>
                    <span class="badge bg-info bg-opacity-10 text-dark ms-1">فرعي</span>
                    <button type="button" class="btn btn-link btn-sm p-0 ms-2 text-decoration-none" onclick="jumpToProductsCategory('subCategory', ${jsArg(sub.name)})">
                        ${sub.productCount} منتج
                    </button>
                </div>
            </div>
            <div class="d-flex gap-1">
                <button type="button" class="btn btn-sm btn-outline-secondary rounded-pill py-0 px-2" onclick="openCategoryForm(null, 'Specificcategory', ${jsArg(sub.parentMain)}, ${jsArg(sub.name)})">
                    + مخصص
                </button>
                <button type="button" class="btn btn-sm btn-outline-primary rounded-pill py-0 px-2" onclick="openCategoryForm(${jsArg(sub.key)})">
                    <i class="fas fa-pen"></i>
                </button>
                ${sub.isPersisted ? `<button type="button" class="btn btn-sm btn-outline-danger rounded-pill py-0 px-2" onclick="confirmDeleteCategory(${jsArg(sub.key)}, ${jsArg(sub.name)})"><i class="fas fa-trash"></i></button>` : ""}
            </div>
        </div>
        ${childSpecs.length ? `<div class="d-flex flex-wrap gap-2 ps-4">${childSpecs.map(renderSpecChipHtml).join("")}</div>` : ""}
    </div>`;
}

function renderSpecChipHtml(spec) {
    return `
    <div class="spec-chip">
        ${spec.image ? `<img src="${escapeHtml(spec.image)}" onerror="this.style.display='none'" alt="">` : `<i class="fas fa-tag text-muted"></i>`}
        <span class="fw-semibold">${escapeHtml(spec.name)}</span>
        <span class="badge bg-white text-dark border rounded-pill">${spec.productCount}</span>
        <button type="button" class="btn btn-sm p-0 text-primary border-0 bg-transparent" onclick="openCategoryForm(${jsArg(spec.key)})" title="تعديل">
            <i class="fas fa-pen"></i>
        </button>
        ${spec.isPersisted ? `<button type="button" class="btn btn-sm p-0 text-danger border-0 bg-transparent" onclick="confirmDeleteCategory(${jsArg(spec.key)}, ${jsArg(spec.name)})" title="حذف"><i class="fas fa-times"></i></button>` : ""}
    </div>`;
}

function renderCategoryLevelCards(container, list) {
    if (list.length === 0) {
        container.innerHTML = `<div class="admin-card p-4 text-center text-muted">لا توجد تصنيفات في هذا المستوى.</div>`;
        return;
    }

    container.innerHTML = `
    <div class="row g-3">
        ${list.map(cat => `
        <div class="col-xl-3 col-lg-4 col-md-6">
            <div class="admin-card p-3 h-100 d-flex flex-column">
                <div class="d-flex align-items-center gap-3 mb-3">
                    <img src="${escapeHtml(cat.image || PLACEHOLDER_IMG)}" onerror="this.src='${PLACEHOLDER_IMG}'" class="cat-thumb-sm" style="width:54px;height:54px;" alt="${escapeHtml(cat.name)}">
                    <div class="min-w-0">
                        <div class="fw-bold text-truncate">${escapeHtml(cat.name)}</div>
                        <div class="small text-muted">${cat.productCount} منتج</div>
                    </div>
                </div>
                <div class="small text-muted mb-3">
                    ${cat.parentMain ? `<div>الرئيسي: <strong>${escapeHtml(cat.parentMain)}</strong></div>` : ""}
                    ${cat.parentSub ? `<div>الفرعي: <strong>${escapeHtml(cat.parentSub)}</strong></div>` : ""}
                </div>
                <div class="mt-auto d-flex gap-2">
                    <button type="button" class="btn btn-sm btn-outline-primary flex-grow-1 rounded-pill" onclick="openCategoryForm(${jsArg(cat.key)})">
                        <i class="fas fa-pen me-1"></i> تعديل / صورة
                    </button>
                    ${cat.isPersisted ? `<button type="button" class="btn btn-sm btn-outline-danger rounded-pill" onclick="confirmDeleteCategory(${jsArg(cat.key)}, ${jsArg(cat.name)})"><i class="fas fa-trash"></i></button>` : ""}
                </div>
            </div>
        </div>`).join("")}
    </div>`;
}

function updateCategoryModalParentVisibility() {
    const level = document.getElementById("catLevel").value;
    document.getElementById("catParentMainWrap").classList.toggle("d-none", level === "mainCategory");
    document.getElementById("catParentSubWrap").classList.toggle("d-none", level !== "Specificcategory");
}

function openCategoryForm(categoryKey = null, defaultLevel = "mainCategory", defaultMain = "", defaultSub = "") {
    refreshCategorySuggestions();
    const records = buildMergedCategoryRecords();
    const existing = categoryKey ? records.find(r => r.key === categoryKey) : null;

    const isEdit = Boolean(existing);
    document.getElementById("categoryModalTitle").textContent = isEdit ? `تعديل التصنيف: ${existing.name}` : "إضافة تصنيف جديد";
    document.getElementById("catMode").value = isEdit ? "edit" : "create";
    document.getElementById("catOldKey").value = isEdit ? existing.key : "";
    document.getElementById("catOldName").value = isEdit ? existing.name : "";

    const levelEl = document.getElementById("catLevel");
    levelEl.value = isEdit ? existing.level : defaultLevel;
    levelEl.disabled = isEdit;

    document.getElementById("catParentMain").value = isEdit ? existing.parentMain : defaultMain;
    document.getElementById("catParentSub").value = isEdit ? existing.parentSub : defaultSub;
    document.getElementById("catName").value = isEdit ? existing.name : "";

    document.getElementById("catRenameOptionWrap").classList.toggle("d-none", !isEdit);
    document.getElementById("catSyncProductsRename").checked = true;

    updateCategoryModalParentVisibility();
    categoryImagePicker.setValue(isEdit ? existing.image : "");

    bootstrap.Modal.getOrCreateInstance(document.getElementById("categoryEditorModal")).show();
}

async function handleCategoryFormSubmit(e) {
    e.preventDefault();
    const mode = document.getElementById("catMode").value;
    const level = document.getElementById("catLevel").value;
    const parentMain = level === "mainCategory" ? "" : document.getElementById("catParentMain").value.trim();
    const parentSub = level === "Specificcategory" ? document.getElementById("catParentSub").value.trim() : "";
    const name = document.getElementById("catName").value.trim();
    const image = categoryImagePicker.getValue();

    const oldKey = document.getElementById("catOldKey").value;
    const oldName = document.getElementById("catOldName").value;
    const syncRename = document.getElementById("catSyncProductsRename").checked;

    const btn = document.getElementById("btnSaveCategory");
    const oldHtml = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<span class="spinner-border spinner-border-sm me-1"></span> جاري الحفظ...`;

    try {
        if (mode === "edit" && oldName && oldName !== name && syncRename) {
            const res = await apiPost("renameCategory", {
                level,
                oldKey,
                oldName,
                newName: name,
                parentMain,
                parentSub,
                image
            });
            showAdminToast(`تم تحديث التصنيف وتعديل ${res.updatedProductsCount || 0} منتج مرتبط`, "success");
        } else {
            const key = makeCatKey(level, name, parentMain, parentSub);
            await apiPost("upsertCategory", {
                category: { key, level, name, parentMain, parentSub, image }
            });
            showAdminToast("تم حفظ بيانات التصنيف وصورته بنجاح", "success");
        }

        bootstrap.Modal.getOrCreateInstance(document.getElementById("categoryEditorModal")).hide();
        await syncAllDashboardData(true);
    } catch (err) {
        showAdminToast(err.message, "error");
    } finally {
        btn.disabled = false;
        btn.innerHTML = oldHtml;
    }
}

function confirmDeleteCategory(key, name) {
    openConfirmDelete(`هل تريد حذف سجل التصنيف "${name}" وصورته من ورقة Categories؟ (لن تُحذف المنتجات نفسها)`, async () => {
        try {
            await apiPost("deleteCategory", { key });
            showAdminToast("تم حذف سجل التصنيف", "success");
            await syncAllDashboardData(true);
        } catch (err) {
            showAdminToast("فشل الحذف: " + err.message, "error");
        }
    });
}

function jumpToProductsCategory(level, value) {
    switchView("products");
    const map = {
        mainCategory: "prodFilterMain",
        subCategory: "prodFilterSub",
        Specificcategory: "prodFilterSpec"
    };
    const el = document.getElementById(map[level]);
    if (el) {
        el.value = value;
        if (level === "mainCategory") updateProductFilterCascades();
        if (level === "subCategory") updateProductSpecFilter();
        renderProductsTable();
    }
}
