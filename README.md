# Estimator

Keyboard-first local pharma distributor ERP & estimator with quotations/estimates, return items, CSV master import, and integer-paise accounting. Built with React, Vite, and Electron using local IndexedDB storage.

---

## Features

- **Estimates & Return Items:** Boxed Estimate / Cash pad layout (`ESTIMATE`, `CASH` / `CREDIT`), return-item deductions (`CR/DR NOTE`), print/PDF export, and atomic conversion to Sale Bill.
- **Billing & Accounting:** Sales, Purchases, Challans, Sale/Purchase Returns, Receipts, Payments, Vouchers, Cheques / P.D. Cheques, Stock valuation, Trial Balance, P&L, Balance Sheet, FIFO Ageing, and GSTR-1 / GSTR-3B / e-Way exports.
- **CSV Import:** Import Parties (`clients`) and Items (`products`) from CSV with template download, preview, error report export, and optional **Skip validation** mode.
- **Local-First & Private:** All data is stored locally in IndexedDB (`marg-pharma-v1`) with salted PBKDF2 user login and JSON Backup/Restore.
- **LAN Multi-Computer Sync & Auto-Backup:** Run one PC as the **Host LAN Server** (`Digital → LAN Portal` or **Switch / Login**) and connect other office PCs on the same Wi-Fi/LAN. Every login fetches the latest database, every save broadcasts live updates over Server-Sent Events (SSE) to almakel connected PCs, and each computer automatically saves rolling JSON backups (`auto-backups/`) on every login, save, and sync.

---

## Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `F1` / `Ctrl+J` | Change Company |
| `Ctrl+U` | Change User |
| `Ctrl+I` | Items (or focus Item 1 in a form) |
| `Ctrl+L` | Parties (or focus Party in a form) |
| `Alt+E` | Quotations / Estimates |
| `Ctrl+F7` | Sale Bill |
| `Ctrl+F3` | Modify Bill |
| `Ctrl+F9` | Bill-Adjustments |
| `Alt+Insert` | Counter Challan |
| `Alt+V` / `Alt+I` | Voucher Entry / Single Entry |
| `Alt+U` / `Alt+Q` | Cheques/Cash / P.D. Cheques/Cash |
| `Alt+L` / `Alt+O` | All Ledgers / Outstandings |
| `F12` / `Shift+F12` | Calculator / Calendar |
| `Ctrl+F1` / `Ctrl+F11` / `Ctrl+F12` | Personal Directory / Printer Setup / Standard Narration |
| `Insert` | Add Sale Item row (anywhere in a document form) |
| `*` | Add Return Item row (anywhere in an estimate form) |
| `Ctrl+Delete` | Remove current item row |
| `Enter` | Move to next field / confirm selection |
| `ArrowUp` / `ArrowDown` | Navigate lists or move between rows in the same column |
| `Ctrl+S` | Save current form |
| `Esc` | Back / Cancel (prompts if unsaved changes exist) |
| `Ctrl+Q` | Exit |

---

## Running Locally

### Prerequisites
- Node.js 22.12 or newer (`.nvmrc` selects Node 22)

### Development
```bash
npm ci
npm run dev
```
Or launch the Electron desktop window:
```bash
npm run electron:dev
```

### Testing & Linting
```bash
npm run lint
npm run test:unit
node --test tests/marg/lanSync.test.mjs
npm run build
```
To run Electron UI tests (requires a desktop display or `xvfb-run -a` on headless Linux):
```bash
npm run test:ui
```

### Desktop Packaging
See [BUILD.md](BUILD.md) for Linux AppImage and Windows NSIS/portable build instructions.
```bash
npm run dist:linux
```
