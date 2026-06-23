// ============================================================
// FILE: utils/mailer.js
// PURPOSE: Sends transactional emails via SMTP (currently only
//          used for forgot-password reset links). Configure your
//          SMTP provider in .env — see the SMTP_* variables.
// NEW CODERS: add new email types as exported async functions
//             following the sendPasswordReset() pattern below.
// ============================================================

require('dotenv').config();
const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'localhost',
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    auth: {
        user: process.env.SMTP_USER || '',
        pass: process.env.SMTP_PASS || ''
    },
    tls: { rejectUnauthorized: process.env.NODE_ENV === 'production' }
});

async function sendMail({ to, subject, html, text }) {
    if (!process.env.SMTP_USER) {
        console.log(`[mailer] SMTP not configured — would send to: ${to} | ${subject}`);
        console.log(`[mailer] Body: ${text}`);
        return { ok: true, preview: text };
    }
    try {
        await transporter.sendMail({
            from: process.env.EMAIL_FROM || `LUSH <${process.env.SMTP_USER}>`,
            to, subject, html, text
        });
        return { ok: true };
    } catch (err) {
        console.error('[mailer] Failed to send:', err.message);
        return { ok: false, error: err.message };
    }
}

async function sendPasswordReset(toEmail, username, resetLink) {
    return sendMail({
        to: toEmail,
        subject: 'Reset your LUSH password',
        text: `Hi ${username},\n\nReset your password here (valid 1 hour):\n${resetLink}\n\nIf you didn't request this, ignore this email.\n\nLUSH Team`,
        html: `<div style="font-family:sans-serif;max-width:520px;margin:auto;background:#15181f;color:#f5f2ea;padding:36px;border-radius:16px;">
            <div style="font-size:2rem;font-weight:900;letter-spacing:0.2em;margin-bottom:16px;background:linear-gradient(90deg,#ff5b3c,#ffb800);-webkit-background-clip:text;-webkit-text-fill-color:transparent">LUSH</div>
            <h2 style="margin:0 0 16px">Reset your password</h2>
            <p style="color:#9aa1b0">Hi <strong style="color:#f5f2ea">${username}</strong>,</p>
            <p style="color:#9aa1b0">Someone requested a password reset for your account. This link expires in <strong style="color:#f5f2ea">1 hour</strong>.</p>
            <div style="text-align:center;margin:32px 0;">
                <a href="${resetLink}" style="background:linear-gradient(90deg,#ff5b3c,#ffb800);color:#fff;padding:14px 32px;border-radius:12px;text-decoration:none;font-weight:700;">Reset Password</a>
            </div>
            <p style="color:#5c6373;font-size:0.82rem">If you didn't request this, ignore this email.<br>
            Link: <a href="${resetLink}" style="color:#ffb800">${resetLink}</a></p>
            <hr style="border:none;border-top:1px solid #262b36;margin:20px 0">
            <p style="color:#5c6373;font-size:0.78rem">© ${new Date().getFullYear()} LUSH</p>
        </div>`
    });
}

module.exports = { sendPasswordReset };
