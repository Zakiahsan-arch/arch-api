/**
 * Authentication Middleware
 * Fungsi untuk cek apakah user sudah login atau belum
 */

// Middleware untuk cek apakah user sudah login
const isAuthenticated = (req, res, next) => {
    if (req.isAuthenticated()) {
        // User sudah login, lanjutkan ke route berikutnya
        return next();
    }
    
    // User belum login, redirect ke halaman login
    res.redirect('/login');
};

// Middleware untuk cek apakah user sudah login (untuk API endpoint)
const isAuthenticatedAPI = (req, res, next) => {
    if (req.isAuthenticated()) {
        // User sudah login, lanjutkan
        return next();
    }
    
    // User belum login, return JSON error
    return res.status(401).json({
        status: false,
        statusCode: 401,
        message: 'Unauthorized. Please login first.',
        error: 'Authentication required'
    });
};

// Middleware untuk cek apakah user BELUM login (untuk halaman login/register)
const isGuest = (req, res, next) => {
    if (!req.isAuthenticated()) {
        // User belum login, lanjutkan
        return next();
    }
    
    // User sudah login, redirect ke dashboard
    res.redirect('/dashboard');
};

// Middleware untuk cek API Key (untuk public API)
const checkApiKey = (req, res, next) => {
    // Ambil API key dari query, header, atau body
    const apiKey = req.query.apikey || 
                   req.headers['x-api-key'] || 
                   req.body.apikey;
    
    if (!apiKey) {
        return res.status(401).json({
            status: false,
            statusCode: 401,
            message: 'API Key is required',
            error: 'Missing API key. Please provide apikey in query parameter or x-api-key header.'
        });
    }
    
    // TODO: Nanti kita akan validasi API key ke database
    // Untuk sekarang, kita terima semua API key yang ada
    
    // Simpan API key info ke request untuk dipakai di endpoint
    req.apiKey = apiKey;
    req.apiKeyValid = true;
    
    next();
};

// Middleware untuk rate limiting (sederhana)
const rateLimit = (maxRequests = 100, windowMs = 60000) => {
    // Simpan request count per IP
    const requests = new Map();
    
    return (req, res, next) => {
        const ip = req.ip || req.connection.remoteAddress;
        const now = Date.now();
        
        // Ambil data request untuk IP ini
        let userData = requests.get(ip);
        
        if (!userData) {
            // IP baru, buat entry baru
            userData = {
                count: 1,
                resetTime: now + windowMs
            };
            requests.set(ip, userData);
            return next();
        }
        
        // Cek apakah sudah waktunya reset
        if (now > userData.resetTime) {
            userData.count = 1;
            userData.resetTime = now + windowMs;
            return next();
        }
        
        // Increment count
        userData.count++;
        
        // Cek apakah melebihi limit
        if (userData.count > maxRequests) {
            return res.status(429).json({
                status: false,
                statusCode: 429,
                message: 'Too many requests',
                error: `Rate limit exceeded. Maximum ${maxRequests} requests per ${windowMs/1000} seconds.`,
                retryAfter: Math.ceil((userData.resetTime - now) / 1000)
            });
        }
        
        // Set header info untuk rate limit
        res.setHeader('X-RateLimit-Limit', maxRequests);
        res.setHeader('X-RateLimit-Remaining', maxRequests - userData.count);
        res.setHeader('X-RateLimit-Reset', userData.resetTime);
        
        next();
    };
};

// Middleware untuk admin only
const isAdmin = (req, res, next) => {
    if (!req.isAuthenticated()) {
        return res.redirect('/login');
    }
    
    // Cek apakah user adalah admin
    if (req.user && req.user.role === 'admin') {
        return next();
    }
    
    // Bukan admin, redirect atau error
    return res.status(403).json({
        status: false,
        statusCode: 403,
        message: 'Forbidden',
        error: 'Admin access required'
    });
};

module.exports = {
    isAuthenticated,
    isAuthenticatedAPI,
    isGuest,
    checkApiKey,
    rateLimit,
    isAdmin
};