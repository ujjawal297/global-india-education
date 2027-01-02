# Global India Education — Website & Enquiry Portal

A responsive education consultancy website with a full **Student Enquiry Portal**, **Live Status Tracking**, and **Counselor Admin Dashboard** backed by Python 3 + SQLite (zero external dependencies).

## Quick Start

```bash
cd /Users/ujjawalkumar/Documents/hackathon/global-india-education
python3 server.py
```

Open in your browser:
- **Website:** http://localhost:8080/
- **Enquiry Portal & Track Status:** http://localhost:8080/enquiry.html
- **Counselor Admin Portal:** http://localhost:8080/admin.html

## Default Counselor Login (Demo)
- **Email:** `karn@globalindiaeducation.com`
- **Password:** `GIE@2026`

*(Override securely in production with `GIE_ADMIN_USER` and `GIE_ADMIN_PASS` environment variables.)*

## Features
- Official **Global India Education** logo throughout
- Full catalog of **13 Regular/On-Campus courses** and **8 Online degree courses** with search, category filter pills, and course detail modals
- Viewable & downloadable official brochure flyer modal
- Quick Free Counseling form on the homepage + dedicated 4-section **Student Enquiry Portal**
- Unique Reference IDs (`GIE-2026-XXXX`), printable Enquiry Confirmation Slip, and **Track Enquiry Status** timeline verified by phone/email
- **Counselor Admin Portal** with KPI cards, search & status/mode/loan filters, slide-over management drawer, status/timeline updates, internal notes, delete, and CSV export
- Real **SQLite database** (`data/enquiries.db`) with automatic offline `localStorage` fallback if opened directly as `file://`

## Brand Contact Details
- **Head Office:** Delhi (Dwarka)
- **Branch Office:** Siliguri, West Bengal – 734003
- **Phone / WhatsApp:** +91-7364945526
- **Email:** admission@globalindiaeducation.com

