/* Global India Education — Enquiry Portal & Live Tracking */
(function () {
  const { regularCourses, onlineCourses, states } = window.GIE_DATA;
  let lastRefId = "";
  let lastContact = "";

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

  // Mobile nav
  const navToggle = document.getElementById("navToggle");
  const navbar = document.getElementById("navbar");
  navToggle?.addEventListener("click", () => {
    const open = navbar.classList.toggle("menu-open");
    navToggle.setAttribute("aria-expanded", String(open));
  });

  // Show static demo banner if no backend is active (GitHub Pages / file://)
  window.GIE_API.ensureBackendMode().then((hasServer) => {
    if (!hasServer) {
      document.getElementById("storageModeBanner")?.classList.remove("hidden");
    }
  });

  // Populate dropdowns
  function populateDropdowns() {
    const stateSel = document.getElementById("f_state");
    if (stateSel) {
      states.forEach((s) => {
        const opt = document.createElement("option");
        opt.value = s;
        opt.textContent = s;
        stateSel.appendChild(opt);
      });
    }

    const courseSel = document.getElementById("f_course");
    if (courseSel) {
      const regGroup = document.createElement("optgroup");
      regGroup.label = "Regular / On-Campus Courses";
      regularCourses.forEach((c) => {
        const opt = document.createElement("option");
        opt.value = c.name;
        opt.textContent = `${c.name} (${c.duration})`;
        regGroup.appendChild(opt);
      });
      const onlGroup = document.createElement("optgroup");
      onlGroup.label = "Online Degree Courses";
      onlineCourses.forEach((c) => {
        const opt = document.createElement("option");
        opt.value = c.name;
        opt.textContent = `${c.name} (${c.duration})`;
        onlGroup.appendChild(opt);
      });
      courseSel.appendChild(regGroup);
      courseSel.appendChild(onlGroup);
      const other = document.createElement("option");
      other.value = "Need Career Counseling / Not Sure Yet";
      other.textContent = "Need Career Counseling / Not Sure Yet";
      courseSel.appendChild(other);

      courseSel.addEventListener("change", () => {
        if (courseSel.value.includes("(Online)")) {
          document.getElementById("mode_onl").checked = true;
        }
      });
    }
  }

  // Portal tabs (Submit vs Track)
  function switchPortalTab(tab) {
    const submitBtn = document.getElementById("tabSubmitBtn");
    const trackBtn = document.getElementById("tabTrackBtn");
    const submitPanel = document.getElementById("submitPanel");
    const trackPanel = document.getElementById("trackPanel");

    const isTrack = tab === "track";
    submitBtn.classList.toggle("active", !isTrack);
    submitBtn.setAttribute("aria-selected", String(!isTrack));
    trackBtn.classList.toggle("active", isTrack);
    trackBtn.setAttribute("aria-selected", String(isTrack));
    submitPanel.classList.toggle("hidden", isTrack);
    trackPanel.classList.toggle("hidden", !isTrack);
  }

  document.getElementById("tabSubmitBtn")?.addEventListener("click", () => {
    history.replaceState(null, "", "enquiry.html");
    switchPortalTab("submit");
  });
  document.getElementById("tabTrackBtn")?.addEventListener("click", () => {
    history.replaceState(null, "", "#track");
    switchPortalTab("track");
  });

  // Read URL params for prefill
  function applyUrlParams() {
    const qs = new URLSearchParams(window.location.search);
    const courseParam = qs.get("course");
    const modeParam = qs.get("mode");
    const trackParam = qs.get("track");

    if (modeParam) {
      if (modeParam.toLowerCase().includes("online")) document.getElementById("mode_onl").checked = true;
      else if (modeParam.toLowerCase().includes("not sure")) document.getElementById("mode_ns").checked = true;
      else document.getElementById("mode_reg").checked = true;
    }

    if (courseParam) {
      const sel = document.getElementById("f_course");
      const matched = Array.from(sel.options).find(
        (o) => o.value.toLowerCase() === courseParam.toLowerCase() || o.value.toLowerCase().includes(courseParam.toLowerCase())
      );
      if (matched) sel.value = matched.value;
    }

    if (trackParam) {
      document.getElementById("t_ref").value = trackParam.toUpperCase();
    }

    if (window.location.hash === "#track" || trackParam) {
      switchPortalTab("track");
    }
  }

  // Full Enquiry Form submission
  function setupEnquiryForm() {
    const form = document.getElementById("fullEnquiryForm");
    const alertBox = document.getElementById("enquiryAlert");
    const formCard = document.getElementById("enquiryFormCard");
    const receiptCard = document.getElementById("receiptCard");
    if (!form) return;

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      alertBox.className = "hidden";
      const btn = document.getElementById("submitEnquiryBtn");
      const origHtml = btn.innerHTML;
      btn.disabled = true;
      btn.textContent = "Submitting Enquiry...";

      const genderEl = form.querySelector('input[name="gender"]:checked');
      if (!genderEl) {
        alertBox.className = "alert alert-error";
        alertBox.textContent = "Please select Male or Female for free counselling.";
        btn.disabled = false;
        btn.innerHTML = origHtml;
        return;
      }

      const modeEl = form.querySelector('input[name="study_mode"]:checked');
      const payload = {
        full_name: document.getElementById("f_name").value.trim(),
        gender: genderEl.value,
        phone: document.getElementById("f_phone").value.trim(),
        email: document.getElementById("f_email").value.trim(),
        city: document.getElementById("f_city").value.trim(),
        state: document.getElementById("f_state").value,
        qualification: document.getElementById("f_qual").value,
        passing_year: document.getElementById("f_year").value.trim(),
        percentage: document.getElementById("f_pct").value.trim(),
        study_mode: modeEl ? modeEl.value : "Regular / On-Campus",
        course: document.getElementById("f_course").value,
        preferred_session: document.getElementById("f_session").value,
        loan_required: document.getElementById("f_loan").checked,
        placement_info: document.getElementById("f_placement").checked,
        preferred_contact: document.getElementById("f_contact").value,
        preferred_time: document.getElementById("f_time").value,
        message: document.getElementById("f_msg").value.trim(),
        source: "Enquiry Portal",
      };

      try {
        const res = await window.GIE_API.submitEnquiry(payload);
        const enq = res.enquiry;
        lastRefId = enq.ref_id;
        lastContact = enq.phone;

        document.getElementById("recRefId").textContent = enq.ref_id;
        document.getElementById("receiptDetails").innerHTML = `
          <div class="detail-item"><small>Student Name</small><strong>${esc(enq.full_name)}</strong></div>
          <div class="detail-item"><small>Gender</small><strong>${esc(enq.gender || "—")}</strong></div>
          <div class="detail-item"><small>Mobile Number</small><strong>+91-${esc(enq.phone)}</strong></div>
          <div class="detail-item"><small>Course Selected</small><strong>${esc(enq.course)}</strong></div>
          <div class="detail-item"><small>Study Mode</small><strong>${esc(enq.study_mode)}</strong></div>
          <div class="detail-item"><small>Location</small><strong>${esc([enq.city, enq.state].filter(Boolean).join(", ") || "—")}</strong></div>
          <div class="detail-item"><small>Loan Assistance</small><strong>${enq.loan_required ? "Requested" : "Not Requested"}</strong></div>
          <div class="detail-item"><small>Status</small><strong class="status-badge ${statusClass(enq.status)}">${esc(enq.status)}</strong></div>
          <div class="detail-item"><small>Submitted On</small><strong>${esc(enq.created_at)}</strong></div>
        `;

        formCard.classList.add("hidden");
        receiptCard.classList.remove("hidden");
        window.scrollTo({ top: 180, behavior: "smooth" });
        toast(`Enquiry submitted! Ref ID: ${enq.ref_id}`);
      } catch (err) {
        alertBox.className = "alert alert-error";
        alertBox.textContent = err.message || "Could not submit your enquiry. Please check your details.";
        alertBox.scrollIntoView({ behavior: "smooth", block: "center" });
      } finally {
        btn.disabled = false;
        btn.innerHTML = origHtml;
      }
    });

    document.getElementById("printReceiptBtn")?.addEventListener("click", () => window.print());
    document.getElementById("copyRefBtn")?.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(lastRefId);
        toast(`Copied ${lastRefId}`);
      } catch (_) {
        toast(lastRefId);
      }
    });
    document.getElementById("trackThisBtn")?.addEventListener("click", () => {
      document.getElementById("t_ref").value = lastRefId;
      document.getElementById("t_contact").value = lastContact;
      switchPortalTab("track");
      document.getElementById("trackForm").requestSubmit();
    });
    document.getElementById("newEnquiryBtn")?.addEventListener("click", () => {
      form.reset();
      receiptCard.classList.add("hidden");
      formCard.classList.remove("hidden");
    });
  }

  // Tracking form
  function setupTrackForm() {
    const form = document.getElementById("trackForm");
    const alertBox = document.getElementById("trackAlert");
    const resultCard = document.getElementById("trackResultCard");
    if (!form) return;

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      alertBox.className = "hidden";
      resultCard.classList.add("hidden");

      const refId = document.getElementById("t_ref").value.trim().toUpperCase();
      const contact = document.getElementById("t_contact").value.trim();

      try {
        const res = await window.GIE_API.trackEnquiry(refId, contact);
        const enq = res.enquiry;
        const timeline = res.timeline || [];
        resultCard.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:14px;flex-wrap:wrap;padding-bottom:18px;border-bottom:1px solid var(--border);margin-bottom:20px;">
            <div>
              <span class="ref-code">${esc(enq.ref_id)}</span>
              <h3 style="font-size:21px;margin-top:8px;">${esc(enq.full_name)}</h3>
              <p style="font-size:14px;color:var(--ink-muted);margin-top:2px;">${esc(enq.course)} • ${esc(enq.study_mode)}</p>
            </div>
            <span class="status-badge ${statusClass(enq.status)}" style="font-size:13px;padding:6px 14px;">${esc(enq.status)}</span>
          </div>

          <div class="detail-grid">
            <div class="detail-item"><small>Assigned Counselor</small><strong>${esc(enq.assigned_to || "Admission Team")}</strong></div>
            <div class="detail-item"><small>Next Follow-Up Date</small><strong>${esc(enq.follow_up_date || "To be scheduled")}</strong></div>
            <div class="detail-item"><small>Preferred Contact</small><strong>${esc(enq.preferred_contact)} ${enq.preferred_time ? `(${esc(enq.preferred_time)})` : ""}</strong></div>
            <div class="detail-item"><small>Last Updated</small><strong>${esc(enq.updated_at)}</strong></div>
          </div>

          <h4 style="font-size:15px;margin-bottom:14px;">Progress Timeline</h4>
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
        `;
        resultCard.classList.remove("hidden");
      } catch (err) {
        alertBox.className = "alert alert-error";
        alertBox.textContent = err.message || "Could not find your enquiry.";
      }
    });
  }

  populateDropdowns();
  applyUrlParams();
  setupEnquiryForm();
  setupTrackForm();
})();

