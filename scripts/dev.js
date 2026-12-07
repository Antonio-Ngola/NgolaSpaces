require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') })

const fs = require('fs')
const net = require('net')
const path = require('path')
const { spawn } = require('child_process')

const projectRoot = path.resolve(__dirname, '..')
const clientRoot = path.join(projectRoot, 'client')
const children = []
let stopping = false

function isPortAvailable(port) {
    return new Promise((resolve, reject) => {
        const socket = net.createConnection({ host: '127.0.0.1', port })
        socket.once('connect', () => {
            socket.destroy()
            resolve(false)
        })
        socket.once('error', (error) => {
            if (error.code === 'ECONNREFUSED') {
                resolve(true)
                return
            }
            reject(error)
        })
    })
}

async function findApiPort(preferredPort) {
    const firstPort = Number.isInteger(preferredPort) && preferredPort >= 1 && preferredPort <= 65535
        ? preferredPort
        : 3000

    for (let offset = 0; offset < 50 && firstPort + offset <= 65535; offset += 1) {
        const port = firstPort + offset
        if (await isPortAvailable(port)) return port
    }

    throw new Error(`Não foi encontrada uma porta livre entre ${firstPort} e ${Math.min(firstPort + 49, 65535)}.`)
}

function stopChildren(exitCode) {
    if (stopping) return
    stopping = true
    process.exitCode = exitCode
    for (const child of children) {
        if (child.exitCode === null && child.signalCode === null) child.kill()
    }
}

function startProcess(label, args, cwd, env) {
    const child = spawn(process.execPath, args, { cwd, env, stdio: 'inherit' })
    children.push(child)
    child.once('error', (error) => {
        console.error(`${label} não iniciou: ${error.message}`)
        stopChildren(1)
    })
    child.once('exit', (code, signal) => {
        if (stopping) return
        if (code !== 0) {
            console.error(`${label} terminou inesperadamente${signal ? ` (${signal})` : ` com código ${code}`}.`)
        }
        stopChildren(code === 0 ? 0 : 1)
    })
}

async function main() {
    if (Number(process.versions.node.split('.')[0]) < 20) {
        throw new Error(`É necessário Node.js 20 ou superior. Versão detectada: ${process.version}`)
    }

    const viteEntrypoint = path.join(clientRoot, 'node_modules', 'vite', 'bin', 'vite.js')
    if (!fs.existsSync(viteEntrypoint)) {
        throw new Error('Dependências do frontend em falta. Executa primeiro npm run setup:deps.')
    }

    const apiPort = await findApiPort(Number(process.env.PORT) || 3000)
    const env = {
        ...process.env,
        PORT: String(apiPort),
        VITE_API_PROXY_TARGET: `http://127.0.0.1:${apiPort}`
    }

    if (apiPort !== (Number(process.env.PORT) || 3000)) {
        console.log(`A porta configurada está ocupada; a API vai usar a porta ${apiPort}.`)
    }
    console.log(`API: http://127.0.0.1:${apiPort}`)
    startProcess('API', ['--watch', 'app.js'], projectRoot, env)
    startProcess('Vite', [viteEntrypoint, '--host', '127.0.0.1'], clientRoot, env)
}

process.on('SIGINT', () => stopChildren(0))
process.on('SIGTERM', () => stopChildren(0))
main().catch((error) => {
    console.error(`Não foi possível iniciar o ambiente de desenvolvimento: ${error.message}`)
    process.exitCode = 1
})
