'use strict'
// Ouvre la vraie application et parcourt chaque rubrique avec les données du PC.
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { _electron } = require('playwright-core')
const { check, summary } = require('./check')

const shots = path.join(__dirname, '..', 'captures')
const packaged = process.argv[2] // chemin d'un CleanForge.exe déjà empaqueté
const wanted = process.platform === 'win32'

;(async () => {
  fs.mkdirSync(shots, { recursive: true })
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-app-'))
  const args = [`--user-data-dir=${profile}`, ...(wanted ? [] : ['--no-sandbox'])]
  const app = await _electron.launch(packaged ? { executablePath: packaged, args } : { args: [path.join(__dirname, '..'), ...args] })
  const page = await app.firstWindow()
  page.setDefaultTimeout(60_000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  await page.getByRole('heading', { name: 'Bilan du PC' }).waitFor()
  check('page isolée de Node', await page.evaluate(() => typeof require === 'undefined' && typeof process === 'undefined'))
  await page.getByRole('button', { name: 'Scanner tout' }).click()
  await page.locator('.summary').waitFor({ timeout: 240_000 })
  await page.screenshot({ path: path.join(shots, 'bilan.png') })
  const names = ['Nettoyage', 'Applications', 'Performances', 'Matériel', 'Sécurité et Windows', 'Entretien']
  for (const name of names) {
    await page.locator('nav').getByRole('button', { name }).click()
    for (const tab of await page.getByRole('tab').allTextContents()) {
      await page.getByRole('tab', { name: tab }).click()
      const settled = page.locator('.scan-done, .first, .section, .notice.bad').first()
      try {
        await settled.waitFor()
        await page.waitForFunction(() => !document.querySelector('.scan'), null, { timeout: 60_000 })
        const failed = await page.locator('.notice.bad', { hasText: 'n’a pas abouti' }).allTextContents()
        check(`${name}, ${tab}`, !wanted || !failed.length, failed.join())
      } catch (e) { check(`${name}, ${tab}`, false, e.message.split('\n')[0]) }
      await page.waitForTimeout(350)
      await page.screenshot({ path: path.join(shots, `${name}-${tab}.png`.normalize('NFD').replace(/[^\w.-]+/g, '')) })
    }
  }
  check('aucune erreur dans la page', !errors.length, errors)
  // Rapport PDF, avec la boîte d'enregistrement remplacée.
  const pdf = path.join(profile, 'bilan.pdf')
  await app.evaluate(({ dialog }, filePath) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath }) }, pdf)
  await page.locator('nav').getByRole('button', { name: 'Bilan' }).click()
  await page.getByRole('button', { name: 'Enregistrer en PDF' }).click()
  await page.getByText('Bilan enregistré').waitFor()
  check('PDF', fs.readFileSync(pdf).subarray(0, 5).toString() === '%PDF-')
  fs.copyFileSync(pdf, path.join(shots, 'bilan.pdf'))
  await app.close()
  summary('Application')
  process.exit()
})().catch((e) => { console.error(e); process.exit(1) })
