# 🔥 BLAZE AUCTION

A full-stack auction, marketplace, and coin-games website built with Node.js, Express, SQLite, and Socket.IO. No build step required — open it in VS Code, install dependencies, and run.

---

## 1. Setup (do this first)

You need **Node.js 18+** installed. Then, in the project folder:

```bash
npm install
npm start
```

The server starts at **http://localhost:3000**.

On first run, the database (`db/blaze.sqlite`) is created automatically, along with a default **admin account**:

- **Username:** `admin`
- **Password:** `Admin@12345`

⚠️ **Log in and change this password immediately.** There's no "change password" UI yet — the simplest way is to sign up a normal account, promote it to `admin` from the Admin Panel → Users, then ban or demote the default `admin` account.

You can also change the default admin credentials before the first run by editing `.env`.

---

## 2. Project structure

```
blaze-auction/
├── server.js              ← main entry point, run this
├── .env                    ← all configurable settings (port, fee %, Discord link, etc.)
├── package.json
│
├── db/
│   ├── database.js         ← SQLite connection + table schemas (all tables defined here)
│   ├── seed.js              ← creates default admin + demo news on first run
│   └── blaze.sqlite         ← the actual database file (auto-created, gitignored)
│
├── middleware/
│   └── auth.js              ← login/role guards used by every protected route
│
├── utils/
│   ├── economy.js           ← ALL coin movement logic (bids, refunds, fees, payouts)
│   └── games.js              ← gambling game math (5% win chance, payouts)
│
├── routes/                  ← one file per site section, all mounted in server.js
│   ├── auth.js               ← /login /signup /logout
│   ├── site.js                ← / /about /contact /news + shared APIs (notifications, /api/me)
│   ├── auctions.js            ← /auctions (browse, create, bid, detail)
│   ├── shop.js                 ← /shop (buy-it-now marketplace)
│   ├── coins.js                 ← /coins (buy/sell coin tickets)
│   ├── games.js                  ← /games (gambling API endpoints)
│   ├── admin.js                   ← /admin (full control panel)
│   ├── manager.js                  ← /manager (auction/shop oversight)
│   └── staff.js                     ← /staff (support tools, reports)
│
├── views/                    ← every HTML page (plain HTML + vanilla JS, no templating engine)
└── public/
    ├── css/                    ← theme.css (design tokens) + one file per page/feature
    └── js/                      ← common.js (navbar/clock/theme) + one file per page/feature
```

---

## 3. How the coin economy works

All coin movement goes through **`utils/economy.js`** — this is intentional, so there's exactly one place to audit. Key flows:

- **New accounts start at 0 coins.** Users top up via the Coins page.
- **Buying/selling coins is manual.** Clicking "Buy Coin" or "Sell Coin" shows instructions and a Discord link — it does **not** charge any real payment automatically. An admin manually verifies the Discord ticket and credits/debits coins from **Admin Panel → Users → Adjust**. This was a deliberate choice: automatically processing real-money payments for a gambling-adjacent platform carries legal/compliance requirements well beyond what boilerplate code can safely handle, so the human-verification step from the original spec is preserved exactly.
- **Auctions:** bidding holds (deducts) your coins immediately. Getting outbid instantly refunds you. When an auction ends, the winner's held coins go to the seller minus a **3% platform fee** (configurable via `AUCTION_FEE_PERCENT` in `.env`).
- **Shop (buy-it-now):** same 3% fee on instant purchases.
- **Games:** every game (Prediction, Coinflip, Dice, Crash) has a **5% win chance**, paying out 19x the bet on a win (or `target`x for Crash). This is configured in `utils/games.js` via `WIN_CHANCE`.

---

## 4. Auction photos & videos

When a seller creates an auction, they **must** upload at least one photo (JPG, PNG, WEBP, or GIF, up to 8MB) so bidders can see what they're bidding on. They can optionally also upload a short video (MP4, WEBM, MOV, or OGG, up to 60MB) for a closer look — useful for showing an item working, condition details, or a 360° view.

- Files are uploaded directly from the seller's device (not pasted as a URL) and stored in `public/uploads/photos/` and `public/uploads/videos/`.
- On the auction detail page, bidders see the photo by default; if a video was uploaded, a small **Photo / Video** tab switcher appears so they can toggle to watch it.
- Auction cards across the site show a small 🎬 badge in the corner when a listing includes a video.
- Upload handling (file types, size limits, storage paths) lives in `utils/upload.js` — change `MAX_PHOTO_MB` / `MAX_VIDEO_MB` there if you need different limits.

---

## 5. Roles & panels

| Role      | Can do |
|-----------|--------|
| `user`    | Bid, buy/sell, play games, request coin tickets |
| `staff`   | + look up users (read-only), view pending coin tickets, file reports to managers/admins |
| `manager` | + manage auctions & shop listings (cancel/settle/recategorize), review staff reports |
| `admin`   | + adjust any user's coins, change roles, ban/unban, view the coin leaderboard, manage news, see everything |

Promote a user's role from **Admin Panel → Users → role dropdown**.

The leaderboard (`Admin Panel → Leaderboard`) is **admin-only**, as specified.

---

## 6. Customizing

- **Site name / Discord link / fee %:** edit `.env`
- **Payment QR code:** open `public/js/coins.js`, find the `openModal('buy')` section — swap the placeholder inline SVG for an `<img src="/img/your-qr.png">` once you have a real payment QR. Drop the image into `public/img/`.
- **Game odds/payouts:** `utils/games.js` — `WIN_CHANCE` constant and the `* 19` payout multipliers.
- **Colors/fonts/theme:** `public/css/theme.css` — all design tokens are CSS variables, both dark and light theme.

---

## 7. Notes on scope

- Coin purchases/sales are **never processed automatically in code** — this matches the manual Discord-ticket flow described in the original request and avoids the legal complexity of real-money gambling payment processing.
- All gambling games are framed as entertainment with openly-stated odds (5% win chance, clearly shown in the UI) rather than hidden mechanics.
- This is a learning/demo-grade project: secrets live in a plaintext `.env` (fine for local/personal use, but use a real secrets manager and HTTPS before exposing this to the public internet).

Every file starts with a comment block explaining what it does and where it's used, so new contributors can navigate the codebase quickly.
