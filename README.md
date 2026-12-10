# MRPscan — UI/UX Design Mockup

This is a **static, click-through HTML/CSS/JS prototype** of the MRPscan app's screens and flows — cream/red brand theme, Android phone-frame mockup. It is a **design reference only** (no real backend, no real auth) meant to guide the actual React Native implementation in `frontend/`.

## How to preview

No build step needed — it's plain HTML/CSS/JS.

```bash
cd design-mockup
python -m http.server 8103
```

Then open `http://localhost:8103` in a browser (resize to a phone-width viewport, e.g. 375×812, for the intended look).

## What's covered

- **Onboarding**: Splash → Login → Signup + phone OTP → GST verification → success → Home
- **Forgot User ID / Forgot Password** flows (OTP-based)
- **Home / Dashboard**: trial/license tile, live date/time, MCX + Gold(24K) rate cards, **Bhaw tile** (see API section below), floating bottom nav (Home / Scanner / Pratham AI)
- **Scanner flow**: Capture (camera/upload) → Processing → Review (editable Gold/Diamond/Labour breakdown) → Final Result → Generate Invoice
- **Settings** (hamburger menu): Dashboard Settings (rate-card visibility toggles), Masters → Rates, Business Profile, Wishlist, full Employee Manager (list/add/permissions/password/detail)

Screens are hidden `<section class="screen">` elements toggled by class in `script.js`; there's no router — every screen already exists in the DOM.

## Live Bhaw (gold rate) integration

The Home screen's **Bhaw tile** is already wired to a real, working API — this is the exact contract to implement in the real app:

```
GET https://17gdivfex7.execute-api.ap-south-1.amazonaws.com/bhaw

Response 200 (application/json):
{
  "source": "jmd_patil",
  "name": "JMD Patil",
  "cash_bhaw": -2500,      // can be null if not yet updated by that vendor
  "rtgs_bhaw": 2900,       // can be null
  "updated_at": "2026-08-27T11:52:12+0530"
}
```

- This always returns whichever vendor is currently "active" — that selection is controlled elsewhere (a separate internal admin dashboard), MRPscan only ever needs this one **read-only** GET.
- Poll every 30s while the Home screen is visible.
- If `cash_bhaw` / `rtgs_bhaw` is `null`, show `—` instead of a number (see `formatBhaw()` in `script.js`).
- See `script.js` (search for `BHAW_URL`) for the full working reference implementation, including the separate admin-only endpoints used just to demo source-switching in this mockup (not needed in the real app).

## Notes for implementation

- All screen content for Settings-menu screens (Dashboard Settings, Masters, Employee Manager, etc.) was built by reading the actual screen files in `frontend/app/dashboard/**` — field names, labels, and flow order match the real app; only the visual theme differs (cream/red instead of the old dark-green placeholder branding).
- Several Settings-menu items are intentionally **not yet built** here (Password Manager, Credits & Subscription, Market Rates edit screens, Inventory, Invoice Preview) — ask before assuming a screen doesn't exist in the real app just because it's missing from this mockup.

## Changelog

### 10 Dec 2026

- **Live demo:** https://kookie001.github.io/mrpscan-design-mockup/?v=134
- **Code changes in this update:** https://github.com/kookie001/mrpscan-design-mockup/commit/bca5d2c

**Added**
- **Settings tile** (gear icon) in the Settings menu. It opens a page with three rows: **Dashboard Settings, Masters, Employee**.
- **GST No. -> Apply** on GST Invoice customer details. After applying, the buyer's business name, address and GST status show in a card, and Customer Name, Address and PAN fill in automatically (still editable) and flow into the invoice. The button goes back to Apply if the GST number is changed. Backend is a dummy lookup.
- **Choose Gold Rate View** is now a table: rows 24K, 22K, 20K, 18K, 14K, 9K; columns MCX, RTGS1, RTGS2, Retail (Cash is now called Retail). Everything starts empty and any cells can be selected. Selected boxes are red with a black outline, and the cell gets a light red background.
- A dropdown arrow on the **+ Add Data** card.

**Changed**
- **Choose a Bullion** moved from Dashboard Settings to **Masters -> Gold**. Dashboard Settings now has only Choose Gold Rate View.
- **Choose a Bullion** selection is red instead of golden.
- Pricing FAQ and the Choose Gold Rate View FAQ updated to match.

**Fixed**
- The new Settings page no longer shows the old Settings menu behind it.

### 5 Dec 2026

- **Live demo:** https://kookie001.github.io/mrpscan-design-mockup/?v=130
- **Code changes in this update:** https://github.com/kookie001/mrpscan-design-mockup/commit/ce99628

**Added**
- **History search:** a search bar on top of History searches all four histories, ignoring capital/small letters. Each result shows the name, its category in brackets and the date; tapping it opens the item.
- **Employee created popup:** after the last **Continue** (MPIN step) of Add New Employee, "Your employee has been created successfully" shows for 5 seconds, with a **(×)** to close it.
- **Scanner demo buttons** on the camera screen: **1 · Complete tag** and **2 · Incomplete tag**.
- **+ Add Data** (incomplete tag only, below Other Charges): add Gold, Diamond, Color Stone, Labour or Wastage by hand. Each tile appears in its fixed place, hand-added tiles have a **(×)**, and the amounts typed in add up to the MRP.
- **Colorstone 1** tile: Weight, CS Rate, CS Amount.

**Changed**
- **Scanner result:** empty fields no longer block **Generate Invoice** (no red border or shake). Parts left empty on an incomplete tag are not listed in the invoice.

### 3 Dec 2026

- **Live demo:** https://kookie001.github.io/mrpscan-design-mockup/?v=126
- **Code changes in this update:** https://github.com/kookie001/mrpscan-design-mockup/commit/771debd

**Changed**
- **Pricing:** lifetime access is now **₹ 15,000 + GST** (was ₹ 12,000) on the Subscription screen and in the pricing FAQ (English and Hindi).
- **Subscription screen:** the Free Trial and Subscription cards use flat colours; the gradient and shine are gone.
- **Scanner result, Tax card:** the **tax %** is now the editable field (default 3%). The tax amount is calculated from it, is read-only, and shows only when the tax radio button is on.

### 2 Dec 2026

- **Live demo:** https://kookie001.github.io/mrpscan-design-mockup/?v=123
- **Code changes in this update:** https://github.com/kookie001/mrpscan-design-mockup/commit/1e82940

**Removed**
- The **"Whose history can they see?"** section ("Own history only" / "All employees' history") from **Set Permissions -> 5. History**. The block now has only the four checkboxes: A. Tag History, B. Cart History, C. Wishlist History, D. Estimated Invoice History.

### 1 Dec 2026

- **Live demo:** https://kookie001.github.io/mrpscan-design-mockup/?v=122
- **Code changes in this update:** https://github.com/kookie001/mrpscan-design-mockup/commit/2bd9528

**Changed**
- **Login opens straight on the MPIN.** After the splash the app lands on Login with the remembered number ("Logging in as +91 98••• ••210") and only the 4-digit MPIN; entering it opens Home. "Not you? Change number" opens the phone + OTP flow. The Create account screen no longer opens first; "New user? Create account" on Login opens it. Demo MPIN is now **1111**.
- **History is numbered and renamed:** 1. Tag scan history, 2. Wishlist history, 3. Estimates (was Reports), 4. Cart History (was Checkout history).
- **Set Permissions** blocks are numbered 1-4.

**Added**
- **5. History in Set Permissions:** checkboxes for A. Tag History, B. Cart History, C. Wishlist History, D. Estimated Invoice History (all on by default), plus "Own history only" / "All employees' history".
- **Credits Used** card on the employee's page (total used, this month, last used). Tapping it opens a day-wise list of how the credits were used (1 tag scan = 1 credit, dummy data).

### 30 Nov 2026 (update 2)

- **Live demo:** https://kookie001.github.io/mrpscan-design-mockup/?v=121
- **Code changes in this update:** https://github.com/kookie001/mrpscan-design-mockup/commit/96e0568

**Added**
- **Tax (3%) card** on the scanner result, under Other Charges. It shows 3% of the MRP by default, the amount can be edited by tapping it, and a radio button turns it on or off (off by default). When on, it is added to the MRP at the top.
- **Discount card** under Tax. The salesman types a rupee amount and the MRP at the top goes down straight away. The discount also shows as a minus row in the Estimated Invoice breakdown.
- **Reports** in History (4th tile): a list of Estimated Invoices. An entry is saved only when the estimate is saved (Drive icon) or downloaded/printed. Tapping one opens that estimate read-only. A few dummy reports are included.

**Changed**
- **History lists open on their own page.** Tag scan history, Wishlist history, Checkout history and Reports are no longer dropdowns; each tile opens a separate page with its list.
- Discount input shows a single glowing outline when typing (the inner black outline is gone).

### 30 Nov 2026

- **Live demo:** https://kookie001.github.io/mrpscan-design-mockup/?v=116
- **Code changes in this update:** https://github.com/kookie001/mrpscan-design-mockup/commit/6e67c3d

**Changed**
- **Tab order swapped** on the invoice page: **Estimated Invoice** first with "(No tax)" under it, then **GST Invoice** with "(with tax)" under it.
- **Estimated Invoice is now the default.** "Generate Invoice" opens the Estimated Invoice tab from the scanner result, the cart and the wishlist read-only page.

**Added**
- **Item Name and Item Code in the MRP Breakdown** on the Estimated Invoice, shown at the top of the card (and on every item's card when coming from the cart). The WhatsApp/Gmail share text includes them too.
- **Estimate PDF:** Download / Print on the Estimated Invoice now prints only the "Estimated Invoice (No tax)" heading and the breakdown card(s) on a clean A4 page (use "Save as PDF" in the print dialog).

**Fixed**
- The estimate print/PDF came out blank, because the tax-invoice print rules hid everything else on the page.

### 26 Nov 2026

- **Live demo:** https://kookie001.github.io/mrpscan-design-mockup/?v=113
- **Code changes in this update:** https://github.com/kookie001/mrpscan-design-mockup/commit/87a3747

**Added**
- **Invoice page with 2 tabs.** "Generate Invoice" now opens a page with:
  - **GST Invoice (with tax):** the existing flow, unchanged (customer details → Preview Invoice / E-Invoice popup).
  - **Estimated Invoice (without tax):** an **MRP Breakdown** card filled from the scanned values. Gold and Labour always show; Diamond, Wastage and Other Charges show only when the tag has them; Final MRP is the total of the lines. From a cart it shows a small breakdown per item plus a **Grand Total**.
  - Share options (demo): WhatsApp, Google Drive, Download, Gmail, Print, plus "Share on WhatsApp" and "Download" buttons.
- **Share icon row on Invoice Preview** (WhatsApp, Drive, Download, Gmail, Print), so both invoice screens have the same options.
- **Wishlist → read-only Scanner Result.** Opening a wishlist item shows a non-editable page: MRP Rate Amount, Item Name / Item Code tiles, Gold, Diamond, Labour Charge (with Final Labour Amount inside the card) and Wastage cards, MRP Breakdown, the formula note, and Generate Invoice.
- **"Gold + DMD"** option in Scanner Result → Wastage → Weight Used (design only; its formula is not applied yet).

**Changed**
- Scanner Result: "Item Number" label renamed to **"Item Code"**.
