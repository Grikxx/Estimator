# Rebuild progress

- [x] Snapshot existing work on main (2707bee); create marg-rebuild.
- [x] Record immutable SPEC.md and this checklist.
- [x] S1 Shell, menus, central keymap, hints, home, company/FY, login/change user, Esc stubs.
- [x] S2 Company, party/accounts, items/batches, groups, search pickers, edit/delete rules.
- [x] S3 Sales, purchases, challans, returns, receipts/payments, vouchers, cheques/PD cheques, counter challan, modify/adjustments; stock, GST, discounts, rounding, narration.
- [x] S4 Quotation list/filter, new/modify/duplicate/delete, print/PDF, conversion; auto number, dates, validity, status, party, keyboard grid, totals, terms.
- [x] S5 Cash/bank, ledgers, registers, duties/taxes, ageing, stock/analysis/reorder, daily analysis, trial balance, P&L, balance sheet; print/date filters.
- [x] S6 GSTR-1/3B summaries, CSV/JSON exports, e-Way data sheet.
- [x] S7 Calculator, calendar, directory, notes, printers, narrations, backup/restore, flush.
- [x] S8 Accounting/stock/date/empty-state audit, money/tax tests, lint/build, keyboard walkthrough, console audit.
- [x] S9 Linux AppImage, Windows NSIS/portable (or documented cross-build limitation), BUILD.md, launch AppImage.
- [x] S10 README run/build/shortcuts, final local commit, final report.

NEXT: Complete.

DECISIONS:
- Original branch: main. All work remains local; no remote operations.
- Existing checkpoint already contained the requested branch/spec commit; continued without recreating or deleting it.
- Git writes are available in this session.
- docs/marg-reference is absent; follow written classic UI specification. Exact screenshot comparison is blocked until references exist.
- Rebuild uses isolated src/marg modules and IndexedDB; legacy source is retained but excluded from the new entry point.

- [x] S1a Classic shell and central shortcuts: Vite build passed; launched Electron with Playwright, verified Alt+E and Esc. Node 20.18 emits Vite engine warning; resolve tooling version before final quality pass.

- [x] S1b IndexedDB persistence, PBKDF2 first-user/login, company/FY selection; build and Electron keyboard smoke passed with no renderer errors.

- [x] S2 Build and Electron create/search party flow passed. Master forms include all item/batch fields; referenced master deletion is blocked.

- [x] S3a Money/GST/stock/journal engine: 4 unit scenarios passed; build passed. Weighted batch cost, original-bill return limits and chronological stock checks.
- DECISION: Local user passwords use salted PBKDF2. Initial user is created on first launch; no preset password.

- [x] S3b Trade/cash document lists and forms, picker/grid keyboard actions, modify/delete. Build and Electron sale-save workflow passed; no renderer errors.
- DECISION: Challans post to goods-dispatched / goods-received clearing accounts; purchase and sale challans are separate types. Pending PD cheques do not post until cleared.

- [x] S4 Five unit scenarios passed. Electron tested sale, accepted quote, generated PDF bytes, conversion lock, reload persistence; no renderer errors.
- DECISION: Conversion requires accepted status and a bill date within validity. Original estimate stays locked and references its bill. PDF uses Electron printToPDF with a native save dialog.

- [x] S5 Six unit scenarios pass, including trial/BS equality, P&L and FIFO ageing; build and Electron ledger navigation passed. Opening balances offset to opening equity; stock valued at weighted batch cost.

- [x] S6 Seven unit scenarios passed; build and Electron GST navigation passed. GST exports explicitly identify internal summary format; e-Way is a transport preparation sheet, not portal submission.

- [x] S7 Nine unit scenarios pass; build and Electron calculator/calendar workflow passed. Backup validates before replacement and downloads pre-restore snapshot. Printer/PDF capability exposed through narrow IPC.

- [x] S8a Twelve regression scenarios pass; Electron workflow passes. Fixed historical GST snapshots, converted-bill deletion, PD dates, FY list scope, return tax/discount validation and master date checks.

- [x] S8b Keyboard-only Electron walk: 53 destinations + 23 shortcuts, no stubs/errors. Scoped ESLint zero warnings; Node 22 build clean. Thirteen unit scenarios include 600 mixed-rate rounding cases. Sale/quote/PDF/conversion/reload workflow passes.
- DECISION: Use Node >=22.12 for Vite; system Node 20.18 is too old, so verification runs through npm exec --package=node@22. Native printer output cannot be physically verified without a printer.

- [x] U1 Return Items section in estimates/quotations, original-sale linkage, net totals, print and atomic conversion.
- [x] U2 Parties/Items CSV templates, parsing, validation preview and atomic import (with Skip validation and partial valid-row import support).
- [x] U3 Regression tests, keyboard verification and rebuilt AppImage for added features.
- DECISION: User requested return items and CSV import during final verification; these extend S4/S2 and must ship before completion.

- [x] S9a AppImage built and launched successfully. Windows attempt failed with spawn wine ENOENT; config and exact Windows build steps saved in BUILD.md. Incomplete EXE quarantined under release/verification, not a release artifact.
- [x] S9b Rebuilt Linux AppImage (`release/Marg-Pharma-ERP-2.0.0-linux-x86_64.AppImage`) after U1/U2, Estimate print layout, Picker scroll, Enter/Insert/* keyboard fixes, and unsaved-changes guard. AppImage Playwright launch could not run in this headless sandbox (`Process failed to launch!`).
- [x] S10 Updated `README.md` (run, build, keyboard shortcuts) and committed locally on `marg-rebuild`.

- [x] U1 Build/lint clean, fifteen unit scenarios and Electron quote-return/PDF/conversion workflow passed. Return-only estimates supported. Original bill quantity/value limits apply; estimates never post stock, conversion writes linked bill/credit together.

- [x] U1b User correction: remove original bill reference from quotation returns; allow any item and bind * to insert/focus a return row.
- DECISION: Unlinked customer returns post at the item master purchase cost; quoted customer credit uses entered return rate/discount/tax. No original invoice is required or shown for quotation returns.

- [x] U1b Build, zero-warning lint, 15 unit scenarios and Electron * insertion/return PDF/conversion passed. Original-bill selector removed. Return-only estimate converts without any past sale.
