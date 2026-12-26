// ============================================================
// admin-coupons.js - إدارة أكواد الخصم ونقاط الفرق الطلابية
// ============================================================

function initCouponsModule() {
    document.getElementById("couponEditorForm")?.addEventListener("submit", handleCouponFormSubmit);
}

function isCouponActive(val) {
    if (val === false) return false;
    const normalized = String(val ?? "").trim().toLowerCase();
    return normalized !== "false" && normalized !== "0" && normalized !== "no" && normalized !== "";
}

function renderCouponsTable() {
    const tbody = document.getElementById("couponsTableBody");
    if (!tbody) return;

    const coupons = Array.isArray(adminState.coupons) ? adminState.coupons : [];
    if (coupons.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="7" class="text-center py-5 text-muted">
                    <i class="fas fa-ticket-alt fa-2x mb-2 d-block"></i>
                    لا توجد أكواد خصم بعد. اضغط «إضافة كود خصم» للبدء.
                </td>
            </tr>`;
        return;
    }

    tbody.innerHTML = coupons.map(c => {
        const code = String(c.code || "").trim().toUpperCase();
        const isActive = isCouponActive(c.active);
        const ordersCount = adminState.orders.filter(o =>
            String(o.couponCode || "").trim().toUpperCase() === code && String(o.status || "").trim() !== "ملغي"
        ).length;
        const pointsPerOrder = Math.max(0, Number(c.pointsPerOrder) || 0);
        const totalPoints = ordersCount * pointsPerOrder;

        return `
        <tr>
            <td><span class="badge bg-primary bg-opacity-10 text-primary font-monospace fs-6">${escapeHtml(code)}</span></td>
            <td class="fw-bold small">${escapeHtml(c.teamName || "-")}</td>
            <td><span class="badge bg-success bg-opacity-10 text-success">${Number(c.discountPercent) || 0}%</span></td>
            <td class="small">${pointsPerOrder} نقطة / طلب</td>
            <td class="small fw-bold">${ordersCount} طلب (${totalPoints} نقطة)</td>
            <td>
                <span class="badge ${isActive ? "bg-success" : "bg-secondary"}">${isActive ? "مفعل" : "معطل"}</span>
            </td>
            <td class="text-center text-nowrap">
                <button type="button" class="btn btn-sm btn-outline-primary rounded-pill" onclick="openCouponForm(${jsArg(code)})" title="تعديل">
                    <i class="fas fa-pen"></i>
                </button>
                <button type="button" class="btn btn-sm btn-outline-danger rounded-pill" onclick="confirmDeleteCoupon(${jsArg(code)})" title="حذف">
                    <i class="fas fa-trash"></i>
                </button>
            </td>
        </tr>`;
    }).join("");
}

function openCouponForm(code = null) {
    const existing = code
        ? adminState.coupons.find(c => String(c.code || "").trim().toUpperCase() === String(code).trim().toUpperCase())
        : null;
    const isEdit = Boolean(existing);

    document.getElementById("couponModalTitle").textContent = isEdit ? `تعديل الكود: ${existing.code}` : "إضافة كود خصم جديد";
    document.getElementById("couponOriginalCode").value = isEdit ? existing.code : "";
    document.getElementById("couponCode").value = isEdit ? existing.code : "";
    document.getElementById("couponTeamName").value = isEdit ? (existing.teamName || "") : "";
    document.getElementById("couponTeamPin").value = isEdit ? (existing.teamPin || "") : "";
    document.getElementById("couponDiscountPct").value = isEdit ? (existing.discountPercent ?? 10) : 10;
    document.getElementById("couponPointsPerOrder").value = isEdit ? (existing.pointsPerOrder ?? 10) : 10;
    document.getElementById("couponPointsPerCurrency").value = isEdit ? (existing.pointsPerCurrency ?? 10) : 10;
    document.getElementById("couponMaxUses").value = isEdit ? (existing.maxUses ?? 0) : 0;
    document.getElementById("couponApplicableProducts").value = isEdit ? (existing.applicableProductIds || "") : "";
    document.getElementById("couponActive").checked = isEdit ? isCouponActive(existing.active) : true;

    const searchEl = document.getElementById("couponProductSearch");
    if (searchEl) searchEl.value = "";
    renderCouponProductPicker();

    bootstrap.Modal.getOrCreateInstance(document.getElementById("couponEditorModal")).show();
}

function getCouponSelectedProductIds() {
    const raw = document.getElementById("couponApplicableProducts")?.value || "";
    return raw.split(/[\s,،]+/).map(s => s.trim()).filter(Boolean);
}

function renderCouponProductPicker() {
    const container = document.getElementById("couponProductChecklist");
    if (!container) return;

    const q = (document.getElementById("couponProductSearch")?.value || "").trim().toLowerCase();
    const selected = new Set(getCouponSelectedProductIds().map(id => id.toLowerCase()));

    const items = [];
    (adminState.products || []).forEach(p => {
        items.push({ id: String(p.id || "").trim(), name: String(p.name || "").trim(), type: "منتج" });
    });
    (adminState.kits || []).forEach(k => {
        items.push({ id: String(k.kitId || "").trim(), name: String(k.name || "").trim(), type: "حقيبة" });
    });

    const filtered = items.filter(it =>
        it.id && (!q || it.name.toLowerCase().includes(q) || it.id.toLowerCase().includes(q))
    );

    if (filtered.length === 0) {
        container.innerHTML = `<div class="text-muted small text-center py-2">لا توجد منتجات مطابقة.</div>`;
        return;
    }

    container.innerHTML = filtered.slice(0, 60).map(it => {
        const checked = selected.has(it.id.toLowerCase()) ? "checked" : "";
        return `<label class="d-flex align-items-center gap-2 py-1 px-2 rounded hover-bg-white small" style="cursor:pointer;">
            <input type="checkbox" class="form-check-input m-0" value="${escapeHtml(it.id)}" ${checked} onchange="toggleCouponProductSelection(this)">
            <span class="badge bg-secondary-subtle text-dark">${it.type}</span>
            <span class="fw-semibold">${escapeHtml(it.name)}</span>
            <span class="text-muted ms-auto" dir="ltr">#${escapeHtml(it.id)}</span>
        </label>`;
    }).join("");
}

function filterCouponProductPicker() {
    renderCouponProductPicker();
}

function toggleCouponProductSelection(checkbox) {
    const id = String(checkbox.value || "").trim();
    if (!id) return;
    let current = getCouponSelectedProductIds();
    if (checkbox.checked) {
        if (!current.some(x => x.toLowerCase() === id.toLowerCase())) {
            current.push(id);
        }
    } else {
        current = current.filter(x => x.toLowerCase() !== id.toLowerCase());
    }
    document.getElementById("couponApplicableProducts").value = current.join(", ");
}

async function handleCouponFormSubmit(e) {
    e.preventDefault();
    const couponPayload = {
        originalCode: document.getElementById("couponOriginalCode").value.trim(),
        code: document.getElementById("couponCode").value.trim().toUpperCase(),
        teamName: document.getElementById("couponTeamName").value.trim(),
        teamPin: document.getElementById("couponTeamPin").value.trim(),
        discountPercent: Number(document.getElementById("couponDiscountPct").value || 0),
        pointsPerOrder: Number(document.getElementById("couponPointsPerOrder").value || 0),
        pointsPerCurrency: Number(document.getElementById("couponPointsPerCurrency")?.value || 0),
        maxUses: parseInt(document.getElementById("couponMaxUses")?.value || "0", 10) || 0,
        applicableProductIds: document.getElementById("couponApplicableProducts").value.trim(),
        active: document.getElementById("couponActive").checked
    };

    const btn = document.getElementById("btnSaveCoupon");
    const oldHtml = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<span class="spinner-border spinner-border-sm me-1"></span> جاري الحفظ...`;

    try {
        await apiPost("upsertCoupon", { coupon: couponPayload });
        showAdminToast("تم حفظ كود الخصم بنجاح", "success");
        bootstrap.Modal.getOrCreateInstance(document.getElementById("couponEditorModal")).hide();
        await syncAllDashboardData(true);
    } catch (err) {
        showAdminToast(err.message, "error");
    } finally {
        btn.disabled = false;
        btn.innerHTML = oldHtml;
    }
}

function confirmDeleteCoupon(code) {
    openConfirmDelete(`هل أنت متأكد من حذف كود الخصم "${code}"؟`, async () => {
        try {
            await apiPost("deleteCoupon", { code });
            showAdminToast("تم حذف كود الخصم", "success");
            await syncAllDashboardData(true);
        } catch (err) {
            showAdminToast("فشل الحذف: " + err.message, "error");
        }
    });
}
