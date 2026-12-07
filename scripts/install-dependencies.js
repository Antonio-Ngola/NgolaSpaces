const fs = require('node:fs')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

const projectRoot = path.resolve(__dirname, '..')

function installAt(directory, label) {
    console.log(`\nA instalar dependências de ${label}...`)
    const command = process.platform === 'win32' ? 'npm.cmd ci' : 'npm ci'
    const result = spawnSync(command, {
        cwd: directory,
        stdio: 'inherit',
        shell: true
    })

    if (result.error) {
        throw new Error(`Não foi possível iniciar npm em ${label}: ${result.error.message}`)
    }
    if (result.status !== 0) {
        throw new Error(`A instalação em ${label} falhou com código ${result.status ?? 'desconhecido'}.`)
    }
}

function main() {
    if (Number(process.versions.node.split('.')[0]) < 20) {
        throw new Error(`É necessário Node.js 20 ou superior. Versão detectada: ${process.version}`)
    }

    const lockfiles = [
        path.join(projectRoot, 'package-lock.json'),
        path.join(projectRoot, 'client', 'package-lock.json')
    ]
    for (const lockfile of lockfiles) {
        if (!fs.existsSync(lockfile)) {
            throw new Error(`Lockfile em falta: ${path.relative(projectRoot, lockfile)}. Restaura-o antes de instalar.`)
        }
    }

    installAt(projectRoot, 'backend')
    installAt(path.join(projectRoot, 'client'), 'frontend')
    console.log('\nTodas as dependências JavaScript foram instaladas.')
}

try {
    main()
} catch (error) {
    console.error(`\nInstalação interrompida: ${error.message}`)
    process.exitCode = 1
}
