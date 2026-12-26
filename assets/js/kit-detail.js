// ============================================================
// kit-detail.js - صفحة تفاصيل الحقيبة التعليمية المستقلة والتحكم بمكوناتها
// ============================================================

const KIT_DETAIL_FALLBACK_IMG = "https://via.placeholder.com/400x300/0d6efd/FFFFFF?text=Power+Tech+Kit";

const kitDetailState = {
    kit: null,
    items: [],
    imageIndex: 0,
    productsById: new Map(),
    productsByName: new Map()
};

document.addEventListener("DOMContentLoaded", () => {
    document.getElementById("detailLightboxPrevBtn")?.addEventListener("click", () => stepDetailLightbox(-1));
    document.getElementById("detailLightboxNextBtn")?.addEventListener("click", () => stepDetailLightbox(1));
    initKitDetailPage();
});

async function initKitDetailPage() {
    const params = new URLSearchParams(window.location.search);
    const kitId = (params.get("id") || "").trim();
    if (!kitId) {
        renderKitNotFound("لم يتم تحديد معرف الحقيبة التعليمية في الرابط.");
        return;
    }

    const endpoint = typeof getStoreApiUrl === "function" ? getStoreApiUrl() : "";
    let rawProducts = [];
    let rawKits = [];

    try {
        const kitsPromise = endpoint
            ? (() => {
                const u = new URL(endpoint);
                u.searchParams.set("action", "kits");
                return fetch(u.toString(), { method: "GET", redirect: "follow" })
                    .then(r => (r.ok ? r.json() : null))
                    .catch(() => null);
            })()
            : Promise.resolve(null);

        const [products, kitsJson] = await Promise.all([
            typeof fetchProducts === "function" ? fetchProducts() : Promise.resolve([]),
            kitsPromise
        ]);

        rawProducts = Array.isArray(products) ? products : [];
        if (kitsJson && kitsJson.ok !== false) {
            const candidate = Array.isArray(kitsJson.data)
                ? kitsJson.data
                : (Array.isArray(kitsJson.kits) ? kitsJson.kits : []);
            if (candidate.length === 0 || "kitId" in candidate[0] || "itemsJson" in candidate[0]) {
                rawKits = candidate;
            }
        }
    } catch (err) {
        console.error("تعذر جلب بيانات الحقيبة:", err);
    }

    indexDetailProducts(rawProducts);

    const sheetKits = rawKits
        .filter(k => String(k.status || "active").toLowerCase() !== "inactive")
        .map(normalizeDetailKit);

    const productSheetKits = extractDetailKitsFromProducts(rawProducts, sheetKits);
    const allKits = [...sheetKits, ...productSheetKits];

    const found = allKits.find(k => String(k.kitId).trim() === kitId) || null;
    if (!found) {
        renderKitNotFound("عذراً، لم يتم العثور على هذه الحقيبة التعليمية أو ربما تم إيقافها.");
        return;
    }

    kitDetailState.kit = found;
    kitDetailState.imageIndex = 0;
    kitDetailState.items = found.items.map(it => ({
        id: it.id,
        name: it.name,
        unit: it.unit,
        price: it.price,
        stock: it.stock,
        image: it.image,
        defaultQty: it.defaultQty,
        qty: it.defaultQty,
        checked: true
    }));

    renderKitDetailPage();
}

function indexDetailProducts(products) {
    kitDetailState.productsById.clear();
    kitDetailState.productsByName.clear();
    (Array.isArray(products) ? products : []).forEach(p => {
        const idKey = String(p.id || "").trim();
        const nameKey = String(p.name || "").trim().toLowerCase();
        if (idKey) kitDetailState.productsById.set(idKey, p);
        if (nameKey) kitDetailState.productsByName.set(nameKey, p);
    });
}

function parseDetailKitImages(kit) {
    const collected = [];
    function pushEntry(raw) {
        if (!raw) return;
        if (Array.isArray(raw)) {
            raw.forEach(pushEntry);
            return;
        }
        const text = String(raw).trim();
        if (!text) return;
        if (text.startsWith("[")) {
            try {
                const arr = JSON.parse(text);
                if (Array.isArray(arr)) {
                    arr.forEach(pushEntry);
                    return;
                }
            } catch (e) {}
        }
        text.split(/[\n,|]+/).forEach(part => {
            const url = part.trim();
            if (url && !collected.includes(url)) collected.push(url);
        });
    }
    pushEntry(kit.image);
    pushEntry(kit.images);
    return collected.length > 0 ? collected : [KIT_DETAIL_FALLBACK_IMG];
}

function parseDetailRawItems(raw) {
    if (Array.isArray(raw)) return raw;
    const text = String(raw || "").trim();
    if (!text) return [];
    if (text.startsWith("[")) {
        try {
            const parsed = JSON.parse(text);
            if (Array.isArray(parsed)) return parsed;
        } catch (e) {}
    }
    return text.split("|").map(chunk => {
        const idx = chunk.indexOf(":");
        if (idx === -1) return { name: chunk.trim(), quantity: 1 };
        const left = chunk.slice(0, idx).trim();
        const right = chunk.slice(idx + 1).trim();
        const qtyMatch = right.match(/^(\d+)(?:\s+(?:قطعة|قطع|حبة|طقم|متر|pcs?|units?))?$/i);
        if (qtyMatch) {
            const qtyNum = parseInt(qtyMatch[1], 10);
            return { name: left, quantity: (!isNaN(qtyNum) && qtyNum > 0) ? qtyNum : 1 };
        }
        return { name: left && right ? `${left}: ${right}` : (left || right), quantity: 1 };
    }).filter(it => it.name);
}

function normalizeDetailKit(raw) {
    const rawItems = parseDetailRawItems(raw.itemsJson || raw.items || raw.Technical_Table);
    const items = rawItems.map((item, idx) => {
        const idStr = String(item.id || "").trim();
        const nameStr = String(item.name || "").trim();
        const live = (idStr && kitDetailState.productsById.get(idStr)) ||
            (nameStr && kitDetailState.productsByName.get(nameStr.toLowerCase())) ||
            null;

        const price = live ? (Number(live.price) || 0) : (Number(item.price) || 0);
        const defaultQty = Math.max(1, Number(item.quantity || item.qty) || 1);
        const liveStock = live
            ? Math.max(0, Number(live.stock) || 0)
            : (item.stock !== undefined && item.stock !== "" && item.stock !== null ? Math.max(0, Number(item.stock) || 0) : 99);

        return {
            id: live ? String(live.id) : (idStr || `ITEM-${idx + 1}`),
            name: live ? (live.name || nameStr) : (nameStr || `مكون ${idx + 1}`),
            unit: live ? (live.unit || "قطعة") : (item.unit || "قطعة"),
            price: price,
            stock: liveStock,
            image: live ? (live.image || KIT_DETAIL_FALLBACK_IMG) : (item.image || KIT_DETAIL_FALLBACK_IMG),
            defaultQty: defaultQty
        };
    });

    const individualSum = items.reduce((sum, it) => sum + (it.price * it.defaultQty), 0);
    const bundlePrice = Number(raw.price) > 0 ? Number(raw.price) : individualSum;
    const oldPriceVal = Number(raw.oldPrice) || 0;
    const parsedStock = (raw.stock === "" || raw.stock === null || raw.stock === undefined) ? 25 : Number(raw.stock);

    return {
        kitId: String(raw.kitId || raw.id || "").trim(),
        name: String(raw.name || "حقيبة تعليمية").trim(),
        courseLevel: String(raw.courseLevel || raw.Specificcategory || raw.subCategory || "تعليمي").trim(),
        description: String(raw.description || "").trim(),
        badge: String(raw.badge || "").trim(),
        bundlePrice: bundlePrice,
        oldPrice: oldPriceVal > bundlePrice ? oldPriceVal : (individualSum > bundlePrice ? individualSum : 0),
        stock: Number.isFinite(parsedStock) ? Math.max(0, parsedStock) : 25,
        images: parseDetailKitImages(raw),
        items: items
    };
}

function extractDetailKitsFromProducts(rawProducts, existingSheetKits) {
    const existingIds = new Set(existingSheetKits.map(k => k.kitId));
    const kitKeywords = ["حقائب", "حقيبة", "educational kit", "educational kits", "bundles", "kits"];
    return rawProducts.filter(p => {
        const pid = String(p.id || "").trim();
        if (!pid || existingIds.has(pid)) return false;
        const catStr = `${p.mainCategory || ""} ${p.subCategory || ""}`.toLowerCase();
        return kitKeywords.some(kw => catStr.includes(kw));
    }).map(normalizeDetailKit);
}

function renderKitNotFound(message) {
    const container = document.getElementById("kitPageContent");
    if (!container) return;
    container.innerHTML = `
        <div class="kit-detail-card p-5 text-center">
            <i class="fas fa-box-open fa-4x text-muted mb-3"></i>
            <h4 class="fw-bold text-dark mb-2">${escapeHtml(message)}</h4>
            <p class="text-muted mb-4">يمكنك العودة إلى صفحة الحقائب التعليمية لاستعراض جميع الحقائب المتوفرة.</p>
            <a href="educational-kits.html" class="btn btn-primary rounded-pill px-4 py-2 fw-bold">
                <i class="fas fa-arrow-right me-2"></i> العودة للحقائب التعليمية
            </a>
        </div>`;
}

function computeDetailKitPricing() {
    const kit = kitDetailState.kit;
    const items = kitDetailState.items;
    const isModified = items.some(it => !it.checked || Number(it.qty) !== Number(it.defaultQty));
    const selectedItems = items.filter(it => it.checked && Number(it.qty) > 0);
    const defaultIndividualSum = items.reduce((s, it) => s + (it.price * it.defaultQty), 0);
    const selectedIndividualSum = selectedItems.reduce((s, it) => s + (it.price * it.qty), 0);
    const totalPieces = selectedItems.reduce((s, it) => s + Number(it.qty), 0);
    const bundlePrice = kit.bundlePrice > 0 ? kit.bundlePrice : defaultIndividualSum;
    const referenceTotal = Math.max(kit.oldPrice || 0, defaultIndividualSum);
    const finalPrice = isModified ? selectedIndividualSum : bundlePrice;

    return {
        isModified,
        selectedItems,
        defaultIndividualSum,
        selectedIndividualSum,
        totalPieces,
        bundlePrice,
        referenceTotal,
        finalPrice
    };
}

function renderKitDetailPage() {
    const kit = kitDetailState.kit;
    if (!kit) return;

    document.title = `${kit.name} | الحقائب التعليمية - Power Tech`;

    const breadcrumbEl = document.getElementById("kitBreadcrumb");
    if (breadcrumbEl) {
        breadcrumbEl.innerHTML = `
            <li class="breadcrumb-item"><a href="index.html" class="text-decoration-none">الرئيسية</a></li>
            <li class="breadcrumb-item"><a href="educational-kits.html" class="text-decoration-none">الحقائب التعليمية</a></li>
            <li class="breadcrumb-item active text-truncate" style="max-width: 240px;" aria-current="page">${escapeHtml(kit.name)}</li>
        `;
    }

    const currency = getCurrencySymbol();
    const stock = Math.max(0, Number(kit.stock) || 0);
    const isOutOfStock = stock <= 0;
    const stockBadge = isOutOfStock
        ? `<span class="badge bg-danger rounded-pill px-3 py-2">نفدت الكمية</span>`
        : (stock <= 5
            ? `<span class="badge bg-warning text-dark rounded-pill px-3 py-2">متوفر (متبقي ${stock} فقط)</span>`
            : `<span class="badge bg-success bg-opacity-10 text-success rounded-pill px-3 py-2">متوفر في المخزون</span>`);

    const thumbsHtml = kit.images.length > 1
        ? `<div class="kit-thumbs-strip mt-3" id="kitDetailThumbStrip">
            ${kit.images.map((url, idx) => `
                <button type="button" class="kit-thumb-btn ${idx === kitDetailState.imageIndex ? "active" : ""}" onclick="selectDetailKitImage(${idx})">
                    <img src="${escapeHtml(url)}" onerror="this.src='${KIT_DETAIL_FALLBACK_IMG}'" alt="">
                </button>
            `).join("")}
           </div>`
        : "";

    const showArrows = kit.images.length > 1;
    const container = document.getElementById("kitPageContent");
    container.innerHTML = `
        <div class="kit-detail-card">
            <div class="row g-0">
                <div class="col-lg-5 kit-detail-gallery-col">
                    <div class="kit-detail-stage" onclick="openDetailLightbox()">
                        <img id="kitDetailMainImg" src="${escapeHtml(kit.images[kitDetailState.imageIndex] || kit.images[0])}" onerror="this.src='${KIT_DETAIL_FALLBACK_IMG}'" alt="${escapeHtml(kit.name)}">
                        <button type="button" class="gallery-nav-arrow prev ${showArrows ? "" : "d-none"}" onclick="event.stopPropagation(); stepDetailKitImage(-1)" aria-label="الصورة السابقة">
                            <i class="fas fa-chevron-right"></i>
                        </button>
                        <button type="button" class="gallery-nav-arrow next ${showArrows ? "" : "d-none"}" onclick="event.stopPropagation(); stepDetailKitImage(1)" aria-label="الصورة التالية">
                            <i class="fas fa-chevron-left"></i>
                        </button>
                        <button type="button" class="kit-zoom-hint" onclick="event.stopPropagation(); openDetailLightbox()" title="تكبير الصور">
                            <i class="fas fa-search-plus"></i>
                        </button>
                    </div>
                    ${thumbsHtml}
                </div>

                <div class="col-lg-7 p-4 p-md-5 d-flex flex-column">
                    <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
                        ${kit.courseLevel ? `<span class="badge bg-primary rounded-pill px-3 py-2">${escapeHtml(kit.courseLevel)}</span>` : ""}
                        ${stockBadge}
                        <span class="badge bg-light text-muted border font-monospace">#${escapeHtml(kit.kitId)}</span>
                    </div>

                    <h2 class="fw-bold text-dark mb-3">${escapeHtml(kit.name)}</h2>

                    <div class="kit-price-comparison mb-4" id="kitDetailPriceBox"></div>

                    <p class="text-muted mb-4" style="line-height: 1.85; font-size: 1.02rem;">
                        ${escapeHtml(kit.description || "حقيبة تعليمية متكاملة تحتوي على القطع الأساسية للتطبيق العملي.")}
                    </p>

                    <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
                        <button type="button" class="btn btn-primary flex-grow-1 py-3 px-4 rounded-pill fw-bold fs-5 shadow-sm" id="btnAddKitTop" onclick="addDetailKitToCart()">
                            <i class="fas fa-cart-plus me-2"></i> أضف الحقيبة إلى السلة
                        </button>
                        <button type="button" class="btn btn-outline-secondary py-3 px-3 rounded-pill fw-bold d-none" id="btnResetKitHero" onclick="resetKitDetailToDefault()" title="إعادة الحقيبة للوضع الافتراضي">
                            <i class="fas fa-rotate-left"></i>
                        </button>
                        <button type="button" class="btn btn-outline-dark py-3 px-4 rounded-pill shadow-sm" onclick="shareCurrentKit()" title="مشاركة رابط الحقيبة">
                            <i class="fas fa-share-alt"></i>
                        </button>
                    </div>

                    <div class="d-flex flex-wrap gap-2">
                        <a href="#kitContentsSection" class="btn btn-outline-primary btn-sm rounded-pill px-3">
                            <i class="fas fa-sliders me-1"></i> تخصيص المحتويات (${kit.items.length} صنف)
                        </a>
                        <button type="button" class="btn btn-outline-success btn-sm rounded-pill px-3" onclick="askAboutKitWhatsApp()">
                            <i class="fab fa-whatsapp me-1"></i> استفسر عن الحقيبة عبر واتساب
                        </button>
                    </div>
                </div>
            </div>
        </div>
    `;

    document.getElementById("kitContentsSection")?.classList.remove("d-none");
    updateKitDetailPricingAndItems();
}

function selectDetailKitImage(idx) {
    if (!kitDetailState.kit || !kitDetailState.kit.images[idx]) return;
    kitDetailState.imageIndex = idx;
    const mainImg = document.getElementById("kitDetailMainImg");
    if (mainImg) mainImg.src = kitDetailState.kit.images[idx];
    document.querySelectorAll("#kitDetailThumbStrip .kit-thumb-btn").forEach((btn, i) => {
        btn.classList.toggle("active", i === idx);
    });
}

function stepDetailKitImage(delta) {
    if (!kitDetailState.kit) return;
    const len = kitDetailState.kit.images.length;
    if (len <= 1) return;
    selectDetailKitImage((kitDetailState.imageIndex + delta + len) % len);
}

function openDetailLightbox() {
    if (!kitDetailState.kit) return;
    renderDetailLightbox();
    bootstrap.Modal.getOrCreateInstance(document.getElementById("kitDetailLightboxModal")).show();
}

function stepDetailLightbox(delta) {
    if (!kitDetailState.kit) return;
    const len = kitDetailState.kit.images.length;
    if (len <= 1) return;
    kitDetailState.imageIndex = (kitDetailState.imageIndex + delta + len) % len;
    selectDetailKitImage(kitDetailState.imageIndex);
    renderDetailLightbox();
}

function renderDetailLightbox() {
    const images = kitDetailState.kit?.images || [KIT_DETAIL_FALLBACK_IMG];
    const imgEl = document.getElementById("detailLightboxMainImg");
    const counterEl = document.getElementById("detailLightboxCounter");
    const prevBtn = document.getElementById("detailLightboxPrevBtn");
    const nextBtn = document.getElementById("detailLightboxNextBtn");

    imgEl.src = images[kitDetailState.imageIndex] || KIT_DETAIL_FALLBACK_IMG;
    imgEl.onerror = () => { imgEl.src = KIT_DETAIL_FALLBACK_IMG; };

    const showNav = images.length > 1;
    prevBtn?.classList.toggle("d-none", !showNav);
    nextBtn?.classList.toggle("d-none", !showNav);
    if (counterEl) counterEl.textContent = `${kitDetailState.imageIndex + 1} / ${images.length}`;
}

function updateKitDetailPricingAndItems() {
    const kit = kitDetailState.kit;
    if (!kit) return;

    const currency = getCurrencySymbol();
    const pricing = computeDetailKitPricing();
    const savings = pricing.referenceTotal - pricing.bundlePrice;
    const pct = pricing.referenceTotal > 0 ? Math.round((savings / pricing.referenceTotal) * 100) : 0;

    // 1. صندوق مقارنة الأسعار في أعلى الصفحة (السعر الافتراضي vs السعر بعد التعديل)
    const priceBox = document.getElementById("kitDetailPriceBox");
    if (priceBox) {
        if (pricing.isModified) {
            const diff = pricing.finalPrice - pricing.bundlePrice;
            const diffLabel = diff > 0
                ? `<span class="text-danger">+${diff.toFixed(2)} ${escapeHtml(currency)}</span>`
                : `<span class="text-success">${diff.toFixed(2)} ${escapeHtml(currency)}</span>`;

            priceBox.innerHTML = `
                <div class="row g-3 align-items-center">
                    <div class="col-sm-6 border-end">
                        <div class="small text-muted mb-1">السعر الافتراضي للحقيبة</div>
                        <div class="fs-5 fw-bold text-secondary text-decoration-line-through">
                            ${pricing.bundlePrice.toFixed(2)} <small>${escapeHtml(currency)}</small>
                        </div>
                    </div>
                    <div class="col-sm-6">
                        <div class="small text-warning-emphasis fw-bold mb-1">
                            <i class="fas fa-pen-to-square me-1"></i> السعر بعد التعديل
                        </div>
                        <div class="d-flex align-items-baseline gap-2 flex-wrap">
                            <span class="fs-2 fw-bold text-primary">${pricing.finalPrice.toFixed(2)} <small class="fs-6">${escapeHtml(currency)}</small></span>
                            <span class="small fw-bold">(${diffLabel})</span>
                        </div>
                    </div>
                </div>`;
        } else {
            priceBox.innerHTML = `
                <div class="d-flex flex-wrap align-items-baseline justify-content-between gap-2">
                    <div>
                        <div class="small text-muted mb-1">السعر الافتراضي للباقة</div>
                        <div class="d-flex align-items-baseline gap-2 flex-wrap">
                            <span class="fs-1 fw-bold text-primary">${pricing.bundlePrice.toFixed(2)} <small class="fs-5">${escapeHtml(currency)}</small></span>
                            ${pricing.referenceTotal > pricing.bundlePrice ? `<span class="pro-old-price fs-5">${pricing.referenceTotal.toFixed(2)} ${escapeHtml(currency)}</span>` : ""}
                        </div>
                    </div>
                    ${savings > 0 ? `<span class="badge bg-success rounded-pill px-3 py-2">وفّر ${savings.toFixed(2)} ${escapeHtml(currency)} (${pct}%)</span>` : ""}
                </div>`;
        }
    }

    // 2. بانر حالة التسعير أسفل عنوان المحتويات
    const banner = document.getElementById("kitDetailPricingBanner");
    if (banner) {
        banner.className = `pricing-mode-banner mb-3 ${pricing.isModified ? "custom" : "bundle"}`;
        if (pricing.isModified) {
            banner.innerHTML = `
                <div class="d-flex justify-content-between align-items-center flex-wrap gap-2">
                    <div>
                        <div class="fw-bold text-warning-emphasis mb-1">
                            <i class="fas fa-circle-info me-1"></i> تم التحويل للسعر الطبيعي للقطع المختارة بسبب تعديل المكونات
                        </div>
                        <div class="small text-muted">
                            السعر الافتراضي للباقة: <strong>${pricing.bundlePrice.toFixed(2)} ${escapeHtml(currency)}</strong> — السعر بعد التعديل: <strong class="text-primary">${pricing.finalPrice.toFixed(2)} ${escapeHtml(currency)}</strong>
                        </div>
                    </div>
                    <button type="button" class="btn btn-sm btn-warning fw-bold rounded-pill px-3" onclick="resetKitDetailToDefault()">
                        <i class="fas fa-rotate-left me-1"></i> إعادة للافتراضي
                    </button>
                </div>`;
        } else {
            banner.innerHTML = `
                <div class="d-flex justify-content-between align-items-center flex-wrap gap-2">
                    <div>
                        <div class="fw-bold text-primary mb-1">
                            <i class="fas fa-tags me-1"></i> وضع الباقة الافتراضية (سعر مخفّض)
                        </div>
                        <div class="small text-muted">
                            ${savings > 0
                                ? `قيمة القطع مفردة ${pricing.referenceTotal.toFixed(2)} ${escapeHtml(currency)} — تحصل على خصم باقة بقيمة ${savings.toFixed(2)} ${escapeHtml(currency)}.`
                                : `تشمل جميع المكونات الافتراضية للحقيبة بسعر الباقة الموحد.`}
                        </div>
                    </div>
                    <span class="badge bg-success rounded-pill px-3 py-2 fs-6">${pricing.bundlePrice.toFixed(2)} ${escapeHtml(currency)}</span>
                </div>`;
        }
    }

    // 3. قائمة المكونات والتحكم بها
    const listEl = document.getElementById("kitDetailItemsList");
    if (listEl) {
        listEl.innerHTML = kitDetailState.items.map((item, idx) => {
            const lineSum = item.checked ? (item.price * item.qty) : 0;
            const itemStock = Math.max(0, Number(item.stock) || 0);
            const isItemOutOfStock = itemStock <= 0;
            const isOverStock = pricing.isModified && item.checked && item.qty > itemStock;
            const stockBadge = isItemOutOfStock
                ? `<span class="badge bg-danger ms-1">نفدت الكمية</span>`
                : (itemStock <= 5 ? `<span class="badge bg-warning text-dark ms-1">متبقي ${itemStock}</span>` : "");
            const plusDisabled = !item.checked || isItemOutOfStock || item.qty >= itemStock;

            return `
            <div class="customizer-item-row ${item.checked ? "" : "excluded"}">
                <input class="form-check-input mt-0" type="checkbox" style="width:20px;height:20px;cursor:pointer;"
                       ${item.checked ? "checked" : ""} onchange="toggleDetailKitItem(${idx}, this.checked)"
                       aria-label="تضمين ${escapeHtml(item.name)}">
                <img src="${escapeHtml(item.image)}" onerror="this.src='${KIT_DETAIL_FALLBACK_IMG}'" class="customizer-item-thumb" alt="">
                <div class="flex-grow-1 min-w-0">
                    <div class="fw-bold small text-truncate">${escapeHtml(item.name)} ${stockBadge}</div>
                    <div class="text-muted" style="font-size:0.8rem;">
                        سعر القطعة: <strong>${item.price.toFixed(2)} ${escapeHtml(currency)}</strong> / ${escapeHtml(item.unit)}
                        ${item.qty !== item.defaultQty ? `<span class="text-primary ms-1">(الافتراضي: ${item.defaultQty})</span>` : ""}
                        ${isOverStock ? `<span class="text-danger fw-bold ms-1">(المتوفر: ${itemStock})</span>` : ""}
                    </div>
                </div>
                <div class="customizer-item-controls d-flex align-items-center gap-3">
                    <div class="kit-qty-stepper">
                        <button type="button" ${plusDisabled ? "disabled" : ""} onclick="stepDetailKitItemQty(${idx}, 1)">+</button>
                        <input type="number" min="1" max="${itemStock > 0 ? itemStock : 1}" value="${item.qty}" ${!item.checked ? "disabled" : ""} onchange="setDetailKitItemQty(${idx}, this.value)">
                        <button type="button" ${!item.checked || item.qty <= 1 ? "disabled" : ""} onclick="stepDetailKitItemQty(${idx}, -1)">-</button>
                    </div>
                    <div class="text-end" style="min-width:80px;">
                        <div class="fw-bold small text-primary">${lineSum.toFixed(2)} ${escapeHtml(currency)}</div>
                    </div>
                </div>
            </div>`;
        }).join("");
    }

    // 4. تحديث الشارات والأزرار في الأعلى والأسفل
    const badgeEl = document.getElementById("kitDetailItemsBadge");
    if (badgeEl) badgeEl.textContent = `${pricing.selectedItems.length} صنف • ${pricing.totalPieces} قطعة`;

    const defFooterEl = document.getElementById("kitFooterDefaultPrice");
    const modFooterWrap = document.getElementById("kitFooterModifiedPriceWrap");
    const modFooterEl = document.getElementById("kitFooterModifiedPrice");
    if (defFooterEl) {
        defFooterEl.textContent = `${pricing.bundlePrice.toFixed(2)} ${currency}`;
        defFooterEl.classList.toggle("text-decoration-line-through", pricing.isModified);
        defFooterEl.classList.toggle("text-primary", !pricing.isModified);
        defFooterEl.classList.toggle("text-secondary", pricing.isModified);
    }
    if (modFooterWrap && modFooterEl) {
        modFooterWrap.classList.toggle("d-none", !pricing.isModified);
        modFooterEl.textContent = `${pricing.finalPrice.toFixed(2)} ${currency}`;
    }

    ["btnResetKitTop", "btnResetKitBottom", "btnResetKitHero"].forEach(id => {
        document.getElementById(id)?.classList.toggle("d-none", !pricing.isModified);
    });

    const defaultOut = !pricing.isModified && Number(kit.stock) <= 0;
    const customIssue = pricing.isModified && pricing.selectedItems.some(it => Number(it.stock) <= 0 || Number(it.qty) > Number(it.stock));

    ["btnAddKitTop", "btnAddKitBottom"].forEach(id => {
        const btn = document.getElementById(id);
        if (!btn) return;
        if (pricing.selectedItems.length === 0) {
            btn.disabled = true;
            btn.innerHTML = `<i class="fas fa-exclamation-circle me-2"></i> اختر قطعة واحدة على الأقل`;
        } else if (defaultOut) {
            btn.disabled = true;
            btn.innerHTML = `<i class="fas fa-ban me-2"></i> نفدت كمية الحقيبة`;
        } else if (customIssue) {
            btn.disabled = true;
            btn.innerHTML = `<i class="fas fa-exclamation-triangle me-2"></i> بعض القطع غير متوفرة بالكمية المطلوبة`;
        } else {
            btn.disabled = false;
            btn.innerHTML = `<i class="fas fa-cart-plus me-2"></i> أضف الحقيبة إلى السلة (${pricing.finalPrice.toFixed(2)} ${escapeHtml(currency)})`;
        }
    });
}

function toggleDetailKitItem(idx, checked) {
    if (!kitDetailState.items[idx]) return;
    kitDetailState.items[idx].checked = Boolean(checked);
    updateKitDetailPricingAndItems();
}

function stepDetailKitItemQty(idx, delta) {
    const item = kitDetailState.items[idx];
    if (!item) return;
    const maxAllowed = Math.max(0, Number(item.stock) || 0);
    let next = Math.max(1, Number(item.qty) + delta);
    if (delta > 0) {
        if (maxAllowed <= 0) {
            if (typeof showToast === "function") showToast(`القطعة "${item.name}" غير متوفرة حالياً`, "error");
            return;
        }
        if (next > maxAllowed) {
            next = maxAllowed;
            if (typeof showToast === "function") showToast(`الحد الأقصى المتوفر من "${item.name}" هو ${maxAllowed}`, "error");
        }
    }
    item.qty = next;
    updateKitDetailPricingAndItems();
}

function setDetailKitItemQty(idx, rawValue) {
    const item = kitDetailState.items[idx];
    if (!item) return;
    const maxAllowed = Math.max(0, Number(item.stock) || 0);
    const parsed = parseInt(rawValue, 10);
    let next = (!isNaN(parsed) && parsed >= 1) ? parsed : 1;
    if (maxAllowed > 0 && next > maxAllowed) {
        next = maxAllowed;
        if (typeof showToast === "function") showToast(`الحد الأقصى المتوفر من "${item.name}" هو ${maxAllowed}`, "error");
    }
    item.qty = next;
    updateKitDetailPricingAndItems();
}

function resetKitDetailToDefault() {
    kitDetailState.items.forEach(it => {
        it.checked = true;
        it.qty = it.defaultQty;
    });
    updateKitDetailPricingAndItems();
}

function addDetailKitToCart() {
    const kit = kitDetailState.kit;
    if (!kit) return;
    const pricing = computeDetailKitPricing();
    if (pricing.selectedItems.length === 0) return;

    if (!pricing.isModified && Number(kit.stock) <= 0) {
        if (typeof showToast === "function") showToast("عذراً، هذه الحقيبة غير متوفرة في المخزون حالياً 🚫", "error");
        return;
    }

    const signature = pricing.selectedItems.map(it => `${it.id}x${it.qty}`).join("_");
    const cartItemId = pricing.isModified ? `${kit.kitId}__custom__${signature}` : kit.kitId;
    const cartItemName = pricing.isModified ? `${kit.name} (مخصصة)` : kit.name;

    const kitItems = pricing.selectedItems.map(it => ({
        id: it.id,
        name: it.name,
        qty: Number(it.qty) || 1,
        unit: it.unit || "قطعة",
        price: Number(it.price) || 0
    }));

    let computedStock = Math.max(0, Number(kit.stock) || 0);
    if (pricing.isModified) {
        const caps = pricing.selectedItems.map(it => Math.floor(Math.max(0, Number(it.stock) || 0) / Math.max(1, Number(it.qty) || 1)));
        computedStock = caps.length > 0 ? Math.min(...caps) : 0;
    }

    addToCart({
        id: cartItemId,
        name: cartItemName,
        price: Number(pricing.finalPrice.toFixed(2)),
        image: kit.images[0] || KIT_DETAIL_FALLBACK_IMG,
        stock: computedStock,
        isKit: true,
        isModified: Boolean(pricing.isModified),
        kitItems: kitItems,
        kitSummary: kitItems.map(it => `${it.qty}× ${it.name}`).join("، ")
    });
}

function shareCurrentKit() {
    if (!kitDetailState.kit) return;
    const shareUrl = window.location.href;
    const shareText = `🧰 حقيبة تعليمية رائعة: ${kitDetailState.kit.name}\n💰 السعر: ${kitDetailState.kit.bundlePrice.toFixed(2)} ${getCurrencyLabel()}\nمتوفرة في متجر Power Tech:\n`;

    smartShare({
        title: kitDetailState.kit.name,
        text: shareText,
        url: shareUrl,
        successMessage: "تم نسخ رابط وتفاصيل الحقيبة للحافظة! ✅"
    });
}

function askAboutKitWhatsApp() {
    if (!kitDetailState.kit) return;
    openWhatsApp(`مرحباً! لدي استفسار بخصوص الحقيبة التعليمية: ${kitDetailState.kit.name} (الكود: ${kitDetailState.kit.kitId})\nالرابط: ${window.location.href}`);
}
