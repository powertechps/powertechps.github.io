// ==========================================
// ملف store.js - مدير المنتجات والفلترة
// ==========================================

let allProducts = [];
let allCategories = [];
let storeHighlights = { bestSellerIds: [], trendingIds: [] };

const STORE_PAGE_SIZE = 16;

const storeState = {
    activeCategory: 'الكل',
    activePrimaryCategory: 'الكل',
    activeSubCategory: null,
    activeSpecificCategory: null,
    searchTerm: '',
    activeHighlight: 'trending',
    visibleLimit: STORE_PAGE_SIZE,
    filteredProducts: []
};

let categoryHierarchy = {
    topMap: new Map(),
    subToParent: new Map(),
    specToParents: new Map()
};

// أيقونات وعناوين افتراضية للأقسام القياسية عند عدم توفر صورة مخصصة في ورقة Categories
const DEFAULT_CATEGORY_META = {
    'Resistors': { label: 'المقاومات', image: 'https://i.postimg.cc/tCQQMYX1/12957965.png' },
    'Potentiometers': { label: 'مقاومات متغيرة', image: 'https://i.postimg.cc/VLqQQm6K/11238096.png' },
    'Capacitors': { label: 'المكثفات', image: 'https://i.postimg.cc/mZ6WN8nS/4860243.webp' },
    'Integrated Circuits': { label: 'دوائر متكاملة', image: 'https://i.postimg.cc/FKvMsqfh/5789697.png' },
    'Diodes': { label: 'الديودات', image: 'https://i.postimg.cc/YqGKXQKB/12957960.png' },
    'Transistors': { label: 'ترانزستورات', image: 'https://i.postimg.cc/KzBQkcCV/illustration-of-transistor-vector-removebg-preview.png' },
    'Controllers': { label: 'متحكمات', image: 'https://i.postimg.cc/HkKLk93f/processor-1.png' },
    'Voltage Regulators': { label: 'منظمات جهد', image: 'https://i.postimg.cc/PJHymsjq/362-3626977-d13003-transistor-hd-png-download-removebg-preview.png' },
    'Connectors': { label: 'الموصلات', image: 'https://i.postimg.cc/xTv7Cf5Y/connector.png' },
    'Relays': { label: 'الريليهات', image: 'https://i.postimg.cc/6qn9qkjS/relay.png' },
    'Development Boards': { label: 'Arduino', image: 'https://i.postimg.cc/ZRRqjsfs/logo-powertech.png', imgStyle: 'width:30px; height:auto; opacity: 0.7;' },
    'Power Modules / DC-DC Converters': { label: 'Power Modules', iconClass: 'fas fa-bolt text-warning' }
};

// 1. دالة رسم الهياكل العظمية (تأثير التحميل)
function renderSkeletons() {
    const container = document.getElementById('products-container');
    if (!container) return;
    
    let skeletonHTML = '';
    // عرض 8 هياكل عظمية مؤقتة بنفس مقاسات بطاقاتك
    for(let i = 0; i < 8; i++) {
        skeletonHTML += `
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
    container.innerHTML = skeletonHTML;
}

// 2. دالة جلب المنتجات والتصنيفات
async function initStore() {
    try {
        // ⚠️ الخطوة السحرية: إظهار الهيكل العظمي أولاً ليراه العميل أثناء الانتظار
        renderSkeletons();

        // جلب المنتجات والتصنيفات والمختارات بالتوازي من Google Sheets
        const [products, categories, highlights] = await Promise.all([
            fetchProducts(),
            typeof fetchCategories === 'function' ? fetchCategories() : Promise.resolve([]),
            typeof fetchHighlights === 'function' ? fetchHighlights() : Promise.resolve({ bestSellerIds: [], trendingIds: [] })
        ]);

        allProducts = Array.isArray(products) ? products : [];
        if (window.lastApiError && allProducts.length === 0) {
            throw new Error(window.lastApiError);
        }
        allCategories = Array.isArray(categories) ? categories : [];
        storeHighlights = highlights || { bestSellerIds: [], trendingIds: [] };

        renderCategoryBar();
        renderHighlightsSection();

        // تطبيق فلتر القسم القادم عبر رابط الصفحة إن وُجد (مثل ?category=Resistors)
        const params = new URLSearchParams(window.location.search);
        const urlCat = params.get('category');
        if (urlCat) {
            filterCategory(urlCat);
        } else {
            applyStoreFilters();
        }

        // فتح نافذة منتج مباشرة إذا تم الدخول عبر رابط مشاركة (?product=ID)
        const urlProdId = params.get('product');
        if (urlProdId) {
            openProductModal(urlProdId);
        }
    } catch (error) {
        console.error("خطأ أثناء جلب المنتجات:", error);
        const container = document.getElementById('products-container');
        if(container) {
            container.innerHTML = `
            <div class="col-12 text-center text-danger p-5">
                <i class="fas fa-wifi fa-3x mb-3"></i>
                <h5>عذراً، حدث خطأ في الاتصال. يرجى تحديث الصفحة.</h5>
            </div>`;
        }
    }
}

// بناء شجرة الأقسام الهرمية (رئيسي -> فرعي -> دقيق) من Categories و Products
function buildCategoryHierarchy() {
    const topMap = new Map();
    const subToParent = new Map();
    const specToParents = new Map();

    const customImageByExact = new Map();
    const customImageByName = new Map();

    allCategories.forEach(c => {
        const name = String(c.name || "").trim();
        const level = String(c.level || "").trim();
        const pMain = String(c.parentMain || "").trim();
        const pSub = String(c.parentSub || "").trim();
        const img = String(c.image || "").trim();
        if (!name || !img) return;
        customImageByExact.set(`${level}::${pMain}::${pSub}::${name}`, img);
        if (!customImageByName.has(name)) {
            customImageByName.set(name, img);
        }
    });

    function resolveMeta(name, level, parentMain = "", parentSub = "") {
        const meta = DEFAULT_CATEGORY_META[name] || {};
        const exactImg = customImageByExact.get(`${level}::${parentMain}::${parentSub}::${name}`) || "";
        const fallbackImg = customImageByName.get(name) || "";
        const customImg = exactImg || fallbackImg;
        return {
            key: name,
            label: meta.label || name,
            image: customImg || meta.image || "",
            imgStyle: customImg ? "" : (meta.imgStyle || ""),
            iconClass: meta.iconClass || "fas fa-microchip"
        };
    }

    function ensureTopNode(name, level = "mainCategory") {
        const key = String(name || "").trim();
        if (!key || key === 'الكل') return null;
        if (!topMap.has(key)) {
            const info = resolveMeta(key, level);
            topMap.set(key, {
                ...info,
                level,
                productCount: 0,
                children: new Map()
            });
        }
        return topMap.get(key);
    }

    function ensureSubNode(parentMain, subName) {
        const pKey = String(parentMain || "").trim();
        const sKey = String(subName || "").trim();
        if (!sKey || sKey === 'الكل') return null;

        if (!pKey) {
            // قسم فرعي بدون قسم رئيسي: يظهر في الشريط العلوي
            return ensureTopNode(sKey, "subCategory");
        }

        const parentNode = ensureTopNode(pKey, "mainCategory");
        if (!parentNode.children.has(sKey)) {
            const info = resolveMeta(sKey, "subCategory", pKey);
            parentNode.children.set(sKey, {
                ...info,
                level: "subCategory",
                parentMain: pKey,
                productCount: 0,
                children: new Map()
            });
        }
        if (!subToParent.has(sKey)) {
            subToParent.set(sKey, pKey);
        }
        return parentNode.children.get(sKey);
    }

    function ensureSpecNode(parentMain, parentSub, specName) {
        const pMain = String(parentMain || "").trim();
        const pSub = String(parentSub || "").trim();
        const spKey = String(specName || "").trim();
        if (!spKey || spKey === 'الكل' || !pSub) return null;

        const subNode = ensureSubNode(pMain, pSub);
        if (!subNode) return null;

        if (!subNode.children.has(spKey)) {
            const info = resolveMeta(spKey, "Specificcategory", pMain, pSub);
            subNode.children.set(spKey, {
                ...info,
                level: "Specificcategory",
                parentMain: pMain,
                parentSub: pSub,
                productCount: 0
            });
        }
        if (!specToParents.has(spKey)) {
            specToParents.set(spKey, { parentMain: pMain || null, parentSub: pSub });
        }
        return subNode.children.get(spKey);
    }

    // 1. تسجيل الأقسام المحفوظة في ورقة Categories
    allCategories.forEach(c => {
        if (c.level === 'mainCategory') {
            ensureTopNode(c.name, 'mainCategory');
        } else if (c.level === 'subCategory') {
            ensureSubNode(c.parentMain, c.name);
        } else if (c.level === 'Specificcategory') {
            ensureSpecNode(c.parentMain, c.parentSub, c.name);
        }
    });

    // 2. تسجيل الأقسام الموجودة في المنتجات وحساب عدد المنتجات
    allProducts.forEach(p => {
        const main = String(p.mainCategory || "").trim();
        const sub = String(p.subCategory || "").trim();
        const spec = String(p.Specificcategory || "").trim();

        if (main) {
            const mNode = ensureTopNode(main, "mainCategory");
            if (mNode) mNode.productCount++;
        }
        if (sub) {
            const sNode = ensureSubNode(main, sub);
            if (sNode) sNode.productCount++;
        }
        if (spec && sub) {
            const spNode = ensureSpecNode(main, sub, spec);
            if (spNode) spNode.productCount++;
        }
    });

    categoryHierarchy = { topMap, subToParent, specToParents };
}

// بناء شريط الأقسام ديناميكياً من جدول Categories وProducts مع الاحتفاظ بالأيقونات الافتراضية
function renderCategoryBar() {
    const container = document.querySelector('.category-scroll-container');
    if (!container) return;

    buildCategoryHierarchy();
    const { topMap } = categoryHierarchy;

    // إذا لم تُرجع قاعدة البيانات أي أقسام، نحافظ على الشريط الافتراضي الموجود في HTML
    if (topMap.size === 0) return;

    let html = `
        <div class="category-item ${storeState.activePrimaryCategory === 'الكل' ? 'active' : ''}" data-category="الكل" onclick="filterCategory('الكل')">
            <div class="category-icon">
                <i class="fas fa-th-large"></i>
            </div>
            <span class="category-name">الكل</span>
        </div>`;

    topMap.forEach(cat => {
        const isActive = storeState.activePrimaryCategory === cat.key;
        const hasChildren = cat.children && cat.children.size > 0;
        const safeArg = escapeHtml(JSON.stringify(cat.key));
        const safeLabel = escapeHtml(cat.label);
        const iconHtml = cat.image
            ? `<img src="${escapeHtml(cat.image)}" ${cat.imgStyle ? `style="${cat.imgStyle}"` : ""} alt="${safeLabel}" onerror="this.outerHTML='<i class=\\'fas fa-microchip\\'></i>'">`
            : `<i class="${escapeHtml(cat.iconClass)}"></i>`;
        const subDotHtml = hasChildren
            ? `<span class="category-sub-dot" title="يحتوي على أقسام فرعية"><i class="fas fa-chevron-down"></i></span>`
            : '';

        html += `
        <div class="category-item ${isActive ? 'active' : ''} ${hasChildren ? 'has-children' : ''}" data-category="${escapeHtml(cat.key)}" onclick="filterCategory(${safeArg})">
            <div class="category-icon">
                ${iconHtml}
                ${subDotHtml}
            </div>
            <span class="category-name">${safeLabel}</span>
        </div>`;
    });

    container.innerHTML = html;
    renderSubCategoryBars();
}

function renderSubCategoryBars() {
    const subBar = document.getElementById('subCategoryBar');
    const specBar = document.getElementById('specificCategoryBar');
    const breadcrumbEl = document.getElementById('activeCategoryBreadcrumb');
    if (!subBar) return;

    const primaryKey = storeState.activePrimaryCategory;
    const primaryNode = primaryKey !== 'الكل' ? categoryHierarchy.topMap.get(primaryKey) : null;

    if (!primaryNode || !primaryNode.children || primaryNode.children.size === 0) {
        subBar.classList.add('d-none');
        subBar.innerHTML = '';
        if (specBar) {
            specBar.classList.add('d-none');
            specBar.innerHTML = '';
        }
        if (breadcrumbEl) {
            breadcrumbEl.textContent = primaryNode ? `القسم: ${primaryNode.label}` : '';
        }
        return;
    }

    const isAllSubActive = !storeState.activeSubCategory;
    let subHtml = `
        <div class="sub-categories-header">
            <i class="fas fa-folder-open text-primary"></i>
            <span>الأقسام الفرعية في <strong>${escapeHtml(primaryNode.label)}</strong></span>
        </div>
        <div class="sub-categories-list">
            <button type="button" class="sub-cat-chip ${isAllSubActive ? 'active' : ''}" onclick="selectSubCategory(null)">
                <span>الكل في ${escapeHtml(primaryNode.label)}</span>
                <span class="sub-cat-count">${primaryNode.productCount}</span>
            </button>`;

    primaryNode.children.forEach(sub => {
        const isSubActive = storeState.activeSubCategory === sub.key;
        const safeSubArg = escapeHtml(JSON.stringify(sub.key));
        const imgHtml = sub.image
            ? `<img src="${escapeHtml(sub.image)}" alt="${escapeHtml(sub.label)}" onerror="this.style.display='none'">`
            : '';
        const arrowHtml = (sub.children && sub.children.size > 0)
            ? `<i class="fas fa-angle-down ms-1 opacity-75"></i>`
            : '';

        subHtml += `
            <button type="button" class="sub-cat-chip ${isSubActive ? 'active' : ''}" onclick="selectSubCategory(${safeSubArg})">
                ${imgHtml}
                <span>${escapeHtml(sub.label)}</span>
                <span class="sub-cat-count">${sub.productCount}</span>
                ${arrowHtml}
            </button>`;
    });

    subHtml += `</div>`;
    subBar.innerHTML = subHtml;
    subBar.classList.remove('d-none');

    // شريط المستوى الثالث (Specificcategory) إن وُجد تحت القسم الفرعي المختار
    const activeSubNode = storeState.activeSubCategory
        ? primaryNode.children.get(storeState.activeSubCategory)
        : null;

    if (specBar) {
        if (activeSubNode && activeSubNode.children && activeSubNode.children.size > 0) {
            const isAllSpecActive = !storeState.activeSpecificCategory;
            let specHtml = `
                <div class="sub-categories-header">
                    <i class="fas fa-tags text-primary"></i>
                    <span>تصنيفات <strong>${escapeHtml(activeSubNode.label)}</strong></span>
                </div>
                <div class="sub-categories-list">
                    <button type="button" class="sub-cat-chip ${isAllSpecActive ? 'active' : ''}" onclick="selectSpecificCategory(null)">
                        <span>الكل</span>
                        <span class="sub-cat-count">${activeSubNode.productCount}</span>
                    </button>`;

            activeSubNode.children.forEach(sp => {
                const isSpActive = storeState.activeSpecificCategory === sp.key;
                const safeSpArg = escapeHtml(JSON.stringify(sp.key));
                specHtml += `
                    <button type="button" class="sub-cat-chip ${isSpActive ? 'active' : ''}" onclick="selectSpecificCategory(${safeSpArg})">
                        <span>${escapeHtml(sp.label)}</span>
                        <span class="sub-cat-count">${sp.productCount}</span>
                    </button>`;
            });

            specHtml += `</div>`;
            specBar.innerHTML = specHtml;
            specBar.classList.remove('d-none');
        } else {
            specBar.classList.add('d-none');
            specBar.innerHTML = '';
        }
    }

    if (breadcrumbEl) {
        const parts = [primaryNode.label];
        if (activeSubNode) parts.push(activeSubNode.label);
        if (storeState.activeSpecificCategory && activeSubNode?.children?.has(storeState.activeSpecificCategory)) {
            parts.push(activeSubNode.children.get(storeState.activeSpecificCategory).label);
        }
        breadcrumbEl.textContent = parts.join(' / ');
    }
}

function selectSubCategory(subName) {
    storeState.activeSubCategory = subName ? String(subName).trim() : null;
    storeState.activeSpecificCategory = null;
    storeState.activeCategory = storeState.activeSubCategory || storeState.activePrimaryCategory || 'الكل';
    renderSubCategoryBars();
    applyStoreFilters();
}

function selectSpecificCategory(specName) {
    storeState.activeSpecificCategory = specName ? String(specName).trim() : null;
    storeState.activeCategory = storeState.activeSpecificCategory || storeState.activeSubCategory || storeState.activePrimaryCategory || 'الكل';
    renderSubCategoryBars();
    applyStoreFilters();
}

function scrollCategoryBar(direction) {
    const slider = document.querySelector('.category-scroll-container');
    if (!slider) return;
    slider.scrollBy({ left: direction * 260, behavior: 'smooth' });
}

// تطبيق القسم النشط والبحث معاً دون تعارض
function applyStoreFilters() {
    const term = storeState.searchTerm.trim().toLowerCase();
    const activePrimary = storeState.activePrimaryCategory;
    const activeSub = storeState.activeSubCategory;
    const activeSpec = storeState.activeSpecificCategory;

    const filteredProducts = allProducts.filter(product => {
        const main = String(product.mainCategory || "").trim();
        const sub = String(product.subCategory || "").trim();
        const spec = String(product.Specificcategory || "").trim();

        let matchesCategory = true;
        if (activeSpec) {
            matchesCategory = (spec === activeSpec) && (!activeSub || sub === activeSub);
        } else if (activeSub) {
            matchesCategory = (sub === activeSub || spec === activeSub);
        } else if (activePrimary && activePrimary !== 'الكل') {
            matchesCategory = (main === activePrimary || sub === activePrimary || spec === activePrimary);
        }

        if (!matchesCategory) return false;

        if (term) {
            const hay = `${product.id || ""} ${product.name || ""} ${product.description || ""} ${main} ${sub} ${spec}`.toLowerCase();
            if (!hay.includes(term)) return false;
        }
        return true;
    });

    storeState.filteredProducts = filteredProducts;
    storeState.visibleLimit = STORE_PAGE_SIZE;
    renderVisibleStoreProducts();
}

function renderVisibleStoreProducts() {
    const total = storeState.filteredProducts.length;
    const visible = storeState.filteredProducts.slice(0, storeState.visibleLimit);
    renderProducts(visible, 'products-container');

    const wrap = document.getElementById('loadMoreProductsWrap');
    const countEl = document.getElementById('productsShowingCount');
    if (wrap) {
        if (visible.length < total) {
            wrap.classList.remove('d-none');
            if (countEl) {
                countEl.textContent = `يتم عرض ${visible.length} من أصل ${total} منتج`;
            }
        } else {
            wrap.classList.add('d-none');
        }
    }
}

function loadMoreProducts() {
    storeState.visibleLimit += STORE_PAGE_SIZE;
    renderVisibleStoreProducts();
}

// 3. دالة فلترة المنتجات 
function filterCategory(categoryName) {
    const targetCat = String(categoryName || 'الكل').trim() || 'الكل';

    if (targetCat === 'الكل') {
        storeState.activePrimaryCategory = 'الكل';
        storeState.activeSubCategory = null;
        storeState.activeSpecificCategory = null;
        storeState.activeCategory = 'الكل';
    } else if (categoryHierarchy.topMap.has(targetCat)) {
        storeState.activePrimaryCategory = targetCat;
        storeState.activeSubCategory = null;
        storeState.activeSpecificCategory = null;
        storeState.activeCategory = targetCat;
    } else if (categoryHierarchy.subToParent.has(targetCat)) {
        storeState.activePrimaryCategory = categoryHierarchy.subToParent.get(targetCat);
        storeState.activeSubCategory = targetCat;
        storeState.activeSpecificCategory = null;
        storeState.activeCategory = targetCat;
    } else if (categoryHierarchy.specToParents.has(targetCat)) {
        const parents = categoryHierarchy.specToParents.get(targetCat);
        storeState.activePrimaryCategory = parents.parentMain || parents.parentSub;
        storeState.activeSubCategory = parents.parentMain ? parents.parentSub : null;
        storeState.activeSpecificCategory = targetCat;
        storeState.activeCategory = targetCat;
    } else {
        storeState.activePrimaryCategory = targetCat;
        storeState.activeSubCategory = null;
        storeState.activeSpecificCategory = null;
        storeState.activeCategory = targetCat;
    }

    // أ. تلوين الزر النشط بالمطابقة التامة في الشريط الرئيسي
    const categoryButtons = document.querySelectorAll('.category-item');
    categoryButtons.forEach(btn => {
        const btnCat = btn.getAttribute('data-category');
        let isMatch = false;
        if (btnCat !== null) {
            isMatch = (btnCat === storeState.activePrimaryCategory);
        } else {
            const onclickAttr = btn.getAttribute('onclick') || "";
            const match = onclickAttr.match(/filterCategory\((['"])(.*?)\1\)/);
            isMatch = Boolean(match && match[2] === storeState.activePrimaryCategory);
        }
        btn.classList.toggle('active', isMatch);
        if (isMatch && typeof btn.scrollIntoView === 'function') {
            btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
        }
    });

    // ب. تحديث شريط الأقسام الفرعية وتطبيق الفلترة الموحدة
    renderSubCategoryBars();
    applyStoreFilters();
}

// فلترة ذكية لرابط "المعدات والأدوات" تدعم التسمية العربية أو الإنجليزية في ورقة Google Sheets
function filterToolsCategory() {
    const candidates = ['المعدات والأدوات', 'المعدات', 'الأدوات', 'tools', 'equipment'];
    let matchedCat = null;

    for (const p of allProducts) {
        const main = String(p.mainCategory || "").trim();
        const sub = String(p.subCategory || "").trim();
        if (candidates.includes(main.toLowerCase()) || candidates.includes(main)) {
            matchedCat = main;
            break;
        }
        if (candidates.includes(sub.toLowerCase()) || candidates.includes(sub)) {
            matchedCat = sub;
            break;
        }
    }

    if (matchedCat) {
        filterCategory(matchedCat);
    }
    const target = document.getElementById('modern-categories-target');
    if (target) target.scrollIntoView({ behavior: 'smooth' });
}

function getHighlightProducts(mode) {
    if (!Array.isArray(allProducts) || allProducts.length === 0) return [];
    const byId = new Map(allProducts.map(p => [String(p.id).trim(), p]));

    if (mode === 'new') {
        return [...allProducts].slice(-4).reverse();
    }

    if (mode === 'offers') {
        const offers = allProducts.filter(p => {
            const price = Number(p.price) || 0;
            const oldPrice = Number(p.oldPrice) || 0;
            return (oldPrice > price) || Boolean(String(p.badge || '').trim());
        });
        return offers.slice(0, 4);
    }

    // الوضع الافتراضي: الأكثر طلباً والترند (من الطلبات، أو الأعلى تقييماً كاحتياط)
    const combinedIds = [...new Set([
        ...(storeHighlights.trendingIds || []),
        ...(storeHighlights.bestSellerIds || [])
    ])];
    let list = combinedIds.map(id => byId.get(String(id).trim())).filter(Boolean);

    if (list.length === 0) {
        list = [...allProducts]
            .sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0));
    }
    return list.slice(0, 4);
}

function renderHighlightsSection() {
    const section = document.getElementById('storeHighlightsSection');
    if (!section || !allProducts || allProducts.length === 0) return;

    const list = getHighlightProducts(storeState.activeHighlight);
    if (list.length === 0) {
        const container = document.getElementById('highlights-container');
        if (container) {
            container.innerHTML = `<div class="col-12 text-center text-muted py-4">لا توجد منتجات في هذا القسم حالياً.</div>`;
        }
        section.classList.remove('d-none');
        return;
    }

    section.classList.remove('d-none');
    renderProducts(list, 'highlights-container');
}

function switchHighlightTab(mode, btnEl) {
    storeState.activeHighlight = mode || 'trending';
    const buttons = document.querySelectorAll('#highlightsTabGroup button[data-highlight]');
    buttons.forEach(b => {
        const isActive = b === btnEl || b.getAttribute('data-highlight') === storeState.activeHighlight;
        b.classList.toggle('btn-primary', isActive);
        b.classList.toggle('btn-outline-primary', !isActive);
        b.classList.toggle('active', isActive);
    });
    renderHighlightsSection();
}

// 4. تشغيل المتجر وإضافة ميزة "السحب بالماوس" ونظام البحث
document.addEventListener('DOMContentLoaded', () => {
    initStore(); // جلب المنتجات والتصنيفات

    // === كود السحب بالماوس والتمرير السلس لشريط الأقسام ===
    const slider = document.querySelector('.category-scroll-container');
    let isDown = false;
    let hasDragged = false;
    let startX;
    let scrollLeft;

    if (slider) {
        slider.style.cursor = 'grab';

        slider.addEventListener('mousedown', (e) => {
            isDown = true;
            hasDragged = false;
            slider.style.cursor = 'grabbing';
            slider.style.scrollBehavior = 'auto';
            startX = e.pageX - slider.offsetLeft;
            scrollLeft = slider.scrollLeft;
        });

        const stopDrag = () => {
            if (!isDown) return;
            isDown = false;
            slider.style.cursor = 'grab';
            slider.style.scrollBehavior = 'smooth';
        };

        slider.addEventListener('mouseleave', stopDrag);
        slider.addEventListener('mouseup', stopDrag);

        slider.addEventListener('mousemove', (e) => {
            if (!isDown) return;
            const x = e.pageX - slider.offsetLeft;
            if (Math.abs(x - startX) > 6) {
                hasDragged = true;
            }
            e.preventDefault();
            const walk = (x - startX) * 1.5;
            slider.scrollLeft = scrollLeft - walk;
        });

        slider.addEventListener('click', (e) => {
            if (hasDragged) {
                e.preventDefault();
                e.stopPropagation();
                hasDragged = false;
            }
        }, true);

        // تمرير أفقي سلس بعجلة الماوس على اللابتوب
        slider.addEventListener('wheel', (e) => {
            if (slider.scrollWidth <= slider.clientWidth) return;
            if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
                e.preventDefault();
                slider.scrollLeft -= e.deltaY;
            }
        }, { passive: false });
    }

    // === نظام البحث الذكي (Live Search) ===
    const searchInput = document.getElementById('searchInput');
    if (searchInput) {
        let searchTimer = null;
        searchInput.addEventListener('input', function(e) {
            storeState.searchTerm = e.target.value || '';
            clearTimeout(searchTimer);
            searchTimer = setTimeout(() => applyStoreFilters(), 200);
        });
    }

    // === إغلاق نافذة المنتج بالضغط على الخلفية أو زر Escape ===
    const productModalEl = document.getElementById('productModal');
    if (productModalEl) {
        productModalEl.addEventListener('click', (e) => {
            if (e.target === productModalEl) {
                closeProductModal();
            }
        });
    }
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            const modal = document.getElementById('productModal');
            if (modal && modal.classList.contains('active')) {
                closeProductModal();
            }
        }
    });
    
});

// ==========================================
// نظام نافذة تفاصيل المنتج (Modal & Tech Table)
// ==========================================

function openProductModal(productId) {
    // 1. البحث عن المنتج في المصفوفة
    const product = allProducts.find(p => String(p.id).trim() === String(productId).trim());
    if (!product) return;

    // 2. السحر: تحويل النص إلى جدول (Technical_Table)
    let techTableHTML = '';
    // افترض أن اسم العمود في جوجل شيت هو tech_spec أو Technical_Table
    const techData = product.Technical_Table || product.tech_spec; 
    
    if (techData) {
        // نفصل النص بعلامة |
        const rows = techData.split('|'); 
        techTableHTML = `
        <div class="tech-table-wrapper">
            <h6 class="fw-bold mb-3"><i class="fas fa-cogs text-primary"></i> المواصفات التقنية</h6>
            <table class="tech-table">
                <tbody>`;
        
        // نمر على كل صف ونفصله عند أول علامة :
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

    // 3. بناء محتوى النافذة (HTML)
    const modalBody = document.getElementById('modalBodyContent');
    const isOutOfStock = Number(product.stock) <= 0;
    const categoryLabel = product.subCategory || product.mainCategory || product.category || 'عام';
    const currencySymbol = getCurrencySymbol();
    const jsId = typeof escapeJsArg === 'function'
        ? escapeJsArg(product.id)
        : escapeHtml(JSON.stringify(String(product.id ?? '')));
    const safeName = escapeHtml(product.name || 'منتج بدون اسم');
    const fallbackImg = (typeof STORE_PLACEHOLDER_IMAGE !== 'undefined') ? STORE_PLACEHOLDER_IMAGE : '';
    const safeImage = escapeHtml(
        typeof sanitizeImageUrl === 'function'
            ? sanitizeImageUrl(product.image, fallbackImg)
            : (product.image || fallbackImg)
    );
    const safeDesc = escapeHtml(product.description || 'لا يتوفر وصف مفصل لهذا المنتج حالياً.');
    const oldPriceHtml = product.oldPrice
        ? `<span class="pt-modal-old-price">${escapeHtml(product.oldPrice)} ${escapeHtml(currencySymbol)}</span>`
        : '';
    const badgeHtml = product.badge
        ? `<span class="badge bg-danger rounded-pill px-3 py-2">${escapeHtml(product.badge)}</span>`
        : '';
    
    modalBody.innerHTML = `
        <div class="pt-modal-handle d-md-none" aria-hidden="true"><span></span></div>
        <div class="row g-0">
            <div class="col-md-5 pt-modal-image-pane">
                ${badgeHtml ? `<div class="pt-modal-badge-pos">${badgeHtml}</div>` : ''}
                <img src="${safeImage}" class="img-fluid pt-modal-img" alt="${safeName}" onerror="this.onerror=null;this.src='${escapeHtml(fallbackImg)}';">
            </div>
            
            <div class="col-md-7 pt-modal-info-pane d-flex flex-column">
                <div class="d-flex align-items-center flex-wrap gap-2 mb-2">
                    <span class="pt-modal-cat-pill">${escapeHtml(categoryLabel)}</span>
                    ${isOutOfStock
                        ? '<span class="pt-modal-stock-pill out"><i class="fas fa-times-circle me-1"></i> نفدت الكمية</span>'
                        : '<span class="pt-modal-stock-pill in"><i class="fas fa-check-circle me-1"></i> متوفر في المخزون</span>'}
                </div>
                
                <h3 class="pt-modal-title mb-2">${safeName}</h3>

                <div class="pt-modal-price-row mb-3">
                    <span class="pt-modal-price">${escapeHtml(product.price || 0)} <small>${escapeHtml(currencySymbol)}</small></span>
                    ${oldPriceHtml}
                </div>
                
                <p class="pt-modal-desc mb-3">
                    ${safeDesc}
                </p>

                ${techTableHTML}
                
                <div class="pt-modal-actions mt-auto pt-3">
                    <button class="btn ${isOutOfStock ? 'btn-secondary disabled' : 'btn-primary pt-modal-add-btn'} flex-grow-1 rounded-pill fw-bold" 
                            ${isOutOfStock ? '' : `onclick="addToCart(${jsId})"`}>
                        <i class="fas fa-cart-plus me-2"></i> ${isOutOfStock ? 'غير متوفر' : 'أضف للسلة'}
                    </button>

                    <a href="product.html?id=${encodeURIComponent(String(product.id ?? ''))}" class="btn btn-outline-primary pt-modal-sec-btn rounded-pill fw-bold" title="فتح صفحة المنتج">
                        <i class="fas fa-external-link-alt me-1"></i> التفاصيل الكاملة
                    </a>
                    
                    <button class="btn btn-outline-secondary pt-modal-share-btn rounded-pill" 
                            onclick="shareProductById(${jsId})" title="مشاركة المنتج" aria-label="مشاركة المنتج">
                        <i class="fas fa-share-alt"></i>
                    </button>
                </div>
            </div>
        </div>
    `;

    // 4. إظهار النافذة ومنع خلفية الموقع من التمرير (Scroll)
    document.getElementById('productModal').classList.add('active');
    document.body.style.overflow = 'hidden'; 
}

function closeProductModal() {
    document.getElementById('productModal').classList.remove('active');
    document.body.style.overflow = ''; // إعادة التمرير للموقع
}

function shareProductById(productId) {
    const product = allProducts.find(p => p.id == productId);
    if (!product) return;
    shareProduct(product.name, product.price, product.id);
}

// دالة المشاركة الذكية (تدعم الجوال والكمبيوتر وتنشئ رابطاً مباشراً لصفحة المنتج)
function shareProduct(name, price, productId) {
    const shareText = `🔥 شوف هالمنتج الرهيب: ${name}\n💰 السعر: ${price} ${getCurrencyLabel()}!\nمتوفر الآن في متجر Power Tech:\n`;
    const storeUrl = (productId !== undefined && productId !== null && productId !== "")
        ? new URL(`product.html?id=${encodeURIComponent(String(productId))}`, window.location.href).toString()
        : window.location.href;

    smartShare({
        title: name,
        text: shareText,
        url: storeUrl,
        successMessage: "تم نسخ رابط وتفاصيل المنتج للحافظة! ✅"
    });
}
