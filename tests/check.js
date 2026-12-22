'use strict'
let count = 0
exports.check = (name, ok, detail = '') => { count += 1; if (!ok) { console.error(`✗ ${name}`, detail); process.exitCode = 1 } }
exports.throws = async (name, work, pattern = /./) => { try { await work(); exports.check(name, false, 'aucune erreur') } catch (e) { exports.check(name, pattern.test(e.message), e.message) } }
exports.summary = (title) => console.log(`${process.exitCode ? '✗' : '✓'} ${title} : ${count} contrôles`)
