// Tient le rôle de CleanForge relancé en administrateur.
const { serveElevated } = require('../core/elevated')
const real = process.argv.includes('--reel') ? require('../core/admin-actions') : {}
serveElevated(process.argv, {
  ...real,
  echo: async (p, ctx) => { ctx.step(40, 'moitié'); return { recu: p.text } },
  boum: async () => { throw new Error('échec voulu') },
}).then(() => process.exit())
