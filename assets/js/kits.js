// ============================================================
// kits.js - عرض الحقائب التعليمية، معرض الصور، والتخصيص الذكي للأسعار
// ============================================================

const KIT_FALLBACK_IMG = "https://via.placeholder.com/400x300/0d6efd/FFFFFF?text=Power+Tech+Kit";

const DEFAULT_FALLBACK_KITS = [
    {
        kitId: "KIT-ARD-001",
        name: "حقيبة أساسيات الأردوينو",
        courseLevel: "مبتدئ",
        description: "حقيبة مثالية لبدء تعلم أساسيات البرمجة والإلكترونيات باستخدام لوحة الأردوينو نانو مع قطع عملية متكاملة.",
        price: 65,
        oldPrice: 82,
        stock: 50,
        images: ["https://i.postimg.cc/T34X1pB2/arduino-kit.png"],
        items: [
            { id: "ARD-NANO", name: "متحكم Arduino Nano (Clone)", price: 35, unit: "قطعة", quantity: 1 },
            { id: "BREAD-400", name: "لوح تجارب Breadboard", price: 15, unit: "قطعة", quantity: 1 },
            { id: "LED-5MM", name: "لدات متنوعة (LEDs)", price: 2, unit: "قطعة", quantity: 3 },
            { id: "RES-ASSORT", name: "مقاومات متنوعة", price: 1, unit: "قطعة", quantity: 5 },
            { id: "POT-10K", name: "مقاومة متغيرة Potentiometer", price: 6, unit: "قطعة", quantity: 1 },
            { id: "BTN-PUSH", name: "زر ضغط Push Button", price: 5, unit: "قطعة", quantity: 1 }
        ]
    },
    {
        kitId: "KIT-SENS-002",
        name: "حقيبة أساسيات الحساسات",
        courseLevel: "متوسط",
        description: "تعلم كيفية استخدام الحساسات المختلفة لقراءة البيئة المحيطة وعرض البيانات على الشاشة.",
        price: 90,
        oldPrice: 112,
        stock: 35,
        images: ["https://i.postimg.cc/k4G1wJj3/sensor-kit.png"],
        items: [
            { id: "DHT11", name: "حساس حرارة ورطوبة DHT11", price: 20, unit: "قطعة", quantity: 1 },
            { id: "HC-SR04", name: "حساس مسافة HC-SR04", price: 18, unit: "قطعة", quantity: 1 },
            { id: "LDR-5MM", name: "حساس إضاءة LDR", price: 4, unit: "قطعة", quantity: 2 },
            { id: "LCD-1602", name: "شاشة عرض LCD 16x2", price: 36, unit: "قطعة", quantity: 1 },
            { id: "WIRE-JMP", name: "أسلاك توصيل Jumper Wires", price: 15, unit: "طقم", quantity: 2 }
        ]
    },
    {
        kitId: "KIT-ROB-003",
        name: "حقيبة الروبوت البسيط",
        courseLevel: "مشاريع",
        description: "تجميع وبرمجة روبوت صغير يتعقب الخطوط مع درايفر محركات وحساسات تتبع.",
        price: 150,
        oldPrice: 180,
        stock: 25,
        images: ["https://i.postimg.cc/sX2K9QxZ/robot-kit.png"],
        items: [
            { id: "CHAS-2WD", name: "شاسيه روبوت مع عجلات ومحركات", price: 85, unit: "طقم", quantity: 1 },
            { id: "L298N", name: "درايفر محرك L298N", price: 30, unit: "قطعة", quantity: 1 },
            { id: "IR-LINE", name: "حساس تتبع الخط", price: 15, unit: "قطعة", quantity: 2 },
            { id: "ARD-UNO", name: "لوحة تحكم متوافقة مع Arduino", price: 35, unit: "قطعة", quantity: 1 }
        ]
    },
    {
        kitId: "KIT-IOT-004",
        name: "حقيبة إنترنت الأشياء (IoT)",
        courseLevel: "متقدم",
        description: "اربط أجهزتك بالإنترنت وتحكم بالأحمال الكهربائية عن بُعد عبر WiFi وBluetooth.",
        price: 220,
        oldPrice: 255,
        stock: 20,
        images: ["https://i.postimg.cc/J0vJ6v3k/iot-kit.png"],
        items: [
            { id: "ESP32", name: "متحكم ESP32 مع WiFi وBluetooth", price: 95, unit: "قطعة", quantity: 1 },
            { id: "OLED-096", name: "شاشة OLED 0.96", price: 45, unit: "قطعة", quantity: 1 },
            { id: "RELAY-1CH", name: "ريلاي للتحكم بأجهزة 220V", price: 25, unit: "قطعة", quantity: 2 },
            { id: "DHT22", name: "حساس حرارة ورطوبة عالي الدقة", price: 65, unit: "قطعة", quantity: 1 }
        ]
    }
];

const kitsStore = {
    products: [],
    productsById: new Map(),
    productsByName: new Map(),
    kits: [],
    cardImageIndex: new Map(),
    activeCustomizer: null,
    lightboxImages: [],
    lightboxIndex: 0
};

document.addEventListener("DOMContentLoaded", () => {
    bindKitPageEvents();
    loadKitsCatalog();
});

function bindKitPageEvents() {
    let kitSearchTimer = null;
    document.getElementById("kitSearchInput")?.addEventListener("input", () => {
        clearTimeout(kitSearchTimer);
        kitSearchTimer = setTimeout(() => renderKitsCatalog(), 200);
    });
    document.getElementById("kitLevelFilter")?.addEventListener("change", renderKitsCatalog);

    document.getElementById("customizerPrevImg")?.addEventListener("click", e => {
        e.stopPropagation();
        stepCustomizerImage(-1);
    });
    document.getElementById("customizerNextImg")?.addEventListener("click", e => {
        e.stopPropagation();
        stepCustomizerImage(1);
    });
    document.getElementById("customizerGalleryStage")?.addEventListener("click", () => {
        if (!kitsStore.activeCustomizer) return;
        openKitLightbox(kitsStore.activeCustomizer.kit.images, kitsStore.activeCustomizer.imageIndex);
    });
    document.getElementById("btnOpenLightboxFromModal")?.addEventListener("click", e => {
        e.stopPropagation();
        if (!kitsStore.activeCustomizer) return;
        openKitLightbox(kitsStore.activeCustomizer.kit.images, kitsStore.activeCustomizer.imageIndex);
    });

    document.getElementById("lightboxPrevBtn")?.addEventListener("click", () => stepLightboxImage(-1));
    document.getElementById("lightboxNextBtn")?.addEventListener("click", () => stepLightboxImage(1));

    document.getElementById("btnResetKitFooter")?.addEventListener("click", resetActiveCustomizerToDefault);
    document.getElementById("btnAddCustomKitToCart")?.addEventListener("click", addCustomizedKitToCart);
}

function getStoreApiEndpoint() {
    if (typeof getStoreApiUrl === "function") {
        return getStoreApiUrl();
    }
    try {
        const adminSaved = JSON.parse(localStorage.getItem("powerTechAdminSettings")) || {};
        if (adminSaved.apiUrl) return adminSaved.apiUrl;
    } catch (e) {
        // تجاهل خطأ القراءة واستخدام config.js
    }
    return (typeof CONFIG !== "undefined" && CONFIG.apiUrl) ? CONFIG.apiUrl : "";
}

function renderKitSkeletons() {
    const container = document.getElementById("kits-container");
    if (!container) return;
    let html = "";
    for (let i = 0; i < 3; i++) {
        html += `
        <div class="col-lg-4 col-md-6">
            <div class="kit-store-card p-3">
                <div class="skeleton mb-3" style="height:220px;border-radius:14px;"></div>
                <div class="skeleton mb-2" style="height:24px;width:70%;border-radius:6px;"></div>
                <div class="skeleton mb-3" style="height:40px;width:100%;border-radius:6px;"></div>
                <div class="skeleton" style="height:42px;width:100%;border-radius:999px;"></div>
            </div>
        </div>`;
    }
    container.innerHTML = html;
}

async function loadKitsCatalog() {
    renderKitSkeletons();
    const endpoint = getStoreApiEndpoint();

    let rawProducts = [];
    let rawKits = [];

    if (endpoint) {
        try {
            const productsUrl = new URL(endpoint);
            productsUrl.searchParams.set("action", "products");

            const kitsUrl = new URL(endpoint);
            kitsUrl.searchParams.set("action", "kits");

            // استخدام نقاط النهاية العامة (products + kits) بدلاً من action=all المحمي بـ ADMIN_PIN
            const [productsResult, kitsResult] = await Promise.allSettled([
                fetch(productsUrl.toString(), { method: "GET", redirect: "follow" }),
                fetch(kitsUrl.toString(), { method: "GET", redirect: "follow" })
            ]);

            if (productsResult.status === "fulfilled" && productsResult.value.ok) {
                try {
                    const pJson = await productsResult.value.json();
                    if (pJson && pJson.ok === false) {
                        console.warn("خطأ عند جلب المنتجات للحقائب:", pJson.error);
                    } else if (Array.isArray(pJson)) {
                        rawProducts = pJson;
                    } else if (Array.isArray(pJson.data)) {
                        rawProducts = pJson.data;
                    } else if (Array.isArray(pJson.products)) {
                        rawProducts = pJson.products;
                    }
                } catch (e) {
                    console.warn("تعذر تحليل استجابة المنتجات للحقائب:", e);
                }
            }

            if (kitsResult.status === "fulfilled" && kitsResult.value.ok) {
                try {
                    const kJson = await kitsResult.value.json();
                    if (kJson && kJson.ok !== false) {
                        const candidate = Array.isArray(kJson.data)
                            ? kJson.data
                            : (Array.isArray(kJson.kits) ? kJson.kits : []);
                        // التحقق من أن النتيجة سجلات حقائب وليست منتجات من سكربت قديم يتجاهل action
                        if (candidate.length === 0 || "kitId" in candidate[0] || "itemsJson" in candidate[0]) {
                            rawKits = candidate;
                        }
                    }
                } catch (e) {
                    console.warn("تعذر تحليل استجابة الحقائب:", e);
                }
            }
        } catch (err) {
            console.error("تعذر جلب بيانات الحقائب من Google Sheets:", err);
        }
    }

    indexStoreProducts(rawProducts);

    // دمج الحقائب من ورقة Educational_Kits وكذلك أي حقائب مدخلة في ورقة Products
    const sheetKits = rawKits
        .filter(k => String(k.status || "active").toLowerCase() !== "inactive")
        .map(normalizeKitRecord);

    const productSheetKits = extractKitsFromProductsSheet(rawProducts, sheetKits);
    const combined = [...sheetKits, ...productSheetKits];

    kitsStore.kits = combined.length > 0
        ? combined
        : DEFAULT_FALLBACK_KITS.map(normalizeKitRecord);

    populateKitLevelFilter();
    renderKitsCatalog();
}

function indexStoreProducts(products) {
    kitsStore.products = Array.isArray(products) ? products : [];
    kitsStore.productsById.clear();
    kitsStore.productsByName.clear();

    kitsStore.products.forEach(p => {
        const idKey = String(p.id || "").trim();
        const nameKey = String(p.name || "").trim().toLowerCase();
        if (idKey) kitsStore.productsById.set(idKey, p);
        if (nameKey) kitsStore.productsByName.set(nameKey, p);
    });
}

function parseKitImages(kit) {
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
            } catch (e) {
                // المتابعة بالتحليل النصي
            }
        }

        text.split(/[\n,|]+/).forEach(part => {
            const url = part.trim();
            if (url && !collected.includes(url)) {
                collected.push(url);
            }
        });
    }

    pushEntry(kit.image);
    pushEntry(kit.images);

    return collected.length > 0 ? collected : [KIT_FALLBACK_IMG];
}

function parseRawKitItemsList(raw) {
    if (Array.isArray(raw)) return raw;
    const text = String(raw || "").trim();
    if (!text) return [];

    if (text.startsWith("[")) {
        try {
            const parsed = JSON.parse(text);
            if (Array.isArray(parsed)) return parsed;
        } catch (e) {
            // المتابعة بالتحليل النصي
        }
    }

    // دعم الصيغة النصية المفصولة بـ | مثل Technical_Table
    return text.split("|").map(chunk => {
        const idx = chunk.indexOf(":");
        if (idx === -1) {
            return { name: chunk.trim(), quantity: 1 };
        }
        const left = chunk.slice(0, idx).trim();
        const right = chunk.slice(idx + 1).trim();
        // تجنب اعتبار القيم التقنية مثل "5V" أو "2A" ككمية للقطعة
        const qtyMatch = right.match(/^(\d+)(?:\s+(?:قطعة|قطع|حبة|طقم|متر|pcs?|units?))?$/i);
        if (qtyMatch) {
            const qtyNum = parseInt(qtyMatch[1], 10);
            return {
                name: left,
                quantity: (!isNaN(qtyNum) && qtyNum > 0) ? qtyNum : 1
            };
        }
        return {
            name: left && right ? `${left}: ${right}` : (left || right),
            quantity: 1
        };
    }).filter(it => it.name);
}

function mapKitItemsToLiveProducts(rawItems) {
    return rawItems.map((item, idx) => {
        const idStr = String(item.id || "").trim();
        const nameStr = String(item.name || "").trim();
        const live = (idStr && kitsStore.productsById.get(idStr)) ||
            (nameStr && kitsStore.productsByName.get(nameStr.toLowerCase())) ||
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
            image: live ? (live.image || KIT_FALLBACK_IMG) : (item.image || KIT_FALLBACK_IMG),
            defaultQty: defaultQty
        };
    });
}

function normalizeKitRecord(raw) {
    const rawItems = parseRawKitItemsList(raw.itemsJson || raw.items || raw.Technical_Table);
    const items = mapKitItemsToLiveProducts(rawItems);
    const individualSum = items.reduce((sum, it) => sum + (it.price * it.defaultQty), 0);
    const bundlePrice = Number(raw.price) > 0 ? Number(raw.price) : individualSum;
    const oldPriceVal = Number(raw.oldPrice) || 0;
    const parsedKitStock = (raw.stock === "" || raw.stock === null || raw.stock === undefined)
        ? 25
        : Number(raw.stock);

    return {
        kitId: String(raw.kitId || raw.id || "").trim(),
        name: String(raw.name || "حقيبة تعليمية").trim(),
        courseLevel: String(raw.courseLevel || raw.Specificcategory || raw.subCategory || "تعليمي").trim(),
        description: String(raw.description || "").trim(),
        badge: String(raw.badge || "").trim(),
        bundlePrice: bundlePrice,
        oldPrice: oldPriceVal > bundlePrice ? oldPriceVal : (individualSum > bundlePrice ? individualSum : 0),
        stock: Number.isFinite(parsedKitStock) ? Math.max(0, parsedKitStock) : 25,
        images: parseKitImages(raw),
        items: items
    };
}

function extractKitsFromProductsSheet(rawProducts, existingSheetKits) {
    const existingIds = new Set(existingSheetKits.map(k => k.kitId));
    const kitKeywords = ["حقائب", "حقيبة", "educational kit", "educational kits", "bundles", "kits"];

    return rawProducts.filter(p => {
        const pid = String(p.id || "").trim();
        if (!pid || existingIds.has(pid)) return false;
        const catStr = `${p.mainCategory || ""} ${p.subCategory || ""}`.toLowerCase();
        return kitKeywords.some(kw => catStr.includes(kw));
    }).map(normalizeKitRecord);
}

function populateKitLevelFilter() {
    const select = document.getElementById("kitLevelFilter");
    if (!select) return;
    const levels = Array.from(new Set(kitsStore.kits.map(k => k.courseLevel).filter(Boolean)));
    select.innerHTML = `<option value="">كل المستويات والمساقات</option>` +
        levels.map(lv => `<option value="${escapeHtml(lv)}">${escapeHtml(lv)}</option>`).join("");
}

function renderKitsCatalog() {
    const container = document.getElementById("kits-container");
    const countBadge = document.getElementById("kitsCountBadge");
    if (!container) return;

    const term = (document.getElementById("kitSearchInput")?.value || "").trim().toLowerCase();
    const level = document.getElementById("kitLevelFilter")?.value || "";
    const currency = getCurrencySymbol();

    const filtered = kitsStore.kits.filter(kit => {
        if (level && kit.courseLevel !== level) return false;
        if (term) {
            const itemsText = kit.items.map(i => i.name).join(" ");
            const hay = `${kit.kitId} ${kit.name} ${kit.description} ${kit.courseLevel} ${itemsText}`.toLowerCase();
            if (!hay.includes(term)) return false;
        }
        return true;
    });

    if (countBadge) {
        countBadge.textContent = `${filtered.length} حقيبة`;
    }

    if (filtered.length === 0) {
        container.innerHTML = `
            <div class="col-12 text-center py-5 text-muted">
                <i class="fas fa-box-open fa-3x mb-3"></i>
                <h5>لا توجد حقائب تعليمية مطابقة لبحثك حالياً.</h5>
            </div>`;
        return;
    }

    container.innerHTML = filtered.map(kit => {
        const activeImgIdx = kitsStore.cardImageIndex.get(kit.kitId) || 0;
        const mainImg = kit.images[activeImgIdx] || kit.images[0];
        const individualSum = kit.items.reduce((s, it) => s + (it.price * it.defaultQty), 0);
        const refOld = Math.max(kit.oldPrice, individualSum);
        const savings = refOld > kit.bundlePrice ? Math.round(((refOld - kit.bundlePrice) / refOld) * 100) : 0;
        const totalPieces = kit.items.reduce((s, it) => s + it.defaultQty, 0);
        const safeKitId = escapeHtml(JSON.stringify(kit.kitId));
        const isOutOfStock = Number(kit.stock) <= 0;

        const thumbsHtml = kit.images.length > 1
            ? `<div class="kit-thumbs-strip">
                ${kit.images.map((url, idx) => `
                    <button type="button" class="kit-thumb-btn ${idx === activeImgIdx ? "active" : ""}" onclick="switchCardThumbnail(${safeKitId}, ${idx})">
                        <img src="${escapeHtml(url)}" onerror="this.src='${KIT_FALLBACK_IMG}'" alt="">
                    </button>
                `).join("")}
               </div>`
            : "";

        return `
        <div class="col-lg-4 col-md-6">
            <div class="kit-store-card">
                <div class="kit-gallery-box">
                    ${kit.courseLevel ? `<span class="kit-level-badge">${escapeHtml(kit.courseLevel)}</span>` : ""}
                    ${isOutOfStock
                        ? `<span class="kit-savings-pill">نفدت الكمية</span>`
                        : (savings > 0 ? `<span class="kit-savings-pill">وفّر ${savings}%</span>` : (kit.badge ? `<span class="kit-savings-pill">${escapeHtml(kit.badge)}</span>` : ""))}

                    <div class="kit-main-stage" onclick="openCardLightbox(${safeKitId})">
                        <img id="cardMainImg_${escapeHtml(kit.kitId)}" src="${escapeHtml(mainImg)}" onerror="this.src='${KIT_FALLBACK_IMG}'" alt="${escapeHtml(kit.name)}">
                        <button type="button" class="kit-zoom-hint" title="تكبير ومعاينة الصور">
                            <i class="fas fa-search-plus"></i>
                        </button>
                    </div>
                    ${thumbsHtml}
                </div>

                <div class="kit-card-content">
                    <h5 class="fw-bold mb-2">
                        <a href="kit.html?id=${encodeURIComponent(kit.kitId)}" class="text-dark text-decoration-none">
                            ${escapeHtml(kit.name)}
                        </a>
                    </h5>
                    <p class="text-muted small mb-3" style="line-height:1.6;">
                        ${escapeHtml(kit.description || "حقيبة تعليمية متكاملة جاهزة للتطبيق العملي.")}
                    </p>

                    <div class="kit-items-preview">
                        <div class="d-flex justify-content-between align-items-center mb-2 fw-bold text-dark">
                            <span><i class="fas fa-cubes text-primary me-1"></i> محتويات الحقيبة</span>
                            <span class="badge bg-white text-primary border">${kit.items.length} صنف (${totalPieces} قطعة)</span>
                        </div>
                        <ul class="list-unstyled mb-0">
                            ${kit.items.slice(0, 4).map(it => `
                                <li>
                                    <span class="text-truncate"><i class="fas fa-check-circle text-success me-1"></i> ${escapeHtml(it.name)}</span>
                                    <span class="badge bg-light text-dark border">×${it.defaultQty}</span>
                                </li>
                            `).join("")}
                            ${kit.items.length > 4 ? `<li class="text-primary fw-bold pt-1">+ ${kit.items.length - 4} مكونات أخرى (عرض الكل بالتخصيص)</li>` : ""}
                        </ul>
                    </div>

                    <div class="mt-auto">
                        <div class="kit-price-row">
                            <div>
                                <span class="kit-bundle-price">${kit.bundlePrice.toFixed(2)} ${escapeHtml(currency)}</span>
                                ${refOld > kit.bundlePrice ? `<span class="kit-old-price">${refOld.toFixed(2)} ${escapeHtml(currency)}</span>` : ""}
                            </div>
                            ${individualSum > kit.bundlePrice ? `<span class="small text-success fw-bold">قيمة القطع مفردة ${individualSum.toFixed(2)} ${escapeHtml(currency)}</span>` : ""}
                        </div>

                        <div class="d-grid gap-2">
                            <div class="d-flex gap-2">
                                <a href="kit.html?id=${encodeURIComponent(kit.kitId)}" class="btn btn-outline-primary rounded-pill fw-bold py-2 flex-grow-1">
                                    <i class="fas fa-eye me-2"></i> عرض وتخصيص الحقيبة (${kit.items.length})
                                </a>
                                <button type="button" class="btn btn-outline-dark rounded-pill px-3 py-2" onclick="shareKitById(${safeKitId})" title="مشاركة الحقيبة">
                                    <i class="fas fa-share-alt"></i>
                                </button>
                            </div>
                            <button type="button" class="btn ${isOutOfStock ? "btn-secondary" : "btn-primary"} rounded-pill fw-bold py-2" ${isOutOfStock ? "disabled" : ""} onclick="addDefaultKitToCart(${safeKitId})">
                                <i class="fas ${isOutOfStock ? "fa-ban" : "fa-cart-plus"} me-2"></i> ${isOutOfStock ? "نفدت الكمية" : "أضف الحقيبة إلى السلة"}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>`;
    }).join("");
}

function switchCardThumbnail(kitId, idx) {
    const kit = kitsStore.kits.find(k => k.kitId === kitId);
    if (!kit || !kit.images[idx]) return;
    kitsStore.cardImageIndex.set(kitId, idx);
    renderKitsCatalog();
}

function openCardLightbox(kitId) {
    const kit = kitsStore.kits.find(k => k.kitId === kitId);
    if (!kit) return;
    const idx = kitsStore.cardImageIndex.get(kitId) || 0;
    openKitLightbox(kit.images, idx);
}

/* ============================================================
 * نافذة تخصيص المكونات والمنطق الذكي للأسعار
 * ============================================================ */

function openKitCustomizer(kitId) {
    const kit = kitsStore.kits.find(k => k.kitId === kitId);
    if (!kit) return;

    kitsStore.activeCustomizer = {
        kit: kit,
        imageIndex: kitsStore.cardImageIndex.get(kitId) || 0,
        items: kit.items.map(it => ({
            id: it.id,
            name: it.name,
            unit: it.unit,
            price: it.price,
            stock: it.stock,
            image: it.image,
            defaultQty: it.defaultQty,
            qty: it.defaultQty,
            checked: true
        }))
    };

    document.getElementById("customizerKitTitle").textContent = kit.name;
    document.getElementById("customizerKitSubtitle").textContent = `${kit.courseLevel || "حقيبة تعليمية"} • ${kit.kitId}`;
    document.getElementById("customizerKitDescription").textContent = kit.description || "";

    renderCustomizerGallery();
    renderCustomizerItemsAndPricing();

    bootstrap.Modal.getOrCreateInstance(document.getElementById("kitCustomizerModal")).show();
}

function renderCustomizerGallery() {
    const state = kitsStore.activeCustomizer;
    if (!state) return;

    const images = state.kit.images;
    const mainImg = document.getElementById("customizerMainImg");
    const thumbStrip = document.getElementById("customizerThumbStrip");
    const prevBtn = document.getElementById("customizerPrevImg");
    const nextBtn = document.getElementById("customizerNextImg");

    mainImg.src = images[state.imageIndex] || images[0];
    mainImg.onerror = () => { mainImg.src = KIT_FALLBACK_IMG; };

    const showArrows = images.length > 1;
    prevBtn.classList.toggle("d-none", !showArrows);
    nextBtn.classList.toggle("d-none", !showArrows);

    if (images.length <= 1) {
        thumbStrip.innerHTML = "";
        return;
    }

    thumbStrip.innerHTML = images.map((url, idx) => `
        <button type="button" class="kit-thumb-btn ${idx === state.imageIndex ? "active" : ""}" onclick="selectCustomizerImage(${idx})">
            <img src="${escapeHtml(url)}" onerror="this.src='${KIT_FALLBACK_IMG}'" alt="">
        </button>
    `).join("");
}

function selectCustomizerImage(idx) {
    if (!kitsStore.activeCustomizer) return;
    kitsStore.activeCustomizer.imageIndex = idx;
    renderCustomizerGallery();
}

function stepCustomizerImage(delta) {
    if (!kitsStore.activeCustomizer) return;
    const len = kitsStore.activeCustomizer.kit.images.length;
    if (len <= 1) return;
    kitsStore.activeCustomizer.imageIndex = (kitsStore.activeCustomizer.imageIndex + delta + len) % len;
    renderCustomizerGallery();
}

function isKitStateModified(state) {
    return state.items.some(it => !it.checked || Number(it.qty) !== Number(it.defaultQty));
}

function computeKitPricing(state) {
    const selectedItems = state.items.filter(it => it.checked && Number(it.qty) > 0);
    const defaultIndividualSum = state.items.reduce((sum, it) => sum + (it.price * it.defaultQty), 0);
    const selectedIndividualSum = selectedItems.reduce((sum, it) => sum + (it.price * it.qty), 0);
    const totalPieces = selectedItems.reduce((sum, it) => sum + Number(it.qty), 0);
    const isModified = isKitStateModified(state);

    const bundlePrice = state.kit.bundlePrice > 0 ? state.kit.bundlePrice : defaultIndividualSum;
    const referenceTotal = Math.max(state.kit.oldPrice || 0, defaultIndividualSum);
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

function renderCustomizerItemsAndPricing() {
    const state = kitsStore.activeCustomizer;
    if (!state) return;

    const currency = getCurrencySymbol();
    const pricing = computeKitPricing(state);

    // 1. تحديث بانر التسعير الذكي
    const banner = document.getElementById("customizerPricingBanner");
    banner.className = `pricing-mode-banner mb-3 ${pricing.isModified ? "custom" : "bundle"}`;

    if (pricing.isModified) {
        banner.innerHTML = `
            <div class="d-flex justify-content-between align-items-start flex-wrap gap-2">
                <div>
                    <div class="fw-bold text-warning-emphasis mb-1">
                        <i class="fas fa-circle-info me-1"></i>
                        تم التحويل للسعر الطبيعي للقطع المختارة بسبب تعديل مكونات الحقيبة
                    </div>
                    <div class="small text-muted">
                        السعر المحسوب الآن يمثل مجموع الأسعار الفردية للقطع والكميات المحددة (${pricing.selectedIndividualSum.toFixed(2)} ${escapeHtml(currency)}).
                    </div>
                </div>
                <button type="button" class="btn btn-sm btn-warning fw-bold rounded-pill px-3" onclick="resetActiveCustomizerToDefault()">
                    <i class="fas fa-rotate-left me-1"></i> إعادة الحقيبة للوضع الافتراضي
                </button>
            </div>`;
    } else {
        const savings = pricing.referenceTotal - pricing.bundlePrice;
        const pct = pricing.referenceTotal > 0 ? Math.round((savings / pricing.referenceTotal) * 100) : 0;
        banner.innerHTML = `
            <div class="d-flex justify-content-between align-items-center flex-wrap gap-2">
                <div>
                    <div class="fw-bold text-primary mb-1">
                        <i class="fas fa-tags me-1"></i> سعر الباقة المخفّض (الوضع الافتراضي)
                    </div>
                    <div class="small text-muted">
                        ${savings > 0
                            ? `السعر الأصلي للقطع مفردة: <span class="text-decoration-line-through">${pricing.referenceTotal.toFixed(2)} ${escapeHtml(currency)}</span> — <strong class="text-success">توفّر ${savings.toFixed(2)} ${escapeHtml(currency)} (${pct}%)</strong>`
                            : `تشمل جميع المكونات الافتراضية للحقيبة بسعر الباقة الموحد.`}
                    </div>
                </div>
                <span class="badge bg-success rounded-pill px-3 py-2 fs-6">
                    ${pricing.bundlePrice.toFixed(2)} ${escapeHtml(currency)}
                </span>
            </div>`;
    }

    // 2. تحديث قائمة المكونات
    const itemsListEl = document.getElementById("customizerItemsList");
    itemsListEl.innerHTML = state.items.map((item, idx) => {
        const lineSum = item.checked ? (item.price * item.qty) : 0;
        const itemStock = Math.max(0, Number(item.stock) || 0);
        const isItemOutOfStock = itemStock <= 0;
        const isOverStock = pricing.isModified && item.checked && item.qty > itemStock;
        const stockBadge = isItemOutOfStock
            ? `<span class="badge bg-danger ms-1">نفدت الكمية</span>`
            : (itemStock <= 5 ? `<span class="badge bg-warning text-dark ms-1">متبقي ${itemStock}</span>` : "");
        const maxQtyAttr = itemStock > 0 ? `max="${itemStock}"` : `max="1"`;
        const plusDisabled = !item.checked || isItemOutOfStock || item.qty >= itemStock;

        return `
        <div class="customizer-item-row ${item.checked ? "" : "excluded"}">
            <input class="form-check-input mt-0" type="checkbox" style="width:20px;height:20px;cursor:pointer;"
                   ${item.checked ? "checked" : ""} onchange="toggleCustomizerItem(${idx}, this.checked)"
                   aria-label="تضمين ${escapeHtml(item.name)}">
            <img src="${escapeHtml(item.image)}" onerror="this.src='${KIT_FALLBACK_IMG}'" class="customizer-item-thumb" alt="">
            <div class="flex-grow-1 min-w-0">
                <div class="fw-bold small text-truncate">${escapeHtml(item.name)} ${stockBadge}</div>
                <div class="text-muted" style="font-size:0.78rem;">
                    سعر القطعة الطبيعي: <strong>${item.price.toFixed(2)} ${escapeHtml(currency)}</strong> / ${escapeHtml(item.unit)}
                    ${item.qty !== item.defaultQty ? `<span class="text-primary ms-1">(الافتراضي: ${item.defaultQty})</span>` : ""}
                    ${isOverStock ? `<span class="text-danger fw-bold ms-1">(المتوفر: ${itemStock})</span>` : ""}
                </div>
            </div>
            <div class="customizer-item-controls d-flex align-items-center gap-3">
                <div class="kit-qty-stepper">
                    <button type="button" ${plusDisabled ? "disabled" : ""} onclick="stepCustomizerItemQty(${idx}, 1)">+</button>
                    <input type="number" min="1" ${maxQtyAttr} value="${item.qty}" ${!item.checked ? "disabled" : ""} onchange="setCustomizerItemQty(${idx}, this.value)">
                    <button type="button" ${!item.checked || item.qty <= 1 ? "disabled" : ""} onclick="stepCustomizerItemQty(${idx}, -1)">-</button>
                </div>
                <div class="text-end" style="min-width:74px;">
                    <div class="fw-bold small text-primary">${lineSum.toFixed(2)} ${escapeHtml(currency)}</div>
                </div>
            </div>
        </div>`;
    }).join("");

    // 3. تحديث الملخص والزر في الأسفل
    document.getElementById("customizerItemsSummaryBadge").textContent =
        `${pricing.selectedItems.length} صنف • ${pricing.totalPieces} قطعة`;

    document.getElementById("customizerFooterTotal").textContent =
        `${pricing.finalPrice.toFixed(2)} ${currency}`;

    const resetFooterBtn = document.getElementById("btnResetKitFooter");
    resetFooterBtn.classList.toggle("d-none", !pricing.isModified);

    const addBtn = document.getElementById("btnAddCustomKitToCart");
    const defaultBundleOutOfStock = !pricing.isModified && Number(state.kit.stock) <= 0;
    const customStockIssue = pricing.isModified && pricing.selectedItems.some(it => Number(it.stock) <= 0 || Number(it.qty) > Number(it.stock));

    if (pricing.selectedItems.length === 0) {
        addBtn.disabled = true;
        addBtn.innerHTML = `<i class="fas fa-exclamation-circle me-2"></i> اختر قطعة واحدة على الأقل`;
    } else if (defaultBundleOutOfStock) {
        addBtn.disabled = true;
        addBtn.innerHTML = `<i class="fas fa-ban me-2"></i> نفدت كمية الحقيبة`;
    } else if (customStockIssue) {
        addBtn.disabled = true;
        addBtn.innerHTML = `<i class="fas fa-exclamation-triangle me-2"></i> بعض القطع غير متوفرة بالكمية المطلوبة`;
    } else {
        addBtn.disabled = false;
        addBtn.innerHTML = `<i class="fas fa-cart-plus me-2"></i> أضف الحقيبة إلى السلة`;
    }
}

function toggleCustomizerItem(idx, checked) {
    const state = kitsStore.activeCustomizer;
    if (!state || !state.items[idx]) return;
    state.items[idx].checked = Boolean(checked);
    renderCustomizerItemsAndPricing();
}

function stepCustomizerItemQty(idx, delta) {
    const state = kitsStore.activeCustomizer;
    if (!state || !state.items[idx]) return;
    const item = state.items[idx];
    const maxAllowed = Math.max(0, Number(item.stock) || 0);
    let next = Math.max(1, Number(item.qty) + delta);

    if (delta > 0) {
        if (maxAllowed <= 0) {
            if (typeof showToast === "function") {
                showToast(`القطعة "${item.name}" غير متوفرة في المخزون حالياً`, "error");
            }
            return;
        }
        if (next > maxAllowed) {
            next = maxAllowed;
            if (typeof showToast === "function") {
                showToast(`الحد الأقصى المتوفر من "${item.name}" هو ${maxAllowed}`, "error");
            }
        }
    }

    item.qty = next;
    renderCustomizerItemsAndPricing();
}

function setCustomizerItemQty(idx, rawValue) {
    const state = kitsStore.activeCustomizer;
    if (!state || !state.items[idx]) return;
    const item = state.items[idx];
    const maxAllowed = Math.max(0, Number(item.stock) || 0);
    const parsed = parseInt(rawValue, 10);
    let next = (!isNaN(parsed) && parsed >= 1) ? parsed : 1;

    if (maxAllowed > 0 && next > maxAllowed) {
        next = maxAllowed;
        if (typeof showToast === "function") {
            showToast(`الحد الأقصى المتوفر من "${item.name}" هو ${maxAllowed}`, "error");
        }
    }

    item.qty = next;
    renderCustomizerItemsAndPricing();
}

function resetActiveCustomizerToDefault() {
    const state = kitsStore.activeCustomizer;
    if (!state) return;
    state.items.forEach(it => {
        it.checked = true;
        it.qty = it.defaultQty;
    });
    renderCustomizerItemsAndPricing();
}

/* ============================================================
 * الترحيل كقطعة واحدة إلى السلة (Single-Item Cart Integration)
 * ============================================================ */

function buildUnifiedCartKitObject(kit, selectedItems, finalPrice, isModified) {
    const signature = selectedItems.map(it => `${it.id}x${it.qty}`).join("_");
    const cartItemId = isModified ? `${kit.kitId}__custom__${signature}` : kit.kitId;
    const cartItemName = isModified ? `${kit.name} (مخصصة)` : kit.name;

    const kitItems = selectedItems.map(it => ({
        id: it.id,
        name: it.name,
        qty: Number(it.qty) || 1,
        unit: it.unit || "قطعة",
        price: Number(it.price) || 0
    }));

    let computedStock = Math.max(0, Number(kit.stock) || 0);
    if (isModified) {
        const perItemCaps = selectedItems.map(it => {
            const avail = Math.max(0, Number(it.stock) || 0);
            const perKitQty = Math.max(1, Number(it.qty) || 1);
            return Math.floor(avail / perKitQty);
        });
        computedStock = perItemCaps.length > 0 ? Math.min(...perItemCaps) : 0;
    }

    return {
        id: cartItemId,
        name: cartItemName,
        price: Number(finalPrice.toFixed(2)),
        image: kit.images[0] || KIT_FALLBACK_IMG,
        stock: computedStock,
        isKit: true,
        isModified: Boolean(isModified),
        kitItems: kitItems,
        kitSummary: kitItems.map(it => `${it.qty}× ${it.name}`).join("، ")
    };
}

function shareKitById(kitId) {
    const kit = kitsStore.kits.find(k => k.kitId === kitId);
    if (!kit) return;
    const kitUrl = new URL(`kit.html?id=${encodeURIComponent(kit.kitId)}`, window.location.href).toString();
    const shareText = `🧰 حقيبة تعليمية رائعة: ${kit.name}\n💰 السعر: ${kit.bundlePrice.toFixed(2)} ${getCurrencyLabel()}\nمتوفرة في متجر Power Tech:\n`;

    smartShare({
        title: kit.name,
        text: shareText,
        url: kitUrl,
        successMessage: "تم نسخ رابط وتفاصيل الحقيبة للحافظة! ✅"
    });
}

function addDefaultKitToCart(kitId) {
    const kit = kitsStore.kits.find(k => k.kitId === kitId);
    if (!kit) return;

    if (Number(kit.stock) <= 0) {
        if (typeof showToast === "function") {
            showToast("عذراً، هذه الحقيبة غير متوفرة في المخزون حالياً 🚫", "error");
        }
        return;
    }

    const defaultItems = kit.items.map(it => ({
        id: it.id,
        name: it.name,
        unit: it.unit,
        price: it.price,
        stock: it.stock,
        qty: it.defaultQty
    }));
    const payload = buildUnifiedCartKitObject(kit, defaultItems, kit.bundlePrice, false);
    addToCart(payload);
}

function addCustomizedKitToCart() {
    const state = kitsStore.activeCustomizer;
    if (!state) return;

    const pricing = computeKitPricing(state);
    if (pricing.selectedItems.length === 0) return;

    if (!pricing.isModified && Number(state.kit.stock) <= 0) {
        if (typeof showToast === "function") {
            showToast("عذراً، هذه الحقيبة غير متوفرة في المخزون حالياً 🚫", "error");
        }
        return;
    }

    if (pricing.isModified) {
        const insufficient = pricing.selectedItems.find(it => Number(it.stock) < Number(it.qty));
        if (insufficient) {
            if (typeof showToast === "function") {
                showToast(`الكمية المتاحة من "${insufficient.name}" هي ${Math.max(0, Number(insufficient.stock) || 0)} فقط`, "error");
            }
            return;
        }
    }

    const payload = buildUnifiedCartKitObject(
        state.kit,
        pricing.selectedItems,
        pricing.finalPrice,
        pricing.isModified
    );
    addToCart(payload);
    bootstrap.Modal.getOrCreateInstance(document.getElementById("kitCustomizerModal")).hide();
}

/* ============================================================
 * معاينة الصور المكبرة (Lightbox)
 * ============================================================ */

function openKitLightbox(images, startIndex = 0) {
    kitsStore.lightboxImages = Array.isArray(images) && images.length ? images : [KIT_FALLBACK_IMG];
    kitsStore.lightboxIndex = Math.max(0, Math.min(startIndex, kitsStore.lightboxImages.length - 1));
    renderLightboxImage();
    bootstrap.Modal.getOrCreateInstance(document.getElementById("kitLightboxModal")).show();
}

function stepLightboxImage(delta) {
    const len = kitsStore.lightboxImages.length;
    if (len <= 1) return;
    kitsStore.lightboxIndex = (kitsStore.lightboxIndex + delta + len) % len;
    renderLightboxImage();
}

function renderLightboxImage() {
    const images = kitsStore.lightboxImages;
    const imgEl = document.getElementById("lightboxMainImg");
    const counterEl = document.getElementById("lightboxCounter");
    const prevBtn = document.getElementById("lightboxPrevBtn");
    const nextBtn = document.getElementById("lightboxNextBtn");

    imgEl.src = images[kitsStore.lightboxIndex] || KIT_FALLBACK_IMG;
    imgEl.onerror = () => { imgEl.src = KIT_FALLBACK_IMG; };

    const showNav = images.length > 1;
    prevBtn.classList.toggle("d-none", !showNav);
    nextBtn.classList.toggle("d-none", !showNav);
    counterEl.textContent = `${kitsStore.lightboxIndex + 1} / ${images.length}`;
}
