// ============================================================
// FILE: server.js
// PURPOSE: The main entry point. Run `npm start` (or `node
//          server.js`) and this file boots everything:
//            1. Loads environment variables
//            2. Seeds the database (creates default admin etc.)
//            3. Sets up Express middleware (sessions, parsing)
//            4. Mounts every route file from /routes
//            5. Starts Socket.IO for live auction bid updates
//            6. Starts a background timer that auto-settles
//               auctions whose timer has run out
// NEW CODERS: to add a whole new section of the site, create
//             a routes/yourfile.js (see existing ones as a
//             template) and mount it below with app.use(...)
// ============================================================

require('dotenv').config();
const express = require('express');
const session = require('express-session');
const cookieParser = require('cookie-parser');
const path = require('path');
const http = require('http');
const { Server } = require('socket.io');

const seed = require('./db/seed');
const { attachUser } = require('./middleware/auth');
const { sweepExpiredAuctions } = require('./utils/economy');
const { initPlaneCrash } = require('./utils/planeCrash');

// ---- 1. Make sure the database has its tables + default admin ----
seed();

const app = express();
const server = http.createServer(app);
const io = new Server(server);
app.set('io', io); // so route files can grab it via req.app.get('io')

// ---- 2. Core middleware ----
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(session({
    secret: process.env.SESSION_SECRET || 'fallback_secret_change_me',
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 1000 * 60 * 60 * 24 * 7 } // 7 days
}));
app.use(attachUser); // loads req.user on every request if logged in

// Serve static frontend assets (css/js/img)
app.use(express.static(path.join(__dirname, 'public')));

// Make site-wide settings available to any route that wants them
app.use((req, res, next) => {
    res.locals.siteName = process.env.SITE_NAME || 'LUSH';
    res.locals.discordLink = process.env.DISCORD_LINK || 'https://discord.gg/mvSG5nV7p9';
    next();
});

// ---- 3. Mount routes ----
app.use('/', require('./routes/auth'));      // /login /signup /logout
app.use('/', require('./routes/site'));      // / /about /contact /news + shared APIs
app.use('/auctions', require('./routes/auctions'));
app.use('/shop', require('./routes/shop'));
app.use('/coins', require('./routes/coins'));
app.use('/games', require('./routes/games'));
app.use('/admin', require('./routes/admin'));
app.use('/manager', require('./routes/manager'));
app.use('/staff', require('./routes/staff'));

// ---- 4. 404 handler (keep last) ----
app.use((req, res) => {
    res.status(404).sendFile(path.join(__dirname, 'views', '404.html'));
});

// ---- 5. Socket.IO — live auction bid broadcasting + Plane Crash ----
io.on('connection', (socket) => {
    socket.on('watch-auction', (auctionId) => {
        socket.join(`auction-${auctionId}`);
    });
    socket.on('unwatch-auction', (auctionId) => {
        socket.leave(`auction-${auctionId}`);
    });

    // Every visitor on the Games page joins this room so they all
    // see the exact same live Plane Crash round together.
    socket.on('watch-plane-crash', () => {
        socket.join('plane-crash-room');
    });
    socket.on('unwatch-plane-crash', () => {
        socket.leave('plane-crash-room');
    });
});

// Starts the never-ending Plane Crash round loop (waiting -> flying
// -> crashed -> repeat), broadcasting every tick to the shared room.
initPlaneCrash(io);

// ---- 6. Background scheduler: auto-settle finished auctions ----
// Runs every 15 seconds. When an auction's countdown hits zero,
// this picks it up, pays the seller (minus the dev fee), and
// notifies the winner — all via utils/economy.js.
setInterval(() => {
    try {
        const settledCount = sweepExpiredAuctions();
        if (settledCount > 0) {
            io.emit('auctions-settled', { count: settledCount });
        }
    } catch (err) {
        console.error('[scheduler] Error settling auctions:', err);
    }
}, 15000);

// ---- 7. Start the server ----
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log('========================================');
    console.log('   LUSH server is now running   ');
    console.log('========================================');
    console.log(`LUSH running at http://localhost:${PORT}`);
    console.log(`Default admin login -> ${process.env.DEFAULT_ADMIN_USERNAME} / ${process.env.DEFAULT_ADMIN_PASSWORD}`);
});
