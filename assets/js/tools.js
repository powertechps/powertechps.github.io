// ============================================================
// tools.js - صفحة المعدات والأدوات الهندسية الدقيقة
// ============================================================

const TOOLS_PAGE_SIZE = 16;
const TOOL_CATEGORY_KEYWORDS = ['المعدات والأدوات', 'المعدات', 'الأدوات', 'معدات', 'أدوات', 'tools', 'equipment', 'soldering', 'measurement'];

let allProducts = [];
let toolProducts = [];
let allCategories = [];

const toolsState = {
    activeSubCategory: 'الكل',
    searchTerm: '',
    sortBy: 'default',
    visibleLimit: TOOLS_PAGE_SIZE,
    filtered: []
};

document.addEventListener('DOMContentLoaded', () => {
    initToolsPage();

    let toolsSearchTimer = null;
    document.getElementById('toolsSearchInput')?.addEventListener('input', e => {
        toolsState.searchTerm = e.target.value || '';
        clearTimeout(toolsSearchTimer);
        toolsSearchTimer = setTimeout(() => applyToolsFilters(), 200);
    });

    document.getElementById('toolsSortSelect')?.addEventListener('change', e => {
        toolsState.sortBy = e.target.value || 'default';
        applyToolsFilters();
    });

    const modalEl = document.getElementById('productModal');
    modalEl?.addEventListener('click', e => {
        if (e.target === modalEl) closeProductModal();
    });
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && modalEl?.classList.contains('active')) {
            closeProductModal();
        }
    });
});

function isToolProduct(product) {
    const hay = `${product.mainCategory || ''} ${product.subCategory || ''} ${product.Specificcategory || ''}`.toLowerCase();
    return TOOL_CATEGORY_KEYWORDS.some(kw => hay.includes(kw.toLowerCase()));
}

function renderToolsSkeletons() {
    const container = document.getElementById('tools-container');
    if (!container) return;
    let html = '';
    for (let i = 0; i < 8; i++) {
        html += `
        <div class="col-xl-3 col-lg-4 col-md-6 mb-4">
            <div class="pro-product-card shadow-sm border-0 h-100">
                <div class="skeleton" style="height: 200px; width: 100%; border-radius: 12px 12px 0 0;"></div>
                <div class="pro-card-body p-3">
                    <div class="skeleton" style="height: 20px; width: 80%; margin-bottom: 10px; border-radius: 4px;"></div>
                    <div class="skeleton" style="height: 15px; width: 50%; margin-bottom: 20px; border-radius: 4px;"></div>
                    <div class="d-flex justify-content-between align-items-end mt-3">
                        <div class="skeleton" style="height: 25px; width: 40%; border-radius: 4px;"></div>
                        <div class="skeleton" style="height: 35px; width: 35px; border-radius: 50%;"></div>
                    </div>
                </div>
            </div>
        </div>`;
    }
    container.innerHTML = html;
}

async function initToolsPage() {
    renderToolsSkeletons();
    try {
        const [products, categories] = await Promise.all([
            fetchProducts(),
            typeof fetchCategories === 'function' ? fetchCategories() : Promise.resolve([])
        ]);

        allProducts = Array.isArray(products) ? products : [];
        allCategories = Array.isArray(categories) ? categories : [];
        toolProducts = allProducts.filter(isToolProduct);

        renderToolsCategoryBar();
        applyToolsFilters();

        const params = new URLSearchParams(window.location.search);
        const sub = params.get('sub');
        if (sub) filterToolsSubCategory(sub);
    } catch (err) {
        console.error('تعذر تحميل المعدات والأدوات:', err);
        const container = document.getElementById('tools-container');
        if (container) {
            container.innerHTML = `
                <div class="col-12 text-center text-danger py-5">
                    <i class="fas fa-wifi fa-3x mb-3"></i>
                    <h5>تعذر الاتصال بقاعدة البيانات. يرجى تحديث الصفحة.</h5>
                </div>`;
        }
    }
}

function renderToolsCategoryBar() {
    const bar = document.getElementById('toolsCategoryBar');
    if (!bar) return;

    const customImages = new Map();
    allCategories.forEach(c => {
        const name = String(c.name || '').trim();
        const img = String(c.image || '').trim();
        if (name && img && !customImages.has(name)) customImages.set(name, img);
    });

    const subMap = new Map();
    toolProducts.forEach(p => {
        const sub = String(p.subCategory || p.Specificcategory || '').trim();
        if (!sub || sub === 'الكل') return;
        if (!subMap.has(sub)) {
            subMap.set(sub, {
                key: sub,
                image: customImages.get(sub) || '',
                count: 0
            });
        }
        subMap.get(sub).count++;
    });

    let html = `
        <div class="category-item ${toolsState.activeSubCategory === 'الكل' ? 'active' : ''}" onclick="filterToolsSubCategory('الكل')">
            <div class="category-icon"><i class="fas fa-toolbox"></i></div>
            <span class="category-name">جميع المعدات</span>
        </div>`;

    subMap.forEach(cat => {
        const isActive = toolsState.activeSubCategory === cat.key;
        const safeArg = escapeHtml(JSON.stringify(cat.key));
        const iconHtml = cat.image
            ? `<img src="${escapeHtml(cat.image)}" alt="${escapeHtml(cat.key)}" onerror="this.outerHTML='<i class=\\'fas fa-screwdriver-wrench\\'></i>'">`
            : `<i class="fas fa-screwdriver-wrench"></i>`;

        html += `
        <div class="category-item ${isActive ? 'active' : ''}" data-category="${escapeHtml(cat.key)}" onclick="filterToolsSubCategory(${safeArg})">
            <div class="category-icon">${iconHtml}</div>
            <span class="category-name">${escapeHtml(cat.key)}</span>
        </div>`;
    });

    bar.innerHTML = html;
}

function filterToolsSubCategory(catName) {
    toolsState.activeSubCategory = String(catName || 'الكل').trim() || 'الكل';
    renderToolsCategoryBar();
    applyToolsFilters();
}

function scrollToolsCategoryBar(direction) {
    const slider = document.getElementById('toolsCategoryBar');
    if (slider) slider.scrollBy({ left: direction * 260, behavior: 'smooth' });
}

function applyToolsFilters() {
    const term = toolsState.searchTerm.trim().toLowerCase();
    const activeSub = toolsState.activeSubCategory;

    let list = toolProducts.filter(p => {
        const sub = String(p.subCategory || '').trim();
        const spec = String(p.Specificcategory || '').trim();
        if (activeSub !== 'الكل' && sub !== activeSub && spec !== activeSub) return false;

        if (term) {
            const hay = `${p.id || ''} ${p.name || ''} ${p.description || ''} ${sub} ${spec}`.toLowerCase();
            if (!hay.includes(term)) return false;
        }
        return true;
    });

    if (toolsState.sortBy === 'price-asc') {
        list = [...list].sort((a, b) => (Number(a.price) || 0) - (Number(b.price) || 0));
    } else if (toolsState.sortBy === 'price-desc') {
        list = [...list].sort((a, b) => (Number(b.price) || 0) - (Number(a.price) || 0));
    } else if (toolsState.sortBy === 'rating-desc') {
        list = [...list].sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0));
    }

    toolsState.filtered = list;
    toolsState.visibleLimit = TOOLS_PAGE_SIZE;

    const badge = document.getElementById('toolsCountBadge');
    if (badge) badge.textContent = `${list.length} منتج`;

    renderVisibleTools();
}

function renderVisibleTools() {
    const total = toolsState.filtered.length;
    const visible = toolsState.filtered.slice(0, toolsState.visibleLimit);
    renderProducts(visible, 'tools-container');

    const wrap = document.getElementById('loadMoreToolsWrap');
    const countEl = document.getElementById('toolsShowingCount');
    if (wrap) {
        if (visible.length < total) {
            wrap.classList.remove('d-none');
            if (countEl) countEl.textContent = `يتم عرض ${visible.length} من أصل ${total} أداة ومعدة`;
        } else {
            wrap.classList.add('d-none');
        }
    }
}

function loadMoreTools() {
    toolsState.visibleLimit += TOOLS_PAGE_SIZE;
    renderVisibleTools();
}

// نافذة التفاصيل السريعة والمشاركة (مطابقة للمتجر)
function openProductModal(productId) {
    const product = allProducts.find(p => p.id == productId);
    if (!product) return;

    let techTableHTML = '';
    const techData = product.Technical_Table || product.tech_spec;
    if (techData) {
        const rows = techData.split('|');
        techTableHTML = `
        <div class="tech-table-wrapper">
            <h6 class="fw-bold mb-3"><i class="fas fa-cogs" style="color:#d97706;"></i> المواصفات التقنية</h6>
            <table class="tech-table"><tbody>`;
        rows.forEach(row => {
            const sepIndex = row.indexOf(':');
            if (sepIndex > 0) {
                const key = escapeHtml(row.slice(0, sepIndex).trim());
                const val = escapeHtml(row.slice(sepIndex + 1).trim());
                techTableHTML += `<tr><th>${key}</th><td>${val}</td></tr>`;
            }
        });
        techTableHTML += `</tbody></table></div>`;
    }

    const modalBody = document.getElementById('modalBodyContent');
    const isOutOfStock = Number(product.stock) <= 0;
    const categoryLabel = product.subCategory || product.mainCategory || 'المعدات والأدوات';
    const currencySymbol = getCurrencySymbol();
    const jsId = escapeJsArg(product.id);
    const safeName = escapeHtml(product.name || 'منتج');
    const safeImage = escapeHtml(product.image || 'https://via.placeholder.com/300');
    const safeDesc = escapeHtml(product.description || 'لا يتوفر وصف مفصل لهذا المنتج حالياً.');

    modalBody.innerHTML = `
        <div class="row g-0">
            <div class="col-md-5 bg-light d-flex align-items-center justify-content-center p-4" style="min-height: 300px;">
                <img src="${safeImage}" class="img-fluid" style="max-height: 350px; object-fit: contain; mix-blend-mode: darken;" alt="${safeName}">
            </div>
            <div class="col-md-7 p-4 p-md-5 d-flex flex-column">
                <div class="mb-2">
                    <span class="badge rounded-pill px-3 py-2" style="background:#d97706; color:#fff;">${escapeHtml(categoryLabel)}</span>
                    ${isOutOfStock ? '<span class="badge bg-danger rounded-pill px-3 py-2 ms-2">نفدت الكمية</span>' : ''}
                </div>
                <h3 class="fw-bold text-dark mb-2">${safeName}</h3>
                <h2 class="fw-bold mb-3" style="color:#0f766e;">${escapeHtml(product.price || 0)} ${escapeHtml(currencySymbol)}</h2>
                <p class="text-muted" style="line-height: 1.8;">${safeDesc}</p>
                ${techTableHTML}
                <div class="d-flex gap-2 flex-wrap mt-auto pt-4">
                    <button class="btn ${isOutOfStock ? 'btn-secondary disabled' : 'btn-dark'} flex-grow-1 py-3 rounded-pill fw-bold fs-5 shadow-sm"
                            ${isOutOfStock ? '' : `onclick="addToCart(${jsId})"`}>
                        <i class="fas fa-cart-plus me-2"></i> ${isOutOfStock ? 'غير متوفر' : 'أضف للسلة'}
                    </button>
                    <a href="product.html?id=${encodeURIComponent(String(product.id ?? ''))}" class="btn btn-outline-dark py-3 px-4 rounded-pill fw-bold shadow-sm d-flex align-items-center justify-content-center">
                        <i class="fas fa-external-link-alt me-2"></i> صفحة المنتج
                    </a>
                    <button class="btn btn-outline-dark py-3 px-4 rounded-pill shadow-sm" onclick="shareToolProduct(${jsId})" title="مشاركة المنتج">
                        <i class="fas fa-share-alt"></i>
                    </button>
                </div>
            </div>
        </div>`;

    document.getElementById('productModal').classList.add('active');
    document.body.style.overflow = 'hidden';
}

function closeProductModal() {
    document.getElementById('productModal').classList.remove('active');
    document.body.style.overflow = '';
}

function shareToolProduct(productId) {
    const product = allProducts.find(p => p.id == productId);
    if (!product) return;
    const storeUrl = new URL(`product.html?id=${encodeURIComponent(String(product.id))}`, window.location.href).toString();
    const shareText = `🔧 أداة هندسية مميزة: ${product.name}\n💰 السعر: ${product.price} ${getCurrencyLabel()}\nمتوفرة في متجر Power Tech:\n`;
    smartShare({
        title: product.name,
        text: shareText,
        url: storeUrl,
        successMessage: 'تم نسخ رابط وتفاصيل المنتج للحافظة! ✅'
    });
}
