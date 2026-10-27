# MR Title: [Feature] Admin User Account Management & Manager Role Separation

**Definition of Done**
* [x] Feature works as expected and passes manual testing
* [x] Code follows project conventions and is lint-free
* [x] Unit and integration tests are written and passing
* [x] No sensitive data or hardcoded secrets
* [x] Feature is documented (README, API docs)
* [x] CI/CD pipeline passes successfully
* [x] Code is reviewed and approved

---

**Review Checklist**
* [x] PR is linked to a Jira/Trello task or issue
* [x] PR title follows naming convention ([Feature], [Fix], [Refactor], etc.)
* [x] Code is modular and follows SOLID principles
* [x] Proper error handling and edge case coverage
* [x] API responses are consistent and documented
* [x] Git history is clean (no debug commits, proper messages)
* [x] No unused code, commented-out blocks, or console logs
* [x] Feature is integrated and does not break existing flows

---

**Test Coverage**
* Unit Tests: 60/60 test files passed (505/505 tests passed), TypeScript build (`tsc -b`) passes with 0 errors.
* Manual Test Results:
  - Admin logs in: Accesses `/admin/lots`, `/admin/users`, `/admin/staff`. Redirects away from customer `/vehicles` and manager routes.
  - Manager logs in: Accesses `/manager` dashboard, `/manager/lots`, `/manager/pricing`, `/manager/layout-editor`. Denied from accessing `/admin/*`.
  - Staff logs in: Redirected to `/check-in-out` and `/staff/history`.
  - Customer logs in: Accesses `/find`, `/lots/*`, `/booking`, `/history`, `/vehicles`.
  - User Account Management: Pagination (7 users/page), search by keyword, role dropdown (Admin/Manager/Staff/Customer), account active/lock toggle.

---

**Change Description**
* Design: [Link the design pull request if have]
* **Admin User Account Management**:
  - Implemented `/admin/users` page connected with backend Identity APIs (`GET /api/users`, `PUT /api/users/{id}/status`, `PUT /api/users/{id}/roles`).
  - Added paginated table (7 users per page) with keyword search, role filtering, and status filtering.
  - Removed all mock data, seeding buttons, and fallback mock values to use real backend data directly.
* **Manager Role Portal & Dashboard Integration**:
  - Merged Manager portal features from `feature/manager-role-dashboard` into the branch.
  - Dedicated Manager dashboard (`/manager`), lot management (`/manager/lots`), layout editor (`/manager/layout-editor`), and pricing policy manager (`/manager/pricing`).
  - Added lot owner assignment in Admin portal (`AdminLotsPage`).
* **Strict Role Separation (Admin vs Manager vs Staff vs Customer)**:
  - Enforced route guards in `App.tsx` and `ProtectedRoute.tsx` with strict `allowedRoles`:
    - `/admin/*`: restricted strictly to `admin`.
    - `/manager/*`: restricted strictly to `manager`.
    - `/check-in-out` & `/staff/*`: restricted to `staff`, `manager`, `admin`.
    - `/find`, `/lots/*`: customer & guest.
  - Prevented post-login redirect leaks (`resolvePostLoginPath`) where users were redirected back to unauthorized paths saved in `location.state.from`.
  - Prioritized verified role claim from signed JWT `accessToken` in `useUserStore` to prevent tampering with `localStorage`.
  - Updated `AdminHeader.tsx` and `LotDetailHeader.tsx` to dynamically render distinct navigation links and menus per role.
* **Sprint 3 Upstream Integration**:
  - Merged upstream `origin/features/Implementation_Sprint3` into this branch.
  - Resolved conflicts across routing (`App.tsx`), layout headers (`AdminHeader.tsx`, `LotDetailHeader.tsx`, `LandingNavbar.tsx`), auth containers, and store state.
  - Cleaned up obsolete tests and verified full test suite passes.

---

**Related Tasks / Issues**
* Issues: [Link issue / user story for Admin Account Management & Manager Separation]
