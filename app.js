require('dotenv').config()

const crypto = require('crypto')
const fs = require('fs')
const path = require('path')
const bcrypt = require('bcryptjs')
const connectPgSimple = require('connect-pg-simple')
const express = require('express')
const nodemailer = require('nodemailer')
const session = require('express-session')
const multer = require('multer')
const { Pool } = require('pg')
const { parsePhoneNumberFromString } = require('libphonenumber-js/min')

const app = express()
const port = Number(process.env.PORT || 3000)
const clientDist = path.join(__dirname, 'client', 'dist')
const avatarDirectory = path.join(__dirname, 'uploads', 'avatars')
const gameCoverDirectory = path.join(__dirname, 'uploads', 'games')
const gameScreenshotDirectory = gameCoverDirectory
const teamImageDirectory = path.join(__dirname, 'uploads', 'team')
const adminRoleChangeLock = 74329162
const PgSessionStore = connectPgSimple(session)
const configuredAppUrl = process.env.APP_URL ? new URL(process.env.APP_URL) : null
if (configuredAppUrl && !['http:', 'https:'].includes(configuredAppUrl.protocol)) {
    throw new Error('APP_URL deve usar HTTP ou HTTPS')
}
if (process.env.NODE_ENV === 'production' && configuredAppUrl && configuredAppUrl.protocol !== 'https:') {
    throw new Error('APP_URL deve usar HTTPS em produção')
}
const appUrl = configuredAppUrl
    ? configuredAppUrl.origin
    : process.env.NODE_ENV === 'production' ? '' : 'http://127.0.0.1:5173'
const configuredFacebookVersion = process.env.FACEBOOK_GRAPH_VERSION || 'v27.0'
const facebookGraphVersion = /^v\d+\.\d+$/.test(configuredFacebookVersion)
    ? configuredFacebookVersion
    : 'v27.0'
const oauthProviders = {
    google: {
        clientId: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        tokenMethod: 'POST',
        authorizationUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
        tokenUrl: 'https://oauth2.googleapis.com/token',
        userInfoUrl: 'https://openidconnect.googleapis.com/v1/userinfo',
        scopes: ['openid', 'email', 'profile']
    },
    facebook: {
        clientId: process.env.FACEBOOK_APP_ID,
        clientSecret: process.env.FACEBOOK_APP_SECRET,
        tokenMethod: 'GET',
        authorizationUrl: `https://www.facebook.com/${facebookGraphVersion}/dialog/oauth`,
        tokenUrl: `https://graph.facebook.com/${facebookGraphVersion}/oauth/access_token`,
        userInfoUrl: `https://graph.facebook.com/${facebookGraphVersion}/me?fields=id,name,email`,
        scopes: ['email', 'public_profile']
    },
    discord: {
        clientId: process.env.DISCORD_CLIENT_ID,
        clientSecret: process.env.DISCORD_CLIENT_SECRET,
        tokenMethod: 'POST',
        authorizationUrl: 'https://discord.com/oauth2/authorize',
        tokenUrl: 'https://discord.com/api/oauth2/token',
        userInfoUrl: 'https://discord.com/api/users/@me',
        scopes: ['identify', 'email']
    }
}

if (process.env.NODE_ENV === 'production' && !process.env.SESSION_SECRET) {
    throw new Error('SESSION_SECRET deve ser definido em produção')
}

const sessionSecret = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex')
const databaseConfig = process.env.DATABASE_URL
    ? {
        connectionString: process.env.DATABASE_URL,
        ...(process.env.PGSSL === 'true' ? { ssl: { rejectUnauthorized: true } } : {})
    }
    : {
        host: process.env.PGHOST || '127.0.0.1',
        port: Number(process.env.PGPORT || 5432),
        user: process.env.PGUSER || 'postgres',
        password: process.env.PGPASSWORD,
        database: process.env.PGDATABASE || 'ngolaspaces',
        ssl: process.env.PGSSL === 'true' ? { rejectUnauthorized: true } : false
    }
const db = new Pool(databaseConfig)

const imageExtensions = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp'
}

class UploadValidationError extends Error {
    constructor(message) {
        super(message)
        this.name = 'UploadValidationError'
    }
}

class OAuthProfileError extends Error {
    constructor(code) {
        super(code)
        this.code = code
    }
}

class OAuthEmailConflictError extends Error {}

fs.mkdirSync(avatarDirectory, { recursive: true })
fs.mkdirSync(gameCoverDirectory, { recursive: true })
fs.mkdirSync(teamImageDirectory, { recursive: true })

const upload = multer({
    storage: multer.diskStorage({
        destination: avatarDirectory,
        filename: (req, file, callback) => {
            callback(null, `${crypto.randomUUID()}${imageExtensions[file.mimetype]}`)
        }
    }),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (req, file, callback) => {
        if (!imageExtensions[file.mimetype]) {
            callback(new UploadValidationError('Formato não suportado. Use JPG, PNG ou WEBP.'))
            return
        }
        callback(null, true)
    }
})

const coverUpload = multer({
    storage: multer.diskStorage({
        destination: gameCoverDirectory,
        filename: (req, file, callback) => {
            callback(null, `${crypto.randomUUID()}${imageExtensions[file.mimetype]}`)
        }
    }),
    limits: { fileSize: 8 * 1024 * 1024 },
    fileFilter: (req, file, callback) => {
        if (!imageExtensions[file.mimetype]) {
            callback(new UploadValidationError('Formato não suportado. Use JPG, PNG ou WEBP.'))
            return
        }
        callback(null, true)
    }
})

const teamImageUpload = multer({
    storage: multer.diskStorage({
        destination: teamImageDirectory,
        filename: (req, file, callback) => {
            callback(null, `${crypto.randomUUID()}${imageExtensions[file.mimetype]}`)
        }
    }),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (req, file, callback) => {
        if (!imageExtensions[file.mimetype]) {
            callback(new UploadValidationError('Formato não suportado. Use JPG, PNG ou WEBP.'))
            return
        }
        callback(null, true)
    }
})

const screenshotUpload = multer({
    storage: multer.diskStorage({
        destination: gameScreenshotDirectory,
        filename: (req, file, callback) => {
            callback(null, `${crypto.randomUUID()}${imageExtensions[file.mimetype]}`)
        }
    }),
    limits: { fileSize: 8 * 1024 * 1024, files: 10 },
    fileFilter: (req, file, callback) => {
        if (!imageExtensions[file.mimetype]) {
            callback(new UploadValidationError('Formato não suportado. Use JPG, PNG ou WEBP.'))
            return
        }
        callback(null, true)
    }
})

app.set('trust proxy', process.env.NODE_ENV === 'production' ? 1 : false)
app.use(express.json({ limit: '1mb' }))
app.use(express.urlencoded({ extended: false }))
app.use(session({
    name: 'ngolaspaces.sid',
    store: new PgSessionStore({
        pool: db,
        tableName: 'user_sessions',
        createTableIfMissing: true
    }),
    secret: sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        maxAge: 7 * 24 * 60 * 60 * 1000
    }
}))

const gameIdBySlug = 'COALESCE((SELECT id FROM games WHERE slug = $1), (SELECT game_id FROM game_slug_aliases WHERE alias_slug = $1))'

function publicUser(row) {
    return {
        id: row.id,
        name: row.nome,
        username: row.username,
        email: row.email,
        phoneNumber: row.phone_number || null,
        phoneVerified: Boolean(row.phone_verified_at),
        avatarUrl: row.imagem || null,
        role: row.role || 'user',
        platformAnimationEnabled: row.platform_animation_enabled !== false,
        hasPassword: typeof row.senha === 'string' && row.senha.length > 0,
        accountStatus: row.account_status || 'active',
        deactivatedAt: row.deactivated_at || null
    }
}

async function requireAuth(req, res, next) {
    if (!req.session.userId) {
        return res.status(401).json({ success: false, message: 'Inicia sessão para continuar.' })
    }

    try {
        const result = await db.query(
            'SELECT account_status FROM usuarios WHERE id = $1',
            [req.session.userId]
        )
        if (result.rows[0] && result.rows[0].account_status === 'active') return next()

        const isDeactivated = result.rows[0]?.account_status === 'deactivated'
        await new Promise((resolve, reject) => req.session.destroy((error) => error ? reject(error) : resolve()))
        res.clearCookie('ngolaspaces.sid', {
            httpOnly: true,
            sameSite: 'lax',
            secure: process.env.NODE_ENV === 'production'
        })
        return res.status(isDeactivated ? 423 : 401).json({
            success: false,
            code: isDeactivated ? 'ACCOUNT_DEACTIVATED' : 'SESSION_EXPIRED',
            message: isDeactivated
                ? 'A conta está desactivada. Inicia sessão para pedir a reactivação.'
                : 'A sessão expirou. Inicia sessão novamente.'
        })
    } catch (error) {
        return next(error)
    }
}

async function requireAdmin(req, res, next) {
    if (!req.session.userId) {
        return res.status(401).json({ success: false, message: 'Inicia sessão para continuar.' })
    }

    try {
        const result = await db.query('SELECT role FROM usuarios WHERE id = $1', [req.session.userId])
        if (!result.rows[0]) {
            return res.status(401).json({ success: false, message: 'A sessão expirou. Inicia sessão novamente.' })
        }
        if (result.rows[0].role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Não tens permissões de administrador.' })
        }
        return next()
    } catch (error) {
        return next(error)
    }
}

function regenerateSession(req) {
    return new Promise((resolve, reject) => {
        req.session.regenerate((error) => error ? reject(error) : resolve())
    })
}

function saveSession(req) {
    return new Promise((resolve, reject) => {
        req.session.save((error) => error ? reject(error) : resolve())
    })
}

function emailDeliveryConfigured() {
    return Boolean(process.env.SMTP_HOST && process.env.SMTP_FROM)
}

function smsDeliveryConfigured() {
    return Boolean(
        process.env.TWILIO_ACCOUNT_SID &&
        process.env.TWILIO_AUTH_TOKEN &&
        process.env.TWILIO_FROM_NUMBER
    )
}

function whatsappDeliveryConfigured() {
    return Boolean(
        process.env.WHATSAPP_PHONE_NUMBER_ID &&
        process.env.WHATSAPP_ACCESS_TOKEN &&
        process.env.WHATSAPP_TEMPLATE_NAME
    )
}

function availableCodeChannels(user, purpose) {
    const channels = []
    const canSimulateDelivery = process.env.NODE_ENV !== 'production'
    if (purpose === 'reactivation') {
        channels.push({ channel: 'email', destination: user.email })
        if (user.phone_number && user.phone_verified_at) {
            channels.push({ channel: 'sms', destination: user.phone_number })
            channels.push({ channel: 'whatsapp', destination: user.phone_number })
        }
        return channels
    }
    if (user.phone_number && (purpose === 'phone_verification' || user.phone_verified_at)) {
        if (smsDeliveryConfigured() || canSimulateDelivery) channels.push({ channel: 'sms', destination: user.phone_number })
        if (whatsappDeliveryConfigured() || canSimulateDelivery) channels.push({ channel: 'whatsapp', destination: user.phone_number })
    }
    return channels
}

function publicCodeChannels(user, purpose) {
    return availableCodeChannels(user, purpose).map(({ channel, destination }) => ({
        channel,
        destination: maskDestination(channel, destination)
    }))
}

function maskDestination(channel, destination) {
    if (channel !== 'email') {
        return `${destination.slice(0, -4).replace(/\d/g, '*')}${destination.slice(-4)}`
    }
    const [localPart, domain] = destination.split('@')
    return `${localPart.slice(0, 1)}${'*'.repeat(Math.max(2, localPart.length - 1))}@${domain}`
}

function codeDigest(userId, purpose, code) {
    return crypto.createHmac('sha256', sessionSecret)
        .update(`${userId}:${purpose}:${code}`)
        .digest('hex')
}


function codePurposeMessage(purpose, code) {
    return purpose === 'reactivation'
        ? `O teu código NgolaSpaces para reactivar a conta é ${code}. Expira em 10 minutos.`
        : `O teu código NgolaSpaces para confirmar o telefone é ${code}. Expira em 10 minutos.`
}

async function sendAccountCode(channel, destination, purpose, code) {
    const message = codePurposeMessage(purpose, code)
    if (purpose === 'reactivation') {
        console.info(`[NgolaSpaces simulated delivery] purpose=${purpose} channel=${channel} destination=${maskDestination(channel, destination)} code=${code}`)
        return
    }
    const simulateUnavailableDelivery = () => {
        if (process.env.NODE_ENV === 'production') return false
        console.info(`[NgolaSpaces simulated delivery] purpose=${purpose} channel=${channel} destination=${maskDestination(channel, destination)} code=${code}`)
        return true
    }
    if (channel === 'email') {
        if (!emailDeliveryConfigured()) {
            if (!simulateUnavailableDelivery()) throw new Error('SMTP is not configured.')
            return
        }
        const portNumber = Number(process.env.SMTP_PORT || 587)
        const auth = process.env.SMTP_USER && process.env.SMTP_PASSWORD
            ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }
            : undefined
        const transporter = nodemailer.createTransport({
            host: process.env.SMTP_HOST,
            port: portNumber,
            secure: process.env.SMTP_SECURE === 'true' || portNumber === 465,
            ...(auth ? { auth } : {})
        })
        await transporter.sendMail({
            from: process.env.SMTP_FROM,
            to: destination,
            subject: purpose === 'reactivation' ? 'Código para reactivar a tua conta NgolaSpaces' : 'Confirma o teu telefone NgolaSpaces',
            text: `${message}\n\nSe não pediste este código, ignora esta mensagem.`
        })
        return
    }

    if (channel === 'sms') {
        if (!smsDeliveryConfigured()) {
            if (!simulateUnavailableDelivery()) throw new Error('SMS delivery is not configured.')
            return
        }
        const accountSid = process.env.TWILIO_ACCOUNT_SID
        const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`, {
            method: 'POST',
            headers: {
                Authorization: `Basic ${Buffer.from(`${accountSid}:${process.env.TWILIO_AUTH_TOKEN}`).toString('base64')}`,
                'Content-Type': 'application/x-www-form-urlencoded'
            },
            body: new URLSearchParams({ To: destination, From: process.env.TWILIO_FROM_NUMBER, Body: message })
        })
        if (!response.ok) throw new Error(`O fornecedor SMS recusou o pedido (HTTP ${response.status}).`)
        return
    }

    if (channel === 'whatsapp') {
        if (!whatsappDeliveryConfigured()) {
            if (!simulateUnavailableDelivery()) throw new Error('WhatsApp delivery is not configured.')
            return
        }
        const graphVersion = process.env.WHATSAPP_GRAPH_VERSION || 'v27.0'
        if (!/^v\d+\.\d+$/.test(graphVersion)) throw new Error('WHATSAPP_GRAPH_VERSION inválida.')
        const response = await fetch(`https://graph.facebook.com/${graphVersion}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                messaging_product: 'whatsapp',
                to: destination.slice(1),
                type: 'template',
                template: {
                    name: process.env.WHATSAPP_TEMPLATE_NAME,
                    language: { code: process.env.WHATSAPP_TEMPLATE_LANGUAGE || 'en_US' },
                    components: [{
                        type: 'body',
                        parameters: [{ type: 'text', text: code }]
                    }]
                }
            })
        })
        if (!response.ok) throw new Error(`O fornecedor WhatsApp recusou o pedido (HTTP ${response.status}).`)
        return
    }

    throw new Error('Canal de envio desconhecido.')
}

function formatCodeCooldown(milliseconds) {
    const totalMinutes = Math.max(1, Math.ceil(milliseconds / 60000))
    const hours = Math.floor(totalMinutes / 60)
    const minutes = totalMinutes % 60
    return hours ? `${hours} h${minutes ? ` and ${minutes} min` : ''}` : `${totalMinutes} min`
}

async function issueAccountCode(user, purpose, channel) {
    const availableChannels = availableCodeChannels(user, purpose)
    const selectedChannel = availableChannels.find((item) => item.channel === channel)
    if (!selectedChannel) {
        const error = new Error('Este canal não está disponível. Confirma a configuração do servidor e os dados de contacto.')
        error.status = 400
        throw error
    }

    const code = String(crypto.randomInt(100000, 1000000))
    const client = await db.connect()
    try {
        await client.query('BEGIN')
        await client.query('SELECT pg_advisory_xact_lock($1, $2)', [
            user.id,
            purpose === 'reactivation' ? 1 : 2
        ])
        const rateLimit = await client.query(
            `SELECT COUNT(*) FILTER (WHERE requested_at > NOW() - INTERVAL '24 hours')::INTEGER AS "dailyCount",
                    COUNT(*) FILTER (WHERE requested_at > NOW() - INTERVAL '30 days')::INTEGER AS "monthlyCount",
                    MAX(requested_at) FILTER (WHERE requested_at > NOW() - INTERVAL '24 hours') AS "lastDailyRequestAt",
                    MAX(requested_at) FILTER (WHERE requested_at > NOW() - INTERVAL '30 days') AS "lastMonthlyRequestAt"
             FROM account_code_requests
             WHERE user_id = $1 AND purpose = $2 AND requested_at > NOW() - INTERVAL '30 days'`,
            [user.id, purpose]
        )
        const { dailyCount, monthlyCount, lastDailyRequestAt, lastMonthlyRequestAt } = rateLimit.rows[0]
        const now = Date.now()
        const cooldownUntil = Number(monthlyCount) >= 30 && lastMonthlyRequestAt
            ? new Date(lastMonthlyRequestAt).getTime() + 24 * 60 * 60 * 1000
            : Number(dailyCount) >= 3 && lastDailyRequestAt
                ? new Date(lastDailyRequestAt).getTime() + 10 * 60 * 1000
                : 0
        if (cooldownUntil > now) {
            const wait = formatCodeCooldown(cooldownUntil - now)
            const message = Number(monthlyCount) >= 30
                ? `Atingiste o limite mensal de 30 codigos. Aguarda ${wait} antes de pedir outro.`
                : `Atingiste o limite diario de 3 codigos. Aguarda ${wait} antes de pedir outro.`
            const error = new Error(message)
            error.status = 429
            throw error
        }

        await client.query(
            `INSERT INTO account_codes (user_id, purpose, channel, destination, code_hash, expires_at, requested_at, attempts)
             VALUES ($1, $2, $3, $4, $5, NOW() + INTERVAL '10 minutes', NOW(), 0)
             ON CONFLICT (user_id, purpose) DO UPDATE
             SET channel = EXCLUDED.channel, destination = EXCLUDED.destination,
                 code_hash = EXCLUDED.code_hash, expires_at = EXCLUDED.expires_at,
                 requested_at = NOW(), attempts = 0`,
            [user.id, purpose, channel, selectedChannel.destination, codeDigest(user.id, purpose, code)]
        )
        await client.query(
            'INSERT INTO account_code_requests (user_id, purpose) VALUES ($1, $2)',
            [user.id, purpose]
        )
        await client.query('COMMIT')
    } catch (error) {
        await client.query('ROLLBACK')
        throw error
    } finally {
        client.release()
    }

    try {
        await sendAccountCode(channel, selectedChannel.destination, purpose, code)
    } catch (error) {
        await db.query('DELETE FROM account_codes WHERE user_id = $1 AND purpose = $2', [user.id, purpose])
        throw error
    }
    return maskDestination(channel, selectedChannel.destination)
}

async function consumeAccountCode(userId, purpose, inputCode) {
    if (typeof inputCode !== 'string' || !/^\d{6}$/.test(inputCode)) {
        return { success: false, status: 400, message: 'Introduz o código de seis dígitos.' }
    }

    const client = await db.connect()
    try {
        await client.query('BEGIN')
        const result = await client.query(
            `SELECT code_hash, expires_at, attempts, destination
             FROM account_codes WHERE user_id = $1 AND purpose = $2 FOR UPDATE`,
            [userId, purpose]
        )
        const challenge = result.rows[0]
        if (!challenge) {
            await client.query('ROLLBACK')
            return { success: false, status: 400, message: 'Pede um novo código para continuar.' }
        }
        if (challenge.attempts >= 5 || new Date(challenge.expires_at).getTime() <= Date.now()) {
            await client.query('DELETE FROM account_codes WHERE user_id = $1 AND purpose = $2', [userId, purpose])
            await client.query('COMMIT')
            return {
                success: false,
                status: challenge.attempts >= 5 ? 429 : 410,
                message: challenge.attempts >= 5 ? 'Atingiste o limite de tentativas. Pede um novo código mais tarde.' : 'O código expirou. Pede um novo código.'
            }
        }

        const providedHash = Buffer.from(codeDigest(userId, purpose, inputCode), 'hex')
        const storedHash = Buffer.from(challenge.code_hash, 'hex')
        if (!crypto.timingSafeEqual(providedHash, storedHash)) {
            const attempts = challenge.attempts + 1
            if (attempts >= 5) {
                await client.query('DELETE FROM account_codes WHERE user_id = $1 AND purpose = $2', [userId, purpose])
            } else {
                await client.query(
                    'UPDATE account_codes SET attempts = $1 WHERE user_id = $2 AND purpose = $3',
                    [attempts, userId, purpose]
                )
            }
            await client.query('COMMIT')
            return {
                success: false,
                status: attempts >= 5 ? 429 : 400,
                message: attempts >= 5 ? 'Atingiste o limite de tentativas. Pede um novo código mais tarde.' : 'O código não está correcto.'
            }
        }

        await client.query('DELETE FROM account_codes WHERE user_id = $1 AND purpose = $2', [userId, purpose])
        await client.query('COMMIT')
        return { success: true, destination: challenge.destination }
    } catch (error) {
        await client.query('ROLLBACK')
        throw error
    } finally {
        client.release()
    }
}

async function requireReactivation(req, res, next) {
    const userId = req.session.pendingReactivationUserId
    if (!userId) {
        return res.status(401).json({ success: false, message: 'Inicia sessão com a conta desactivada para continuar.' })
    }
    try {
        const result = await db.query(
            `SELECT id, email, phone_number, phone_verified_at, account_status, deactivated_at
             FROM usuarios WHERE id = $1`,
            [userId]
        )
        const user = result.rows[0]
        if (!user || user.account_status !== 'deactivated') {
            return res.status(401).json({ success: false, message: 'A sessão de reactivação expirou. Inicia sessão novamente.' })
        }
        if (!user.deactivated_at ||
            Date.now() - new Date(user.deactivated_at).getTime() >= 30 * 24 * 60 * 60 * 1000) {
            await deleteUserPermanently(user.id)
            await new Promise((resolve, reject) => req.session.destroy((error) => error ? reject(error) : resolve()))
            res.clearCookie('ngolaspaces.sid', {
                httpOnly: true,
                sameSite: 'lax',
                secure: process.env.NODE_ENV === 'production'
            })
            return res.status(410).json({
                success: false,
                code: 'ACCOUNT_PERMANENTLY_DELETED',
                message: 'A conta foi eliminada permanentemente após 30 dias. Cria uma nova conta.'
            })
        }
        req.reactivationUser = user
        return next()
    } catch (error) {
        return next(error)
    }
}

function isOAuthProviderEnabled(provider) {
    const config = Object.hasOwn(oauthProviders, provider) ? oauthProviders[provider] : null
    return Boolean(config && config.clientId && config.clientSecret && appUrl)
}

function getOAuthProvider(provider) {
    return Object.hasOwn(oauthProviders, provider) ? oauthProviders[provider] : null
}

function oauthErrorRedirect(res, error) {
    if (!appUrl) return res.status(503).send('OAuth não está configurado para este ambiente.')
    return res.redirect(`${appUrl}/login?oauthError=${encodeURIComponent(error)}`)
}

async function fetchOAuthJson(url, options) {
    const response = await fetch(url, options)
    let payload
    try {
        payload = await response.json()
    } catch {
        throw new Error(`O provedor OAuth devolveu uma resposta inválida (HTTP ${response.status}).`)
    }
    if (!response.ok) {
        throw new Error(`O provedor OAuth recusou o pedido (HTTP ${response.status}).`)
    }
    return payload
}

function oauthUsernameBase(value) {
    const normalized = String(value || '')
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9._-]/g, '')
        .slice(0, 32)
    return normalized.length >= 2 ? normalized : 'player'
}

async function uniqueOAuthUsername(client, value) {
    const base = oauthUsernameBase(value)
    for (let suffix = 1; suffix <= 10000; suffix += 1) {
        const ending = suffix === 1 ? '' : `_${suffix}`
        const username = `${base.slice(0, 32 - ending.length)}${ending}`
        const result = await client.query(
            'SELECT 1 FROM usuarios WHERE LOWER(username) = $1',
            [username.toLowerCase()]
        )
        if (result.rowCount === 0) return username
    }
    throw new Error('Não foi possível gerar um nome de utilizador disponível.')
}

async function findOrCreateOAuthUser(provider, profile) {
    const existingAccount = await db.query(
        `SELECT u.id, u.nome, u.username, u.email, u.senha, u.imagem, u.role, u.phone_number, u.phone_verified_at,
                u.account_status, u.deactivated_at
         FROM oauth_accounts oa
         JOIN usuarios u ON u.id = oa.user_id
         WHERE oa.provider = $1 AND oa.provider_user_id = $2`,
        [provider, profile.id]
    )
    if (existingAccount.rows[0]) return existingAccount.rows[0]

    if (profile.emailVerified === false) {
        throw new OAuthProfileError('email-unverified')
    }
    const normalizedEmail = typeof profile.email === 'string' ? profile.email.trim().toLowerCase() : ''
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
        throw new OAuthProfileError('email-missing')
    }

    const emailExists = await db.query(
        'SELECT 1 FROM usuarios WHERE LOWER(email) = $1',
        [normalizedEmail]
    )
    if (emailExists.rowCount > 0) throw new OAuthEmailConflictError()

    const client = await db.connect()
    try {
        await client.query('BEGIN')
        const username = await uniqueOAuthUsername(
            client,
            profile.username || normalizedEmail.split('@')[0]
        )
        const name = typeof profile.name === 'string' && profile.name.trim()
            ? profile.name.trim().slice(0, 255)
            : username
        const userResult = await client.query(
            `INSERT INTO usuarios (nome, username, email, senha)
             VALUES ($1, $2, $3, NULL)
             RETURNING id, nome, username, email, senha, imagem, role, platform_animation_enabled, phone_number, phone_verified_at,
                       account_status, deactivated_at`,
            [name, username, normalizedEmail]
        )
        await client.query(
            'INSERT INTO oauth_accounts (user_id, provider, provider_user_id) VALUES ($1, $2, $3)',
            [userResult.rows[0].id, provider, profile.id]
        )
        await client.query('COMMIT')
        return userResult.rows[0]
    } catch (error) {
        await client.query('ROLLBACK')
        throw error
    } finally {
        client.release()
    }
}

async function verifyPassword(user, password) {
    if (typeof user.senha !== 'string' || typeof password !== 'string') return false
    if (/^\$2[aby]\$/.test(user.senha)) {
        return bcrypt.compare(password, user.senha)
    }

    const matchesLegacyPassword = user.senha === password
    if (matchesLegacyPassword) {
        const passwordHash = await bcrypt.hash(password, 12)
        await db.query('UPDATE usuarios SET senha = $1 WHERE id = $2', [passwordHash, user.id])
    }
    return matchesLegacyPassword
}

async function passwordMatches(user, password) {
    if (typeof user.senha !== 'string' || typeof password !== 'string') return false
    if (/^\$2[aby]\$/.test(user.senha)) {
        return bcrypt.compare(password, user.senha)
    }
    return user.senha === password
}

async function deleteUserPermanently(userId) {
    const client = await db.connect()
    let avatarUrl = null
    let deleted = false
    try {
        await client.query('BEGIN')
        await client.query('SELECT pg_advisory_xact_lock($1)', [adminRoleChangeLock])
        const userResult = await client.query(
            `SELECT id, email, imagem FROM usuarios
             WHERE id = $1 AND account_status = 'deactivated'
               AND deactivated_at <= NOW() - INTERVAL '30 days'
             FOR UPDATE`,
            [userId]
        )
        if (!userResult.rows[0]) {
            await client.query('COMMIT')
            return false
        }
        avatarUrl = userResult.rows[0].imagem
        await client.query(
            "DELETE FROM user_sessions WHERE sess->>'userId' = $1 OR sess->>'pendingReactivationUserId' = $1",
            [String(userId)]
        )
        await client.query('DELETE FROM jogos WHERE LOWER(email_u) = LOWER($1)', [userResult.rows[0].email])
        await client.query('DELETE FROM usuarios WHERE id = $1', [userId])
        await client.query('COMMIT')
        deleted = true
    } catch (error) {
        await client.query('ROLLBACK')
        throw error
    } finally {
        client.release()
    }

    if (deleted) {
        const avatarPath = getLocalAvatarPath(avatarUrl)
        if (avatarPath) {
            try {
                await fs.promises.unlink(avatarPath)
            } catch (error) {
                if (error.code !== 'ENOENT') console.error('Conta eliminada, mas não foi possível limpar o avatar:', error)
            }
        }
    }
    return deleted
}

async function purgeExpiredAccounts() {
    const result = await db.query(
        `SELECT id FROM usuarios
         WHERE account_status = 'deactivated'
           AND deactivated_at <= NOW() - INTERVAL '30 days'
         ORDER BY deactivated_at
         LIMIT 100`
    )
    for (const user of result.rows) {
        await deleteUserPermanently(user.id)
    }
    await db.query("DELETE FROM account_code_requests WHERE requested_at < NOW() - INTERVAL '30 days'")
}

async function ensureAccountLifecycleSchema() {
    const client = await db.connect()
    try {
        await client.query('BEGIN')
        await client.query('ALTER TABLE games ADD COLUMN IF NOT EXISTS download_count BIGINT NOT NULL DEFAULT 0')
        await client.query('ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS phone_number VARCHAR(30)')
        await client.query('ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS phone_verified_at TIMESTAMPTZ')
        await client.query(`
            CREATE TABLE IF NOT EXISTS user_contacts (
                id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
                contact_type VARCHAR(20) NOT NULL DEFAULT 'phone' CHECK (contact_type = 'phone'),
                contact_value VARCHAR(30) NOT NULL,
                verified_at TIMESTAMPTZ,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                UNIQUE (user_id, contact_type)
            )
        `)
        await client.query('ALTER TABLE user_contacts ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ')
        await client.query(`
            INSERT INTO user_contacts (user_id, contact_type, contact_value, verified_at)
            SELECT id, 'phone', phone_number, phone_verified_at FROM usuarios WHERE phone_number IS NOT NULL
            ON CONFLICT (user_id, contact_type) DO UPDATE
            SET contact_value = EXCLUDED.contact_value, verified_at = EXCLUDED.verified_at
        `)
        await client.query("ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS account_status VARCHAR(20) NOT NULL DEFAULT 'active'")
        await client.query('ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS deactivated_at TIMESTAMPTZ')
        await client.query(`
            DO $$
            BEGIN
                IF NOT EXISTS (
                    SELECT 1 FROM pg_constraint
                    WHERE conname = 'usuarios_account_status_check'
                      AND conrelid = 'usuarios'::regclass
                ) THEN
                    ALTER TABLE usuarios
                        ADD CONSTRAINT usuarios_account_status_check
                        CHECK (account_status IN ('active', 'deactivated'));
                END IF;
            END;
            $$;
        `)
        await client.query(`
            CREATE TABLE IF NOT EXISTS account_codes (
                user_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
                purpose VARCHAR(30) NOT NULL,
                channel VARCHAR(20) NOT NULL,
                destination VARCHAR(255) NOT NULL,
                code_hash CHAR(64) NOT NULL,
                expires_at TIMESTAMPTZ NOT NULL,
                requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
                PRIMARY KEY (user_id, purpose)
            )
        `)
        await client.query(`
            CREATE TABLE IF NOT EXISTS account_code_requests (
                id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
                purpose VARCHAR(30) NOT NULL,
                requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
        `)
        await client.query('ALTER TABLE account_codes DROP CONSTRAINT IF EXISTS account_codes_purpose_check')
        await client.query('ALTER TABLE account_codes DROP CONSTRAINT IF EXISTS account_codes_channel_check')
        await client.query('ALTER TABLE account_code_requests DROP CONSTRAINT IF EXISTS account_code_requests_purpose_check')
        await client.query("DELETE FROM account_codes WHERE purpose NOT IN ('reactivation', 'phone_verification') OR channel NOT IN ('email', 'sms', 'whatsapp')")
        await client.query("DELETE FROM account_code_requests WHERE purpose NOT IN ('reactivation', 'phone_verification')")
        await client.query("ALTER TABLE account_codes ADD CONSTRAINT account_codes_purpose_check CHECK (purpose IN ('reactivation', 'phone_verification'))")
        await client.query("ALTER TABLE account_codes ADD CONSTRAINT account_codes_channel_check CHECK (channel IN ('email', 'sms', 'whatsapp'))")
        await client.query("ALTER TABLE account_code_requests ADD CONSTRAINT account_code_requests_purpose_check CHECK (purpose IN ('reactivation', 'phone_verification'))")
        await client.query(`
            CREATE INDEX IF NOT EXISTS account_code_requests_user_time_idx
                ON account_code_requests (user_id, purpose, requested_at DESC)
        `)
        await client.query(`
            CREATE INDEX IF NOT EXISTS usuarios_deactivated_at_idx
                ON usuarios (deactivated_at) WHERE account_status = 'deactivated'
        `)
        await client.query('COMMIT')
    } catch (error) {
        await client.query('ROLLBACK')
        throw error
    } finally {
        client.release()
    }
}

async function registerHandler(req, res, next) {
    const { nome, username, email, senha } = req.body || {}
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : ''
    const normalizedUsername = typeof username === 'string' ? username.trim() : ''
    const normalizedName = typeof nome === 'string' && nome.trim() ? nome.trim() : normalizedUsername

    if (
        !normalizedUsername ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) ||
        typeof senha !== 'string' ||
        senha.length < 8 ||
        senha.length > 128
    ) {
        return res.status(400).json({
            success: false,
            message: 'Preenche nome de utilizador, e-mail válido e uma senha entre 8 e 128 caracteres.'
        })
    }

    try {
        const passwordHash = await bcrypt.hash(senha, 12)
        const result = await db.query(
            `INSERT INTO usuarios (nome, username, email, senha)
             VALUES ($1, $2, $3, $4)
             RETURNING id, nome, username, email, senha, imagem, role, platform_animation_enabled`,
            [normalizedName, normalizedUsername, normalizedEmail, passwordHash]
        )
        return res.status(201).json({ success: true, user: publicUser(result.rows[0]) })
    } catch (error) {
        if (error.code === '23505') {
            return res.status(409).json({ success: false, message: 'E-mail ou nome de utilizador já registado.' })
        }
        return next(error)
    }
}

async function loginHandler(req, res, next) {
    const { email, senha } = req.body || {}
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : ''

    if (!normalizedEmail || typeof senha !== 'string' || !senha) {
        return res.status(400).json({ success: false, message: 'Preenche o e-mail e a senha.' })
    }

    try {
        const result = await db.query(
            `SELECT id, nome, username, email, senha, imagem, role, platform_animation_enabled, phone_number, phone_verified_at,
                    account_status, deactivated_at
             FROM usuarios WHERE LOWER(email) = $1`,
            [normalizedEmail]
        )
        const user = result.rows[0]
        if (!user || !(await verifyPassword(user, senha))) {
            return res.status(401).json({ success: false, message: 'E-mail ou senha incorretos.' })
        }

        if (user.account_status === 'deactivated') {
            const expired = Date.now() - new Date(user.deactivated_at).getTime() >= 30 * 24 * 60 * 60 * 1000
            if (expired) {
                await deleteUserPermanently(user.id)
                return res.status(410).json({
                    success: false,
                    code: 'ACCOUNT_PERMANENTLY_DELETED',
                    message: 'A conta foi eliminada permanentemente após 30 dias. Cria uma nova conta para voltar à NgolaSpaces.'
                })
            }
            await regenerateSession(req)
            req.session.pendingReactivationUserId = user.id
            await saveSession(req)
            return res.status(423).json({
                success: false,
                code: 'ACCOUNT_DEACTIVATED',
                message: 'A conta está desactivada. Pede um código para a reactivar.'
            })
        }

        await regenerateSession(req)
        req.session.userId = user.id
        await saveSession(req)
        const safeUser = publicUser(user)
        return res.json({ success: true, user: safeUser, usuario: safeUser })
    } catch (error) {
        return next(error)
    }
}

async function acquireGame(userId, gameId, requestedPlatform) {
    const gameResult = await db.query(
        'SELECT id, slug, title, platform, price_cents FROM games WHERE id = $1 AND is_active = TRUE',
        [gameId]
    )
    const game = gameResult.rows[0]
    if (!game) {
        return { status: 404, message: 'Jogo não encontrado.' }
    }
    if (game.price_cents !== 0) {
        return { status: 400, message: 'Este jogo ainda não pode ser adquirido: pagamentos não estão configurados.' }
    }
    const availablePlatforms = game.platform.split(',').map((platform) => platform.trim()).filter(Boolean)
    const acquiredPlatform = typeof requestedPlatform === 'string'
        ? availablePlatforms.find((platform) => platform.toLowerCase() === requestedPlatform.trim().toLowerCase())
        : availablePlatforms[0]
    if (!acquiredPlatform) {
        return { status: 400, message: 'Selecciona uma plataforma disponível para este jogo.' }
    }

    const purchase = await db.query(
        'INSERT INTO purchases (user_id, game_id, acquired_platform) VALUES ($1, $2, $3) ON CONFLICT (user_id, game_id, acquired_platform) DO NOTHING RETURNING id',
        [userId, game.id, acquiredPlatform]
    )
    if (purchase.rowCount === 0) {
        return { status: 409, message: 'Este jogo já está na tua biblioteca.' }
    }
    return { status: 201, game }
}

function parseAdminGame(body) {
    const title = typeof body.title === 'string' ? body.title.trim() : ''
    const platformInput = typeof body.platform === 'string' ? body.platform.trim() : ''
    const platforms = platformInput.split(',').map((item) => item.trim())
    const platform = [...new Map(platforms.filter(Boolean).map((item) => [item.toLowerCase(), item])).values()].join(', ')
    const genre = typeof body.genre === 'string' ? body.genre.trim() : ''
    const description = typeof body.description === 'string' ? body.description.trim() : ''
    const minimumRequirements = typeof body.minimumRequirements === 'string' ? body.minimumRequirements.trim() : ''
    const recommendedRequirements = typeof body.recommendedRequirements === 'string' ? body.recommendedRequirements.trim() : ''
    const fileSize = typeof body.fileSize === 'string' ? body.fileSize.trim() : ''
    const installationGuide = typeof body.installationGuide === 'string' ? body.installationGuide.trim() : ''
    const gameplayVideoUrl = typeof body.gameplayVideoUrl === 'string' ? body.gameplayVideoUrl.trim() : ''
    const downloadUrl = typeof body.downloadUrl === 'string' ? body.downloadUrl.trim() : ''
    const priceCents = body.priceCents
    let validGameplayVideoUrl = !gameplayVideoUrl
    let validDownloadUrl = !downloadUrl
    if (gameplayVideoUrl) {
        try {
            const videoUrl = new URL(gameplayVideoUrl)
            validGameplayVideoUrl = videoUrl.protocol === 'https:'
                && ['youtube.com', 'www.youtube.com', 'youtu.be', 'www.youtu.be', 'vimeo.com', 'www.vimeo.com', 'player.vimeo.com'].includes(videoUrl.hostname.toLowerCase())
        } catch {
            validGameplayVideoUrl = false
        }
    }
    if (downloadUrl) {
        try {
            const parsedDownloadUrl = new URL(downloadUrl)
            validDownloadUrl = parsedDownloadUrl.protocol === 'https:'
                && Boolean(parsedDownloadUrl.hostname)
                && !parsedDownloadUrl.username
                && !parsedDownloadUrl.password
        } catch {
            validDownloadUrl = false
        }
    }

    if (
        !title ||
        title.length > 255 ||
        !platform ||
        platforms.some((item) => !item) ||
        platform.length > 100 ||
        genre.length > 100 ||
        description.length > 5000 ||
        minimumRequirements.length > 5000 ||
        recommendedRequirements.length > 5000 ||
        fileSize.length > 80 ||
        installationGuide.length > 10000 ||
        gameplayVideoUrl.length > 1000 ||
        !validGameplayVideoUrl ||
        downloadUrl.length > 1000 ||
        !validDownloadUrl ||
        !Number.isInteger(priceCents) ||
        priceCents < 0 ||
        priceCents > 2147483647 ||
        typeof body.featured !== 'boolean' ||
        typeof body.isActive !== 'boolean'
    ) {
        return null
    }

    const slug = `${title}-${platform}`
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 160)
        .replace(/-+$/g, '')

    if (!slug) return null
    return {
        slug,
        title,
        platform,
        genre: genre || null,
        description: description || null,
        minimumRequirements: minimumRequirements || null,
        recommendedRequirements: recommendedRequirements || null,
        fileSize: fileSize || null,
        installationGuide: installationGuide || null,
        gameplayVideoUrl: gameplayVideoUrl || null,
        downloadUrl: downloadUrl || null,
        priceCents,
        featured: body.featured,
        isActive: body.isActive
    }
}

function parseAdminUser(body, requirePassword = false) {
    const username = typeof body.username === 'string' ? body.username.trim() : ''
    const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim() : username
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    const role = body.role
    const accountStatus = body.accountStatus === undefined ? 'active' : body.accountStatus
    const password = body.password === undefined
        ? ''
        : typeof body.password === 'string' ? body.password : null

    if (
        username.length < 2 ||
        username.length > 32 ||
        name.length > 255 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        !['user', 'admin'].includes(role) ||
        !['active', 'deactivated'].includes(accountStatus) ||
        password === null ||
        (requirePassword && (password.length < 8 || password.length > 128)) ||
        (!requirePassword && password !== '' && (password.length < 8 || password.length > 128))
    ) {
        return null
    }

    return { name, username, email, role, accountStatus, password: password || null }
}

function parseTeamMember(body) {
    const name = typeof body.name === 'string' ? body.name.trim() : ''
    const role = typeof body.role === 'string' ? body.role.trim() : ''
    const imageUrl = typeof body.imageUrl === 'string' ? body.imageUrl.trim() : ''
    let safeImageUrl = !imageUrl ||
        ((imageUrl.startsWith('/frontend/IMG/') || imageUrl.startsWith('/uploads/team/')) &&
            !imageUrl.includes('..') && !imageUrl.includes('\\'))
    if (imageUrl.startsWith('https://')) {
        try {
            const parsedUrl = new URL(imageUrl)
            safeImageUrl = parsedUrl.protocol === 'https:' && !parsedUrl.username && !parsedUrl.password
        } catch {
            safeImageUrl = false
        }
    }

    if (!name || name.length > 255 || !role || role.length > 150 || imageUrl.length > 500 || !safeImageUrl) {
        return null
    }

    return { name, role, imageUrl: imageUrl || null }
}

function getLocalAvatarPath(avatarUrl) {
    const prefix = '/uploads/avatars/'
    if (typeof avatarUrl !== 'string' || !avatarUrl.startsWith(prefix)) return null
    const filename = avatarUrl.slice(prefix.length)
    if (!filename || path.basename(filename) !== filename) return null
    return path.join(avatarDirectory, filename)
}

function getLocalTeamImagePath(imageUrl) {
    const prefix = '/uploads/team/'
    if (typeof imageUrl !== 'string' || !imageUrl.startsWith(prefix)) return null
    const filename = imageUrl.slice(prefix.length)
    if (!filename || path.basename(filename) !== filename) return null
    return path.join(teamImageDirectory, filename)
}

async function removeLocalTeamImage(imageUrl) {
    const imagePath = getLocalTeamImagePath(imageUrl)
    if (!imagePath) return null
    try {
        await fs.promises.unlink(imagePath)
        return null
    } catch (error) {
        if (error.code === 'ENOENT') return null
        console.error('Não foi possível remover a fotografia da equipa:', error)
        return 'Os dados foram guardados, mas não foi possível limpar o ficheiro antigo da imagem.'
    }
}

async function lockAdminMembership(client) {
    await client.query('SELECT pg_advisory_xact_lock($1)', [adminRoleChangeLock])
}

app.post(['/api/auth/register', '/cadastro'], registerHandler)
app.post(['/api/auth/login', '/login'], loginHandler)

app.get('/api/auth/me', requireAuth, async (req, res, next) => {
    try {
        const result = await db.query(
            `SELECT id, nome, username, email, senha, imagem, role, platform_animation_enabled, phone_number, phone_verified_at
             FROM usuarios WHERE id = $1`,
            [req.session.userId]
        )
        if (!result.rows[0]) {
            return res.status(401).json({ success: false, message: 'A sessão expirou. Inicia sessão novamente.' })
        }
        return res.json({ user: publicUser(result.rows[0]) })
    } catch (error) {
        return next(error)
    }
})

app.post('/api/auth/logout', requireAuth, (req, res, next) => {
    req.session.destroy((error) => {
        if (error) return next(error)
        res.clearCookie('ngolaspaces.sid', { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' })
        return res.json({ success: true })
    })
})

app.get('/api/account/reactivation-options', requireReactivation, (req, res) => {
    const expiresAt = new Date(new Date(req.reactivationUser.deactivated_at).getTime() + 30 * 24 * 60 * 60 * 1000)
    return res.json({
        expiresAt,
        channels: publicCodeChannels(req.reactivationUser, 'reactivation')
    })
})

app.get('/api/account/reactivation-profile', requireReactivation, async (req, res, next) => {
    try {
        const result = await db.query(
            `SELECT id, nome, username, email, senha, imagem, role, platform_animation_enabled,
                    phone_number, phone_verified_at, account_status, deactivated_at
             FROM usuarios WHERE id = $1`,
            [req.reactivationUser.id]
        )
        if (!result.rows[0]) return res.status(404).json({ success: false, message: 'Utilizador não encontrado.' })
        const expiresAt = new Date(new Date(result.rows[0].deactivated_at).getTime() + 30 * 24 * 60 * 60 * 1000)
        const [libraryResult, countResult] = await Promise.all([
            db.query(
                `SELECT p.id AS "acquisitionId", g.id, g.slug, g.title, COALESCE(p.acquired_platform, g.platform) AS platform,
                        g.genre, g.description, g.cover_url AS "coverUrl", g.price_cents AS "priceCents", p.acquired_at AS "acquiredAt"
                 FROM purchases p JOIN games g ON g.id = p.game_id
                 WHERE p.user_id = $1 ORDER BY p.acquired_at DESC`,
                [req.reactivationUser.id]
            ),
            db.query('SELECT COUNT(DISTINCT game_id)::INTEGER AS count FROM purchases WHERE user_id = $1', [req.reactivationUser.id])
        ])
        return res.json({ user: publicUser(result.rows[0]), expiresAt, games: libraryResult.rows, gamesOwned: countResult.rows[0].count })
    } catch (error) {
        return next(error)
    }
})

app.post('/api/account/reactivation-code', requireReactivation, async (req, res, next) => {
    const channel = req.body && req.body.channel
    try {
        const destination = await issueAccountCode(req.reactivationUser, 'reactivation', channel)
        return res.json({ success: true, destination })
    } catch (error) {
        if (error.status) {
            return res.status(error.status).json({ success: false, message: error.message })
        }
        console.error('Não foi possível enviar o código de reactivação:', error.message)
        return res.status(502).json({
            success: false,
            message: 'Não foi possível enviar o código. Verifica a configuração do canal e tenta novamente.'
        })
    }
})

app.post('/api/account/reactivate', requireReactivation, async (req, res, next) => {
    try {
        const verification = await consumeAccountCode(
            req.reactivationUser.id,
            'reactivation',
            req.body && req.body.code
        )
        if (!verification.success) {
            return res.status(verification.status).json({ success: false, message: verification.message })
        }

        const client = await db.connect()
        let result
        try {
            await client.query('BEGIN')
            result = await client.query(
                `UPDATE usuarios SET account_status = 'active', deactivated_at = NULL
                 WHERE id = $1 AND account_status = 'deactivated'
                   AND deactivated_at > NOW() - INTERVAL '30 days'
                 RETURNING id, nome, username, email, senha, imagem, role, platform_animation_enabled, phone_number, phone_verified_at`,
                [req.reactivationUser.id]
            )
            if (result.rows[0]) {
                await client.query(
                    "DELETE FROM user_sessions WHERE sess->>'pendingReactivationUserId' = $1",
                    [String(req.reactivationUser.id)]
                )
            }
            await client.query('COMMIT')
        } catch (error) {
            await client.query('ROLLBACK')
            throw error
        } finally {
            client.release()
        }
        if (!result.rows[0]) {
            await deleteUserPermanently(req.reactivationUser.id)
            await new Promise((resolve, reject) => req.session.destroy((error) => error ? reject(error) : resolve()))
            res.clearCookie('ngolaspaces.sid', {
                httpOnly: true,
                sameSite: 'lax',
                secure: process.env.NODE_ENV === 'production'
            })
            return res.status(410).json({
                success: false,
                code: 'ACCOUNT_PERMANENTLY_DELETED',
                message: 'O prazo de 30 dias terminou. A conta foi eliminada permanentemente.'
            })
        }

        await regenerateSession(req)
        req.session.userId = result.rows[0].id
        await saveSession(req)
        return res.json({ success: true, user: publicUser(result.rows[0]) })
    } catch (error) {
        return next(error)
    }
})

app.get('/api/auth/providers', (req, res) => {
    return res.json({
        providers: Object.fromEntries(
            Object.keys(oauthProviders).map((provider) => [provider, isOAuthProviderEnabled(provider)])
        )
    })
})

app.get('/api/auth/:provider', async (req, res) => {
    const { provider } = req.params
    const config = getOAuthProvider(provider)
    if (!config) {
        return res.status(404).json({ success: false, message: 'Provedor de autenticação não suportado.' })
    }
    if (!isOAuthProviderEnabled(provider)) return oauthErrorRedirect(res, 'not-configured')

    const state = crypto.randomBytes(32).toString('hex')
    req.session.oauthStates = { ...req.session.oauthStates, [provider]: state }
    await saveSession(req)

    const authorizationUrl = new URL(config.authorizationUrl)
    authorizationUrl.searchParams.set('client_id', config.clientId)
    authorizationUrl.searchParams.set('redirect_uri', `${appUrl}/api/auth/${provider}/callback`)
    authorizationUrl.searchParams.set('response_type', 'code')
    authorizationUrl.searchParams.set('scope', config.scopes.join(' '))
    authorizationUrl.searchParams.set('state', state)
    return res.redirect(authorizationUrl.toString())
})

app.get('/api/auth/:provider/callback', async (req, res) => {
    const { provider } = req.params
    const config = getOAuthProvider(provider)
    if (!config) {
        return res.status(404).send('Provedor de autenticação não suportado.')
    }
    if (!isOAuthProviderEnabled(provider)) return oauthErrorRedirect(res, 'not-configured')

    const receivedState = typeof req.query.state === 'string' ? req.query.state : ''
    const expectedState = req.session.oauthStates?.[provider]
    if (!receivedState || !expectedState || receivedState !== expectedState) {
        return oauthErrorRedirect(res, 'invalid-state')
    }

    const oauthStates = { ...req.session.oauthStates }
    delete oauthStates[provider]
    if (Object.keys(oauthStates).length > 0) req.session.oauthStates = oauthStates
    else delete req.session.oauthStates
    await saveSession(req)

    if (typeof req.query.error === 'string') return oauthErrorRedirect(res, 'cancelled')
    const code = typeof req.query.code === 'string' ? req.query.code : ''
    if (!code) return oauthErrorRedirect(res, 'failed')

    try {
        const redirectUri = `${appUrl}/api/auth/${provider}/callback`
        const tokenParameters = new URLSearchParams({
            code,
            redirect_uri: redirectUri,
            client_id: config.clientId,
            client_secret: config.clientSecret
        })
        let tokenUrl = config.tokenUrl
        const tokenOptions = { headers: {} }
        if (config.tokenMethod === 'GET') {
            const url = new URL(config.tokenUrl)
            tokenParameters.forEach((value, key) => url.searchParams.set(key, value))
            tokenUrl = url.toString()
        } else {
            tokenParameters.set('grant_type', 'authorization_code')
            tokenOptions.headers['Content-Type'] = 'application/x-www-form-urlencoded'
            tokenOptions.method = 'POST'
            tokenOptions.body = tokenParameters
        }
        const tokenData = await fetchOAuthJson(tokenUrl, tokenOptions)
        if (typeof tokenData.access_token !== 'string') {
            throw new Error('O provedor OAuth não devolveu um token de acesso.')
        }

        const profile = await fetchOAuthJson(config.userInfoUrl, {
            headers: { Authorization: `Bearer ${tokenData.access_token}` }
        })
        const providerUserId = typeof profile.sub === 'string'
            ? profile.sub
            : typeof profile.id === 'string' || typeof profile.id === 'number'
                ? String(profile.id)
                : ''
        if (!providerUserId) throw new OAuthProfileError('failed')
        let user = await findOrCreateOAuthUser(provider, {
            id: providerUserId,
            email: profile.email,
            name: profile.name || profile.global_name || profile.username,
            username: profile.username || profile.name,
            emailVerified: provider === 'google'
                ? profile.email_verified === true
                : provider === 'discord'
                    ? profile.verified === true
                    : true
        })

        if (user.account_status === 'deactivated') {
            const expired = Date.now() - new Date(user.deactivated_at).getTime() >= 30 * 24 * 60 * 60 * 1000
            if (expired) {
                await deleteUserPermanently(user.id)
                user = await findOrCreateOAuthUser(provider, {
                    id: providerUserId,
                    email: profile.email,
                    name: profile.name || profile.global_name || profile.username,
                    username: profile.username || profile.name,
                    emailVerified: provider === 'google'
                        ? profile.email_verified === true
                        : provider === 'discord'
                            ? profile.verified === true
                            : true
                })
            } else {
                await regenerateSession(req)
                req.session.pendingReactivationUserId = user.id
                await saveSession(req)
                return res.redirect(`${appUrl}/dashboard`)
            }
        }

        await regenerateSession(req)
        req.session.userId = user.id
        await saveSession(req)
        return res.redirect(`${appUrl}/dashboard`)
    } catch (error) {
        console.error(`Erro no login OAuth (${provider}):`, error.message)
        const errorCode = error instanceof OAuthEmailConflictError
            ? 'account-exists'
            : error instanceof OAuthProfileError
                ? error.code
                : 'failed'
        return oauthErrorRedirect(res, errorCode)
    }
})

async function queryStoreAnalytics() {
    const [totalsResult, gamesResult] = await Promise.all([
        db.query(`SELECT
            (SELECT COUNT(*) FROM game_likes gl JOIN games g ON g.id = gl.game_id WHERE g.is_active = TRUE)::INTEGER AS likes,
            COALESCE((SELECT SUM(g.download_count) FROM games g WHERE g.is_active = TRUE), 0)::BIGINT AS downloads,
            (SELECT COUNT(*) FROM game_comments c JOIN games g ON g.id = c.game_id WHERE g.is_active = TRUE)::INTEGER AS comments,
            (SELECT COUNT(*) FROM game_views v JOIN games g ON g.id = v.game_id WHERE g.is_active = TRUE)::INTEGER AS views`),
        db.query(`SELECT g.id, g.title,
            (SELECT COUNT(*) FROM game_likes gl WHERE gl.game_id = g.id)::INTEGER AS "likeCount",
            g.download_count AS "downloadCount",
            (SELECT COUNT(*) FROM game_comments c WHERE c.game_id = g.id)::INTEGER AS "commentCount",
            (SELECT COUNT(*) FROM game_views v WHERE v.game_id = g.id)::INTEGER AS "viewCount"
            FROM games g WHERE g.is_active = TRUE ORDER BY g.title ASC`),
    ])
    const totals = Object.fromEntries(Object.entries(totalsResult.rows[0] || {}).map(([key, value]) => [key, Number(value)]))
    return { totals, games: gamesResult.rows }
}

app.get('/api/analytics/summary', async (req, res, next) => {
    try {
        return res.json(await queryStoreAnalytics())
    } catch (error) {
        return next(error)
    }
})

app.get('/api/admin/analytics', requireAuth, requireAdmin, async (req, res, next) => {
    try {
        return res.json(await queryStoreAnalytics())
    } catch (error) {
        return next(error)
    }
})

app.get('/api/games', async (req, res, next) => {
    const filters = ['is_active = TRUE']
    const values = []
    const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 100) : ''
    const platform = typeof req.query.platform === 'string' ? req.query.platform.trim().slice(0, 100) : ''
    const genre = typeof req.query.genre === 'string' ? req.query.genre.trim().slice(0, 100) : ''

    if (search) {
        values.push(`%${search}%`)
        filters.push(`(title ILIKE $${values.length} OR platform ILIKE $${values.length} OR genre ILIKE $${values.length})`)
    }
    if (platform) {
        values.push(platform)
        filters.push(`platform = $${values.length}`)
    }
    if (genre) {
        values.push(genre)
        filters.push(`genre = $${values.length}`)
    }
    if (req.query.featured === 'true') {
        filters.push('is_featured = TRUE')
    }
    values.push(Math.min(Math.max(Number(req.query.limit) || 100, 1), 100))

    try {
        const result = await db.query(
            `SELECT id, slug, title, platform, genre, description, cover_url AS "coverUrl",
                    price_cents AS "priceCents", is_featured AS featured, file_size AS "fileSize",
                    view_count AS "viewCount", download_count AS "downloadCount"
             FROM games WHERE ${filters.join(' AND ')} ORDER BY is_featured DESC, title ASC LIMIT $${values.length}`,
            values
        )
        return res.json({ games: result.rows })
    } catch (error) {
        return next(error)
    }
})

app.get('/api/team', async (req, res, next) => {
    try {
        const result = await db.query(
            `SELECT id, name, role, image_url AS "imageUrl", display_order AS "displayOrder"
             FROM team_members ORDER BY display_order, id`
        )
        return res.json({ members: result.rows })
    } catch (error) {
        return next(error)
    }
})

app.get('/api/games/:slug', async (req, res, next) => {
    try {
        const result = await db.query(
            `SELECT id, slug, title, platform, genre, description,
                    minimum_requirements AS "minimumRequirements",
                    recommended_requirements AS "recommendedRequirements",
                    file_size AS "fileSize", installation_guide AS "installationGuide",
                    gameplay_video_url AS "gameplayVideoUrl",
                    (download_url IS NOT NULL AND download_url <> '') AS "downloadAvailable",
                    view_count AS "viewCount", download_count AS "downloadCount",
                    cover_url AS "coverUrl", price_cents AS "priceCents", is_featured AS featured,
                    COALESCE((
                        SELECT json_agg(json_build_object('id', s.id, 'imageUrl', s.image_url) ORDER BY s.created_at, s.id)
                        FROM game_screenshots s WHERE s.game_id = games.id
                    ), '[]'::json) AS screenshots,
                    (SELECT COUNT(*)::INTEGER FROM game_likes gl WHERE gl.game_id = games.id) AS "likeCount",
                    (SELECT COUNT(*)::INTEGER FROM game_comments gc WHERE gc.game_id = games.id) AS "commentCount",
                    EXISTS(SELECT 1 FROM game_likes gl WHERE gl.game_id = games.id AND gl.user_id = $2) AS "likedByUser",
                    EXISTS(SELECT 1 FROM game_favorites gf WHERE gf.game_id = games.id AND gf.user_id = $2) AS "favoritedByUser"
             FROM games WHERE id = ${gameIdBySlug} AND is_active = TRUE`,
            [req.params.slug, req.session.userId || null]
        )
        if (!result.rows[0]) {
            return res.status(404).json({ success: false, message: 'Jogo não encontrado.' })
        }
        return res.json({ game: result.rows[0] })
    } catch (error) {
        return next(error)
    }
})

app.get('/api/games/:slug/download', async (req, res, next) => {
    try {
        const gameResult = await db.query(
            `SELECT id, platform, price_cents AS "priceCents", download_url AS "downloadUrl"
             FROM games WHERE id = ${gameIdBySlug} AND is_active = TRUE`,
            [req.params.slug]
        )
        const game = gameResult.rows[0]
        if (!game) return res.status(404).json({ success: false, message: 'Jogo não encontrado.' })
        const requestedPlatform = typeof req.query.platform === 'string' ? req.query.platform.trim() : ''
        if (game.priceCents > 0 || requestedPlatform) {
            if (!req.session.userId) {
                return res.status(401).json({ success: false, message: 'Inicia sessão e adquire este jogo para fazer o download.' })
            }
            const platform = game.platform.split(',').map((item) => item.trim()).find((item) =>
                item.toLowerCase() === requestedPlatform.toLowerCase()
            )
            if (!platform) {
                return res.status(400).json({ success: false, message: 'Selecciona uma plataforma válida para este jogo.' })
            }
            const purchase = await db.query(
                'SELECT 1 FROM purchases WHERE user_id = $1 AND game_id = $2 AND LOWER(acquired_platform) = LOWER($3) LIMIT 1',
                [req.session.userId, game.id, platform]
            )
            if (!purchase.rows[0]) {
                return res.status(403).json({ success: false, message: 'Adquire este jogo para esta plataforma antes de fazer o download.' })
            }
        }

        if (!game.downloadUrl) {
            return res.status(404).json({ success: false, message: 'A plataforma e a aquisição foram validadas, mas o ficheiro do jogo ainda não está configurado.' })
        }

        let downloadUrl
        try {
            downloadUrl = new URL(game.downloadUrl)
        } catch {
            return next(new Error(`O URL de download configurado para o jogo ${req.params.slug} é inválido.`))
        }
        if (downloadUrl.protocol !== 'https:') {
            return next(new Error(`O URL de download configurado para o jogo ${req.params.slug} não utiliza HTTPS.`))
        }
        await db.query('UPDATE games SET download_count = download_count + 1 WHERE id = $1', [game.id])
        res.set('Cache-Control', 'no-store')
        return res.redirect(302, downloadUrl.toString())
    } catch (error) {
        return next(error)
    }
})

app.post('/api/games/:slug/views', async (req, res, next) => {
    const cookieHeader = req.headers.cookie || ''
    const cookieMatch = cookieHeader.match(/(?:^|;\s*)ngolaspaces\.viewer=([^;]+)/)
    const suppliedVisitorId = cookieMatch ? cookieMatch[1] : ''
    const visitorId = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(suppliedVisitorId)
        ? suppliedVisitorId
        : crypto.randomUUID()
    if (visitorId !== suppliedVisitorId) {
        res.cookie('ngolaspaces.viewer', visitorId, {
            httpOnly: true,
            sameSite: 'lax',
            secure: process.env.NODE_ENV === 'production',
            maxAge: 365 * 24 * 60 * 60 * 1000
        })
    }

    let client
    try {
        client = await db.connect()
        await client.query('BEGIN')
        const gameResult = await client.query(
            `SELECT id FROM games WHERE id = ${gameIdBySlug} AND is_active = TRUE`,
            [req.params.slug]
        )
        if (!gameResult.rows[0]) {
            await client.query('ROLLBACK')
            return res.status(404).json({ success: false, message: 'Jogo não encontrado.' })
        }
        const gameId = gameResult.rows[0].id
        const userId = req.session.userId || null
        await client.query(
            `SELECT pg_advisory_xact_lock(hashtext('ngolaspaces-view-visitor'), hashtext($1))`,
            [`${gameId}:${visitorId}`]
        )
        if (userId) {
            await client.query(
                `SELECT pg_advisory_xact_lock(hashtext('ngolaspaces-view-user'), hashtext($1))`,
                [`${gameId}:${userId}`]
            )
        }

        const existing = await client.query(
            `SELECT
                EXISTS(SELECT 1 FROM game_views WHERE game_id = $1 AND visitor_id = $2) AS "visitorSeen",
                EXISTS(SELECT 1 FROM game_views WHERE game_id = $1 AND user_id = $3) AS "userSeen"`,
            [gameId, visitorId, userId]
        )
        const visitorSeen = existing.rows[0].visitorSeen
        const userSeen = existing.rows[0].userSeen
        if (!visitorSeen || (userId && !userSeen)) {
            await client.query(
                `INSERT INTO game_views (game_id, user_id, visitor_id)
                 VALUES ($1, $2, $3)
                 ON CONFLICT DO NOTHING`,
                [gameId, userId && !userSeen ? userId : null, !visitorSeen ? visitorId : null]
            )
        }

        const result = await client.query(
            `UPDATE games SET view_count = view_count + $2 WHERE id = $1
             RETURNING view_count AS "viewCount"`,
            [gameId, !visitorSeen && !userSeen ? 1 : 0]
        )
        await client.query('COMMIT')
        return res.json({ success: true, viewCount: Number(result.rows[0].viewCount) })
    } catch (error) {
        if (client) {
            try {
                await client.query('ROLLBACK')
            } catch (rollbackError) {
                console.error('Não foi possível reverter o registo da visualização:', rollbackError)
            }
        }
        return next(error)
    } finally {
        if (client) client.release()
    }
})

app.get('/api/games/:slug/comments', async (req, res, next) => {
    try {
        const result = await db.query(
            `SELECT c.id, c.body, c.created_at AS "createdAt", c.updated_at AS "updatedAt",
                    u.id AS "userId", u.nome AS "userName", u.username, u.imagem AS "avatarUrl",
                    COUNT(cl.user_id) FILTER (WHERE cl.reaction = 'like')::INTEGER AS "likeCount",
                    COUNT(cl.user_id) FILTER (WHERE cl.reaction = 'dislike')::INTEGER AS "dislikeCount",
                    EXISTS(
                        SELECT 1 FROM comment_likes mine
                        WHERE mine.comment_id = c.id AND mine.user_id = $2 AND mine.reaction = 'like'
                    ) AS "likedByUser",
                    EXISTS(
                        SELECT 1 FROM comment_likes mine
                        WHERE mine.comment_id = c.id AND mine.user_id = $2 AND mine.reaction = 'dislike'
                    ) AS "dislikedByUser"
             FROM game_comments c
             JOIN games g ON g.id = c.game_id
             JOIN usuarios u ON u.id = c.user_id
             LEFT JOIN comment_likes cl ON cl.comment_id = c.id
             WHERE g.id = ${gameIdBySlug} AND g.is_active = TRUE
             GROUP BY c.id, u.id
             ORDER BY c.created_at DESC, c.id DESC
             LIMIT 100`,
            [req.params.slug, req.session.userId || null]
        )
        return res.json({ comments: result.rows })
    } catch (error) {
        return next(error)
    }
})

app.post('/api/games/:slug/comments', requireAuth, async (req, res, next) => {
    const body = typeof (req.body && req.body.body) === 'string' ? req.body.body.trim() : ''
    if (!body || body.length > 2000) {
        return res.status(400).json({ success: false, message: 'O comentário deve ter entre 1 e 2000 caracteres.' })
    }

    try {
        const result = await db.query(
            `INSERT INTO game_comments (game_id, user_id, body)
             SELECT id, $2, $3 FROM games WHERE id = ${gameIdBySlug} AND is_active = TRUE
             RETURNING id, body, created_at AS "createdAt", updated_at AS "updatedAt"`,
            [req.params.slug, req.session.userId, body]
        )
        if (!result.rows[0]) {
            return res.status(404).json({ success: false, message: 'Jogo não encontrado.' })
        }
        const userResult = await db.query(
            'SELECT id AS "userId", nome AS "userName", username, imagem AS "avatarUrl" FROM usuarios WHERE id = $1',
            [req.session.userId]
        )
        return res.status(201).json({
            success: true,
            comment: { ...result.rows[0], ...userResult.rows[0], likeCount: 0, dislikeCount: 0, likedByUser: false, dislikedByUser: false }
        })
    } catch (error) {
        return next(error)
    }
})

app.put('/api/comments/:commentId', requireAuth, async (req, res, next) => {
    const commentId = Number(req.params.commentId)
    const body = typeof (req.body && req.body.body) === 'string' ? req.body.body.trim() : ''
    if (!Number.isInteger(commentId) || commentId < 1) {
        return res.status(400).json({ success: false, message: 'Identificador de comentário inválido.' })
    }
    if (!body || body.length > 2000) {
        return res.status(400).json({ success: false, message: 'O comentário deve ter entre 1 e 2000 caracteres.' })
    }
    try {
        const result = await db.query(
            `UPDATE game_comments c
             SET body = $1, updated_at = NOW()
             FROM games g
             WHERE c.id = $2 AND c.user_id = $3 AND g.id = c.game_id AND g.is_active = TRUE
             RETURNING c.id, c.body, c.created_at AS "createdAt", c.updated_at AS "updatedAt"`,
            [body, commentId, req.session.userId]
        )
        if (!result.rows[0]) {
            const existing = await db.query('SELECT 1 FROM game_comments WHERE id = $1', [commentId])
            if (!existing.rows[0]) return res.status(404).json({ success: false, message: 'Comentário não encontrado.' })
            return res.status(403).json({ success: false, message: 'Só podes editar os teus próprios comentários.' })
        }
        return res.json({ success: true, comment: result.rows[0] })
    } catch (error) {
        return next(error)
    }
})

app.delete('/api/comments/:commentId', requireAuth, async (req, res, next) => {
    const commentId = Number(req.params.commentId)
    if (!Number.isInteger(commentId) || commentId < 1) {
        return res.status(400).json({ success: false, message: 'Identificador de comentário inválido.' })
    }
    try {
        const result = await db.query(
            `DELETE FROM game_comments c
             WHERE c.id = $1
               AND (
                   c.user_id = $2
                   OR EXISTS (SELECT 1 FROM usuarios u WHERE u.id = $2 AND u.role = 'admin')
               )
             RETURNING c.id`,
            [commentId, req.session.userId]
        )
        if (!result.rows[0]) {
            const existing = await db.query('SELECT 1 FROM game_comments WHERE id = $1', [commentId])
            if (!existing.rows[0]) return res.status(404).json({ success: false, message: 'Comentário não encontrado.' })
            return res.status(403).json({ success: false, message: 'Não tens permissão para remover este comentário.' })
        }
        return res.json({ success: true })
    } catch (error) {
        return next(error)
    }
})

app.put('/api/comments/:commentId/reaction', requireAuth, async (req, res, next) => {
    const commentId = Number(req.params.commentId)
    const reaction = req.body && req.body.reaction
    if (!Number.isInteger(commentId) || commentId < 1 || ![null, 'like', 'dislike'].includes(reaction)) {
        return res.status(400).json({ success: false, message: 'Identificador ou reacção inválidos.' })
    }
    try {
        const comment = await db.query(
            'SELECT c.id FROM game_comments c JOIN games g ON g.id = c.game_id WHERE c.id = $1 AND g.is_active = TRUE',
            [commentId]
        )
        if (!comment.rows[0]) return res.status(404).json({ success: false, message: 'Comentário não encontrado.' })
        if (reaction === null) {
            await db.query('DELETE FROM comment_likes WHERE comment_id = $1 AND user_id = $2', [commentId, req.session.userId])
        } else {
            await db.query(
                `INSERT INTO comment_likes (comment_id, user_id, reaction)
                 VALUES ($1, $2, $3)
                 ON CONFLICT (comment_id, user_id)
                 DO UPDATE SET reaction = EXCLUDED.reaction, created_at = NOW()`,
                [commentId, req.session.userId, reaction]
            )
        }
        const counts = await db.query(
            `SELECT COUNT(*) FILTER (WHERE reaction = 'like')::INTEGER AS "likeCount",
                    COUNT(*) FILTER (WHERE reaction = 'dislike')::INTEGER AS "dislikeCount"
             FROM comment_likes WHERE comment_id = $1`,
            [commentId]
        )
        return res.json({
            success: true,
            reaction,
            likeCount: counts.rows[0].likeCount,
            dislikeCount: counts.rows[0].dislikeCount
        })
    } catch (error) {
        return next(error)
    }
})

app.post('/api/games/:slug/like', requireAuth, async (req, res, next) => {
    try {
        const result = await db.query(
            `INSERT INTO game_likes (game_id, user_id)
             SELECT id, $2 FROM games WHERE id = ${gameIdBySlug} AND is_active = TRUE
             ON CONFLICT (game_id, user_id) DO NOTHING
             RETURNING game_id`,
            [req.params.slug, req.session.userId]
        )
        if (!result.rows[0]) {
            const game = await db.query(`SELECT id FROM games WHERE id = ${gameIdBySlug} AND is_active = TRUE`, [req.params.slug])
            if (!game.rows[0]) return res.status(404).json({ success: false, message: 'Jogo não encontrado.' })
        }
        const count = await db.query(`SELECT COUNT(*)::INTEGER AS count FROM game_likes WHERE game_id = ${gameIdBySlug}`, [req.params.slug])
        return res.json({ success: true, liked: true, likeCount: count.rows[0].count })
    } catch (error) {
        return next(error)
    }
})

app.delete('/api/games/:slug/like', requireAuth, async (req, res, next) => {
    try {
        const game = await db.query(`SELECT id FROM games WHERE id = ${gameIdBySlug} AND is_active = TRUE`, [req.params.slug])
        if (!game.rows[0]) return res.status(404).json({ success: false, message: 'Jogo não encontrado.' })
        await db.query('DELETE FROM game_likes WHERE game_id = $1 AND user_id = $2', [game.rows[0].id, req.session.userId])
        const count = await db.query('SELECT COUNT(*)::INTEGER AS count FROM game_likes WHERE game_id = $1', [game.rows[0].id])
        return res.json({ success: true, liked: false, likeCount: count.rows[0].count })
    } catch (error) {
        return next(error)
    }
})

app.post('/api/comments/:commentId/like', requireAuth, async (req, res, next) => {
    const commentId = Number(req.params.commentId)
    if (!Number.isInteger(commentId) || commentId < 1) {
        return res.status(400).json({ success: false, message: 'Identificador de comentário inválido.' })
    }
    try {
        const result = await db.query(
            `INSERT INTO comment_likes (comment_id, user_id, reaction)
             SELECT c.id, $2, 'like' FROM game_comments c
             JOIN games g ON g.id = c.game_id
             WHERE c.id = $1 AND g.is_active = TRUE
             ON CONFLICT (comment_id, user_id) DO UPDATE SET reaction = 'like', created_at = NOW()
             RETURNING comment_id`,
            [commentId, req.session.userId]
        )
        if (!result.rows[0]) {
            const existing = await db.query(
                'SELECT c.id FROM game_comments c JOIN games g ON g.id = c.game_id WHERE c.id = $1 AND g.is_active = TRUE',
                [commentId]
            )
            if (!existing.rows[0]) return res.status(404).json({ success: false, message: 'Comentário não encontrado.' })
        }
        const count = await db.query("SELECT COUNT(*)::INTEGER AS count FROM comment_likes WHERE comment_id = $1 AND reaction = 'like'", [commentId])
        return res.json({ success: true, liked: true, likeCount: count.rows[0].count })
    } catch (error) {
        return next(error)
    }
})

app.delete('/api/comments/:commentId/like', requireAuth, async (req, res, next) => {
    const commentId = Number(req.params.commentId)
    if (!Number.isInteger(commentId) || commentId < 1) {
        return res.status(400).json({ success: false, message: 'Identificador de comentário inválido.' })
    }
    try {
        const existing = await db.query(
            'SELECT c.id FROM game_comments c JOIN games g ON g.id = c.game_id WHERE c.id = $1 AND g.is_active = TRUE',
            [commentId]
        )
        if (!existing.rows[0]) return res.status(404).json({ success: false, message: 'Comentário não encontrado.' })
        await db.query('DELETE FROM comment_likes WHERE comment_id = $1 AND user_id = $2', [commentId, req.session.userId])
        const count = await db.query("SELECT COUNT(*)::INTEGER AS count FROM comment_likes WHERE comment_id = $1 AND reaction = 'like'", [commentId])
        return res.json({ success: true, liked: false, likeCount: count.rows[0].count })
    } catch (error) {
        return next(error)
    }
})

app.get('/api/favorites', requireAuth, async (req, res, next) => {
    try {
        const result = await db.query(
            `SELECT g.id, g.slug, g.title, g.platform, g.genre, g.description,
                    g.cover_url AS "coverUrl", g.price_cents AS "priceCents",
                    g.view_count AS "viewCount",
                    EXISTS(SELECT 1 FROM purchases p WHERE p.user_id = $1 AND p.game_id = g.id) AS owned
             FROM game_favorites f
             JOIN games g ON g.id = f.game_id
             WHERE f.user_id = $1 AND g.is_active = TRUE
             ORDER BY f.created_at DESC`,
            [req.session.userId]
        )
        return res.json({ games: result.rows })
    } catch (error) {
        return next(error)
    }
})

app.post('/api/games/:slug/favorite', requireAuth, async (req, res, next) => {
    try {
        const result = await db.query(
            `INSERT INTO game_favorites (game_id, user_id)
             SELECT id, $2 FROM games WHERE id = ${gameIdBySlug} AND is_active = TRUE
             ON CONFLICT (game_id, user_id) DO NOTHING
             RETURNING game_id`,
            [req.params.slug, req.session.userId]
        )
        if (!result.rows[0]) {
            const game = await db.query(`SELECT id FROM games WHERE id = ${gameIdBySlug} AND is_active = TRUE`, [req.params.slug])
            if (!game.rows[0]) return res.status(404).json({ success: false, message: 'Jogo não encontrado.' })
        }
        return res.json({ success: true, favorited: true })
    } catch (error) {
        return next(error)
    }
})

app.delete('/api/games/:slug/favorite', requireAuth, async (req, res, next) => {
    try {
        const game = await db.query(`SELECT id FROM games WHERE id = ${gameIdBySlug} AND is_active = TRUE`, [req.params.slug])
        if (!game.rows[0]) return res.status(404).json({ success: false, message: 'Jogo não encontrado.' })
        await db.query('DELETE FROM game_favorites WHERE game_id = $1 AND user_id = $2', [game.rows[0].id, req.session.userId])
        return res.json({ success: true, favorited: false })
    } catch (error) {
        return next(error)
    }
})

app.get('/api/currency-rates', async (req, res, next) => {
    try {
        const result = await db.query(
            'SELECT currency_code AS currency, rate_to_aoa AS "rateToAoa" FROM currency_rates ORDER BY CASE currency_code WHEN \'AOA\' THEN 1 WHEN \'USD\' THEN 2 ELSE 3 END'
        )
        return res.json({ rates: result.rows })
    } catch (error) {
        return next(error)
    }
})

app.get('/api/admin/currency-rates', requireAuth, requireAdmin, async (req, res, next) => {
    try {
        const result = await db.query(
            'SELECT currency_code AS currency, rate_to_aoa AS "rateToAoa", updated_at AS "updatedAt" FROM currency_rates ORDER BY CASE currency_code WHEN \'AOA\' THEN 1 WHEN \'USD\' THEN 2 ELSE 3 END'
        )
        return res.json({ rates: result.rows })
    } catch (error) {
        return next(error)
    }
})

app.put('/api/admin/currency-rates/:currency', requireAuth, requireAdmin, async (req, res, next) => {
    const currency = req.params.currency.toUpperCase()
    const rate = req.body.rateToAoa
    if (!['AOA', 'USD', 'EUR'].includes(currency) || !Number.isFinite(rate) || rate <= 0 || rate > 1000000000) {
        return res.status(400).json({ success: false, message: 'Indica uma taxa de câmbio positiva e válida.' })
    }
    if (currency === 'AOA' && rate !== 1) {
        return res.status(400).json({ success: false, message: 'A taxa base do AOA deve permanecer em 1.' })
    }
    try {
        const result = await db.query(
            'UPDATE currency_rates SET rate_to_aoa = $1, updated_at = NOW() WHERE currency_code = $2 RETURNING currency_code AS currency, rate_to_aoa AS "rateToAoa", updated_at AS "updatedAt"',
            [rate, currency]
        )
        if (!result.rows[0]) return res.status(404).json({ success: false, message: 'Moeda não encontrada.' })
        return res.json({ success: true, rate: result.rows[0] })
    } catch (error) {
        return next(error)
    }
})

app.get('/api/admin/games', requireAuth, requireAdmin, async (req, res, next) => {
    try {
        const result = await db.query(
            `SELECT g.id, g.slug, g.title, g.platform, g.genre, g.description,
                    g.minimum_requirements AS "minimumRequirements",
                    g.recommended_requirements AS "recommendedRequirements",
                    g.file_size AS "fileSize", g.installation_guide AS "installationGuide",
                    g.gameplay_video_url AS "gameplayVideoUrl", g.download_url AS "downloadUrl",
                    g.cover_url AS "coverUrl", g.price_cents AS "priceCents",
                    g.is_featured AS featured, g.is_active AS "isActive",
                    COUNT(DISTINCT p.id)::INTEGER AS "purchaseCount",
                    COALESCE((
                        SELECT json_agg(json_build_object('id', s.id, 'imageUrl', s.image_url) ORDER BY s.created_at, s.id)
                        FROM game_screenshots s WHERE s.game_id = g.id
                    ), '[]'::json) AS screenshots
             FROM games g
             LEFT JOIN purchases p ON p.game_id = g.id
             GROUP BY g.id
             ORDER BY g.title ASC`
        )
        return res.json({ games: result.rows })
    } catch (error) {
        return next(error)
    }
})

app.post('/api/admin/games', requireAuth, requireAdmin, async (req, res, next) => {
    const game = parseAdminGame(req.body || {})
    if (!game) {
        return res.status(400).json({ success: false, message: 'Verifica o título, a plataforma, o preço e os restantes campos.' })
    }

    try {
        const result = await db.query(
            `INSERT INTO games (slug, title, platform, genre, description, minimum_requirements, recommended_requirements,
                                file_size, installation_guide, gameplay_video_url, download_url, price_cents, is_featured, is_active)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
             RETURNING id, slug, title, platform, genre, description,
                       minimum_requirements AS "minimumRequirements",
                       recommended_requirements AS "recommendedRequirements",
                       file_size AS "fileSize", installation_guide AS "installationGuide",
                       gameplay_video_url AS "gameplayVideoUrl", download_url AS "downloadUrl",
                       cover_url AS "coverUrl", price_cents AS "priceCents",
                       is_featured AS featured, is_active AS "isActive"`,
            [game.slug, game.title, game.platform, game.genre, game.description, game.minimumRequirements,
                game.recommendedRequirements, game.fileSize, game.installationGuide, game.gameplayVideoUrl,
                game.downloadUrl, game.priceCents, game.featured, game.isActive]
        )
        return res.status(201).json({ success: true, game: result.rows[0] })
    } catch (error) {
        if (error.code === '23505') {
            return res.status(409).json({ success: false, message: 'Já existe um jogo com este título e plataforma.' })
        }
        return next(error)
    }
})

app.get('/api/admin/team', requireAuth, requireAdmin, async (req, res, next) => {
    try {
        const result = await db.query(
            `SELECT id, name, role, image_url AS "imageUrl", display_order AS "displayOrder"
             FROM team_members ORDER BY display_order, id`
        )
        return res.json({ members: result.rows })
    } catch (error) {
        return next(error)
    }
})

app.post('/api/admin/team', requireAuth, requireAdmin, async (req, res, next) => {
    const member = parseTeamMember(req.body || {})
    if (!member) {
        return res.status(400).json({ success: false, message: 'Verifica o nome, o cargo e o endereço da imagem.' })
    }

    try {
        const result = await db.query(
            `INSERT INTO team_members (name, role, image_url, display_order)
             VALUES ($1, $2, $3, (SELECT COALESCE(MAX(display_order), 0) + 1 FROM team_members))
             RETURNING id, name, role, image_url AS "imageUrl", display_order AS "displayOrder"`,
            [member.name, member.role, member.imageUrl]
        )
        return res.status(201).json({ success: true, member: result.rows[0] })
    } catch (error) {
        if (error.code === '23505') {
            return res.status(409).json({ success: false, message: 'Já existe um membro com esse nome.' })
        }
        return next(error)
    }
})

app.put('/api/admin/team/:id', requireAuth, requireAdmin, async (req, res, next) => {
    const id = Number(req.params.id)
    const member = parseTeamMember(req.body || {})
    if (!Number.isInteger(id) || id < 1 || !member) {
        return res.status(400).json({ success: false, message: 'Identificador ou dados do membro inválidos.' })
    }

    const client = await db.connect()
    let previousImageUrl = null
    try {
        await client.query('BEGIN')
        const existing = await client.query('SELECT image_url FROM team_members WHERE id = $1 FOR UPDATE', [id])
        if (!existing.rows[0]) {
            await client.query('ROLLBACK')
            return res.status(404).json({ success: false, message: 'Membro da equipa não encontrado.' })
        }
        previousImageUrl = existing.rows[0].image_url
        const result = await client.query(
            `UPDATE team_members SET name = $1, role = $2, image_url = $3
             WHERE id = $4
             RETURNING id, name, role, image_url AS "imageUrl", display_order AS "displayOrder"`,
            [member.name, member.role, member.imageUrl, id]
        )
        await client.query('COMMIT')
        const warning = previousImageUrl !== member.imageUrl
            ? await removeLocalTeamImage(previousImageUrl)
            : null
        return res.json({ success: true, member: result.rows[0], warning })
    } catch (error) {
        await client.query('ROLLBACK')
        if (error.code === '23505') {
            return res.status(409).json({ success: false, message: 'Já existe um membro com esse nome.' })
        }
        return next(error)
    } finally {
        client.release()
    }
})

app.post('/api/admin/team/:id/image', requireAuth, requireAdmin, teamImageUpload.single('image'), async (req, res, next) => {
    const id = Number(req.params.id)
    if (!Number.isInteger(id) || id < 1 || !req.file) {
        if (req.file) await removeLocalTeamImage(`/uploads/team/${req.file.filename}`)
        return res.status(400).json({ success: false, message: 'Identificador ou ficheiro de imagem inválido.' })
    }

    const client = await db.connect()
    let previousImageUrl = null
    try {
        await client.query('BEGIN')
        const existing = await client.query('SELECT image_url FROM team_members WHERE id = $1 FOR UPDATE', [id])
        if (!existing.rows[0]) {
            await client.query('ROLLBACK')
            await removeLocalTeamImage(`/uploads/team/${req.file.filename}`)
            return res.status(404).json({ success: false, message: 'Membro da equipa não encontrado.' })
        }
        previousImageUrl = existing.rows[0].image_url
        const imageUrl = `/uploads/team/${req.file.filename}`
        const result = await client.query(
            `UPDATE team_members SET image_url = $1
             WHERE id = $2
             RETURNING id, name, role, image_url AS "imageUrl", display_order AS "displayOrder"`,
            [imageUrl, id]
        )
        await client.query('COMMIT')
        const warning = previousImageUrl !== imageUrl
            ? await removeLocalTeamImage(previousImageUrl)
            : null
        return res.json({ success: true, member: result.rows[0], warning })
    } catch (error) {
        await client.query('ROLLBACK')
        await removeLocalTeamImage(`/uploads/team/${req.file.filename}`)
        return next(error)
    } finally {
        client.release()
    }
})

app.delete('/api/admin/team/:id/image', requireAuth, requireAdmin, async (req, res, next) => {
    const id = Number(req.params.id)
    if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({ success: false, message: 'Identificador de membro inválido.' })
    }

    const client = await db.connect()
    let previousImageUrl = null
    try {
        await client.query('BEGIN')
        const existing = await client.query('SELECT image_url FROM team_members WHERE id = $1 FOR UPDATE', [id])
        if (!existing.rows[0]) {
            await client.query('ROLLBACK')
            return res.status(404).json({ success: false, message: 'Membro da equipa não encontrado.' })
        }
        previousImageUrl = existing.rows[0].image_url
        const result = await client.query(
            `UPDATE team_members SET image_url = NULL
             WHERE id = $1
             RETURNING id, name, role, image_url AS "imageUrl", display_order AS "displayOrder"`,
            [id]
        )
        await client.query('COMMIT')
        const warning = await removeLocalTeamImage(previousImageUrl)
        return res.json({ success: true, member: result.rows[0], warning })
    } catch (error) {
        await client.query('ROLLBACK')
        return next(error)
    } finally {
        client.release()
    }
})

app.delete('/api/admin/team/:id', requireAuth, requireAdmin, async (req, res, next) => {
    const id = Number(req.params.id)
    if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({ success: false, message: 'Identificador de membro inválido.' })
    }

    let imageUrl = null
    try {
        const result = await db.query('DELETE FROM team_members WHERE id = $1 RETURNING id, image_url AS "imageUrl"', [id])
        if (!result.rows[0]) {
            return res.status(404).json({ success: false, message: 'Membro da equipa não encontrado.' })
        }
        imageUrl = result.rows[0].imageUrl
        const warning = await removeLocalTeamImage(imageUrl)
        return res.json({ success: true, warning })
    } catch (error) {
        return next(error)
    }
})

app.put('/api/admin/games/:id', requireAuth, requireAdmin, async (req, res, next) => {
    const id = Number(req.params.id)
    const game = parseAdminGame(req.body || {})
    if (!Number.isInteger(id) || id < 1 || !game) {
        return res.status(400).json({ success: false, message: 'Identificador ou dados do jogo inválidos.' })
    }

    try {
        const result = await db.query(
            `UPDATE games
             SET slug = $1, title = $2, platform = $3, genre = $4, description = $5,
                 minimum_requirements = $6, recommended_requirements = $7,
                 file_size = $8, installation_guide = $9, gameplay_video_url = $10,
                 download_url = $11, price_cents = $12, is_featured = $13, is_active = $14
             WHERE id = $15
             RETURNING id, slug, title, platform, genre, description,
                       minimum_requirements AS "minimumRequirements",
                       recommended_requirements AS "recommendedRequirements",
                       file_size AS "fileSize", installation_guide AS "installationGuide",
                       gameplay_video_url AS "gameplayVideoUrl", download_url AS "downloadUrl",
                       cover_url AS "coverUrl", price_cents AS "priceCents",
                       is_featured AS featured, is_active AS "isActive"`,
            [game.slug, game.title, game.platform, game.genre, game.description, game.minimumRequirements,
                game.recommendedRequirements, game.fileSize, game.installationGuide, game.gameplayVideoUrl,
                game.downloadUrl, game.priceCents, game.featured, game.isActive, id]
        )
        if (!result.rows[0]) {
            return res.status(404).json({ success: false, message: 'Jogo não encontrado.' })
        }
        return res.json({ success: true, game: result.rows[0] })
    } catch (error) {
        if (error.code === '23505') {
            return res.status(409).json({ success: false, message: 'Já existe um jogo com este título e plataforma.' })
        }
        return next(error)
    }
})

app.delete('/api/admin/games/:id', requireAuth, requireAdmin, async (req, res, next) => {
    const id = Number(req.params.id)
    if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({ success: false, message: 'Identificador de jogo inválido.' })
    }

    try {
        const screenshots = await db.query('SELECT image_url FROM game_screenshots WHERE game_id = $1', [id])
        const result = await db.query('DELETE FROM games WHERE id = $1 RETURNING id', [id])
        if (!result.rows[0]) {
            return res.status(404).json({ success: false, message: 'Jogo não encontrado.' })
        }
        let warning = null
        for (const screenshot of screenshots.rows) {
            const filename = path.basename(screenshot.image_url)
            if (screenshot.image_url !== `/uploads/games/${filename}`) continue
            try {
                await fs.promises.unlink(path.join(gameScreenshotDirectory, filename))
            } catch (error) {
                if (error.code !== 'ENOENT') {
                    console.error('Não foi possível remover um ficheiro de captura após apagar o jogo:', error)
                    warning = 'O jogo foi apagado, mas algumas capturas não puderam ser removidas do disco.'
                }
            }
        }
        return res.json({ success: true, warning })
    } catch (error) {
        if (error.code === '23503') {
            return res.status(409).json({ success: false, message: 'Este jogo já tem aquisições. Desactiva-o em vez de o apagar.' })
        }
        return next(error)
    }
})

app.post('/api/admin/games/:id/cover', requireAuth, requireAdmin, coverUpload.single('cover'), async (req, res, next) => {
    const id = Number(req.params.id)
    if (!Number.isInteger(id) || id < 1 || !req.file) {
        if (req.file) await fs.promises.unlink(req.file.path)
        return res.status(400).json({ success: false, message: 'Identificador ou ficheiro de capa inválido.' })
    }

    try {
        const coverUrl = `/uploads/games/${req.file.filename}`
        const result = await db.query(
            'UPDATE games SET cover_url = $1 WHERE id = $2 RETURNING id, cover_url AS "coverUrl"',
            [coverUrl, id]
        )
        if (!result.rows[0]) {
            await fs.promises.unlink(req.file.path)
            return res.status(404).json({ success: false, message: 'Jogo não encontrado.' })
        }
        return res.json({ success: true, game: result.rows[0] })
    } catch (error) {
        try {
            await fs.promises.unlink(req.file.path)
        } catch (cleanupError) {
            if (cleanupError.code !== 'ENOENT') {
                console.error('Não foi possível limpar a capa carregada após falha:', cleanupError)
            }
        }
        return next(error)
    }
})

app.post('/api/admin/games/:id/screenshots', requireAuth, requireAdmin, screenshotUpload.array('screenshots', 10), async (req, res, next) => {
    const id = Number(req.params.id)
    const files = Array.isArray(req.files) ? req.files : []
    if (!Number.isInteger(id) || id < 1 || files.length === 0) {
        await Promise.all(files.map((file) => fs.promises.unlink(file.path).catch((error) => {
            if (error.code !== 'ENOENT') console.error('Não foi possível limpar uma captura inválida:', error)
        })))
        return res.status(400).json({ success: false, message: 'Selecciona pelo menos uma captura válida.' })
    }

    const client = await db.connect()
    try {
        await client.query('BEGIN')
        const game = await client.query('SELECT id FROM games WHERE id = $1', [id])
        if (!game.rows[0]) {
            await client.query('ROLLBACK')
            await Promise.all(files.map((file) => fs.promises.unlink(file.path)))
            return res.status(404).json({ success: false, message: 'Jogo não encontrado.' })
        }
        const screenshots = []
        for (const file of files) {
            const imageUrl = `/uploads/games/${file.filename}`
            const inserted = await client.query(
                'INSERT INTO game_screenshots (game_id, image_url) VALUES ($1, $2) RETURNING id, image_url AS "imageUrl"',
                [id, imageUrl]
            )
            screenshots.push(inserted.rows[0])
        }
        await client.query('COMMIT')
        return res.status(201).json({ success: true, screenshots })
    } catch (error) {
        await client.query('ROLLBACK')
        await Promise.all(files.map((file) => fs.promises.unlink(file.path).catch((cleanupError) => {
            if (cleanupError.code !== 'ENOENT') console.error('Não foi possível limpar uma captura após falha:', cleanupError)
        })))
        return next(error)
    } finally {
        client.release()
    }
})

app.delete('/api/admin/games/:id/screenshots/:screenshotId', requireAuth, requireAdmin, async (req, res, next) => {
    const gameId = Number(req.params.id)
    const screenshotId = Number(req.params.screenshotId)
    if (!Number.isInteger(gameId) || gameId < 1 || !Number.isInteger(screenshotId) || screenshotId < 1) {
        return res.status(400).json({ success: false, message: 'Identificador de captura inválido.' })
    }
    try {
        const result = await db.query(
            'DELETE FROM game_screenshots WHERE id = $1 AND game_id = $2 RETURNING image_url AS "imageUrl"',
            [screenshotId, gameId]
        )
        if (!result.rows[0]) return res.status(404).json({ success: false, message: 'Captura não encontrada.' })
        const filename = path.basename(result.rows[0].imageUrl)
        let warning = null
        if (result.rows[0].imageUrl === `/uploads/games/${filename}`) {
            try {
                await fs.promises.unlink(path.join(gameScreenshotDirectory, filename))
            } catch (error) {
                if (error.code !== 'ENOENT') {
                    console.error('Não foi possível remover o ficheiro da captura:', error)
                    warning = 'A captura foi removida do catálogo, mas o ficheiro não pôde ser apagado.'
                }
            }
        }
        return res.json({ success: true, warning })
    } catch (error) {
        return next(error)
    }
})

app.get('/api/admin/users', requireAuth, requireAdmin, async (req, res, next) => {
    try {
        const result = await db.query(
            `SELECT id, nome AS name, username, email, imagem AS "avatarUrl", role,
                    account_status AS "accountStatus", deactivated_at AS "deactivatedAt"
             FROM usuarios ORDER BY id DESC LIMIT 500`
        )
        return res.json({ users: result.rows })
    } catch (error) {
        return next(error)
    }
})

app.post('/api/admin/users', requireAuth, requireAdmin, async (req, res, next) => {
    const user = parseAdminUser(req.body || {}, true)
    if (!user) {
        return res.status(400).json({ success: false, message: 'Verifica o nome, o nome de utilizador, o e-mail, a função e a senha (8 a 128 caracteres).' })
    }

    try {
        const passwordHash = await bcrypt.hash(user.password, 12)
        const result = await db.query(
            `INSERT INTO usuarios (nome, username, email, senha, role)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING id, nome, username, email, imagem, role, platform_animation_enabled,
                       account_status, deactivated_at`,
            [user.name, user.username, user.email, passwordHash, user.role]
        )
        return res.status(201).json({ success: true, user: publicUser(result.rows[0]) })
    } catch (error) {
        if (error.code === '23505') {
            return res.status(409).json({ success: false, message: 'E-mail ou nome de utilizador já registado.' })
        }
        return next(error)
    }
})

app.put('/api/admin/users/:id', requireAuth, requireAdmin, async (req, res, next) => {
    const id = Number(req.params.id)
    const user = parseAdminUser(req.body || {})
    if (!Number.isInteger(id) || id < 1 || !user) {
        return res.status(400).json({ success: false, message: 'Identificador ou dados do utilizador inválidos.' })
    }
    if (id === Number(req.session.userId) && user.role !== 'admin') {
        return res.status(409).json({ success: false, message: 'Não podes remover o teu próprio acesso de administrador.' })
    }

    const passwordHash = user.password ? await bcrypt.hash(user.password, 12) : null
    const client = await db.connect()
    let transactionStarted = false
    try {
        await client.query('BEGIN')
        transactionStarted = true
        await lockAdminMembership(client)
        const existing = await client.query(
            'SELECT role, account_status FROM usuarios WHERE id = $1 FOR UPDATE',
            [id]
        )
        if (!existing.rows[0]) {
            await client.query('ROLLBACK')
            transactionStarted = false
            return res.status(404).json({ success: false, message: 'Utilizador não encontrado.' })
        }
        if (
            existing.rows[0].role === 'admin' &&
            existing.rows[0].account_status === 'active' &&
            (user.role !== 'admin' || user.accountStatus !== 'active')
        ) {
            const adminCount = await client.query(
                "SELECT COUNT(*)::int AS count FROM usuarios WHERE role = 'admin' AND account_status = 'active'"
            )
            if (adminCount.rows[0].count <= 1) {
                await client.query('ROLLBACK')
                transactionStarted = false
                return res.status(409).json({ success: false, message: 'O sistema precisa de pelo menos um administrador activo.' })
            }
        }

        const result = await client.query(
            `UPDATE usuarios
             SET nome = $1, username = $2, email = $3, role = $4, senha = COALESCE($5, senha),
                 account_status = $6::varchar,
                 deactivated_at = CASE
                     WHEN $6::varchar = 'deactivated'::varchar THEN COALESCE(deactivated_at, NOW())
                     ELSE NULL
                 END
             WHERE id = $7
             RETURNING id, nome, username, email, imagem, role, platform_animation_enabled,
                       account_status, deactivated_at`,
            [user.name, user.username, user.email, user.role, passwordHash, user.accountStatus, id]
        )
        if (user.accountStatus === 'deactivated') {
            await client.query(
                "DELETE FROM user_sessions WHERE sess->>'userId' = $1 OR sess->>'pendingReactivationUserId' = $1",
                [String(id)]
            )
        }
        await client.query('COMMIT')
        transactionStarted = false
        return res.json({ success: true, user: publicUser(result.rows[0]) })
    } catch (error) {
        if (transactionStarted) await client.query('ROLLBACK')
        if (error.code === '23505') {
            return res.status(409).json({ success: false, message: 'E-mail ou nome de utilizador já registado.' })
        }
        return next(error)
    } finally {
        client.release()
    }
})

app.delete('/api/admin/users/:id', requireAuth, requireAdmin, async (req, res, next) => {
    const id = Number(req.params.id)
    if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({ success: false, message: 'Identificador de utilizador inválido.' })
    }
    if (id === Number(req.session.userId)) {
        return res.status(409).json({ success: false, message: 'Não podes apagar a tua própria conta enquanto estás a gerir a plataforma.' })
    }

    const client = await db.connect()
    let avatarUrl = null
    let transactionStarted = false
    try {
        await client.query('BEGIN')
        transactionStarted = true
        await lockAdminMembership(client)
        const userResult = await client.query(
            'SELECT imagem, role, email, account_status FROM usuarios WHERE id = $1 FOR UPDATE',
            [id]
        )
        if (!userResult.rows[0]) {
            await client.query('ROLLBACK')
            transactionStarted = false
            return res.status(404).json({ success: false, message: 'Utilizador não encontrado.' })
        }
        if (userResult.rows[0].role === 'admin' && userResult.rows[0].account_status === 'active') {
            const adminCount = await client.query(
                "SELECT COUNT(*)::int AS count FROM usuarios WHERE role = 'admin' AND account_status = 'active'"
            )
            if (adminCount.rows[0].count <= 1) {
                await client.query('ROLLBACK')
                transactionStarted = false
                return res.status(409).json({ success: false, message: 'O sistema precisa de pelo menos um administrador activo.' })
            }
        }

        avatarUrl = userResult.rows[0].imagem
        await client.query(
            "DELETE FROM user_sessions WHERE sess->>'userId' = $1 OR sess->>'pendingReactivationUserId' = $1",
            [String(id)]
        )
        await client.query('DELETE FROM jogos WHERE LOWER(email_u) = LOWER($1)', [userResult.rows[0].email])
        await client.query('DELETE FROM usuarios WHERE id = $1', [id])
        await client.query('COMMIT')
        transactionStarted = false
    } catch (error) {
        if (transactionStarted) await client.query('ROLLBACK')
        return next(error)
    } finally {
        client.release()
    }

    let warning = null
    const avatarPath = getLocalAvatarPath(avatarUrl)
    if (avatarPath) {
        try {
            await fs.promises.unlink(avatarPath)
        } catch (error) {
            if (error.code !== 'ENOENT') {
                console.error('Conta apagada, mas não foi possível limpar o avatar:', error)
                warning = 'A conta foi apagada, mas não foi possível remover o ficheiro do avatar.'
            }
        }
    }

    return res.json({ success: true, warning })
})

app.put('/api/profile/preferences', requireAuth, async (req, res, next) => {
    const enabled = req.body && req.body.platformAnimationEnabled
    if (typeof enabled !== 'boolean') {
        return res.status(400).json({ success: false, message: 'A preferência de animação é inválida.' })
    }

    try {
        const result = await db.query(
            `UPDATE usuarios SET platform_animation_enabled = $1
             WHERE id = $2
             RETURNING id, nome, username, email, senha, imagem, role, platform_animation_enabled, phone_number, phone_verified_at`,
            [enabled, req.session.userId]
        )
        if (!result.rows[0]) {
            return res.status(404).json({ success: false, message: 'Utilizador não encontrado.' })
        }
        return res.json({ success: true, user: publicUser(result.rows[0]) })
    } catch (error) {
        return next(error)
    }
})

app.put('/api/profile', requireAuth, async (req, res, next) => {
    const body = req.body || {}
    const username = typeof body.username === 'string' ? body.username.trim() : ''
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    const rawPhoneNumber = typeof body.phoneNumber === 'string' ? body.phoneNumber.trim() : ''
    const phoneNumber = rawPhoneNumber ? parsePhoneNumberFromString(rawPhoneNumber) : null
    const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : ''
    const newPassword = typeof body.newPassword === 'string' && body.newPassword ? body.newPassword : null

    if (
        username.length < 2 ||
        username.length > 32 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        (rawPhoneNumber && (!phoneNumber || !phoneNumber.isValid())) ||
        (newPassword !== null && (newPassword.length < 8 || newPassword.length > 128))
    ) {
        return res.status(400).json({
            success: false,
            message: 'Verifica o nome de utilizador, o e-mail, o número de telefone e a nova senha (8 a 128 caracteres).'
        })
    }

    const client = await db.connect()
    let transactionStarted = false
    try {
        await client.query('BEGIN')
        transactionStarted = true
        const existingResult = await client.query(
            'SELECT id, email, senha, phone_number, phone_verified_at FROM usuarios WHERE id = $1 FOR UPDATE',
            [req.session.userId]
        )
        const existing = existingResult.rows[0]
        if (!existing) {
            await client.query('ROLLBACK')
            transactionStarted = false
            return res.status(404).json({ success: false, message: 'Utilizador não encontrado.' })
        }
        if (newPassword && existing.senha && !(await passwordMatches(existing, currentPassword))) {
            await client.query('ROLLBACK')
            transactionStarted = false
            return res.status(401).json({ success: false, message: 'A senha actual está incorrecta.' })
        }

        const passwordHash = newPassword ? await bcrypt.hash(newPassword, 12) : null
        const result = await client.query(
            `UPDATE usuarios
             SET nome = $1, username = $2, email = $3,
                 phone_number = $4::varchar,
                 phone_verified_at = CASE WHEN phone_number IS DISTINCT FROM $4::varchar THEN NULL ELSE phone_verified_at END,
                 senha = COALESCE($5, senha)
             WHERE id = $6
             RETURNING id, nome, username, email, senha, imagem, role, platform_animation_enabled,
                       phone_number, phone_verified_at, account_status, deactivated_at`,
            [username, username, email, phoneNumber?.number ?? null, passwordHash, req.session.userId]
        )
        if (phoneNumber) {
            await client.query(
                `INSERT INTO user_contacts (user_id, contact_type, contact_value, verified_at)
                 VALUES ($1, 'phone', $2, $3)
                 ON CONFLICT (user_id, contact_type) DO UPDATE
                 SET contact_value = EXCLUDED.contact_value, verified_at = EXCLUDED.verified_at`,
                [req.session.userId, phoneNumber.number, phoneNumber.number === existing.phone_number ? existing.phone_verified_at : null]
            )
        } else {
            await client.query("DELETE FROM user_contacts WHERE user_id = $1 AND contact_type = 'phone'", [req.session.userId])
        }
        if ((phoneNumber?.number ?? null) !== existing.phone_number) {
            await client.query("DELETE FROM account_codes WHERE user_id = $1 AND purpose = 'phone_verification'", [req.session.userId])
        }
        if (email !== existing.email) {
            await client.query(
                'UPDATE jogos SET email_u = $1 WHERE LOWER(email_u) = LOWER($2)',
                [email, existing.email]
            )
        }
        await client.query('COMMIT')
        transactionStarted = false
        return res.json({ success: true, user: publicUser(result.rows[0]) })
    } catch (error) {
        if (transactionStarted) await client.query('ROLLBACK')
        if (error.code === '23505') {
            return res.status(409).json({ success: false, message: 'E-mail ou nome de utilizador já está a ser utilizado.' })
        }
        return next(error)
    } finally {
        client.release()
    }
})

app.get('/api/profile/phone-code-options', requireAuth, async (req, res, next) => {
    try {
        const result = await db.query(
            'SELECT id, email, phone_number, phone_verified_at FROM usuarios WHERE id = $1',
            [req.session.userId]
        )
        if (!result.rows[0]) return res.status(404).json({ success: false, message: 'Utilizador não encontrado.' })
        return res.json({ channels: publicCodeChannels(result.rows[0], 'phone_verification') })
    } catch (error) {
        return next(error)
    }
})

app.post('/api/profile/phone-code', requireAuth, async (req, res, next) => {
    try {
        const result = await db.query(
            'SELECT id, email, phone_number, phone_verified_at FROM usuarios WHERE id = $1',
            [req.session.userId]
        )
        const user = result.rows[0]
        const phone = user?.phone_number ? parsePhoneNumberFromString(user.phone_number) : null
        if (!user || !phone?.isValid()) {
            return res.status(400).json({ success: false, message: 'Guarda primeiro um número de telefone válido.' })
        }
        const destination = await issueAccountCode(user, 'phone_verification', req.body && req.body.channel)
        return res.json({ success: true, destination })
    } catch (error) {
        if (error.status) return res.status(error.status).json({ success: false, message: error.message })
        console.error('Não foi possível enviar o código de confirmação do telefone:', error.message)
        return res.status(502).json({ success: false, message: 'Não foi possível enviar o código. Verifica a configuração do canal.' })
    }
})

app.post('/api/profile/verify-phone', requireAuth, async (req, res, next) => {
    try {
        const verification = await consumeAccountCode(req.session.userId, 'phone_verification', req.body && req.body.code)
        if (!verification.success) {
            return res.status(verification.status).json({ success: false, message: verification.message })
        }
        const result = await db.query(
            `UPDATE usuarios SET phone_verified_at = NOW()
             WHERE id = $1 AND phone_number = $2
             RETURNING id, nome, username, email, senha, imagem, role, platform_animation_enabled,
                       phone_number, phone_verified_at, account_status, deactivated_at`,
            [req.session.userId, verification.destination]
        )
        if (!result.rows[0]) return res.status(409).json({ success: false, message: 'O telefone mudou. Pede um novo código.' })
        await db.query(
            `INSERT INTO user_contacts (user_id, contact_type, contact_value, verified_at)
             VALUES ($1, 'phone', $2, NOW())
             ON CONFLICT (user_id, contact_type) DO UPDATE
             SET contact_value = EXCLUDED.contact_value, verified_at = EXCLUDED.verified_at`,
            [req.session.userId, verification.destination]
        )
        return res.json({ success: true, user: publicUser(result.rows[0]) })
    } catch (error) {
        return next(error)
    }
})

app.post('/api/profile/deactivate', requireAuth, async (req, res, next) => {
    const client = await db.connect()
    let transactionStarted = false
    try {
        await client.query('BEGIN')
        transactionStarted = true
        await lockAdminMembership(client)
        const result = await client.query(
            `SELECT id, role, senha, email, phone_number, phone_verified_at
             FROM usuarios WHERE id = $1 FOR UPDATE`,
            [req.session.userId]
        )
        const user = result.rows[0]
        if (!user) {
            await client.query('ROLLBACK')
            transactionStarted = false
            return res.status(404).json({ success: false, message: 'Utilizador não encontrado.' })
        }
        if (user.senha && !(await passwordMatches(user, req.body && req.body.password))) {
            await client.query('ROLLBACK')
            transactionStarted = false
            return res.status(401).json({ success: false, message: 'A senha actual está incorrecta.' })
        }
        if (availableCodeChannels(user, 'reactivation').length === 0) {
            await client.query('ROLLBACK')
            transactionStarted = false
            return res.status(409).json({
                success: false,
                message: 'Configura o envio de e-mail (SMTP) ou confirma o telefone por SMS/WhatsApp antes de desactivar a conta.'
            })
        }
        if (user.role === 'admin') {
            const activeAdmins = await client.query(
                "SELECT COUNT(*)::INTEGER AS count FROM usuarios WHERE role = 'admin' AND account_status = 'active'"
            )
            if (activeAdmins.rows[0].count <= 1) {
                await client.query('ROLLBACK')
                transactionStarted = false
                return res.status(409).json({ success: false, message: 'Não podes desactivar a última conta de administrador activa.' })
            }
        }
        const updateResult = await client.query(
            `UPDATE usuarios SET account_status = 'deactivated', deactivated_at = NOW()
             WHERE id = $1 RETURNING deactivated_at`,
            [req.session.userId]
        )
        await client.query(
            "DELETE FROM user_sessions WHERE sess->>'userId' = $1 OR sess->>'pendingReactivationUserId' = $1",
            [String(req.session.userId)]
        )
        await client.query('COMMIT')
        transactionStarted = false
        const expiresAt = new Date(new Date(updateResult.rows[0].deactivated_at).getTime() + 30 * 24 * 60 * 60 * 1000)
        await new Promise((resolve, reject) => req.session.destroy((error) => error ? reject(error) : resolve()))
        res.clearCookie('ngolaspaces.sid', {
            httpOnly: true,
            sameSite: 'lax',
            secure: process.env.NODE_ENV === 'production'
        })
        return res.json({ success: true, expiresAt })
    } catch (error) {
        if (transactionStarted) await client.query('ROLLBACK')
        return next(error)
    } finally {
        client.release()
    }
})

app.delete('/api/profile', requireAuth, async (req, res, next) => {
    const client = await db.connect()
    let transactionStarted = false
    let avatarUrl = null
    try {
        await client.query('BEGIN')
        transactionStarted = true
        await lockAdminMembership(client)
        const userResult = await client.query(
            'SELECT id, username, email, role, senha, imagem FROM usuarios WHERE id = $1 FOR UPDATE',
            [req.session.userId]
        )
        const user = userResult.rows[0]
        if (!user) {
            await client.query('ROLLBACK')
            transactionStarted = false
            return res.status(404).json({ success: false, message: 'Utilizador não encontrado.' })
        }
        if (user.senha && !(await passwordMatches(user, req.body && req.body.password))) {
            await client.query('ROLLBACK')
            transactionStarted = false
            return res.status(401).json({ success: false, message: 'A senha actual está incorrecta.' })
        }
        if (req.body && req.body.confirmUsername !== user.username) {
            await client.query('ROLLBACK')
            transactionStarted = false
            return res.status(400).json({ success: false, message: 'Escreve o teu nome de utilizador para confirmar a eliminação.' })
        }
        if (user.role === 'admin') {
            const activeAdmins = await client.query(
                "SELECT COUNT(*)::INTEGER AS count FROM usuarios WHERE role = 'admin' AND account_status = 'active'"
            )
            if (activeAdmins.rows[0].count <= 1) {
                await client.query('ROLLBACK')
                transactionStarted = false
                return res.status(409).json({ success: false, message: 'Não podes eliminar a última conta de administrador activa.' })
            }
        }

        avatarUrl = user.imagem
        await client.query(
            "DELETE FROM user_sessions WHERE sess->>'userId' = $1 OR sess->>'pendingReactivationUserId' = $1",
            [String(user.id)]
        )
        await client.query('DELETE FROM jogos WHERE LOWER(email_u) = LOWER($1)', [user.email])
        await client.query('DELETE FROM usuarios WHERE id = $1', [user.id])
        await client.query('COMMIT')
        transactionStarted = false
        await new Promise((resolve, reject) => req.session.destroy((error) => error ? reject(error) : resolve()))
        res.clearCookie('ngolaspaces.sid', {
            httpOnly: true,
            sameSite: 'lax',
            secure: process.env.NODE_ENV === 'production'
        })
        const avatarPath = getLocalAvatarPath(avatarUrl)
        if (avatarPath) {
            try {
                await fs.promises.unlink(avatarPath)
            } catch (error) {
                if (error.code !== 'ENOENT') console.error('Conta eliminada, mas não foi possível limpar o avatar:', error)
            }
        }
        return res.json({ success: true })
    } catch (error) {
        if (transactionStarted) await client.query('ROLLBACK')
        return next(error)
    } finally {
        client.release()
    }
})

app.get('/api/admin/purchases', requireAuth, requireAdmin, async (req, res, next) => {
    try {
        const result = await db.query(
            `SELECT p.id, p.game_id AS "gameId", u.nome AS "userName", u.email AS "userEmail",
                    g.title AS "gameTitle", COALESCE(p.acquired_platform, g.platform) AS platform, g.price_cents AS "priceCents",
                    p.acquired_at AS "acquiredAt"
             FROM purchases p
             JOIN usuarios u ON u.id = p.user_id
             JOIN games g ON g.id = p.game_id
             ORDER BY p.acquired_at DESC LIMIT 500`
        )
        return res.json({ purchases: result.rows })
    } catch (error) {
        return next(error)
    }
})

app.delete('/api/admin/purchases/:id', requireAuth, requireAdmin, async (req, res, next) => {
    const id = Number(req.params.id)
    if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({ success: false, message: 'Identificador de aquisição inválido.' })
    }

    try {
        const result = await db.query('DELETE FROM purchases WHERE id = $1 RETURNING id', [id])
        if (!result.rows[0]) {
            return res.status(404).json({ success: false, message: 'Aquisição não encontrada.' })
        }
        return res.json({ success: true })
    } catch (error) {
        return next(error)
    }
})

app.get('/api/cart', requireAuth, async (req, res, next) => {
    try {
        const result = await db.query(
            `SELECT ci.id AS "cartItemId", g.id, g.id AS "gameId", g.slug, g.title, ci.platform,
                    g.genre, g.description, g.cover_url AS "coverUrl", g.price_cents AS "priceCents",
                    g.is_active AS "isActive"
             FROM cart_items ci
             JOIN games g ON g.id = ci.game_id
             WHERE ci.user_id = $1
             ORDER BY ci.created_at DESC`,
            [req.session.userId]
        )
        return res.json({ items: result.rows })
    } catch (error) {
        return next(error)
    }
})

app.post('/api/cart', requireAuth, async (req, res, next) => {
    const gameId = Number(req.body && req.body.gameId)
    const requestedPlatform = typeof (req.body && req.body.platform) === 'string' ? req.body.platform.trim() : ''
    if (!Number.isInteger(gameId) || gameId < 1 || !requestedPlatform) {
        return res.status(400).json({ success: false, message: 'Selecciona um jogo e uma plataforma válida.' })
    }
    try {
        const gameResult = await db.query(
            'SELECT id, slug, title, platform, price_cents AS "priceCents" FROM games WHERE id = $1 AND is_active = TRUE',
            [gameId]
        )
        const game = gameResult.rows[0]
        if (!game) return res.status(404).json({ success: false, message: 'Jogo não encontrado.' })
        if (game.priceCents <= 0) {
            return res.status(400).json({ success: false, message: 'Jogos grátis não podem ser adicionados ao carrinho.' })
        }
        const platforms = game.platform.split(',').map((platform) => platform.trim()).filter(Boolean)
        const platform = platforms.find((item) => item.toLowerCase() === requestedPlatform.toLowerCase())
        if (!platform) return res.status(400).json({ success: false, message: 'A plataforma seleccionada não está disponível para este jogo.' })

        const owned = await db.query(
            'SELECT 1 FROM purchases WHERE user_id = $1 AND game_id = $2 AND LOWER(acquired_platform) = LOWER($3) LIMIT 1',
            [req.session.userId, gameId, platform]
        )
        if (owned.rows[0]) return res.status(409).json({ success: false, message: 'Este jogo já está na tua biblioteca e não pode ser adicionado ao carrinho.' })

        const result = await db.query(
            'INSERT INTO cart_items (user_id, game_id, platform) VALUES ($1, $2, $3) ON CONFLICT (user_id, game_id, platform) DO NOTHING RETURNING id AS "cartItemId"',
            [req.session.userId, gameId, platform]
        )
        if (!result.rows[0]) return res.status(409).json({ success: false, message: 'Este jogo e plataforma já estão no carrinho.' })
        return res.status(201).json({ success: true, cartItemId: result.rows[0].cartItemId, game })
    } catch (error) {
        return next(error)
    }
})

app.delete('/api/cart/:cartItemId', requireAuth, async (req, res, next) => {
    const cartItemId = Number(req.params.cartItemId)
    if (!Number.isInteger(cartItemId) || cartItemId < 1) {
        return res.status(400).json({ success: false, message: 'Identificador de artigo inválido.' })
    }
    try {
        const result = await db.query(
            'DELETE FROM cart_items WHERE id = $1 AND user_id = $2 RETURNING id',
            [cartItemId, req.session.userId]
        )
        if (!result.rows[0]) return res.status(404).json({ success: false, message: 'Artigo não encontrado no carrinho.' })
        return res.json({ success: true })
    } catch (error) {
        return next(error)
    }
})

const simulatedPaymentMethods = [
    'multicaixa_express',
    'multicaixa_reference',
    'unitel_money',
    'afrimoney',
    'paypay_ao',
    'visa',
    'mastercard',
    'paypal',
    'bank_transfer'
]

app.post('/api/cart/checkout', requireAuth, async (req, res, next) => {
    const currency = typeof (req.body && req.body.currency) === 'string' ? req.body.currency.toUpperCase() : ''
    const paymentMethod = typeof (req.body && req.body.paymentMethod) === 'string' ? req.body.paymentMethod : ''
    if (!['AOA', 'USD', 'EUR'].includes(currency) || !simulatedPaymentMethods.includes(paymentMethod)) {
        return res.status(400).json({ success: false, message: 'Selecciona uma moeda e um método de pagamento suportados.' })
    }
    const cartItemIds = req.body && req.body.cartItemIds
    if (
        !Array.isArray(cartItemIds) ||
        cartItemIds.length === 0 ||
        cartItemIds.some((id) => !Number.isSafeInteger(id) || id < 1 || id > 2147483647) ||
        new Set(cartItemIds).size !== cartItemIds.length
    ) {
        return res.status(400).json({ success: false, message: 'Selecciona pelo menos um artigo válido do carrinho.' })
    }

    const client = await db.connect()
    try {
        await client.query('BEGIN')
        const rateResult = await client.query(
            'SELECT rate_to_aoa AS "rateToAoa" FROM currency_rates WHERE currency_code = $1 FOR SHARE',
            [currency]
        )
        const rateValue = rateResult.rows[0] && rateResult.rows[0].rateToAoa
        const rate = rateValue === null || rateValue === undefined ? NaN : Number(rateValue)
        if (!Number.isFinite(rate) || rate <= 0) {
            await client.query('ROLLBACK')
            return res.status(400).json({ success: false, message: `A taxa de câmbio de ${currency} ainda não foi configurada pelo administrador.` })
        }

        const cartResult = await client.query(
            `SELECT ci.id AS "cartItemId", ci.game_id AS "gameId", ci.platform,
                    g.title, g.platform AS "availablePlatforms", g.price_cents AS "priceCents",
                    g.is_active AS "isActive"
             FROM cart_items ci
             JOIN games g ON g.id = ci.game_id
             WHERE ci.user_id = $1 AND ci.id = ANY($2::INTEGER[])
             ORDER BY ci.id
             FOR UPDATE OF ci, g`,
            [req.session.userId, cartItemIds]
        )
        const items = cartResult.rows
        if (items.length !== cartItemIds.length) {
            await client.query('ROLLBACK')
            return res.status(409).json({ success: false, message: 'Um ou mais artigos seleccionados já não estão no teu carrinho.' })
        }
        const inactiveItem = items.find((item) => !item.isActive)
        if (inactiveItem) {
            await client.query('ROLLBACK')
            return res.status(409).json({ success: false, message: `${inactiveItem.title} está indisponível no catálogo. Remove-o do carrinho antes de continuar.` })
        }
        const freeItem = items.find((item) => item.priceCents <= 0)
        if (freeItem) {
            await client.query('ROLLBACK')
            return res.status(400).json({ success: false, message: 'Jogos grátis não podem ser comprados pelo carrinho; remove-os da selecção.' })
        }
        const unavailablePlatform = items.find((item) =>
            !item.availablePlatforms.split(',').map((platform) => platform.trim().toLowerCase()).includes(item.platform.toLowerCase())
        )
        if (unavailablePlatform) {
            await client.query('ROLLBACK')
            return res.status(409).json({ success: false, message: `${unavailablePlatform.title} já não está disponível para ${unavailablePlatform.platform}. Remove-o do carrinho antes de continuar.` })
        }

        const ownedResult = await client.query(
            `SELECT DISTINCT g.title, ci.platform
             FROM cart_items ci
             JOIN games g ON g.id = ci.game_id
             JOIN purchases p ON p.user_id = ci.user_id AND p.game_id = ci.game_id
                  AND LOWER(p.acquired_platform) = LOWER(ci.platform)
             WHERE ci.user_id = $1 AND ci.id = ANY($2::INTEGER[])`,
            [req.session.userId, cartItemIds]
        )
        if (ownedResult.rows.length > 0) {
            await client.query('ROLLBACK')
            return res.status(409).json({ success: false, message: `${ownedResult.rows[0].title} já está na tua biblioteca. Remove-o do carrinho antes de continuar.` })
        }

        const totalAoaCents = items.reduce((sum, item) => sum + item.priceCents, 0)
        const totalCurrency = Math.round((totalAoaCents / 100 / rate) * 100) / 100
        const orderResult = await client.query(
            `INSERT INTO orders (user_id, currency_code, rate_to_aoa, total_aoa_cents, total_currency, payment_method)
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING id, status, currency_code AS currency, total_currency AS "totalCurrency", created_at AS "createdAt"`,
            [req.session.userId, currency, rate, totalAoaCents, totalCurrency, paymentMethod]
        )
        const order = orderResult.rows[0]
        for (const item of items) {
            await client.query(
                'INSERT INTO order_items (order_id, game_id, platform, unit_price_aoa_cents) VALUES ($1, $2, $3, $4)',
                [order.id, item.gameId, item.platform, item.priceCents]
            )
            const purchase = await client.query(
                'INSERT INTO purchases (user_id, game_id, acquired_platform) VALUES ($1, $2, $3) ON CONFLICT (user_id, game_id, acquired_platform) DO NOTHING RETURNING id',
                [req.session.userId, item.gameId, item.platform]
            )
            if (!purchase.rows[0]) {
                const conflict = new Error('Uma plataforma foi adquirida numa sessão simultânea.')
                conflict.status = 409
                throw conflict
            }
        }
        await client.query(
            'DELETE FROM cart_items WHERE user_id = $1 AND id = ANY($2::INTEGER[])',
            [req.session.userId, cartItemIds]
        )
        await client.query('COMMIT')
        return res.status(201).json({ success: true, order, itemCount: items.length })
    } catch (error) {
        await client.query('ROLLBACK')
        if (error.status === 409) {
            return res.status(409).json({ success: false, message: 'Um dos jogos acabou de ser adquirido. Actualiza o carrinho antes de tentar novamente.' })
        }
        return next(error)
    } finally {
        client.release()
    }
})

app.get('/api/library', requireAuth, async (req, res, next) => {
    try {
        const result = await db.query(
            `SELECT p.id AS "acquisitionId", g.id, g.slug, g.title, COALESCE(p.acquired_platform, g.platform) AS platform, g.genre, g.description,
                    g.cover_url AS "coverUrl", g.price_cents AS "priceCents",
                    p.acquired_at AS "acquiredAt"
             FROM purchases p
             JOIN games g ON g.id = p.game_id
             WHERE p.user_id = $1
             ORDER BY p.acquired_at DESC`,
            [req.session.userId]
        )
        return res.json({ games: result.rows })
    } catch (error) {
        return next(error)
    }
})

app.post('/api/library/remove-many', requireAuth, async (req, res, next) => {
    const requestedIds = req.body && req.body.acquisitionIds
    if (!Array.isArray(requestedIds) || requestedIds.length < 1 || requestedIds.length > 100) {
        return res.status(400).json({ success: false, message: 'Selecciona entre 1 e 100 aquisições para remover.' })
    }
    const acquisitionIds = [...new Set(requestedIds)]
    if (acquisitionIds.some((id) => !Number.isInteger(id) || id < 1)) {
        return res.status(400).json({ success: false, message: 'A selecção contém uma aquisição inválida.' })
    }

    const client = await db.connect()
    try {
        await client.query('BEGIN')
        const result = await client.query(
            'DELETE FROM purchases WHERE user_id = $1 AND id = ANY($2::INTEGER[]) RETURNING id',
            [req.session.userId, acquisitionIds]
        )
        if (result.rowCount !== acquisitionIds.length) {
            await client.query('ROLLBACK')
            return res.status(404).json({ success: false, message: 'Alguns jogos já não estão na tua biblioteca. Actualiza a página e tenta novamente.' })
        }
        await client.query('COMMIT')
        return res.json({ success: true, acquisitionIds: result.rows.map((row) => row.id) })
    } catch (error) {
        await client.query('ROLLBACK')
        return next(error)
    } finally {
        client.release()
    }
})

app.delete('/api/library/:acquisitionId', requireAuth, async (req, res, next) => {
    const acquisitionId = Number(req.params.acquisitionId)
    if (!Number.isInteger(acquisitionId) || acquisitionId < 1) {
        return res.status(400).json({ success: false, message: 'Identificador de aquisição inválido.' })
    }

    try {
        const result = await db.query(
            'DELETE FROM purchases WHERE user_id = $1 AND id = $2 RETURNING id',
            [req.session.userId, acquisitionId]
        )
        if (!result.rows[0]) {
            return res.status(404).json({ success: false, message: 'Este jogo não está na tua biblioteca.' })
        }
        return res.json({ success: true })
    } catch (error) {
        return next(error)
    }
})

app.get('/api/dashboard', requireAuth, async (req, res, next) => {
    try {
        const result = await db.query(
            `SELECT u.id, u.nome, u.username, u.email, u.imagem, u.role, u.platform_animation_enabled,
                    u.senha, u.phone_number, u.phone_verified_at,
                    COUNT(DISTINCT p.game_id)::INTEGER AS "gamesOwned"
             FROM usuarios u
             LEFT JOIN purchases p ON p.user_id = u.id
             WHERE u.id = $1
             GROUP BY u.id`,
            [req.session.userId]
        )
        if (!result.rows[0]) {
            return res.status(401).json({ success: false, message: 'A sessão expirou. Inicia sessão novamente.' })
        }
        return res.json({ user: publicUser(result.rows[0]), gamesOwned: result.rows[0].gamesOwned })
    } catch (error) {
        return next(error)
    }
})

app.get('/api/profile/activity', requireAuth, async (req, res, next) => {
    try {
        const [likedResult, commentedResult, favoriteResult, cartResult] = await Promise.all([
            db.query(
                `SELECT g.id, g.slug, g.title, g.platform, g.genre, g.description,
                        g.cover_url AS "coverUrl", g.price_cents AS "priceCents",
                        EXISTS(SELECT 1 FROM purchases p WHERE p.user_id = $1 AND p.game_id = g.id) AS owned
                 FROM game_likes gl JOIN games g ON g.id = gl.game_id
                 WHERE gl.user_id = $1 AND g.is_active = TRUE
                 ORDER BY gl.created_at DESC, g.title ASC`,
                [req.session.userId]
            ),
            db.query(
                `SELECT g.id, g.slug, g.title, g.platform, g.genre, g.description,
                        g.cover_url AS "coverUrl", g.price_cents AS "priceCents",
                        EXISTS(SELECT 1 FROM purchases p WHERE p.user_id = $1 AND p.game_id = g.id) AS owned,
                        MAX(c.created_at) AS "lastCommentedAt"
                 FROM game_comments c JOIN games g ON g.id = c.game_id
                 WHERE c.user_id = $1 AND g.is_active = TRUE
                 GROUP BY g.id
                 ORDER BY MAX(c.created_at) DESC, g.title ASC`,
                [req.session.userId]
            ),
            db.query(
                `SELECT g.id, g.slug, g.title, g.platform, g.genre, g.description,
                        g.cover_url AS "coverUrl", g.price_cents AS "priceCents",
                        EXISTS(SELECT 1 FROM purchases p WHERE p.user_id = $1 AND p.game_id = g.id) AS owned
                 FROM game_favorites f JOIN games g ON g.id = f.game_id
                 WHERE f.user_id = $1 AND g.is_active = TRUE
                 ORDER BY f.created_at DESC, g.title ASC`,
                [req.session.userId]
            ),
            db.query('SELECT COUNT(DISTINCT game_id)::INTEGER AS count FROM cart_items WHERE user_id = $1', [req.session.userId])
        ])
        return res.json({
            likedGames: likedResult.rows,
            commentedGames: commentedResult.rows,
            favoriteGames: favoriteResult.rows,
            cartCount: cartResult.rows[0].count
        })
    } catch (error) {
        return next(error)
    }
})

app.post('/api/purchases', requireAuth, async (req, res, next) => {
    const gameId = Number(req.body && req.body.gameId)
    const platform = req.body && req.body.platform
    if (!Number.isInteger(gameId) || gameId < 1) {
        return res.status(400).json({ success: false, message: 'Identificador de jogo inválido.' })
    }
    if (typeof platform !== 'string' || !platform.trim()) {
        return res.status(400).json({ success: false, message: 'Selecciona uma plataforma para o jogo.' })
    }

    try {
        const result = await acquireGame(req.session.userId, gameId, platform)
        if (result.status !== 201) {
            return res.status(result.status).json({ success: false, message: result.message })
        }
        return res.status(201).json({ success: true, game: result.game })
    } catch (error) {
        return next(error)
    }
})

app.post('/buygames', async (req, res, next) => {
    const { nome, plataforma, email_u: email, senha_u: password } = req.body || {}
    if (![nome, plataforma, email, password].every((value) => typeof value === 'string' && value.trim())) {
        return res.status(400).json({ success: false, message: 'Preenche todos os campos.' })
    }

    try {
        const userResult = await db.query(
            'SELECT id, senha, account_status FROM usuarios WHERE LOWER(email) = $1',
            [email.trim().toLowerCase()]
        )
        const user = userResult.rows[0]
        if (!user || !(await verifyPassword(user, password))) {
            return res.status(401).json({ success: false, message: 'E-mail ou senha incorretos.' })
        }
        if (user.account_status !== 'active') {
            return res.status(423).json({
                success: false,
                code: 'ACCOUNT_DEACTIVATED',
                message: 'A conta está desactivada. Inicia sessão para pedir a reactivação.'
            })
        }

        const gameResult = await db.query(
            'SELECT id FROM games WHERE LOWER(title) = LOWER($1) AND LOWER(platform) = LOWER($2) AND is_active = TRUE',
            [nome.trim(), plataforma.trim()]
        )
        if (!gameResult.rows[0]) {
            return res.status(404).json({ success: false, message: 'Jogo não encontrado no catálogo.' })
        }

        const result = await acquireGame(user.id, gameResult.rows[0].id, plataforma.trim())
        if (result.status !== 201) {
            return res.status(result.status).json({ success: false, message: result.message })
        }
        return res.status(201).json({ success: true, message: 'Jogo adicionado à biblioteca.' })
    } catch (error) {
        return next(error)
    }
})

app.post('/api/profile/avatar', requireAuth, upload.single('avatar'), async (req, res, next) => {
    if (!req.file) {
        return res.status(400).json({ success: false, message: 'Seleciona uma imagem JPG, PNG ou WEBP.' })
    }

    try {
        const avatarUrl = `/uploads/avatars/${req.file.filename}`
        const result = await db.query(
            `UPDATE usuarios SET imagem = $1
             WHERE id = $2
             RETURNING id, nome, username, email, senha, imagem, role, platform_animation_enabled, phone_number, phone_verified_at`,
            [avatarUrl, req.session.userId]
        )
        if (!result.rows[0]) {
            return res.status(404).json({ success: false, message: 'Utilizador não encontrado.' })
        }
        return res.json({ success: true, user: publicUser(result.rows[0]) })
    } catch (error) {
        return next(error)
    }
})

app.use('/frontend', express.static(path.join(__dirname, 'frontend')))
app.use('/uploads/avatars', express.static(avatarDirectory))
app.use('/uploads/games', express.static(gameCoverDirectory))
app.use('/uploads/team', express.static(teamImageDirectory))
app.use(express.static(clientDist))

app.use('/api', (req, res) => {
    res.status(404).json({ success: false, message: 'Endpoint não encontrado.' })
})

app.use((req, res, next) => {
    if (req.method !== 'GET') return next()
    const indexPath = path.join(clientDist, 'index.html')
    if (fs.existsSync(indexPath)) return res.sendFile(indexPath)
    return next()
})

app.use((req, res) => {
    res.status(404).send('Página não encontrada')
})

app.use((error, req, res, next) => {
    if (res.headersSent) return next(error)
    if (error instanceof UploadValidationError) {
        return res.status(400).json({ success: false, message: error.message })
    }
    if (error instanceof multer.MulterError) {
        if (error.code === 'LIMIT_FILE_COUNT') {
            return res.status(400).json({ success: false, message: 'Podes carregar até 10 capturas de ecrã de cada vez.' })
        }
        const maxSize = req.path.includes('/cover') || req.path.includes('/screenshots') ? '8 MB' : '5 MB'
        return res.status(400).json({ success: false, message: `A imagem deve ter no máximo ${maxSize}.` })
    }
    console.error('Erro no pedido:', error)
    return res.status(500).json({ success: false, message: 'Ocorreu um erro interno.' })
})

ensureAccountLifecycleSchema()
    .then(() => db.query('SELECT 1'))
    .then(() => {
        if (!process.env.SESSION_SECRET && process.env.NODE_ENV !== 'production') {
            console.warn('SESSION_SECRET não definido; as sessões terminarão ao reiniciar o servidor.')
        }
        app.listen(port, () => {
            console.log('Conectado ao PostgreSQL')
            console.log(`Servidor rodando em http://localhost:${port}`)
            const purgeTimer = setInterval(() => {
                purgeExpiredAccounts().catch((error) => {
                    console.error('Não foi possível eliminar contas cujo prazo de desactivação terminou:', error.message)
                })
            }, 15 * 60 * 1000)
            purgeTimer.unref()
            purgeExpiredAccounts().catch((error) => {
                console.error('Não foi possível verificar contas expiradas:', error.message)
            })
        })
    })
    .catch((error) => {
        console.error('Erro ao preparar o esquema ou conectar ao PostgreSQL:', error.message)
        if (error.message.includes('client password must be a string')) {
            console.error('Define PGPASSWORD no ficheiro .env ou inclui a senha em DATABASE_URL.')
        }
        db.end(() => {
            process.exitCode = 1
        })
    })
