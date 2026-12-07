require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') })

const path = require('path')
const { Pool } = require('pg')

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

async function promoteAdmin() {
    const email = process.argv[2]
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new Error('Uso: npm run admin:promote -- utilizador@exemplo.com')
    }

    try {
        const result = await db.query(
            `UPDATE usuarios SET role = 'admin'
             WHERE LOWER(email) = LOWER($1)
             RETURNING id, email`,
            [email.trim()]
        )
        if (!result.rows[0]) {
            throw new Error('Não existe uma conta registada com esse e-mail.')
        }
        console.log(`Permissão de administrador atribuída à conta ${result.rows[0].email}.`)
    } finally {
        await db.end()
    }
}

promoteAdmin().catch((error) => {
    console.error(`Não foi possível promover a conta: ${error.message}`)
    process.exitCode = 1
})
