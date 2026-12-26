// ============================================================
// product.js - صفحة تفاصيل المنتج المستقلة والمنتجات المشابهة
// ============================================================

let allProducts = [];
let currentProduct = null;
let selectedQty = 1;

document.addEventListener("DOMContentLoaded", () => {
    initProductPage();
});

async function initProductPage() {
    const params = new URLSearchParams(window.location.search);
    const productId = params.get("id");
    const container = document.getElementById("productPageContent");
    if (!container) return;

    if (!productId) {
        renderProductNotFound("لم يتم تحديد معرف المنتج في الرابط.");
        return;
    }

    try {
        allProducts = await fetchProducts();
        currentProduct = allProducts.find(p => String(p.id).trim() === String(productId).trim()) || null;

        if (!currentProduct) {
            renderProductNotFound("عذراً، لم يتم العثور على هذا المنتج أو ربما تم حذفه.");
            return;
        }

        renderProductPage(currentProduct);
        renderRelatedProducts(currentProduct);
        loadProductReviews(currentProduct.id);
    } catch (err) {
        console.error("خطأ في تحميل صفحة المنتج:", err);
        renderProductNotFound("حدث خطأ أثناء الاتصال بقاعدة البيانات. يرجى تحديث الصفحة.");
    }
}

function renderProductNotFound(message) {
    const container = document.getElementById("productPageContent");
    if (!container) return;
    container.innerHTML = `
        <div class="product-page-card p-5 text-center">
            <i class="fas fa-box-open fa-4x text-muted mb-3"></i>
            <h4 class="fw-bold text-dark mb-2">${escapeHtml(message)}</h4>
            <p class="text-muted mb-4">يمكنك العودة إلى المتجر واستكشاف بقية المنتجات المتوفرة.</p>
            <a href="index.html" class="btn btn-primary rounded-pill px-4 py-2 fw-bold">
                <i class="fas fa-arrow-right me-2"></i> العودة للمتجر
            </a>
        </div>`;
}

function buildRatingStarsHtml(ratingVal) {
    const parsed = Number(ratingVal);
    if (ratingVal === "" || ratingVal === null || ratingVal === undefined || !Number.isFinite(parsed) || parsed <= 0) {
        return "";
    }
    const clamped = Math.min(5, Math.max(0, parsed));
    const fullStars = Math.floor(clamped);
    const hasHalf = (clamped - fullStars) >= 0.25 && (clamped - fullStars) < 0.75;
    const roundedFull = (clamped - fullStars) >= 0.75 ? fullStars + 1 : fullStars;
    const emptyStars = Math.max(0, 5 - roundedFull - (hasHalf ? 1 : 0));

    let stars = "";
    for (let i = 0; i < roundedFull; i++) stars += '<i class="fas fa-star"></i>';
    if (hasHalf) stars += '<i class="fas fa-star-half-alt"></i>';
    for (let i = 0; i < emptyStars; i++) stars += '<i class="far fa-star"></i>';

    return `<div class="pro-rating mb-2">${stars}<span class="rating-count">(${escapeHtml(clamped)})</span></div>`;
}

function buildTechTableHtml(rawTech) {
    if (!rawTech) return "";
    const rows = String(rawTech).split("|");
    let rowsHtml = "";
    rows.forEach(row => {
        const sepIndex = row.indexOf(":");
        if (sepIndex > 0) {
            const key = escapeHtml(row.slice(0, sepIndex).trim());
            const val = escapeHtml(row.slice(sepIndex + 1).trim());
            rowsHtml += `<tr><th>${key}</th><td>${val}</td></tr>`;
        }
    });
    if (!rowsHtml) return "";

    return `
    <div class="tech-table-wrapper mt-4">
        <h6 class="fw-bold mb-3"><i class="fas fa-cogs text-primary me-1"></i> المواصفات التقنية</h6>
        <table class="tech-table">
            <tbody>${rowsHtml}</tbody>
        </table>
    </div>`;
}

function renderProductPage(product) {
    document.title = `${product.name || "تفاصيل المنتج"} | متجر Power Tech`;

    const categoryLabel = product.subCategory || product.mainCategory || product.category || "عام";
    const breadcrumbEl = document.getElementById("productBreadcrumb");
    if (breadcrumbEl) {
        breadcrumbEl.innerHTML = `
            <li class="breadcrumb-item"><a href="index.html" class="text-decoration-none">الرئيسية</a></li>
            <li class="breadcrumb-item"><a href="index.html?category=${encodeURIComponent(categoryLabel)}#modern-categories-target" class="text-decoration-none">${escapeHtml(categoryLabel)}</a></li>
            <li class="breadcrumb-item active text-truncate" style="max-width: 220px;" aria-current="page">${escapeHtml(product.name || "المنتج")}</li>
        `;
    }

    const stock = Math.max(0, Number(product.stock) || 0);
    const isOutOfStock = stock <= 0;
    const price = Number(product.price) || 0;
    const oldPrice = Number(product.oldPrice) || 0;
    const currencySymbol = getCurrencySymbol();
    const currencyLabel = getCurrencyLabel();
    const safeName = escapeHtml(product.name || "منتج بدون اسم");
    const safeImage = escapeHtml(product.image || "https://via.placeholder.com/400");
    const safeDesc = escapeHtml(product.description || "لا يتوفر وصف مفصل لهذا المنتج حالياً.");
    const techHtml = buildTechTableHtml(product.Technical_Table || product.tech_spec);
    const ratingHtml = buildRatingStarsHtml(product.rating);

    const stockBadge = isOutOfStock
        ? `<span class="badge bg-danger rounded-pill px-3 py-2">نفدت الكمية</span>`
        : (stock <= 5
            ? `<span class="badge bg-warning text-dark rounded-pill px-3 py-2">متوفر (متبقي ${stock} فقط)</span>`
            : `<span class="badge bg-success bg-opacity-10 text-success rounded-pill px-3 py-2">متوفر في المخزون</span>`);

    const container = document.getElementById("productPageContent");
    container.innerHTML = `
        <div class="product-page-card">
            <div class="row g-0">
                <div class="col-lg-5 product-stage">
                    ${product.badge ? `<span class="pro-discount-badge">${escapeHtml(product.badge)}</span>` : ""}
                    <img src="${safeImage}" alt="${safeName}" onerror="this.src='https://via.placeholder.com/400'">
                </div>

                <div class="col-lg-7 p-4 p-md-5 d-flex flex-column">
                    <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
                        <a href="index.html?category=${encodeURIComponent(categoryLabel)}#modern-categories-target" class="badge bg-primary rounded-pill px-3 py-2 text-decoration-none">
                            ${escapeHtml(categoryLabel)}
                        </a>
                        ${stockBadge}
                        <span class="badge bg-light text-muted border font-monospace">#${escapeHtml(product.id)}</span>
                    </div>

                    ${ratingHtml}

                    <h2 class="fw-bold text-dark mb-3">${safeName}</h2>

                    <div class="d-flex align-items-baseline gap-3 mb-4">
                        <span class="fs-1 fw-bold text-primary">${price} <small class="fs-5">${escapeHtml(currencySymbol)}</small></span>
                        ${oldPrice > price ? `<span class="pro-old-price fs-5">${oldPrice} ${escapeHtml(currencyLabel)}</span>` : ""}
                        ${product.unit ? `<span class="text-muted small">/ ${escapeHtml(product.unit)}</span>` : ""}
                    </div>

                    <p class="text-muted mb-4" style="line-height: 1.85; font-size: 1.02rem;">
                        ${safeDesc}
                    </p>

                    <div class="d-flex flex-wrap align-items-center gap-3 mb-3">
                        ${!isOutOfStock ? `
                        <div class="product-qty-box">
                            <button type="button" onclick="stepProductPageQty(1)" aria-label="زيادة الكمية">+</button>
                            <span id="productPageQtyVal">1</span>
                            <button type="button" onclick="stepProductPageQty(-1)" aria-label="إنقاص الكمية">-</button>
                        </div>` : ""}

                        <button type="button" class="btn ${isOutOfStock ? "btn-secondary disabled" : "btn-primary"} flex-grow-1 py-3 px-4 rounded-pill fw-bold fs-5 shadow-sm"
                                ${isOutOfStock ? "disabled" : `onclick="addCurrentProductToCart()"`}>
                            <i class="fas ${isOutOfStock ? "fa-ban" : "fa-cart-plus"} me-2"></i>
                            ${isOutOfStock ? "غير متوفر حالياً" : "أضف إلى السلة"}
                        </button>

                        <button type="button" class="btn btn-outline-dark py-3 px-4 rounded-pill shadow-sm" onclick="shareCurrentProduct()" title="مشاركة رابط المنتج">
                            <i class="fas fa-share-alt"></i>
                        </button>
                    </div>

                    <div class="mb-2">
                        <button type="button" class="btn btn-outline-success btn-sm rounded-pill px-3" onclick="askAboutProductWhatsApp()">
                            <i class="fab fa-whatsapp me-1"></i> استفسر عن هذا المنتج عبر واتساب
                        </button>
                    </div>

                    ${techHtml}
                </div>
            </div>
        </div>
    `;
}

function stepProductPageQty(delta) {
    if (!currentProduct) return;
    const maxStock = Math.max(1, Number(currentProduct.stock) || 1);
    const next = selectedQty + delta;
    if (next < 1) return;
    if (next > maxStock) {
        if (typeof showToast === "function") {
            showToast(`الحد الأقصى المتوفر في المخزون هو ${maxStock}`, "error");
        }
        return;
    }
    selectedQty = next;
    const qtyEl = document.getElementById("productPageQtyVal");
    if (qtyEl) qtyEl.textContent = String(selectedQty);
}

function addCurrentProductToCart() {
    if (!currentProduct) return;
    addToCart(currentProduct, selectedQty);
}

function shareCurrentProduct() {
    if (!currentProduct) return;
    const shareUrl = window.location.href;
    const shareText = `🔥 شوف هالمنتج الرهيب: ${currentProduct.name}\n💰 السعر: ${currentProduct.price} ${getCurrencyLabel()}!\nمتوفر الآن في متجر Power Tech:\n`;

    smartShare({
        title: currentProduct.name,
        text: shareText,
        url: shareUrl,
        successMessage: "تم نسخ رابط وتفاصيل المنتج للحافظة! ✅"
    });
}

function askAboutProductWhatsApp() {
    if (!currentProduct) return;
    openWhatsApp(`مرحباً! لدي استفسار بخصوص المنتج: ${currentProduct.name} (الكود: ${currentProduct.id})\nالرابط: ${window.location.href}`);
}

function renderRelatedProducts(product) {
    const section = document.getElementById("relatedProductsSection");
    if (!section) return;

    const currentId = String(product.id).trim();
    const sub = String(product.subCategory || "").trim();
    const main = String(product.mainCategory || "").trim();

    let related = allProducts.filter(p => {
        if (String(p.id).trim() === currentId) return false;
        const pSub = String(p.subCategory || "").trim();
        const pMain = String(p.mainCategory || "").trim();
        return (sub && pSub === sub) || (main && pMain === main);
    });

    if (related.length < 4) {
        const usedIds = new Set([currentId, ...related.map(r => String(r.id).trim())]);
        const extras = allProducts.filter(p => !usedIds.has(String(p.id).trim()));
        related = related.concat(extras);
    }

    // تنويع المنتجات المشابهة في كل صفحة منتج
    for (let i = related.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = related[i];
        related[i] = related[j];
        related[j] = tmp;
    }

    related = related.slice(0, 4);
    if (related.length === 0) return;

    section.classList.remove("d-none");
    renderProducts(related, "related-products-container");
}

// استدعاء الدالة عند النقر على أي منتج في شريط المنتجات المشابهة
function openProductModal(productId) {
    window.location.href = `product.html?id=${encodeURIComponent(String(productId))}`;
}

async function loadProductReviews(productId) {
    const section = document.getElementById("productReviewsSection");
    const listEl = document.getElementById("productReviewsList");
    if (!section || !listEl) return;

    section.classList.remove("d-none");
    const endpoint = typeof getStoreApiUrl === "function" ? getStoreApiUrl() : "";
    if (!endpoint) {
        listEl.innerHTML = `<div class="text-muted small py-2">لا توجد تقييمات لهذا المنتج بعد.</div>`;
        return;
    }

    try {
        const url = new URL(endpoint);
        url.searchParams.set("action", "reviews");
        url.searchParams.set("productId", String(productId));

        const res = await fetch(url.toString(), { method: "GET", redirect: "follow" });
        if (!res.ok) {
            listEl.innerHTML = `<div class="text-muted small py-2">لا توجد تقييمات لهذا المنتج بعد.</div>`;
            return;
        }
        const json = await res.json();
        const reviews = json && json.ok && Array.isArray(json.data) ? json.data : [];

        if (reviews.length === 0) {
            listEl.innerHTML = `<div class="text-muted small py-2">لا توجد تقييمات لهذا المنتج بعد — يمكنك تقييمه بعد إتمام الشراء عبر صفحة تتبع الطلب.</div>`;
            return;
        }

        listEl.innerHTML = reviews.map(r => `
            <div class="py-3 border-bottom">
                <div class="d-flex justify-content-between align-items-center mb-1">
                    <span class="fw-bold small">${escapeHtml(r.customerName || "عميل")}</span>
                    <span class="text-warning small">${"★".repeat(Math.min(5, Math.max(1, Number(r.rating) || 5)))}</span>
                </div>
                ${r.comment ? `<p class="text-muted small mb-0">${escapeHtml(r.comment)}</p>` : ""}
            </div>
        `).join("");
    } catch (e) {
        listEl.innerHTML = `<div class="text-muted small py-2">لا توجد تقييمات لهذا المنتج بعد.</div>`;
    }
}
