/* Global India Education — Home Page Interactivity */
(function () {
  const {
    regularCourses = [],
    onlineCourses = [],
    faqs = [],
    cities = [],
    streams = [],
    featuredHubs = [],
    exams = [],
    updates = [],
  } = window.GIE_DATA;
  let activeTab = "regular";
  let activeCategory = "All";
  let activeExamStream = "All";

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
        alertBox.innerHTML = `<div><strong>Enquiry received!</strong> Your Reference ID is <code>${esc(refId)}</code>. Our counseling team will call you soon. <a href="enquiry.html?track=${encodeURIComponent(refId)}#track" style="text-decoration:underline;font-weight:700;">Track status</a></div>`;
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
        <a href="tel:+917364945526" class="btn btn-outline">Call Now</a>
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

  // Admissionshala-style dynamic sections
  function renderCities() {
    const grid = document.getElementById("citiesGrid");
    if (!grid) return;
    grid.innerHTML = cities
      .map(
        (c) => `
          <a class="city-card" href="enquiry.html?city=${encodeURIComponent(c.name)}">
            <div class="city-badge">${esc(c.icon)}</div>
            <h3>${esc(c.name)}</h3>
            <span>${esc(c.count)}</span>
          </a>
        `
      )
      .join("");
  }

  function renderStreams() {
    const grid = document.getElementById("streamsGrid");
    if (!grid) return;
    grid.innerHTML = streams
      .map(
        (s) => `
          <button type="button" class="stream-card" data-stream-tab="${esc(s.tab)}" data-stream-cat="${esc(s.cat)}">
            <div class="stream-ico">${esc(s.label.slice(0, 3).toUpperCase())}</div>
            <div>
              <h3>${esc(s.label)}</h3>
              <span>${esc(s.count)}</span>
            </div>
          </button>
        `
      )
      .join("");

    grid.querySelectorAll(".stream-card").forEach((card) => {
      card.addEventListener("click", () => {
        activeTab = card.dataset.streamTab;
        activeCategory = card.dataset.streamCat;
        document.querySelectorAll("[data-course-tab]").forEach((b) => {
          const isMatch = b.dataset.courseTab === activeTab;
          b.classList.toggle("active", isMatch);
          b.setAttribute("aria-selected", String(isMatch));
        });
        renderCategoryPills();
        renderCourses();
        document.getElementById("courses")?.scrollIntoView({ behavior: "smooth" });
      });
    });
  }

  function renderHubs() {
    const grid = document.getElementById("hubsGrid");
    if (!grid) return;
    grid.innerHTML = featuredHubs
      .map(
        (h) => `
          <article class="hub-card">
            <div class="hub-img-wrap">
              <img src="${esc(h.image)}" alt="${esc(h.title)}" loading="lazy" />
              <span class="hub-chip ${h.tone === "med" ? "chip-med" : h.tone === "biz" ? "chip-biz" : "chip-eng"}">${esc(h.badge)}</span>
            </div>
            <div class="hub-body">
              <span class="hub-city">📍 ${esc(h.city)}</span>
              <h3>${esc(h.title)}</h3>
              <p>${esc(h.desc)}</p>
              <div class="hub-foot">
                <a href="enquiry.html?course=${encodeURIComponent(h.course)}&city=${encodeURIComponent(h.city)}" class="btn btn-primary btn-sm">Enquire Now</a>
                <a href="enquiry.html?course=${encodeURIComponent(h.course)}" style="font-size:13px;font-weight:700;color:var(--blue-700);">More Details →</a>
              </div>
            </div>
          </article>
        `
      )
      .join("");
  }

  function renderExams() {
    const filters = document.getElementById("examFilters");
    const grid = document.getElementById("examsGrid");
    if (!grid || !filters) return;
    const examStreams = ["All", ...Array.from(new Set(exams.map((e) => e.stream)))];
    filters.innerHTML = examStreams
      .map(
        (s) =>
          `<button type="button" class="pill ${s === activeExamStream ? "active" : ""}" data-exam-stream="${esc(s)}">${esc(s)}</button>`
      )
      .join("");
    filters.querySelectorAll(".pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeExamStream = btn.dataset.examStream;
        renderExams();
      });
    });

    const list = activeExamStream === "All" ? exams : exams.filter((e) => e.stream === activeExamStream);
    grid.innerHTML = list
      .map(
        (e) => `
          <article class="exam-card">
            <div class="exam-head">
              <h3>${esc(e.name)}</h3>
              <span class="badge badge-navy">${esc(e.stream)}</span>
            </div>
            <div class="exam-meta">
              <span>🗓 ${esc(e.cycle)}</span>
              <span>• ${esc(e.mode)}</span>
            </div>
            <p>${esc(e.desc)}</p>
          </article>
        `
      )
      .join("");
  }

  function renderUpdates() {
    const grid = document.getElementById("updatesGrid");
    if (!grid) return;
    grid.innerHTML = updates
      .map(
        (u) => `
          <article class="update-card">
            <div class="update-meta">
              <span class="badge badge-gold">${esc(u.tag)}</span>
              <span>${esc(u.date)}</span>
            </div>
            <h3>${esc(u.title)}</h3>
            <p>${esc(u.desc)}</p>
            <a class="update-link" href="${esc(u.link)}">Read &amp; Enquire →</a>
          </article>
        `
      )
      .join("");
  }

  function setupHeroSearch() {
    const input = document.getElementById("heroSearchInput");
    const btn = document.getElementById("heroSearchBtn");
    const results = document.getElementById("heroSearchResults");
    if (!input || !results) return;

    const index = [
      ...regularCourses.map((c) => ({ title: c.name, sub: `${c.category} • ${c.duration}`, badge: "Course", href: `enquiry.html?course=${encodeURIComponent(c.name)}` })),
      ...onlineCourses.map((c) => ({ title: c.name, sub: `${c.category} • Online`, badge: "Online", href: `enquiry.html?course=${encodeURIComponent(c.name)}&mode=Online%20Degree` })),
      ...cities.map((c) => ({ title: `${c.name} Colleges`, sub: c.count, badge: "City", href: `enquiry.html?city=${encodeURIComponent(c.name)}` })),
      ...exams.map((e) => ({ title: e.name, sub: `${e.stream} • ${e.cycle}`, badge: "Exam", href: "#top-exams" })),
      ...featuredHubs.map((h) => ({ title: h.title, sub: `${h.city} • ${h.badge}`, badge: "Hub", href: `enquiry.html?course=${encodeURIComponent(h.course)}&city=${encodeURIComponent(h.city)}` })),
    ];

    function runSearch(qRaw) {
      const q = (qRaw || "").trim().toLowerCase();
      if (!q) {
        results.classList.add("hidden");
        return;
      }
      const matches = index.filter((item) =>
        `${item.title} ${item.sub} ${item.badge}`.toLowerCase().includes(q)
      ).slice(0, 8);

      if (!matches.length) {
        results.innerHTML = `<div class="hs-item"><div><strong>No exact match found</strong><small>Submit an enquiry and our counselors will shortlist options for you.</small></div><a href="enquiry.html" class="hs-badge">Enquire</a></div>`;
      } else {
        results.innerHTML = matches
          .map(
            (m) => `
              <a class="hs-item" href="${esc(m.href)}">
                <div><strong>${esc(m.title)}</strong><small>${esc(m.sub)}</small></div>
                <span class="hs-badge">${esc(m.badge)}</span>
              </a>
            `
          )
          .join("");
      }
      results.classList.remove("hidden");
    }

    input.addEventListener("input", () => runSearch(input.value));
    btn?.addEventListener("click", () => {
      if (!input.value.trim()) {
        document.getElementById("courses")?.scrollIntoView({ behavior: "smooth" });
      } else {
        runSearch(input.value);
      }
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Escape") results.classList.add("hidden");
    });

    document.querySelectorAll(".trending-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        input.value = chip.dataset.quickSearch || "";
        runSearch(input.value);
        input.focus();
      });
    });

    document.addEventListener("click", (e) => {
      if (!e.target.closest(".hero-search-wrap")) {
        results.classList.add("hidden");
      }
    });
  }

  // Easy-navigation track jump links + Back-to-top button
  function setupEasyNav() {
    document.querySelectorAll("[data-jump-cat]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        activeTab = btn.dataset.jumpTab || "regular";
        activeCategory = btn.dataset.jumpCat || "All";
        document.querySelectorAll("[data-course-tab]").forEach((b) => {
          const match = b.dataset.courseTab === activeTab;
          b.classList.toggle("active", match);
          b.setAttribute("aria-selected", String(match));
        });
        renderCategoryPills();
        renderCourses();
        document.getElementById("courses")?.scrollIntoView({ behavior: "smooth" });
      });
    });

    const topBtn = document.getElementById("backToTopBtn");
    if (topBtn) {
      window.addEventListener("scroll", () => {
        topBtn.classList.toggle("show", window.scrollY > 480);
      }, { passive: true });
      topBtn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
    }
  }

  // Hero Portal Tabs: Free Counseling | Student Login | Counselor Login
  function setupHeroPortalTabs() {
    const tabs = document.querySelectorAll("[data-portal-tab]");
    if (!tabs.length) return;
    const titleEl = document.getElementById("heroCardTitle");
    const subEl = document.getElementById("heroCardSub");
    const meta = {
      callback: ["Free Counseling Callback", "Get a Reference ID instantly & expert guidance from our counseling team."],
      student: ["Student Status Portal", "Enter your Reference ID and mobile/email to view your enquiry status."],
      login: ["Counselor Login Portal", "Sign in to manage student enquiries, updates, and follow-ups."],
    };

    function activate(key) {
      tabs.forEach((t) => {
        const active = t.dataset.portalTab === key;
        t.classList.toggle("active", active);
        t.setAttribute("aria-selected", String(active));
      });
      document.querySelectorAll(".portal-tab-pane").forEach((p) => {
        p.classList.toggle("active", p.id === `portal-pane-${key}`);
      });
      if (meta[key] && titleEl && subEl) {
        titleEl.textContent = meta[key][0];
        subEl.textContent = meta[key][1];
      }
    }

    tabs.forEach((t) => t.addEventListener("click", () => activate(t.dataset.portalTab)));
    document.getElementById("navLoginBtn")?.addEventListener("click", () => {
      activate("login");
      document.getElementById("quick-enquiry")?.scrollIntoView({ behavior: "smooth" });
      setTimeout(() => document.getElementById("hl_email")?.focus(), 250);
    });

    // Student status lookup
    const stForm = document.getElementById("heroStudentForm");
    const stAlert = document.getElementById("heroStudentAlert");
    const stResult = document.getElementById("heroStudentResult");
    stForm?.addEventListener("submit", async (e) => {
      e.preventDefault();
      stAlert.className = "hidden";
      stResult.className = "hidden";
      const refId = document.getElementById("hs_ref").value.trim();
      const contact = document.getElementById("hs_contact").value.trim();
      if (!refId || !contact) {
        stAlert.className = "alert alert-error";
        stAlert.textContent = "Please enter your Reference ID and mobile or email.";
        return;
      }
      try {
        const res = await window.GIE_API.trackEnquiry(refId, contact);
        const enq = res.enquiry;
        stResult.className = "alert alert-success";
        stResult.innerHTML = `<div><strong>${esc(enq.ref_id)} — ${esc(enq.status)}</strong><br/>${esc(enq.full_name)} • ${esc(enq.course)}<br/><a href="enquiry.html?track=${encodeURIComponent(enq.ref_id)}#track" style="text-decoration:underline;font-weight:700;">View full timeline →</a></div>`;
      } catch (err) {
        stAlert.className = "alert alert-error";
        stAlert.textContent = err.message || "Could not find this enquiry.";
      }
    });

    // Counselor login
    const lgForm = document.getElementById("heroLoginForm");
    const lgAlert = document.getElementById("heroLoginAlert");
    lgForm?.addEventListener("submit", async (e) => {
      e.preventDefault();
      lgAlert.className = "hidden";
      const email = document.getElementById("hl_email").value.trim();
      const pass = document.getElementById("hl_password").value;
      const btn = lgForm.querySelector('button[type="submit"]');
      const orig = btn.innerHTML;
      btn.disabled = true;
      btn.textContent = "Signing in...";
      try {
        await window.GIE_API.adminLogin(email, pass);
        window.location.href = "admin.html";
      } catch (err) {
        lgAlert.className = "alert alert-error";
        lgAlert.textContent = err.message || "Invalid email or password.";
        btn.disabled = false;
        btn.innerHTML = orig;
      }
    });
  }

  // Initialize
  renderCities();
  renderStreams();
  renderHubs();
  renderExams();
  renderUpdates();
  setupHeroSearch();
  setupEasyNav();
  setupHeroPortalTabs();
  populateQuickCourses();
  setupQuickForm();
  renderCategoryPills();
  renderCourses();
  renderOnlineSpotlight();
  setupModals();
  renderFaqs();
})();

