ROLE: You are building a Marg ERP 9+ clone (keyboard-first desktop ERP for
medical/pharma distributors in India) with a quotation/estimate module added.
Quality bar: correct accounting, zero console errors, every menu item works.

═══ HARD RULES (read first, obey always) ═══
1. DO NOT run `git push`. Never add or change a remote. Everything stays local so
   I can review it. No GitHub CLI, no publishing.
2. Work on a NEW local branch: `git checkout -b marg-rebuild`. Before starting,
   run `git status`; if there is uncommitted work, commit it on the current
   branch as "wip: snapshot before rebuild" so nothing is lost.
3. IGNORE the earlier implementation as a design guide. The spec in this prompt
   and the screenshots in docs/marg-reference/ are the only source of truth. Old
   code may be reused ONLY if it fully matches the spec; otherwise rewrite it.
   Do not assume old code is correct.
4. LOW CONTEXT MODE: never read the whole repo. Use grep/glob and read only the
   file you are editing. Keep files under ~300 lines; split into modules.
   Do not paste large outputs; summarize them.
5. MEMORY FILES (your only long-term memory):
   - SPEC.md     : the full spec below, copied in and never edited.
   - PROGRESS.md : checklist of every task, [ ] or [x], plus a "NEXT:" line and a
                   "DECISIONS:" list. Update it after EVERY task.
   If your context fills or you feel lost, STOP guessing: re-read ONLY SPEC.md and
   PROGRESS.md, then continue from "NEXT:".
6. Work in small steps: one feature, then build, then fix, then commit locally
   (`git commit`, clear message), then update PROGRESS.md. Never batch big
   unverified changes.
7. Do not ask me questions. Decide, log the decision in PROGRESS.md, and move on.
   Do not end your turn until all stages are done or you are truly blocked.
8. Never claim something works without running it. Verify by build, tests and
   launching the app.

═══ TECH ═══
Electron + Vite + React (keep what exists if it fits, else switch). Local data
store: SQLite (better-sqlite3) or IndexedDB, with a clean data layer. Money in
integer paise or a decimal library, never floats. Indian number format
(1,23,456.00), DD/MM/YYYY dates, financial year Apr-Mar.

═══ SHORTCUTS (one central keymap file, nothing registered twice) ═══
F1 Change Company | Ctrl+U Change User | Alt+Ins Counter Challan
Ctrl+F7 Data Entry | Ctrl+F3 Modify Bill | Ctrl+F9 Bill-Adjustments
Ctrl+I Item List | Ctrl+L Party List | Shift+F12 Calendar | F12 Calculator
Ctrl+F1 Personal Directory | Ctrl+F11 Printer Setup | Ctrl+J Switch Over
Ctrl+F12 Standard Narration | Ctrl+S Flush Memory/Save | Ctrl+Q Quit
Alt+V Voucher Entry | Alt+I Single Entry | Alt+U Cheques/Cash
Alt+Q P.D. Cheques/Cash | Alt+L All Ledgers | Alt+O Outstandings
Alt+E Quotations/Estimates (new)
Enter = next field/confirm/open row. Esc = back/close. Arrows = move in
menus/lists/grids. Underlined letters = menu access keys. Every screen shows a
bottom hint bar. preventDefault on all of these (F1, Ctrl+L, Ctrl+S, etc.).

═══ UI (match docs/marg-reference/ screenshots) ═══
- Windows-classic look: grey panels, blue highlighted row, dense tables, small
  fonts, thin borders, no modern rounded/shadow styling.
- Top menu: Masters, Transactions, Accounts, Digital, Books, Final Reports, Gst,
  e-Way, Stocks, Daily Reports, Reports, Hot Keys, Links, Exit. Dropdowns with
  right-aligned shortcut text and ▸ submenus, exactly as in the screenshots.
- Home: left panel "Most viewed reports" + "Recently viewed reports"; right
  column of buttons (Bill, Purc.Challan, S/R Expiry, Purchase Book, Receipt,
  Payment, Cash & Bank Book, Ledger A/c, Outstanding, Stock Status, Stock & Sales
  Analysis, Re-Order, Sales Book, Dispatch Summary, Bill Tagging, Daily Analysis
  (MIS), G.P. SALE, Exit). Company/address/date/time block and footer hint bar.
- NO ADS anywhere: remove all promo banners, Meta/WhatsApp panels, AMC offers,
  Wallet/Ticket/Help strips, partner/footer promos, upsell buttons.

═══ FUNCTIONALITY (build in this order; log each in PROGRESS.md) ═══
S1 Shell + navigation: menus, keymap, hint bar, home screen, company and
   financial-year select, user login/Change User, no dead menu items (stub screens
   must say "Not available" and still respond to Esc).
S2 Masters: Company, Party/Account (debtor/creditor groups, GSTIN, opening
   balance), Item (code, name, HSN, GST%, MRP, batch, expiry, pack, rates),
   Groups. Fast search-as-you-type pickers (Ctrl+I, Ctrl+L) and edit/delete rules.
S3 Transactions: Sale Bill, Purchase Bill, Challan, Sale/Purchase Return
   (S/R Expiry), Receipt, Payment, Voucher/Single Entry, Cheques/Cash, P.D.
   Cheques, Counter Challan, Modify Bill, Bill-Adjustments. Batch and expiry
   aware stock, discount, GST (CGST/SGST/IGST by state), rounding, narration.
S4 QUOTATIONS (the main goal, polish heavily): Alt+E opens a list (search/
   filter by party, date, status) with New, Modify, Duplicate, Delete, Print/PDF,
   Convert to Bill. Fields: auto number, date, validity, status (draft/sent/
   accepted/rejected), party, item grid (qty, rate, disc, tax), totals, terms,
   print layout. Marg-style grid: Enter moves cell to cell, Esc cancels, keys to
   insert/delete rows.
S5 Books/Reports: Cash & Bank Book, All Ledgers, Debtors/Creditors Ledgers,
   Sale/Purchase Register, Duties & Taxes, Outstandings (with ageing), Stock
   Status, Stock & Sales Analysis, Re-Order, Daily Analysis, Trial Balance, P&L,
   Balance Sheet. Printable, with date-range filters.
S6 GST: GSTR-1/3B summary views and export (CSV/JSON). e-Way: basic data sheet.
S7 Utilities: Calculator, Calendar, Personal Directory, Note Pad, Printer Setup,
   Standard Narration, backup/restore, Flush Memory.
S8 Quality pass: audit for bugs (totals, rounding, stock going negative, date
   handling, empty states, crashes). Add unit tests for all money and tax math.
   Lint + build clean. Keyboard-only walkthrough of every screen.
S9 Packaging: with electron-builder produce
   - Linux AppImage (x64)
   - Windows .exe (NSIS installer + portable). If cross-building fails here
     (needs wine), do NOT fake it: set up the config, build the AppImage, make
     `npm run dist:win` ready, and write exact Windows build steps in BUILD.md.
   Put outputs in release/. Verify by launching the AppImage.
S10 Final: update README (run, build, shortcut list). Final local commit. DO NOT
   PUSH.

═══ START ═══
First action: create the branch, create SPEC.md (copy this prompt in) and
PROGRESS.md (every task above as a checklist), commit them, then begin S1.
At the end, report: what is done, what is partial, the commands to run it, the
paths to the AppImage/.exe, and how to see all changes: `git log marg-rebuild`
and `git diff <old-branch>..marg-rebuild --stat`.
