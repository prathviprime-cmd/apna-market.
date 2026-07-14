const express = require("express");
const session = require("express-session");
const bodyParser = require("body-parser");
const bcrypt = require("bcryptjs");
const path = require("path");
const fs = require("fs");
const { v4: uuidv4 } = require("uuid");

const { readDB, writeDB } = require("./utils/db");

// ---------- Tiny built-in .env loader (no extra dependency needed) ----------
(function loadEnvFile() {
  const envPath = path.join(__dirname, ".env");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf-8").split("\n");
  lines.forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) return;
    const idx = trimmed.indexOf("=");
    if (idx === -1) return;
    const key = trimmed.slice(0, idx).trim();
    let value = trimmed.slice(idx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  });
})();

const app = express();
const PORT = process.env.PORT || 5000;

// ---------- Auto-seed admin + demo seller on first boot ----------
// Change these via environment variables before first run if you want a
// different admin login. Defaults are used only if no admin exists yet.
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "admin@apnamarket.com";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "Admin@123";

function seedIfNeeded() {
  const db = readDB();
  let changed = false;

  if (!db.users.find((u) => u.role === "admin")) {
    const hashed = bcrypt.hashSync(ADMIN_PASSWORD, 10);
    db.users.push({
      id: "admin-001",
      name: "Admin",
      email: ADMIN_EMAIL,
      password: hashed,
      role: "admin",
      plan: "unlimited",
      createdAt: new Date().toISOString(),
    });
    changed = true;
    console.log("--------------------------------------------------");
    console.log("Admin account created (pehli baar server start hone par):");
    console.log("Email:   ", ADMIN_EMAIL);
    console.log("Password:", ADMIN_PASSWORD);
    console.log("Admin login page: http://localhost:" + PORT + "/admin/login");
    console.log("Ye password change karna ho to ADMIN_PASSWORD env var set karke server restart karein.");
    console.log("--------------------------------------------------");
  }

  if (!db.users.find((u) => u.id === "seed-seller-001")) {
    const hashed = bcrypt.hashSync("Seller@123", 10);
    db.users.push({
      id: "seed-seller-001",
      name: "Apna Market Store",
      email: "store@apnamarket.com",
      password: hashed,
      role: "seller",
      plan: "unlimited",
      createdAt: new Date().toISOString(),
    });
    changed = true;
  }

  if (changed) writeDB(db);
}

seedIfNeeded();

// ---------- View engine ----------
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

// ---------- Middleware ----------
app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, "public")));

app.use(
  session({
    secret: process.env.SESSION_SECRET || "apna-market-secret-key-change-me",
    resave: false,
    saveUninitialized: false,
    cookie: {
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    },
  })
);

// Make logged-in user + cart/wishlist counts available to all views
app.use((req, res, next) => {
  res.locals.currentUser = req.session.user || null;
  res.locals.cartCount = 0;
  res.locals.wishlistCount = 0;

  if (req.session.user) {
    const db = readDB();
    const cart = db.carts.find((c) => c.userId === req.session.user.id);
    const wishlist = db.wishlists.find((w) => w.userId === req.session.user.id);
    if (cart) res.locals.cartCount = cart.items.reduce((sum, i) => sum + i.qty, 0);
    if (wishlist) res.locals.wishlistCount = wishlist.productIds.length;
  }

  next();
});

// ---------- Routes ----------
app.use("/", require("./routes/auth"));
app.use("/", require("./routes/products"));
app.use("/", require("./routes/orders"));
app.use("/", require("./routes/cart"));
app.use("/", require("./routes/wishlist"));
app.use("/", require("./routes/reviews"));
app.use("/", require("./routes/payment"));
app.use("/", require("./routes/checkout"));
app.use("/", require("./routes/subscription"));
app.use("/", require("./routes/dashboard"));
app.use("/", require("./routes/admin"));
app.use("/", require("./routes/support"));

// ---------- 404 ----------
app.use((req, res) => {
  res.status(404).send("Page nahi mila. <a href='/'>Home par jaayein</a>");
});

app.listen(PORT, () => {
  console.log(`Apna Market chal raha hai: http://localhost:${PORT}`);
  const { isRazorpayConfigured } = require("./utils/razorpay");
  if (isRazorpayConfigured()) {
    console.log("Razorpay: ENABLED (online orders real payment se hoga)");
  } else {
    console.log("Razorpay: DISABLED — RAZORPAY_KEY_ID aur RAZORPAY_KEY_SECRET env vars set karein to enable karein.");
    console.log("Abhi online order status sirf 'payment_pending' rahega (manual flow).");
  }
});
