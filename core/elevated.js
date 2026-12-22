'use strict'
// Droits administrateur, demandés seulement pour l'action qui en a besoin.
//
// CleanForge se relance lui-même avec ces droits, exécute UNE action de la
// liste blanche, rend compte par un canal nommé au hasard, puis s'arrête.
const { randomBytes } = require('node:crypto')
const net = require('node:net')
const os = require('node:os')
const path = require('node:path')

const REFUSED = 'Autorisation refusée : rien n’a été modifié.'

function lines(socket, onMessage) {
  let pending = ''
  socket.setEncoding('utf8')
  socket.on('data', (chunk) => {
    const parts = (pending + chunk).split('\n')
    pending = parts.pop()
    for (const p of parts) try { onMessage(JSON.parse(p)) } catch { /* ligne étrangère */ }
  })
}

function runElevated(action, params, ctx, launch) {
  const name = `cleanforge-${randomBytes(16).toString('hex')}`
  const address = process.platform === 'win32' ? `\\\\.\\pipe\\${name}` : path.join(os.tmpdir(), name)
  return new Promise((resolve, reject) => {
    let waiting
    const server = net.createServer((socket) => {
      clearTimeout(waiting)
      server.close()
      socket.on('error', () => {})
      lines(socket, ({ type, data }) => {
        if (type === 'step') ctx.step(data.pct, data.label)
        if (type === 'result') resolve(data)
        if (type === 'error') reject(new Error(data))
      })
      socket.on('close', () => reject(new Error('L’action s’est interrompue avant la fin.')))
    })
    server.on('error', reject)
    server.listen(address, () => {
      ctx.step(1, 'En attente de votre autorisation')
      launch([`--eleve=${address}`, `--action=${action}`, `--params=${Buffer.from(JSON.stringify(params)).toString('base64url')}`])
        .then(() => { waiting = setTimeout(() => { server.close(); reject(new Error('CleanForge n’a pas pu démarrer en administrateur.')) }, 45_000) })
        .catch((err) => { server.close(); reject(new Error(err.message === 'REFUS' ? REFUSED : err.message)) })
    })
  })
}

const option = (argv, name) => argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3)

/** Côté administrateur. */
async function serveElevated(argv, actions) {
  const socket = net.connect(option(argv, 'eleve'))
  await new Promise((resolve, reject) => { socket.once('connect', resolve); socket.once('error', reject) })
  const send = (type, data) => socket.write(`${JSON.stringify({ type, data })}\n`)
  try {
    const action = option(argv, 'action')
    if (!Object.hasOwn(actions, action)) throw new Error('Action refusée.')
    const params = JSON.parse(Buffer.from(option(argv, 'params'), 'base64url').toString())
    send('result', (await actions[action](params, { step: (pct, label) => send('step', { pct, label }) })) ?? null)
  } catch (err) { send('error', err.message) }
  await new Promise((resolve) => { socket.end(resolve) })
}

module.exports = { runElevated, serveElevated, option, REFUSED }
