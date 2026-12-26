// ==========================================
// ملف ui.js - موظف العرض (يقرأ البيانات الحقيقية من جوجل شيت)
// ==========================================

function renderProducts(products, targetContainerId = 'products-container') {
    const container = document.getElementById(targetContainerId);
    if (!container) return; 

    // حالة عدم وجود منتجات
    if (!products || products.length === 0) {
        container.innerHTML = `
            <div class="col-12 text-center my-5">
                <i class="fas fa-box-open fa-3x text-muted mb-3"></i>
                <h4 class="text-muted">عذراً، لا توجد منتجات في هذا القسم حالياً.</h4>
            </div>`;
        return;
    }

    let htmlContent = '';
    const currencySymbol = getCurrencySymbol();
    const currencyLabel = getCurrencyLabel();

    products.forEach(product => {
        const jsId = typeof escapeJsArg === 'function'
            ? escapeJsArg(product.id)
            : escapeHtml(JSON.stringify(String(product.id ?? '')));
        const safeName = escapeHtml(product.name || 'منتج بدون اسم');
        const safeDesc = escapeHtml(product.description || 'لا يوجد وصف متاح.');
        const safeCategory = escapeHtml(product.subCategory || product.mainCategory || product.category || 'عام');
        const fallbackImg = (typeof STORE_PLACEHOLDER_IMAGE !== 'undefined') ? STORE_PLACEHOLDER_IMAGE : '';
        const safeImage = escapeHtml(
            typeof sanitizeImageUrl === 'function'
                ? sanitizeImageUrl(product.image, fallbackImg)
                : (product.image || fallbackImg)
        );

        // 1. التحقق من الكمية (Stock)
        const isOutOfStock = Number(product.stock) <= 0;
        const btnTitle = isOutOfStock ? 'نفذت الكمية' : 'إضافة للسلة';
        const btnStyle = isOutOfStock ? 'background-color: #a4b0be; cursor: not-allowed; box-shadow: none; transform: none;' : '';
        const icon = isOutOfStock ? '<i class="fas fa-ban"></i>' : '<i class="fas fa-shopping-cart"></i>';
        const disableAttr = isOutOfStock ? 'disabled' : '';

        // 2. قراءة الشارة (Badge)
        const badgeHTML = product.badge ? `<span class="pro-discount-badge">${escapeHtml(product.badge)}</span>` : '';

        // 3. قراءة السعر القديم (Old Price)
        const oldPriceHTML = product.oldPrice ? `<span class="pro-old-price">${escapeHtml(product.oldPrice)} ${escapeHtml(currencySymbol)}</span>` : '';

        // 4. قراءة التقييم ورسم النجوم حسب القيمة الفعلية (0 إلى 5)
        let ratingHTML = '';
        const parsedRating = Number(product.rating);
        if (product.rating !== "" && product.rating !== null && product.rating !== undefined && Number.isFinite(parsedRating) && parsedRating > 0) {
            const clampedRating = Math.min(5, Math.max(0, parsedRating));
            const fullStars = Math.floor(clampedRating);
            const hasHalf = (clampedRating - fullStars) >= 0.25 && (clampedRating - fullStars) < 0.75;
            const roundedFull = (clampedRating - fullStars) >= 0.75 ? fullStars + 1 : fullStars;
            const emptyStars = Math.max(0, 5 - roundedFull - (hasHalf ? 1 : 0));

            let starsMarkup = '';
            for (let i = 0; i < roundedFull; i++) starsMarkup += '<i class="fas fa-star"></i>';
            if (hasHalf) starsMarkup += '<i class="fas fa-star-half-alt"></i>';
            for (let i = 0; i < emptyStars; i++) starsMarkup += '<i class="far fa-star"></i>';

            ratingHTML = `
                <div class="pro-rating">
                    ${starsMarkup}
                    <span class="rating-count">(${escapeHtml(clampedRating)})</span>
                </div>
            `;
        }

        // 5. بناء بطاقة المنتج 
        htmlContent += `
        <div class="col-6 col-md-4 col-lg-4 col-xl-3 mb-3 mb-md-4"> 
            <div class="pro-product-card ${isOutOfStock ? 'is-out-of-stock' : ''}">
                
                <div class="pro-card-image-wrapper" onclick="openProductModal(${jsId})" role="button" tabindex="0" style="cursor: pointer;" title="عرض التفاصيل">
                    ${badgeHTML} <span class="pro-category-badge">${safeCategory}</span>
                    <img src="${safeImage}" loading="lazy" alt="${safeName}" onerror="this.onerror=null;this.src='${escapeHtml(fallbackImg)}';">
                    <span class="pro-quick-view-pill d-none d-md-inline-flex"><i class="fas fa-eye me-1"></i> معاينة سريعة</span>
                </div>
                
                <div class="pro-card-body">
                    ${ratingHTML} 
                    
                    <h5 class="pro-product-title" onclick="openProductModal(${jsId})" role="button" tabindex="0" style="cursor: pointer;" title="عرض التفاصيل">
                        ${safeName}
                    </h5>
                    
                    <p class="pro-product-desc">${safeDesc}</p>
                    
                    <div class="pro-card-footer">
                        <div class="pro-price-group">
                            <div class="pro-price">
                                ${escapeHtml(product.price || 0)} <span>${escapeHtml(currencyLabel)}</span>
                            </div>
                            ${oldPriceHTML} 
                        </div>
                            
                        <button class="pro-add-btn" title="${btnTitle}" style="${btnStyle}" ${disableAttr} onclick="addToCart(${jsId})">
                            ${icon}
                        </button>
                    </div>
                </div>
                
            </div>
        </div>
        `;
    });
    
    container.innerHTML = htmlContent;
}