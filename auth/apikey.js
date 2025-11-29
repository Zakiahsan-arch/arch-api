/**
 * API Key Management System
 * Fungsi untuk generate, validasi, dan manage API keys
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

// Load environment variables
require('dotenv').config();

const API_KEY_PREFIX = process.env.API_KEY_PREFIX || 'rapi_';
const API_KEY_LENGTH = parseInt(process.env.API_KEY_LENGTH) || 32;
const DATABASE_PATH = process.env.DATABASE_PATH || './database/users.json';

/**
 * Generate random API key
 * @returns {string} API key dengan format: prefix_randomstring
 */
const generateApiKey = () => {
    const randomString = crypto
        .randomBytes(API_KEY_LENGTH)
        .toString('hex')
        .substring(0, API_KEY_LENGTH);
    
    return `${API_KEY_PREFIX}${randomString}`;
};

/**
 * Baca data user dari database
 * @returns {Array} Array of users
 */
const readDatabase = () => {
    try {
        const dbPath = path.join(process.cwd(), DATABASE_PATH);
        
        // Cek apakah file database ada
        if (!fs.existsSync(dbPath)) {
            // Buat folder database kalau belum ada
            const dbDir = path.dirname(dbPath);
            if (!fs.existsSync(dbDir)) {
                fs.mkdirSync(dbDir, { recursive: true });
            }
            
            // Buat file database kosong
            fs.writeFileSync(dbPath, JSON.stringify([], null, 2));
            return [];
        }
        
        const data = fs.readFileSync(dbPath, 'utf8');
        return JSON.parse(data);
    } catch (error) {
        console.error('Error reading database:', error);
        return [];
    }
};

/**
 * Tulis data user ke database
 * @param {Array} users - Array of users
 */
const writeDatabase = (users) => {
    try {
        const dbPath = path.join(process.cwd(), DATABASE_PATH);
        fs.writeFileSync(dbPath, JSON.stringify(users, null, 2));
    } catch (error) {
        console.error('Error writing database:', error);
    }
};

/**
 * Generate API key untuk user
 * @param {string} userId - User ID
 * @returns {Object} Object dengan apiKey dan info
 */
const createApiKey = (userId) => {
    const users = readDatabase();
    const user = users.find(u => u.id === userId);
    
    if (!user) {
        return {
            success: false,
            message: 'User not found'
        };
    }
    
    // Generate API key baru
    const apiKey = generateApiKey();
    
    // Simpan API key ke user
    if (!user.apiKeys) {
        user.apiKeys = [];
    }
    
    const apiKeyData = {
        key: apiKey,
        createdAt: new Date().toISOString(),
        lastUsed: null,
        usageCount: 0,
        isActive: true,
        name: `API Key ${user.apiKeys.length + 1}`
    };
    
    user.apiKeys.push(apiKeyData);
    
    // Update database
    writeDatabase(users);
    
    return {
        success: true,
        apiKey: apiKey,
        data: apiKeyData
    };
};

/**
 * Validasi API key
 * @param {string} apiKey - API key yang mau dicek
 * @returns {Object} Object dengan status validasi dan user info
 */
const validateApiKey = (apiKey) => {
    if (!apiKey || !apiKey.startsWith(API_KEY_PREFIX)) {
        return {
            valid: false,
            message: 'Invalid API key format'
        };
    }
    
    const users = readDatabase();
    
    // Cari user yang punya API key ini
    for (let user of users) {
        if (!user.apiKeys) continue;
        
        const apiKeyData = user.apiKeys.find(k => k.key === apiKey);
        
        if (apiKeyData) {
            // Cek apakah API key masih aktif
            if (!apiKeyData.isActive) {
                return {
                    valid: false,
                    message: 'API key is inactive'
                };
            }
            
            // Update last used dan usage count
            apiKeyData.lastUsed = new Date().toISOString();
            apiKeyData.usageCount = (apiKeyData.usageCount || 0) + 1;
            writeDatabase(users);
            
            return {
                valid: true,
                user: {
                    id: user.id,
                    name: user.name,
                    email: user.email,
                    role: user.role
                },
                apiKeyInfo: {
                    name: apiKeyData.name,
                    createdAt: apiKeyData.createdAt,
                    usageCount: apiKeyData.usageCount
                }
            };
        }
    }
    
    return {
        valid: false,
        message: 'API key not found'
    };
};

/**
 * Get semua API keys milik user
 * @param {string} userId - User ID
 * @returns {Array} Array of API keys
 */
const getUserApiKeys = (userId) => {
    const users = readDatabase();
    const user = users.find(u => u.id === userId);
    
    if (!user) {
        return [];
    }
    
    // Return API keys tapi hide sebagian karakternya
    return (user.apiKeys || []).map(k => ({
        name: k.name,
        key: maskApiKey(k.key),
        fullKey: k.key, // Untuk di dashboard bisa di-copy
        createdAt: k.createdAt,
        lastUsed: k.lastUsed,
        usageCount: k.usageCount,
        isActive: k.isActive
    }));
};

/**
 * Revoke (nonaktifkan) API key
 * @param {string} userId - User ID
 * @param {string} apiKey - API key yang mau di-revoke
 * @returns {Object} Status revoke
 */
const revokeApiKey = (userId, apiKey) => {
    const users = readDatabase();
    const user = users.find(u => u.id === userId);
    
    if (!user) {
        return {
            success: false,
            message: 'User not found'
        };
    }
    
    if (!user.apiKeys) {
        return {
            success: false,
            message: 'No API keys found'
        };
    }
    
    const apiKeyData = user.apiKeys.find(k => k.key === apiKey);
    
    if (!apiKeyData) {
        return {
            success: false,
            message: 'API key not found'
        };
    }
    
    // Set isActive jadi false
    apiKeyData.isActive = false;
    apiKeyData.revokedAt = new Date().toISOString();
    
    writeDatabase(users);
    
    return {
        success: true,
        message: 'API key revoked successfully'
    };
};

/**
 * Delete API key permanently
 * @param {string} userId - User ID
 * @param {string} apiKey - API key yang mau dihapus
 * @returns {Object} Status delete
 */
const deleteApiKey = (userId, apiKey) => {
    const users = readDatabase();
    const user = users.find(u => u.id === userId);
    
    if (!user) {
        return {
            success: false,
            message: 'User not found'
        };
    }
    
    if (!user.apiKeys) {
        return {
            success: false,
            message: 'No API keys found'
        };
    }
    
    const initialLength = user.apiKeys.length;
    user.apiKeys = user.apiKeys.filter(k => k.key !== apiKey);
    
    if (user.apiKeys.length === initialLength) {
        return {
            success: false,
            message: 'API key not found'
        };
    }
    
    writeDatabase(users);
    
    return {
        success: true,
        message: 'API key deleted successfully'
    };
};

/**
 * Mask API key untuk display (hide sebagian karakter)
 * @param {string} apiKey - API key original
 * @returns {string} Masked API key
 */
const maskApiKey = (apiKey) => {
    if (!apiKey) return '';
    
    const parts = apiKey.split('_');
    if (parts.length !== 2) return apiKey;
    
    const prefix = parts[0];
    const key = parts[1];
    
    // Show first 4 and last 4 characters
    const visible = 4;
    const masked = key.substring(0, visible) + 
                   '*'.repeat(key.length - (visible * 2)) + 
                   key.substring(key.length - visible);
    
    return `${prefix}_${masked}`;
};

/**
 * Rename API key
 * @param {string} userId - User ID
 * @param {string} apiKey - API key yang mau di-rename
 * @param {string} newName - Nama baru
 * @returns {Object} Status rename
 */
const renameApiKey = (userId, apiKey, newName) => {
    const users = readDatabase();
    const user = users.find(u => u.id === userId);
    
    if (!user) {
        return {
            success: false,
            message: 'User not found'
        };
    }
    
    if (!user.apiKeys) {
        return {
            success: false,
            message: 'No API keys found'
        };
    }
    
    const apiKeyData = user.apiKeys.find(k => k.key === apiKey);
    
    if (!apiKeyData) {
        return {
            success: false,
            message: 'API key not found'
        };
    }
    
    apiKeyData.name = newName;
    writeDatabase(users);
    
    return {
        success: true,
        message: 'API key renamed successfully'
    };
};

module.exports = {
    generateApiKey,
    createApiKey,
    validateApiKey,
    getUserApiKeys,
    revokeApiKey,
    deleteApiKey,
    maskApiKey,
    renameApiKey
};