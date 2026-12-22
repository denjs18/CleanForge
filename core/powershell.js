'use strict'
// Exécute les scripts de core/ps avec Windows PowerShell 5.1.
//
// Les paramètres voyagent en JSON par l'entrée standard, jamais dans le texte
// du script : un nom de fichier contenant une apostrophe ou une commande reste
// une simple donnée. Les sorties sont en UTF-8, quelle que soit la langue.
const { spawn } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

const POWERSHELL = process.env.CLEANFORGE_POWERSHELL
  || path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')

// Une ligne JSON par message : { type: 'step' | 'result' | 'error', data }.
const BOOT = `
$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'
$utf8 = New-Object System.Text.UTF8Encoding $false
$cfOut = New-Object System.IO.StreamWriter ([Console]::OpenStandardOutput()), $utf8
function Send($type, $data) { $cfOut.WriteLine((ConvertTo-Json -InputObject @{ type = $type; data = $data } -Depth 8 -Compress)); $cfOut.Flush() }
function Step([int]$pct, [string]$label) { Send 'step' @{ pct = $pct; label = $label } }
try {
  $cfIn = (New-Object System.IO.StreamReader ([Console]::OpenStandardInput()), $utf8).ReadToEnd() | ConvertFrom-Json
  $r = & ([scriptblock]::Create($cfIn.script)) $cfIn.params
  Send 'result' $r
} catch { Send 'error' $_.Exception.Message; exit 1 }`

const cache = new Map()
function load(name) {
  if (!/^[a-z-]+$/.test(name)) throw new Error('Script inconnu.')
  if (!cache.has(name)) cache.set(name, fs.readFileSync(path.join(__dirname, 'ps', `${name}.ps1`), 'utf8').replace(/^\uFEFF/, ''))
  return cache.get(name)
}

function runScript(name, params = {}, { onStep = () => {}, timeout = 90_000, signal } = {}) {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted()
    const child = spawn(POWERSHELL, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', BOOT], { windowsHide: true })
    let settled = false
    const finish = (fn, value) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      signal?.removeEventListener('abort', abort)
      fn(value)
    }
    const abort = () => { child.kill(); finish(reject, new Error('Annulé.')) }
    const timer = setTimeout(() => { child.kill(); finish(reject, new Error('Windows a mis trop de temps à répondre.')) }, timeout)
    signal?.addEventListener('abort', abort, { once: true })

    let pending = ''
    let stderr = ''
    child.stdout.setEncoding('utf8')
    child.stdout.on('data', (chunk) => {
      const lines = (pending + chunk).split('\n')
      pending = lines.pop()
      for (const line of lines) {
        if (!line.startsWith('{')) continue
        let message
        try { message = JSON.parse(line) } catch { continue }
        if (message.type === 'step') onStep(message.data.pct, message.data.label)
        else if (message.type === 'result') finish(resolve, message.data)
        else if (message.type === 'error') finish(reject, new Error(message.data))
      }
    })
    child.stderr.setEncoding('utf8').on('data', (d) => { stderr = (stderr + d).slice(-2000) })
    child.on('error', (err) => finish(reject, new Error(err.code === 'ENOENT' ? 'Windows PowerShell est introuvable.' : err.message)))
    child.on('close', () => finish(reject, new Error(stderr.trim() || 'PowerShell s’est arrêté sans répondre.')))
    child.stdin.on('error', () => {})
    child.stdin.end(JSON.stringify({ script: load(name), params }))
  })
}

/** Lance un programme Windows sans passer par un interpréteur de commandes. */
function runProgram(file, args, { timeout = 60_000, onOutput } = {}) {
  return new Promise((resolve, reject) => {
    const exe = path.isAbsolute(file) ? file : path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', file)
    const child = spawn(exe, args, { windowsHide: true, timeout })
    const chunks = []
    const read = (d) => { chunks.push(d); onOutput?.(d) }
    child.stdout.on('data', read)
    child.stderr.on('data', read)
    child.on('error', reject)
    child.on('close', (code) => resolve({ code, output: Buffer.concat(chunks) }))
  })
}

const asArray = (v) => (Array.isArray(v) ? v : v == null ? [] : [v])

module.exports = { runScript, runProgram, asArray }
