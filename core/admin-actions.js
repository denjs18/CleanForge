'use strict'
// Liste blanche des actions exécutées avec les droits administrateur.
const { runProgram, runScript } = require('./powershell')
const storage = require('./storage')

const MACHINE = ['machine', 'machine32', 'machine-folder']
const MODES = { manual: 'demand', auto: 'auto', delayed: 'delayed-auto' }

/** Suit l'avancement écrit par sfc et DISM, quelle que soit la langue. */
async function follow(file, args, from, to, label, ctx) {
  let last = -1
  const { code, output } = await runProgram(file, args, {
    timeout: 3_600_000,
    onOutput: (d) => {
      const found = [...d.toString('latin1').replaceAll('\0', '').matchAll(/(\d{1,3})(?:[.,]\d)?\s?%/g)].at(-1)
      const pct = found && Math.min(100, Number(found[1]))
      if (pct != null && pct !== last) { last = pct; ctx.step(from + Math.round(((to - from) * pct) / 100), label) }
    },
  })
  return { code, output }
}

module.exports = {
  'storage.clean': ({ ids }, ctx) => storage.cleanTargets(ids, ctx, { admin: true }),

  'startup.set': async ({ items }) => {
    if (!items.every((i) => MACHINE.includes(i.source))) throw new Error('Emplacement inconnu.')
    for (const { source, name, enabled } of items) await runScript('startup-set', { source, name, enabled })
    return { ok: true }
  },

  'service.set': async ({ name, mode }) => {
    if (!Object.hasOwn(MODES, mode) || !/^[\w .$@{}-]+$/.test(name)) throw new Error('Service inconnu.')
    const { code } = await runProgram('sc.exe', ['config', name, 'start=', MODES[mode]])
    if (code !== 0) throw new Error(code === 5 ? 'Windows protège ce service.' : `Windows a refusé la modification (code ${code}).`)
    return { ok: true }
  },

  'system.repair': async (_params, ctx) => {
    ctx.step(2, 'Contrôle de l’image de Windows')
    const image = await follow('Dism.exe', ['/Online', '/Cleanup-Image', '/RestoreHealth'], 2, 50, 'Contrôle de l’image de Windows', ctx)
    ctx.step(50, 'Contrôle des fichiers système')
    const files = await follow('sfc.exe', ['/scannow'], 50, 100, 'Contrôle des fichiers système', ctx)
    const text = files.output.toString('utf16le').includes('%') ? files.output.toString('utf16le') : files.output.toString('utf8').replaceAll('\0', '')
    const message = text.split(/[\r\n]+/).map((l) => l.trim()).filter((l) => l && !/\d\s?%/.test(l)).slice(-3).join(' ')
    return { image: image.code, files: files.code, message }
  },

  temperatures: async () => ({ zones: (await runScript('hardware')).zones }),
}
