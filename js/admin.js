/* Global India Education — Counselor Admin Dashboard */
(function () {
  let currentEnquiries = [];
  let activeEnquiryId = null;

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function statusClass(status) {
    return "status-" + String(status || "new").toLowerCase().replace(/[^a-z0-9]+/g, "-");
  }

  function toast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove("show"), 3200);
  }

  const loginView = document.getElementById("loginView");
  const dashboardView = document.getElementById("dashboardView");
  const logoutBtn = document.getElementById("logoutBtn");

  function showDashboard(user) {
    loginView.classList.add("hidden");
    dashboardView.classList.remove("hidden");
    logoutBtn.classList.remove("hidden");
    document.getElementById("adminUserLabel").textContent = user || "Mr. Karn";
    loadEnquiries();
  }

  function showLogin() {
    loginView.classList.remove("hidden");
    dashboardView.classList.add("hidden");
    logoutBtn.classList.add("hidden");
  }

  async function checkSession() {
    if (!window.GIE_API.getToken()) {
      showLogin();
      return;
    }
    try {
      const me = await window.GIE_API.adminMe();
      showDashboard(me.user);
    } catch (_) {
      window.GIE_API.setToken("", "");
      showLogin();
    }
  }

  document.getElementById("loginForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const alertBox = document.getElementById("loginAlert");
    alertBox.className = "hidden";
    const username = document.getElementById("adminEmail").value.trim();
    const password = document.getElementById("adminPassword").value;
    try {
      const res = await window.GIE_API.adminLogin(username, password);
      toast("Signed in successfully");
      showDashboard(res.user);
    } catch (err) {
      alertBox.className = "alert alert-error";
      alertBox.textContent = err.message || "Invalid credentials.";
    }
  });

  logoutBtn?.addEventListener("click", async () => {
    await window.GIE_API.adminLogout();
    toast("Signed out");
    showLogin();
  });

  function currentFilterParams() {
    return {
      q: document.getElementById("adminSearch").value.trim(),
      status: document.getElementById("filterStatus").value,
      mode: document.getElementById("filterMode").value,
      loan: document.getElementById("filterLoan").checked ? "1" : "",
    };
  }

  async function loadEnquiries() {
    try {
      const res = await window.GIE_API.adminList(currentFilterParams());
      currentEnquiries = res.enquiries || [];
      renderStats(res.stats || {});
      renderTable(currentEnquiries);
    } catch (err) {
      if (err.status === 401) {
        window.GIE_API.setToken("", "");
        showLogin();
        return;
      }
      toast(err.message || "Failed to load enquiries");
    }
  }

  function renderStats(s) {
    document.getElementById("statsGrid").innerHTML = `
      <div class="stat-card"><span>Total Enquiries</span><strong>${s.total ?? 0}</strong><small>${s.today ?? 0} received today</small></div>
      <div class="stat-card"><span>New / Uncontacted</span><strong style="color:#1E40AF;">${s.new ?? 0}</strong><small>${s.scheduled ?? 0} counseling scheduled</small></div>
      <div class="stat-card"><span>Confirmed Admissions</span><strong style="color:#065F46;">${s.confirmed ?? 0}</strong><small>${s.pending_docs ?? 0} documents pending</small></div>
      <div class="stat-card"><span>Loan &amp; Online</span><strong style="color:#92400E;">${s.loan ?? 0}</strong><small>${s.online ?? 0} online degree leads</small></div>
    `;
  }

  function renderTable(list) {
    const tbody = document.getElementById("enquiriesTableBody");
    document.getElementById("resultCount").textContent = `${list.length} enquir${list.length === 1 ? "y" : "ies"}`;
    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="7" class="empty-state">No enquiries match your current filters.</td></tr>`;
      return;
    }
    tbody.innerHTML = list
      .map(
        (r) => `
          <tr>
            <td><span class="ref-code">${esc(r.ref_id)}</span></td>
            <td>
              <strong>${esc(r.full_name)}</strong>${r.gender ? ` <span class="badge badge-slate" style="font-size:10.5px;padding:2px 7px;">${esc(r.gender)}</span>` : ""}<br />
              <small style="color:var(--ink-light);">+91-${esc(r.phone)}</small>
            </td>
            <td>
              <strong style="font-size:13.5px;">${esc(r.course)}</strong><br />
              <small style="color:var(--ink-light);">${esc(r.study_mode)}${r.loan_required ? " • <span style='color:#92400E;font-weight:700;'>Loan</span>" : ""}</small>
            </td>
            <td>${esc([r.city, r.state].filter(Boolean).join(", ") || "—")}</td>
            <td><span class="status-badge ${statusClass(r.status)}">${esc(r.status)}</span></td>
            <td style="font-size:12.5px;color:var(--ink-light);white-space:nowrap;">${esc((r.created_at || "").slice(0, 16))}</td>
            <td>
              <button type="button" class="btn btn-outline btn-sm" data-manage-id="${r.id}">Manage</button>
            </td>
          </tr>
        `
      )
      .join("");

    tbody.querySelectorAll("[data-manage-id]").forEach((btn) => {
      btn.addEventListener("click", () => openDrawer(Number(btn.dataset.manageId)));
    });
  }

  async function openDrawer(id) {
    activeEnquiryId = id;
    const drawer = document.getElementById("detailDrawer");
    const body = document.getElementById("drawerBody");
    body.innerHTML = `<p style="color:var(--ink-light);">Loading enquiry details...</p>`;
    drawer.classList.add("open");

    try {
      const res = await window.GIE_API.adminDetail(id);
      const r = res.enquiry;
      const timeline = res.timeline || [];
      const waText = encodeURIComponent(`Hello ${r.full_name}, this is Mr. Karn from Global India Education regarding your enquiry ${r.ref_id} for ${r.course}.`);

      body.innerHTML = `
        <span class="ref-code">${esc(r.ref_id)}</span>
        <h2 style="font-size:22px;margin-top:8px;">${esc(r.full_name)}</h2>
        <p style="font-size:13.5px;color:var(--ink-muted);margin-bottom:14px;">Submitted via ${esc(r.source)} on ${esc(r.created_at)}</p>

        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:18px;">
          <a href="tel:+91${esc(r.phone)}" class="btn btn-primary btn-sm">Call +91-${esc(r.phone)}</a>
          <a href="https://wa.me/91${esc(r.phone)}?text=${waText}" target="_blank" rel="noopener" class="btn btn-whatsapp btn-sm">WhatsApp</a>
          ${r.email ? `<a href="mailto:${esc(r.email)}" class="btn btn-outline btn-sm">Email</a>` : ""}
        </div>

        <div class="detail-grid" style="margin-bottom:18px;">
          <div class="detail-item"><small>Course</small><strong>${esc(r.course)}</strong></div>
          <div class="detail-item"><small>Gender</small><strong>${esc(r.gender || "—")}</strong></div>
          <div class="detail-item"><small>Study Mode</small><strong>${esc(r.study_mode)}</strong></div>
          <div class="detail-item"><small>Location</small><strong>${esc([r.city, r.state].filter(Boolean).join(", ") || "—")}</strong></div>
          <div class="detail-item"><small>Qualification</small><strong>${esc(r.qualification || "—")} ${r.percentage ? `(${esc(r.percentage)})` : ""}</strong></div>
          <div class="detail-item"><small>Loan Required</small><strong>${r.loan_required ? "Yes — Needs Guidance" : "No"}</strong></div>
          <div class="detail-item"><small>Best Time / Contact</small><strong>${esc(r.preferred_contact)} ${r.preferred_time ? `• ${esc(r.preferred_time)}` : ""}</strong></div>
        </div>

        ${r.message ? `<div class="alert alert-info" style="font-size:13.5px;"><div><strong>Student Message:</strong> ${esc(r.message)}</div></div>` : ""}

        <form id="updateEnquiryForm" style="margin-top:16px;padding-top:16px;border-top:1px solid var(--border);">
          <h4 style="font-size:15px;margin-bottom:12px;">Update Status &amp; Counselor Notes</h4>
          <div class="form-grid">
            <div class="field">
              <label for="u_status">Status</label>
              <select class="select" id="u_status">
                ${window.GIE_API.statuses.map((st) => `<option ${st === r.status ? "selected" : ""}>${esc(st)}</option>`).join("")}
              </select>
            </div>
            <div class="field">
              <label for="u_followup">Follow-Up Date</label>
              <input class="input" id="u_followup" type="date" value="${esc(r.follow_up_date || "")}" />
            </div>
            <div class="field col-span-2">
              <label for="u_notes">Internal Counselor Notes</label>
              <textarea class="textarea" id="u_notes" style="min-height:80px;">${esc(r.counselor_notes || "")}</textarea>
            </div>
            <div class="field col-span-2">
              <label for="u_tnote">Public Timeline Update (visible to student when tracking)</label>
              <input class="input" id="u_tnote" type="text" placeholder="e.g. Counseling call completed. Shortlisted 3 B.Tech colleges." />
            </div>
          </div>
          <div style="display:flex;gap:10px;justify-content:space-between;margin-top:16px;flex-wrap:wrap;">
            <button type="submit" class="btn btn-gold">Save Update</button>
            <button type="button" class="btn btn-danger btn-sm" id="deleteEnquiryBtn">Delete Enquiry</button>
          </div>
        </form>

        <div style="margin-top:22px;padding-top:18px;border-top:1px solid var(--border);">
          <h4 style="font-size:15px;margin-bottom:12px;">Activity Timeline</h4>
          <div class="timeline">
            ${timeline
              .map(
                (t) => `
                  <div class="timeline-item">
                    <span class="timeline-dot"></span>
                    <strong>${esc(t.status)}</strong>
                    <p>${esc(t.note)}</p>
                    <time>${esc(t.created_at)} • ${esc(t.actor)}</time>
                  </div>
                `
              )
              .join("")}
          </div>
        </div>
      `;

      document.getElementById("updateEnquiryForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
          await window.GIE_API.adminUpdate(activeEnquiryId, {
            status: document.getElementById("u_status").value,
            follow_up_date: document.getElementById("u_followup").value,
            counselor_notes: document.getElementById("u_notes").value,
            timeline_note: document.getElementById("u_tnote").value,
          });
          toast("Enquiry updated!");
          loadEnquiries();
          openDrawer(activeEnquiryId);
        } catch (err) {
          toast(err.message || "Update failed");
        }
      });

      document.getElementById("deleteEnquiryBtn").addEventListener("click", async () => {
        if (!confirm(`Delete enquiry ${r.ref_id} permanently?`)) return;
        try {
          await window.GIE_API.adminDelete(activeEnquiryId);
          drawer.classList.remove("open");
          toast(`Deleted ${r.ref_id}`);
          loadEnquiries();
        } catch (err) {
          toast(err.message || "Delete failed");
        }
      });
    } catch (err) {
      body.innerHTML = `<div class="alert alert-error">${esc(err.message || "Unable to load enquiry")}</div>`;
    }
  }

  document.getElementById("closeDrawerBtn")?.addEventListener("click", () => {
    document.getElementById("detailDrawer").classList.remove("open");
  });
  document.getElementById("detailDrawer")?.addEventListener("click", (e) => {
    if (e.target.id === "detailDrawer") e.target.classList.remove("open");
  });

  // Filters & actions
  let searchTimer;
  document.getElementById("adminSearch")?.addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(loadEnquiries, 220);
  });
  document.getElementById("filterStatus")?.addEventListener("change", loadEnquiries);
  document.getElementById("filterMode")?.addEventListener("change", loadEnquiries);
  document.getElementById("filterLoan")?.addEventListener("change", loadEnquiries);
  document.getElementById("refreshBtn")?.addEventListener("click", loadEnquiries);

  document.getElementById("exportCsvBtn")?.addEventListener("click", () => {
    if (window.GIE_API.mode === "local") {
      // Client-side CSV export in offline demo mode
      const headers = ["Ref ID", "Name", "Gender", "Phone", "Email", "City", "State", "Course", "Mode", "Status", "Loan", "Created"];
      const rows = currentEnquiries.map((r) => [
        r.ref_id, r.full_name, r.gender || "", r.phone, r.email, r.city, r.state, r.course, r.study_mode, r.status, r.loan_required ? "Yes" : "No", r.created_at,
      ]);
      const csv = [headers, ...rows].map((row) => row.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "gie-enquiries.csv";
      a.click();
      URL.revokeObjectURL(url);
      toast("CSV exported");
      return;
    }
    window.location.href = window.GIE_API.exportUrl(currentFilterParams());
  });

  checkSession();
})();

