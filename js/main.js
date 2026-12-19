/* Global India Education — Home Page Interactivity */
(function () {
  const { regularCourses, onlineCourses, faqs } = window.GIE_DATA;
  let activeTab = "regular";
  let activeCategory = "All";

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function toast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove("show"), 3200);
  }

  // Mobile navigation
  const navToggle = document.getElementById("navToggle");
  const navbar = document.getElementById("navbar");
  if (navToggle && navbar) {
    navToggle.addEventListener("click", () => {
      const open = navbar.classList.toggle("menu-open");
      navToggle.setAttribute("aria-expanded", String(open));
    });
    navbar.querySelectorAll(".nav-links a").forEach((a) => {
      a.addEventListener("click", () => {
        navbar.classList.remove("menu-open");
        navToggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  // Populate quick-enquiry course dropdown
  function populateQuickCourses() {
    const sel = document.getElementById("q_course");
    if (!sel) return;
    const regGroup = document.createElement("optgroup");
    regGroup.label = "Regular / On-Campus Courses";
    regularCourses.forEach((c) => {
      const opt = document.createElement("option");
      opt.value = c.name;
      opt.textContent = c.name;
      regGroup.appendChild(opt);
    });
    const onlGroup = document.createElement("optgroup");
    onlGroup.label = "Online Degree Courses";
    onlineCourses.forEach((c) => {
      const opt = document.createElement("option");
      opt.value = c.name;
      opt.textContent = c.name;
      onlGroup.appendChild(opt);
    });
    sel.appendChild(regGroup);
    sel.appendChild(onlGroup);
    const other = document.createElement("option");
    other.value = "Need Career Counseling / Other";
    other.textContent = "Need Career Counseling / Not Sure Yet";
    sel.appendChild(other);

    // Sync study mode when choosing an online course
    sel.addEventListener("change", () => {
      const modeSel = document.getElementById("q_mode");
      if (!modeSel) return;
      if (sel.value.includes("(Online)")) modeSel.value = "Online Degree";
      else if (sel.value && !sel.value.includes("Not Sure")) modeSel.value = "Regular / On-Campus";
    });
  }

  // Quick Enquiry Form
  function setupQuickForm() {
    const form = document.getElementById("quickEnquiryForm");
    const alertBox = document.getElementById("quickAlert");
    if (!form) return;

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      alertBox.className = "hidden";
      const submitBtn = form.querySelector('button[type="submit"]');
      const originalText = submitBtn.innerHTML;
      submitBtn.disabled = true;
      submitBtn.textContent = "Submitting...";

      const genderEl = form.querySelector('input[name="q_gender"]:checked');
      if (!genderEl) {
        alertBox.className = "alert alert-error";
        alertBox.textContent = "Please select Male or Female for free counselling.";
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalText;
        return;
      }

      const payload = {
        full_name: document.getElementById("q_name").value.trim(),
        gender: genderEl.value,
        phone: document.getElementById("q_phone").value.trim(),
        city: document.getElementById("q_city").value.trim(),
        course: document.getElementById("q_course").value,
        study_mode: document.getElementById("q_mode").value,
        loan_required: document.getElementById("q_loan").checked,
        source: "Home Quick Form",
      };

      try {
        const res = await window.GIE_API.submitEnquiry(payload);
        const refId = res.enquiry.ref_id;
        alertBox.className = "alert alert-success";
        alertBox.innerHTML = `<div><strong>Enquiry received!</strong> Your Reference ID is <code>${esc(refId)}</code>. Mr. Karn's team will call you soon. <a href="enquiry.html?track=${encodeURIComponent(refId)}#track" style="text-decoration:underline;font-weight:700;">Track status</a></div>`;
        form.reset();
        toast(`Saved! Reference ID: ${refId}`);
      } catch (err) {
        alertBox.className = "alert alert-error";
        alertBox.textContent = err.message || "Unable to submit enquiry. Please try again.";
      } finally {
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalText;
      }
    });
  }

  // Category filter pills
  function renderCategoryPills() {
    const wrap = document.getElementById("categoryFilters");
    if (!wrap) return;
    if (activeTab === "online") {
      wrap.innerHTML = "";
      return;
    }
    const categories = ["All", ...new Set(regularCourses.map((c) => c.category))];
    wrap.innerHTML = categories
      .map(
        (cat) =>
          `<button type="button" class="pill-btn ${cat === activeCategory ? "active" : ""}" data-cat="${esc(cat)}">${esc(cat)}</button>`
      )
      .join("");
    wrap.querySelectorAll(".pill-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeCategory = btn.dataset.cat;
        renderCategoryPills();
        renderCourses();
      });
    });
  }

  // Main courses grid
  function renderCourses() {
    const grid = document.getElementById("coursesGrid");
    if (!grid) return;
    const query = (document.getElementById("courseSearch")?.value || "").trim().toLowerCase();
    const list = activeTab === "regular" ? regularCourses : onlineCourses;

    const filtered = list.filter((c) => {
      if (activeTab === "regular" && activeCategory !== "All" && c.category !== activeCategory) {
        return false;
      }
      if (!query) return true;
      const hay = `${c.name} ${c.shortName} ${c.category || "Online"} ${c.level} ${c.overview}`.toLowerCase();
      return hay.includes(query);
    });

    if (filtered.length === 0) {
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">No matching courses found. Try another keyword or <a href="enquiry.html" style="color:var(--blue-700);font-weight:700;text-decoration:underline;">ask our counselor</a>.</div>`;
      return;
    }

    grid.innerHTML = filtered
      .map((c) => {
        const mode = activeTab === "online" ? "Online Degree" : "Regular / On-Campus";
        const badgeClass = activeTab === "online" ? "badge-gold" : "badge-navy";
        const badgeText = activeTab === "online" ? "Online" : c.category;
        return `
          <article class="course-card">
            <div class="course-card-top">
              <span class="badge ${badgeClass}">${esc(badgeText)}</span>
              <span class="badge badge-slate">${esc(c.level)}</span>
            </div>
            <h3>${esc(c.name)}</h3>
            <div class="course-meta">
              <span>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>
                ${esc(c.duration)}
              </span>
              <span>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/></svg>
                ${activeTab === "online" ? "Flexible Online" : "On-Campus"}
              </span>
            </div>
            <p class="course-overview">${esc(c.overview)}</p>
            <div class="course-actions">
              <button type="button" class="btn btn-outline btn-sm" data-detail-id="${esc(c.id)}" data-detail-tab="${activeTab}">Details</button>
              <a class="btn btn-primary btn-sm" href="enquiry.html?course=${encodeURIComponent(c.name)}&mode=${encodeURIComponent(mode)}">Enquire</a>
            </div>
          </article>
        `;
      })
      .join("");

    grid.querySelectorAll("[data-detail-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        openCourseModal(btn.dataset.detailId, btn.dataset.detailTab);
      });
    });
  }

  // Online spotlight cards
  function renderOnlineSpotlight() {
    const grid = document.getElementById("onlineSpotlightGrid");
    if (!grid) return;
    grid.innerHTML = onlineCourses
      .map(
        (c) => `
          <a class="online-card" href="enquiry.html?course=${encodeURIComponent(c.name)}&mode=${encodeURIComponent("Online Degree")}">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span class="badge badge-gold">${esc(c.level)}</span>
              <span style="font-size:12px;color:#CBD5E1;font-weight:600;">${esc(c.duration)}</span>
            </div>
            <h3>${esc(c.shortName)}</h3>
            <p>${esc(c.overview)}</p>
            <div class="online-card-footer">
              <span>Online Degree</span>
              <span>Enquire →</span>
            </div>
          </a>
        `
      )
      .join("");
  }

  // Course detail modal
  function openCourseModal(id, tab) {
    const modal = document.getElementById("courseModal");
    const body = document.getElementById("courseModalBody");
    const list = tab === "online" ? onlineCourses : regularCourses;
    const c = list.find((item) => item.id === id);
    if (!c || !modal || !body) return;
    const mode = tab === "online" ? "Online Degree" : "Regular / On-Campus";
    const highlights = c.highlights || [
      "Flexible Online Classes & LMS Access",
      "Study Alongside Job or Exam Prep",
      "Career & Placement Guidance",
      "Financial Support Options",
    ];
    body.innerHTML = `
      <span class="badge ${tab === "online" ? "badge-gold" : "badge-navy"}">${esc(tab === "online" ? "Online Degree" : c.category)}</span>
      <h2 id="courseModalTitle" style="margin-top:10px;font-size:24px;">${esc(c.name)}</h2>
      <div class="course-meta" style="margin-top:8px;margin-bottom:16px;">
        <span><strong>Level:</strong> ${esc(c.level)}</span>
        <span><strong>Duration:</strong> ${esc(c.duration)}</span>
        <span><strong>Mode:</strong> ${esc(mode)}</span>
      </div>
      <p style="color:var(--ink-muted);margin-bottom:18px;">${esc(c.overview)}</p>
      <div class="detail-item" style="margin-bottom:18px;">
        <small>Eligibility</small>
        <strong>${esc(c.eligibility)}</strong>
      </div>
      <h4 style="font-size:14.5px;margin-bottom:10px;">Program Highlights</h4>
      <ul class="check-list" style="margin-bottom:22px;">
        ${highlights
          .map(
            (h) => `<li><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><path d="m5 12 5 5L20 7"/></svg><span>${esc(h)}</span></li>`
          )
          .join("")}
      </ul>
      <div style="display:flex;gap:10px;flex-wrap:wrap;">
        <a href="enquiry.html?course=${encodeURIComponent(c.name)}&mode=${encodeURIComponent(mode)}" class="btn btn-gold">Enquire for This Course</a>
        <a href="tel:+917364945526" class="btn btn-outline">Call Mr. Karn</a>
      </div>
    `;
    modal.classList.add("open");
  }

  function setupModals() {
    const courseModal = document.getElementById("courseModal");
    const brochureModal = document.getElementById("brochureModal");
    document.getElementById("closeCourseModal")?.addEventListener("click", () => courseModal.classList.remove("open"));
    document.getElementById("closeBrochureModal")?.addEventListener("click", () => brochureModal.classList.remove("open"));
    document.getElementById("openBrochureBtn")?.addEventListener("click", () => brochureModal.classList.add("open"));

    [courseModal, brochureModal].forEach((m) => {
      if (!m) return;
      m.addEventListener("click", (e) => {
        if (e.target === m) m.classList.remove("open");
      });
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        courseModal?.classList.remove("open");
        brochureModal?.classList.remove("open");
      }
    });
  }

  // FAQs
  function renderFaqs() {
    const wrap = document.getElementById("faqList");
    if (!wrap) return;
    wrap.innerHTML = faqs
      .map(
        (f, i) => `
          <div class="faq-item ${i === 0 ? "open" : ""}">
            <button type="button" class="faq-q" aria-expanded="${i === 0 ? "true" : "false"}">
              <span>${esc(f.q)}</span>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="m6 9 6 6 6-6"/></svg>
            </button>
            <div class="faq-a" style="${i === 0 ? "max-height:240px;" : ""}">
              <div class="faq-a-inner">${esc(f.a)}</div>
            </div>
          </div>
        `
      )
      .join("");

    wrap.querySelectorAll(".faq-item").forEach((item) => {
      const btn = item.querySelector(".faq-q");
      const body = item.querySelector(".faq-a");
      btn.addEventListener("click", () => {
        const isOpen = item.classList.toggle("open");
        btn.setAttribute("aria-expanded", String(isOpen));
        body.style.maxHeight = isOpen ? `${body.scrollHeight + 16}px` : "0px";
      });
    });
  }

  // Wire course tab switching & search
  document.querySelectorAll("[data-course-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-course-tab]").forEach((b) => {
        b.classList.remove("active");
        b.setAttribute("aria-selected", "false");
      });
      btn.classList.add("active");
      btn.setAttribute("aria-selected", "true");
      activeTab = btn.dataset.courseTab;
      activeCategory = "All";
      renderCategoryPills();
      renderCourses();
    });
  });

  document.getElementById("courseSearch")?.addEventListener("input", renderCourses);

  // Initialize
  populateQuickCourses();
  setupQuickForm();
  renderCategoryPills();
  renderCourses();
  renderOnlineSpotlight();
  setupModals();
  renderFaqs();
})();

