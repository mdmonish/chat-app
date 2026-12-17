// Rate limits: slow down password guessing, spam and abuse.
const rl = require("express-rate-limit");

const rateLimit = rl.rateLimit || rl;
const common = { standardHeaders: "draft-7", legacyHeaders: false, message: { message: "Too many requests — please slow down and try again shortly." } };

// login / sign-up / password reset: per IP
const authLimiter = rateLimit({ ...common, windowMs: 15 * 60 * 1000, limit: 20 });

// everything under /api: per IP, generous
const apiLimiter = rateLimit({ ...common, windowMs: 60 * 1000, limit: 600 });

module.exports = { authLimiter, apiLimiter };
