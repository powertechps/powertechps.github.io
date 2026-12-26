// ============================================================
// partner.js - بوابة الفرق الطلابية لمتابعة المشتريات والنقاط
// ============================================================

document.addEventListener("DOMContentLoaded", () => {
    const form = document.getElementById("partnerLoginForm");
    if (form) {
        form.addEventListener("submit", handlePartnerLogin);
    }
});

async function handlePartnerLogin(e) {
    e.preventDefault();
    const code = document.getElementById("partnerCodeInput").value.trim().toUpperCase();
    const teamPin = document.getElementById("partnerPinInput").value.trim();
    const errBox = document.getElementById("partnerLoginError");
    const btn = document.getElementById("btnPartnerLogin");
    const oldHtml = btn.innerHTML;

    errBox.classList.add("d-none");
    const endpoint = typeof getStoreApiUrl === "function" ? getStoreApiUrl() : "";
    if (!endpoint) {
        errBox.textContent = "رابط API غير مهيأ في الإعدادات.";
        errBox.classList.remove("d-none");
        return;
    }

    btn.disabled = true;
    btn.innerHTML = `<span class="spinner-border spinner-border-sm me-2"></span> جاري التحقق...`;

    try {
        const res = await fetch(endpoint, {
            method: "POST",
            redirect: "follow",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify({
                action: "partnerStats",
                code: code,
                teamPin: teamPin
            })
        });

        const data = await res.json();
        if (!data || data.ok === false) {
            errBox.textContent = (data && data.error) || "تعذر تسجيل الدخول.";
            errBox.classList.remove("d-none");
            return;
        }

        renderPartnerDashboard(data);
    } catch (err) {
        errBox.textContent = "حدث خطأ في الاتصال بالخادم.";
        errBox.classList.remove("d-none");
    } finally {
        btn.disabled = false;
        btn.innerHTML = oldHtml;
    }
}

function renderPartnerDashboard(data) {
    document.getElementById("partnerLoginCard").classList.add("d-none");
    document.getElementById("partnerDashboardCard").classList.remove("d-none");

    const currency = getCurrencySymbol();
    document.getElementById("partnerCodeBadge").textContent = `${data.code} (${data.active ? "مفعل" : "معطل"})`;
    document.getElementById("partnerTeamTitle").textContent = data.teamName || data.code;
    document.getElementById("statOrdersCount").textContent = data.ordersCount || 0;
    const totalPts = Number(data.totalPoints) || 0;
    const earnedMoney = Number(data.earnedMoney) || 0;
    const ptsPerCur = Number(data.pointsPerCurrency) || 0;
    document.getElementById("statTotalPoints").textContent = ptsPerCur > 0
        ? `${totalPts} (${earnedMoney.toFixed(2)} ${currency})`
        : `${totalPts}`;
    document.getElementById("statDiscountPct").textContent = `${data.discountPercent || 0}%`;
    document.getElementById("statTotalSales").textContent = `${(Number(data.totalSales) || 0).toFixed(2)} ${currency}`;

    const tbody = document.getElementById("partnerOrdersBody");
    const orders = Array.isArray(data.recentOrders) ? data.recentOrders : [];
    if (orders.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4" class="text-center text-muted py-4">لا توجد طلبات مسجلة بهذا الكود حتى الآن.</td></tr>`;
        return;
    }

    tbody.innerHTML = orders.map(o => {
        const d = o.createdAt ? new Date(o.createdAt) : null;
        const dateStr = d && !isNaN(d.getTime()) ? d.toLocaleDateString("ar-EG") : "-";
        return `
        <tr>
            <td class="font-monospace small fw-bold">${escapeHtml(o.orderId)}</td>
            <td class="small text-muted">${escapeHtml(dateStr)}</td>
            <td class="fw-bold text-primary">${(Number(o.totalAmount) || 0).toFixed(2)} ${escapeHtml(o.currency || currency)}</td>
            <td><span class="badge bg-light text-dark border">${escapeHtml(o.status || "جديد")}</span></td>
        </tr>`;
    }).join("");
}

function logoutPartner() {
    document.getElementById("partnerPinInput").value = "";
    document.getElementById("partnerDashboardCard").classList.add("d-none");
    document.getElementById("partnerLoginCard").classList.remove("d-none");
}
