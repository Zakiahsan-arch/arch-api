module.exports = {
    // Application Info
    name: {
        main: 'REST API',
        copyright: 'Zaki REST API'
    },
    
    // Description
    description: 'Modern REST API with OAuth authentication, API key management, and admin dashboard. Fast, secure, and easy to use.',
    
    // Author Info
    author: 'Zaki',
    
    // Icon/Logo
    icon: 'docs/image/icon.png',
    
    // Version
    version: '2.0.0',
    
    // Social Links
    links: [
        {
            name: 'GitHub',
            url: 'https://github.com/Zakiahsan-arch'
        },
        {
            name: 'WhatsApp Channel',
            url: 'https://whatsapp.com/channel/'
        },
        {
            name: 'Documentation',
            url: '/endpoints'
        }
    ],
    
    // Information URL
    info_url: 'https://github.com/Zakiahsan-arch',
    
    // Features
    features: [
        'OAuth Authentication (Google & GitHub)',
        'API Key Management',
        'User Dashboard',
        'Admin Panel',
        'Rate Limiting',
        'API Playground',
        'Auto-Discovery Endpoints',
        'Real-time Statistics'
    ],
    
    // API Configuration
    api: {
        prefix: '/api',
        version: 'v1',
        rateLimit: {
            windowMs: 60000, // 1 minute
            maxRequests: 100
        }
    },
    
    // OAuth Providers
    oauth: {
        providers: ['google', 'github'],
        google: {
            enabled: true,
            name: 'Google'
        },
        github: {
            enabled: true,
            name: 'GitHub'
        }
    },
    
    // Admin Settings
    admin: {
        defaultRole: 'user',
        maxApiKeysPerUser: 5,
        enableRegistration: true
    },
    
    // Server Info
    server: {
        port: process.env.PORT || 4000,
        host: process.env.APP_URL || 'http://localhost:4000'
    },
    
    // Contact
    contact: {
        email: 'muhammadzakiahsan@gmail.com',
        telegram: '@',
        discord: 'Your Discord Server'
    }
};