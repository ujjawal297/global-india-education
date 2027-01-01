/* Unified API Client for Global India Education Enquiry Portal
 * Talks to server.py (/api/*) when running on http/https.
 * Automatically falls back to localStorage if opened directly as file://.
 */
(function () {
  const LS_KEY = "gie_local_enquiries_v1";
  const LS_TOKEN_KEY = "gie_admin_token";
  const LS_ADMIN_USER_KEY = "gie_admin_user";

  const VALID_STATUSES = [
    "New",
    "Counseling Scheduled",
    "Follow-Up",
    "Documents Pending",
    "Admission Confirmed",
    "Closed",
  ];

  function isStaticHost() {
    if (window.location.protocol === "file:") return true;
    const host = (window.location.hostname || "").toLowerCase();
    return host.endsWith(".github.io");
  }

  let forceLocal = isStaticHost();
  let backendChecked = forceLocal;
  let backendProbePromise = null;

  async function ensureBackendMode() {
    if (backendChecked) return !forceLocal;
    if (!backendProbePromise) {
      backendProbePromise = fetch("/api/health", { cache: "no-store" })
        .then((res) => {
          const ctype = res.headers.get("Content-Type") || "";
          const ok = res.ok && ctype.includes("application/json");
          forceLocal = !ok;
          backendChecked = true;
          GIE_API.mode = forceLocal ? "local" : "server";
          return ok;
        })
        .catch(() => {
          forceLocal = true;
          backendChecked = true;
          GIE_API.mode = "local";
          return false;
        });
    }
    return backendProbePromise;
  }

  function isFileProtocol() {
    return forceLocal;
  }

  function nowIso() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  function normalizePhone(phone) {
    let d = String(phone || "").replace(/\D+/g, "");
    if (d.length > 10 && d.startsWith("91")) d = d.slice(2);
    return d;
  }

  function loadLocal() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    const seed = [
      {
        id: 1,
        ref_id: "GIE-2026-0001",
        full_name: "Aarav Sharma",
        gender: "Male",
        phone: "9876543210",
        email: "aarav.sharma@example.com",
        city: "Patna",
        state: "Bihar",
        qualification: "12th Passed (PCM)",
        passing_year: "2026",
        percentage: "82%",
        course: "B.Tech (CSE / Civil / Mechanical / Aero)",
        study_mode: "Regular / On-Campus",
        preferred_session: "2026-27",
        loan_required: true,
        placement_info: true,
        preferred_contact: "Phone Call",
        preferred_time: "Morning (10 AM - 1 PM)",
        message: "Interested in B.Tech CSE direct admission with education loan guidance.",
        source: "Enquiry Portal",
        status: "Counseling Scheduled",
        counselor_notes: "Free counseling session scheduled for CSE options.",
        assigned_to: "Admission Team",
        follow_up_date: "",
        created_at: nowIso(),
        updated_at: nowIso(),
        timeline: [
          { status: "New", note: "Enquiry submitted by student.", actor: "Student Portal", created_at: nowIso() },
          { status: "Counseling Scheduled", note: "Free counseling session scheduled for CSE options.", actor: "Admission Team", created_at: nowIso() },
        ],
      },
    ];
    localStorage.setItem(LS_KEY, JSON.stringify(seed));
    return seed;
  }

  function saveLocal(items) {
    localStorage.setItem(LS_KEY, JSON.stringify(items));
  }

  function getToken() {
    return sessionStorage.getItem(LS_TOKEN_KEY) || localStorage.getItem(LS_TOKEN_KEY) || "";
  }

  function setToken(token, user) {
    if (token) {
      sessionStorage.setItem(LS_TOKEN_KEY, token);
      sessionStorage.setItem(LS_ADMIN_USER_KEY, user || "Admission Desk");
    } else {
      sessionStorage.removeItem(LS_TOKEN_KEY);
      sessionStorage.removeItem(LS_ADMIN_USER_KEY);
      localStorage.removeItem(LS_TOKEN_KEY);
    }
  }

  function getAdminUser() {
    return sessionStorage.getItem(LS_ADMIN_USER_KEY) || "Admission Desk";
  }

  async function request(url, opts = {}) {
    const headers = Object.assign({ "Content-Type": "application/json" }, opts.headers || {});
    const token = getToken();
    if (token) headers["Authorization"] = `Bearer ${token}`;

    const res = await fetch(url, Object.assign({}, opts, { headers }));
    let data = {};
    try {
      data = await res.json();
    } catch (_) {}
    if (!res.ok) {
      const err = new Error(data.error || `Request failed (${res.status})`);
      err.status = res.status;
      err.payload = data;
      throw err;
    }
    return data;
  }

  function localStats(items) {
    const today = nowIso().slice(0, 10);
    return {
      total: items.length,
      new: items.filter((r) => r.status === "New").length,
      scheduled: items.filter((r) => r.status === "Counseling Scheduled").length,
      pending_docs: items.filter((r) => r.status === "Documents Pending").length,
      confirmed: items.filter((r) => r.status === "Admission Confirmed").length,
      online: items.filter((r) => r.study_mode === "Online Degree").length,
      loan: items.filter((r) => r.loan_required).length,
      today: items.filter((r) => (r.created_at || "").startsWith(today)).length,
    };
  }

  function filterLocal(items, params = {}) {
    const q = (params.q || "").trim().toLowerCase();
    return items.filter((r) => {
      if (params.status && params.status !== "All" && r.status !== params.status) return false;
      if (params.mode && params.mode !== "All" && r.study_mode !== params.mode) return false;
      if (params.loan === "1" && !r.loan_required) return false;
      if (q) {
        const hay = `${r.ref_id} ${r.full_name} ${r.phone} ${r.email} ${r.course} ${r.city} ${r.state}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  const GIE_API = {
    mode: forceLocal ? "local" : "server",
    ensureBackendMode,
    statuses: VALID_STATUSES,
    getToken,
    setToken,
    getAdminUser,

    async submitEnquiry(payload) {
      const useServer = await ensureBackendMode();
      if (useServer) {
        try {
          return await request("/api/enquiries", {
            method: "POST",
            body: JSON.stringify(payload),
          });
        } catch (err) {
          if (err.status && err.status !== 404 && err.status < 500) throw err;
          console.warn("Backend unavailable, storing locally:", err);
        }
      }
      const items = loadLocal();
      const phone = normalizePhone(payload.phone);
      if (!payload.full_name || payload.full_name.trim().length < 2) {
        throw new Error("Please enter your full name.");
      }
      if (phone.length !== 10) {
        throw new Error("Please enter a valid 10-digit mobile number.");
      }
      if (!payload.course) {
        throw new Error("Please select a course of interest.");
      }
      const year = new Date().getFullYear();
      const nextId = items.reduce((m, x) => Math.max(m, x.id || 0), 0) + 1;
      const ref_id = `GIE-${year}-${String(nextId).padStart(4, "0")}`;
      const ts = nowIso();
      const entry = {
        id: nextId,
        ref_id,
        full_name: payload.full_name.trim(),
        gender: (payload.gender || "").trim(),
        phone,
        email: (payload.email || "").trim(),
        city: (payload.city || "").trim(),
        state: (payload.state || "").trim(),
        qualification: (payload.qualification || "").trim(),
        passing_year: (payload.passing_year || "").trim(),
        percentage: (payload.percentage || "").trim(),
        course: payload.course.trim(),
        study_mode: payload.study_mode || "Regular / On-Campus",
        preferred_session: payload.preferred_session || "2026-27",
        loan_required: !!payload.loan_required,
        placement_info: !!payload.placement_info,
        preferred_contact: payload.preferred_contact || "Phone Call",
        preferred_time: payload.preferred_time || "",
        message: (payload.message || "").trim(),
        source: payload.source || "Enquiry Portal",
        status: "New",
        counselor_notes: "",
        assigned_to: "Admission Team",
        follow_up_date: "",
        created_at: ts,
        updated_at: ts,
        timeline: [
          {
            status: "New",
            note: `Enquiry received via ${payload.source || "Enquiry Portal"} for ${payload.course.trim()}.`,
            actor: "Student Portal",
            created_at: ts,
          },
        ],
      };
      items.unshift(entry);
      saveLocal(items);
      return {
        ok: true,
        localFallback: true,
        message: "Enquiry saved locally (demo mode). Run server.py for shared SQLite database.",
        enquiry: entry,
      };
    },

    async trackEnquiry(refId, contact) {
      const useServer = await ensureBackendMode();
      if (useServer) {
        try {
          const qs = new URLSearchParams({ ref_id: refId, contact }).toString();
          return await request(`/api/track?${qs}`);
        } catch (err) {
          if (err.status && err.status !== 404 && err.status < 500) throw err;
          if (err.status === 404 && err.payload && err.payload.error) throw err;
        }
      }
      const items = loadLocal();
      const target = items.find((x) => x.ref_id.toUpperCase() === refId.trim().toUpperCase());
      if (!target) throw new Error("No enquiry found with that Reference ID.");
      const pMatch = normalizePhone(contact).length === 10 && normalizePhone(contact) === normalizePhone(target.phone);
      const eMatch = target.email && target.email.toLowerCase() === contact.trim().toLowerCase();
      if (!pMatch && !eMatch) throw new Error("The phone number or email does not match this Reference ID.");
      return { ok: true, enquiry: target, timeline: target.timeline || [] };
    },

    async adminLogin(username, password) {
      const useServer = await ensureBackendMode();
      if (useServer) {
        const res = await request("/api/admin/login", {
          method: "POST",
          body: JSON.stringify({ username, password }),
        });
        setToken(res.token, res.user);
        return res;
      }
      if (username.trim().toLowerCase() === "karn@globalindiaeducation.com" && password === "GIE@2026") {
        setToken("local-demo-token", "Admission Desk");
        return { ok: true, token: "local-demo-token", user: "Admission Desk", localFallback: true };
      }
      throw new Error("Invalid email or password.");
    },

    async adminLogout() {
      const useServer = await ensureBackendMode();
      if (useServer) {
        try {
          await request("/api/admin/logout", { method: "POST" });
        } catch (_) {}
      }
      setToken("", "");
    },

    async adminMe() {
      const useServer = await ensureBackendMode();
      if (useServer) {
        return await request("/api/admin/me");
      }
      if (getToken() === "local-demo-token") {
        return { ok: true, user: "Admission Desk", role: "Admission Counselor (Local Demo)" };
      }
      throw new Error("Unauthorized");
    },

    async adminList(params = {}) {
      const useServer = await ensureBackendMode();
      if (useServer) {
        const qs = new URLSearchParams(params).toString();
        return await request(`/api/admin/enquiries?${qs}`);
      }
      const all = loadLocal();
      return {
        ok: true,
        stats: localStats(all),
        statuses: VALID_STATUSES,
        enquiries: filterLocal(all, params),
        localFallback: true,
      };
    },

    async adminDetail(id) {
      const useServer = await ensureBackendMode();
      if (useServer) {
        return await request(`/api/admin/enquiries/${id}`);
      }
      const items = loadLocal();
      const row = items.find((x) => x.id === Number(id));
      if (!row) throw new Error("Enquiry not found");
      return { ok: true, enquiry: row, timeline: row.timeline || [] };
    },

    async adminUpdate(id, payload) {
      const useServer = await ensureBackendMode();
      if (useServer) {
        return await request(`/api/admin/enquiries/${id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      }
      const items = loadLocal();
      const row = items.find((x) => x.id === Number(id));
      if (!row) throw new Error("Enquiry not found");
      const oldStatus = row.status;
      row.status = payload.status || row.status;
      row.counselor_notes = payload.counselor_notes ?? row.counselor_notes;
      row.assigned_to = payload.assigned_to || row.assigned_to;
      row.follow_up_date = payload.follow_up_date ?? row.follow_up_date;
      row.updated_at = nowIso();
      row.timeline = row.timeline || [];
      const note = (payload.timeline_note || "").trim() || (oldStatus !== row.status ? `Status updated from ${oldStatus} to ${row.status}.` : "Counselor notes updated.");
      row.timeline.push({ status: row.status, note, actor: "Admission Team", created_at: row.updated_at });
      saveLocal(items);
      return { ok: true, enquiry: row, timeline: row.timeline };
    },

    async adminDelete(id) {
      const useServer = await ensureBackendMode();
      if (useServer) {
        return await request(`/api/admin/enquiries/${id}`, { method: "DELETE" });
      }
      const items = loadLocal().filter((x) => x.id !== Number(id));
      saveLocal(items);
      return { ok: true };
    },

    exportUrl(params = {}) {
      const token = getToken();
      const qs = new URLSearchParams(Object.assign({}, params, { token })).toString();
      return `/api/admin/export?${qs}`;
    },
  };

  window.GIE_API = GIE_API;
})();

