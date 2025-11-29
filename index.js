(async () => {
    const express = require('express');
    const fs = require('fs');
    const path = require('path');
    const session = require('express-session');
    const passport = require('passport');
    const GoogleStrategy = require('passport-google-oauth20').Strategy;
    const GitHubStrategy = require('passport-github2').Strategy;
    const set = require('./settings');
    const chalk = require('chalk');
    
    // Load environment variables
    require('dotenv').config();
    
    // Import auth modules
    const { isAuthenticated, isAuthenticatedAPI, isGuest, isAdmin } = require('./auth/middleware');
    const apiKeyModule = require('./auth/apikey');
    
    const app = express();
    const PORT = process.env.PORT || 4000;
    
    const logger = {
        info: (message) => console.log(chalk.dim.blue('•') + chalk.dim(' info  - ') + message),
        ready: (message) => console.log(chalk.dim.green('•') + chalk.dim(' ready - ') + message),
        warn: (message) => console.log(chalk.dim.yellow('•') + chalk.dim(' warn  - ') + message),
        error: (message) => console.log(chalk.dim.red('•') + chalk.dim(' error - ') + message),
        event: (message) => console.log(chalk.dim.cyan('•') + chalk.dim(' event - ') + message)
    };
    
    app.set('trust proxy', true);
    app.set('json spaces', 2);
    
    // Body parsers
    app.use(express.json());
    app.use(express.urlencoded({ extended: false }));
    
    // Session configuration
    app.use(session({
        secret: process.env.SESSION_SECRET || 'your-secret-key-change-this',
        resave: false,
        saveUninitialized: false,
        cookie: { 
            secure: false, // Set true if using HTTPS
            maxAge: 24 * 60 * 60 * 1000 // 24 hours
        }
    }));
    
    // Passport initialization
    app.use(passport.initialize());
    app.use(passport.session());
    
    // Serialize user
    passport.serializeUser((user, done) => {
        done(null, user);
    });
    
    passport.deserializeUser((user, done) => {
        done(null, user);
    });
    
    // Google OAuth Strategy
    if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
        passport.use(new GoogleStrategy({
            clientID: process.env.GOOGLE_CLIENT_ID,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET,
            callbackURL: `${process.env.APP_URL || 'http://localhost:4000'}/auth/google/callback`
        }, async (accessToken, refreshToken, profile, done) => {
            try {
                // Load users database
                const users = readDatabase();
                
                // Check if user exists
                let user = users.find(u => u.id === `google_${profile.id}`);
                
                if (!user) {
                    // Create new user
                    user = {
                        id: `google_${profile.id}`,
                        provider: 'google',
                        name: profile.displayName,
                        email: profile.emails[0].value,
                        avatar: profile.photos[0]?.value,
                        role: 'user',
                        createdAt: new Date().toISOString(),
                        lastLogin: new Date().toISOString(),
                        apiKeys: []
                    };
                    users.push(user);
                    logger.event(`New user registered: ${user.email} (Google)`);
                } else {
                    // Update last login
                    user.lastLogin = new Date().toISOString();
                    logger.event(`User logged in: ${user.email} (Google)`);
                }
                
                // Save to database
                writeDatabase(users);
                
                return done(null, user);
            } catch (error) {
                logger.error(`Google OAuth error: ${error.message}`);
                return done(error, null);
            }
        }));
        logger.info('Google OAuth configured');
    } else {
        logger.warn('Google OAuth not configured (missing credentials in .env)');
    }
    
    // GitHub OAuth Strategy
    if (process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET) {
        passport.use(new GitHubStrategy({
            clientID: process.env.GITHUB_CLIENT_ID,
            clientSecret: process.env.GITHUB_CLIENT_SECRET,
            callbackURL: `${process.env.APP_URL || 'http://localhost:4000'}/auth/github/callback`
        }, async (accessToken, refreshToken, profile, done) => {
            try {
                // Load users database
                const users = readDatabase();
                
                // Check if user exists
                let user = users.find(u => u.id === `github_${profile.id}`);
                
                if (!user) {
                    // Create new user
                    user = {
                        id: `github_${profile.id}`,
                        provider: 'github',
                        name: profile.displayName || profile.username,
                        email: profile.emails?.[0]?.value || `${profile.username}@github.com`,
                        avatar: profile.photos?.[0]?.value,
                        role: 'user',
                        createdAt: new Date().toISOString(),
                        lastLogin: new Date().toISOString(),
                        apiKeys: []
                    };
                    users.push(user);
                    logger.event(`New user registered: ${user.email} (GitHub)`);
                } else {
                    // Update last login
                    user.lastLogin = new Date().toISOString();
                    logger.event(`User logged in: ${user.email} (GitHub)`);
                }
                
                // Save to database
                writeDatabase(users);
                
                return done(null, user);
            } catch (error) {
                logger.error(`GitHub OAuth error: ${error.message}`);
                return done(error, null);
            }
        }));
        logger.info('GitHub OAuth configured');
    } else {
        logger.warn('GitHub OAuth not configured (missing credentials in .env)');
    }
    
    // Database helper functions
    function readDatabase() {
        try {
            const dbPath = path.join(__dirname, process.env.DATABASE_PATH || './database/users.json');
            
            if (!fs.existsSync(dbPath)) {
                const dbDir = path.dirname(dbPath);
                if (!fs.existsSync(dbDir)) {
                    fs.mkdirSync(dbDir, { recursive: true });
                }
                fs.writeFileSync(dbPath, JSON.stringify([], null, 2));
                return [];
            }
            
            const data = fs.readFileSync(dbPath, 'utf8');
            return JSON.parse(data);
        } catch (error) {
            logger.error(`Database read error: ${error.message}`);
            return [];
        }
    }
    
    function writeDatabase(users) {
        try {
            const dbPath = path.join(__dirname, process.env.DATABASE_PATH || './database/users.json');
            fs.writeFileSync(dbPath, JSON.stringify(users, null, 2));
        } catch (error) {
            logger.error(`Database write error: ${error.message}`);
        }
    }
    
    // Static files
    app.use('/', express.static(path.join(__dirname, '/')));
    app.use('/', express.static(path.join(__dirname, 'pages')));
    app.use('/', express.static(path.join(__dirname, 'docs')));
    app.use('/admin', express.static(path.join(__dirname, 'admin')));
    
    logger.info('Starting server initialization...');
    
    // JSON response middleware
    app.use((req, res, next) => {
        const originalJson = res.json;
        res.json = function (data) {
            if (data && typeof data === 'object') {
                const statusCode = res.statusCode || 200;
                
                const responseData = {
                    status: data.status,
                    statusCode: statusCode,
                    creator: set.author.toLowerCase(),
                    ...data
                };
                
                return originalJson.call(this, responseData);
            }
            return originalJson.call(this, data);
        };
        next();
    });
    
    String.prototype.capitalize = function() {
        return this.charAt(0).toUpperCase() + this.slice(1);
    };
    
    // Load scraper module
    logger.info('Loading scraper module...');
    global.scraper = new(await require('./lib/scrape.js'))('./lib/scrape_file');
    global.scrape = await scraper.list();
    
    setInterval(async () => {
        try {
            await scraper.load();
        } catch (error) {
            logger.error(`Failed to reload scraper: ${error.message}`);
        }
    }, 2000);
    
    // ==================== AUTH ROUTES ====================
    
    // Login page
    app.get('/login', isGuest, (req, res) => {
        res.sendFile(path.join(__dirname, '/pages/login.html'));
    });
    
    // Google OAuth
    app.get('/auth/google',
        passport.authenticate('google', { scope: ['profile', 'email'] })
    );
    
    app.get('/auth/google/callback',
        passport.authenticate('google', { failureRedirect: '/login?error=google_auth_failed' }),
        (req, res) => {
            logger.event(`User logged in via Google: ${req.user.email}`);
            res.redirect('/dashboard');
        }
    );
    
    // GitHub OAuth
    app.get('/auth/github',
        passport.authenticate('github', { scope: ['user:email'] })
    );
    
    app.get('/auth/github/callback',
        passport.authenticate('github', { failureRedirect: '/login?error=github_auth_failed' }),
        (req, res) => {
            logger.event(`User logged in via GitHub: ${req.user.email}`);
            res.redirect('/dashboard');
        }
    );
    
    // Logout
    app.get('/logout', (req, res) => {
        const userEmail = req.user?.email;
        req.logout((err) => {
            if (err) {
                logger.error(`Logout error: ${err.message}`);
                return res.redirect('/dashboard');
            }
            if (userEmail) {
                logger.event(`User logged out: ${userEmail}`);
            }
            res.redirect('/');
        });
    });
    
    // Dashboard
    app.get('/dashboard', isAuthenticated, (req, res) => {
        res.sendFile(path.join(__dirname, '/pages/dashboard.html'));
    });
    
    // Playground
    app.get('/playground', (req, res) => {
        res.sendFile(path.join(__dirname, '/pages/playground.html'));
    });
    
    // Admin Panel
    app.get('/admin/panel', isAdmin, (req, res) => {
        res.sendFile(path.join(__dirname, '/admin/panel.html'));
    });
    
    // ==================== API ROUTES ====================
    
    // Get current user info
    app.get('/api/user', isAuthenticatedAPI, (req, res) => {
        res.json({
            status: true,
            user: {
                id: req.user.id,
                name: req.user.name,
                email: req.user.email,
                avatar: req.user.avatar,
                role: req.user.role,
                provider: req.user.provider
            }
        });
    });
    
    // Get user's API keys
    app.get('/api/mykeys', isAuthenticatedAPI, (req, res) => {
        const keys = apiKeyModule.getUserApiKeys(req.user.id);
        res.json({
            status: true,
            keys: keys
        });
    });
    
    // Generate new API key
    app.post('/api/generate-key', isAuthenticatedAPI, (req, res) => {
        const { name } = req.body;
        
        if (!name) {
            return res.status(400).json({
                status: false,
                message: 'Key name is required'
            });
        }
        
        const result = apiKeyModule.createApiKey(req.user.id);
        
        if (result.success) {
            // Update key name if provided
            if (name !== result.data.name) {
                apiKeyModule.renameApiKey(req.user.id, result.apiKey, name);
            }
            
            logger.event(`API key generated: ${req.user.email} - ${name}`);
            
            return res.json({
                status: true,
                apiKey: result.apiKey,
                message: 'API key generated successfully'
            });
        } else {
            return res.status(500).json({
                status: false,
                message: result.message || 'Failed to generate API key'
            });
        }
    });
    
    // Rename API key
    app.post('/api/rename-key', isAuthenticatedAPI, (req, res) => {
        const { apiKey, newName } = req.body;
        
        if (!apiKey || !newName) {
            return res.status(400).json({
                status: false,
                message: 'API key and new name are required'
            });
        }
        
        const result = apiKeyModule.renameApiKey(req.user.id, apiKey, newName);
        
        if (result.success) {
            logger.event(`API key renamed: ${req.user.email} - ${newName}`);
            return res.json(result);
        } else {
            return res.status(400).json(result);
        }
    });
    
    // Revoke API key
    app.post('/api/revoke-key', isAuthenticatedAPI, (req, res) => {
        const { apiKey } = req.body;
        
        if (!apiKey) {
            return res.status(400).json({
                status: false,
                message: 'API key is required'
            });
        }
        
        const result = apiKeyModule.revokeApiKey(req.user.id, apiKey);
        
        if (result.success) {
            logger.event(`API key revoked: ${req.user.email}`);
            return res.json(result);
        } else {
            return res.status(400).json(result);
        }
    });
    
    // Delete API key
    app.post('/api/delete-key', isAuthenticatedAPI, (req, res) => {
        const { apiKey } = req.body;
        
        if (!apiKey) {
            return res.status(400).json({
                status: false,
                message: 'API key is required'
            });
        }
        
        const result = apiKeyModule.deleteApiKey(req.user.id, apiKey);
        
        if (result.success) {
            logger.event(`API key deleted: ${req.user.email}`);
            return res.json(result);
        } else {
            return res.status(400).json(result);
        }
    });
    
    // ==================== ADMIN API ROUTES ====================
    
    // Get admin stats
    app.get('/api/admin/stats', isAdmin, (req, res) => {
        const users = readDatabase();
        
        const totalUsers = users.length;
        const activeKeys = users.reduce((sum, u) => {
            return sum + (u.apiKeys || []).filter(k => k.isActive).length;
        }, 0);
        const totalRequests = users.reduce((sum, u) => {
            return sum + (u.apiKeys || []).reduce((s, k) => s + (k.usageCount || 0), 0);
        }, 0);
        
        res.json({
            status: true,
            stats: {
                totalUsers,
                activeKeys,
                totalRequests
            }
        });
    });
    
    // Get all users (admin)
    app.get('/api/admin/users', isAdmin, (req, res) => {
        const users = readDatabase();
        
        // Remove sensitive data
        const safeUsers = users.map(u => ({
            id: u.id,
            provider: u.provider,
            name: u.name,
            email: u.email,
            avatar: u.avatar,
            role: u.role,
            createdAt: u.createdAt,
            lastLogin: u.lastLogin,
            apiKeys: u.apiKeys || []
        }));
        
        res.json({
            status: true,
            users: safeUsers
        });
    });
    
    // Get all API keys (admin)
    app.get('/api/admin/keys', isAdmin, (req, res) => {
        const users = readDatabase();
        
        const allKeys = [];
        users.forEach(user => {
            if (user.apiKeys) {
                user.apiKeys.forEach(key => {
                    allKeys.push({
                        userId: user.id,
                        userEmail: user.email,
                        name: key.name,
                        key: apiKeyModule.maskApiKey(key.key),
                        fullKey: key.key,
                        isActive: key.isActive,
                        usageCount: key.usageCount || 0,
                        createdAt: key.createdAt,
                        lastUsed: key.lastUsed
                    });
                });
            }
        });
        
        res.json({
            status: true,
            keys: allKeys
        });
    });
    
    // Update user role (admin)
    app.post('/api/admin/update-role', isAdmin, (req, res) => {
        const { userId, role } = req.body;
        
        if (!userId || !role) {
            return res.status(400).json({
                status: false,
                message: 'User ID and role are required'
            });
        }
        
        const users = readDatabase();
        const user = users.find(u => u.id === userId);
        
        if (!user) {
            return res.status(404).json({
                status: false,
                message: 'User not found'
            });
        }
        
        user.role = role;
        writeDatabase(users);
        
        logger.event(`User role updated: ${user.email} → ${role}`);
        
        res.json({
            status: true,
            message: 'User role updated successfully'
        });
    });
    
    // Delete user (admin)
    app.post('/api/admin/delete-user', isAdmin, (req, res) => {
        const { userId } = req.body;
        
        if (!userId) {
            return res.status(400).json({
                status: false,
                message: 'User ID is required'
            });
        }
        
        const users = readDatabase();
        const userIndex = users.findIndex(u => u.id === userId);
        
        if (userIndex === -1) {
            return res.status(404).json({
                status: false,
                message: 'User not found'
            });
        }
        
        const deletedUser = users[userIndex];
        users.splice(userIndex, 1);
        writeDatabase(users);
        
        logger.event(`User deleted: ${deletedUser.email}`);
        
        res.json({
            status: true,
            message: 'User deleted successfully'
        });
    });
    
    // Revoke API key (admin)
    app.post('/api/admin/revoke-key', isAdmin, (req, res) => {
        const { userId, apiKey } = req.body;
        
        if (!userId || !apiKey) {
            return res.status(400).json({
                status: false,
                message: 'User ID and API key are required'
            });
        }
        
        const result = apiKeyModule.revokeApiKey(userId, apiKey);
        
        if (result.success) {
            logger.event(`API key revoked by admin: ${userId}`);
        }
        
        res.json(result);
    });
    
    // ==================== EXISTING ROUTES ====================
    
    // Load API endpoints from /api directory
    function loadEndpointsFromDirectory(directory, baseRoute = '') {
        let endpoints = [];
        const fullPath = path.join(__dirname, directory);
        
        if (!fs.existsSync(fullPath)) {
            logger.warn(`Directory not found: ${fullPath}`);
            return endpoints;
        }
        
        logger.info(`Scanning directory: ${directory}...`);
        const items = fs.readdirSync(fullPath);
        
        items.forEach(item => {
            const itemPath = path.join(fullPath, item);
            const stats = fs.statSync(itemPath);
            
            if (stats.isDirectory()) {
                console.log('');
                logger.info(`Found subdirectory: ${item}`);
                const nestedEndpoints = loadEndpointsFromDirectory(
                    path.join(directory, item), 
                    `${baseRoute}/${item}`
                );
                endpoints = [...endpoints, ...nestedEndpoints];
            } else if (stats.isFile() && item.endsWith('.js')) {
                try {
                    const module = require(itemPath);
                    
                    if (module && module.run && typeof module.run === 'function') {
                        const endpointName = item.replace('.js', '');
                        const endpointPath = `${baseRoute}/${endpointName}`;
                        
                        app.all(endpointPath, module.run);
                        
                        let fullPathWithParams = endpointPath;
                        if (module.params && module.params.length > 0) {
                            fullPathWithParams += '?' + module.params.map(param => `${param}=`).join('&');
                        }
                        
                        const category = module.category || 'Other';
                        const categoryIndex = endpoints.findIndex(endpoint => endpoint.name === category);
                        
                        if (categoryIndex === -1) {
                            endpoints.push({
                                name: category,
                                items: []
                            });
                        }
                        
                        const categoryObj = endpoints.find(endpoint => endpoint.name === category);
                        
                        const endpointObj = {};
                        endpointObj[module.name || endpointName] = {
                            desc: module.desc || 'No description provided',
                            path: fullPathWithParams
                        };
                        
                        categoryObj.items.push(endpointObj);
                        
                        logger.ready(`${chalk.green(endpointPath)} ${chalk.dim('(')}${chalk.cyan(category)}${chalk.dim(')')}`);
                    }
                } catch (error) {
                    logger.error(`Failed to load module ${itemPath}: ${error.message}`);
                }
            }
        });
        
        return endpoints;
    }
    
    // Home page
    app.get('/', (req, res) => {
        res.sendFile(path.join(__dirname, '/pages/index.html'));
    });
    
    logger.info('Loading API endpoints...');
    const allEndpoints = loadEndpointsFromDirectory('api');
    console.log('');
    logger.ready(`Loaded ${allEndpoints.reduce((total, category) => total + category.items.length, 0)} endpoints`);
    
    // Get all endpoints
    app.get('/endpoints', (req, res) => {
        const totalEndpoints = allEndpoints.reduce((total, category) => {
            return total + category.items.length;
        }, 0);
        res.json({
            status: true,
            totalfitur: totalEndpoints,
            endpoints: allEndpoints
        });
    });
    
    // Get settings
    app.get('/set', (req, res) => {
        res.json({
            status: true,
            ...set
        });
    });
    
    // 404 handler
    app.use((req, res, next) => {
        logger.info(`404: ${req.method} ${req.path}`);
        res.status(404).sendFile(process.cwd() + '/docs/err/404.html');
    });
    
    // Error handler
    app.use((err, req, res, next) => {
        logger.error(`500: ${err.message}`);
        res.status(500).sendFile(process.cwd() + '/docs/err/500.html');
    });
    
    // Start server
    app.listen(PORT, () => {
        console.log('');
        logger.ready(`Server started successfully`);
        logger.info(`Local:   ${chalk.cyan(`http://localhost:${PORT}`)}`);
        
        try {
            const { networkInterfaces } = require('os');
            const nets = networkInterfaces();
            const results = {};
            
            for (const name of Object.keys(nets)) {
                for (const net of nets[name]) {
                    if (net.family === 'IPv4' && !net.internal) {
                        if (!results[name]) {
                            results[name] = [];
                        }
                        results[name].push(net.address);
                    }
                }
            }
            
            for (const [, addresses] of Object.entries(results)) {
                for (const addr of addresses) {
                    logger.info(`Network: ${chalk.cyan(`http://${addr}:${PORT}`)}`);
                }
            }
        } catch (error) {
            logger.warn(`Cannot detect network interfaces: ${error.message}`);
        }
        
        logger.info(`${chalk.dim('Ready for connections')}`);
        console.log('');
        logger.info(`🔐 Login page: ${chalk.cyan(`http://localhost:${PORT}/login`)}`);
        logger.info(`📊 Dashboard: ${chalk.cyan(`http://localhost:${PORT}/dashboard`)}`);
        logger.info(`🧪 Playground: ${chalk.cyan(`http://localhost:${PORT}/playground`)}`);
        logger.info(`👨‍💼 Admin Panel: ${chalk.cyan(`http://localhost:${PORT}/admin/panel`)}`);
    });
    
    module.exports = app;
})();
    