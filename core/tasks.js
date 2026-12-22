'use strict'
// Entretien programmé : de vraies tâches du Planificateur de Windows.
const { asArray, runScript } = require('./powershell')

const TASKS = { nettoyage: 'Nettoyage des fichiers temporaires', bilan: 'Bilan du PC' }
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const xml = (s) => String(s).replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`)

function check({ name, frequency, time, day }) {
  if (!Object.hasOwn(TASKS, name)) throw new Error('Tâche inconnue.')
  if (!['daily', 'weekly', 'monthly'].includes(frequency)) throw new Error('Fréquence inconnue.')
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error('Heure invalide.')
  const n = Number(day)
  if (frequency === 'weekly' && !(n >= 0 && n <= 6)) throw new Error('Jour invalide.')
  if (frequency === 'monthly' && !(n >= 1 && n <= 28)) throw new Error('Jour invalide.')
  return { name, frequency, time, day: n }
}

function taskXml(plan, command, args) {
  const { name, frequency, time, day } = check(plan)
  const schedule = {
    daily: '<ScheduleByDay><DaysInterval>1</DaysInterval></ScheduleByDay>',
    weekly: `<ScheduleByWeek><WeeksInterval>1</WeeksInterval><DaysOfWeek><${DAYS[day]} /></DaysOfWeek></ScheduleByWeek>`,
    monthly: `<ScheduleByMonth><DaysOfMonth><Day>${day}</Day></DaysOfMonth><Months>${MONTHS.map((m) => `<${m} />`).join('')}</Months></ScheduleByMonth>`,
  }[frequency]
  // StartWhenAvailable : si le PC était éteint à l'heure dite, la tâche part au retour.
  return `<?xml version="1.0"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <RegistrationInfo><Description>${xml(`CleanForge : ${TASKS[name]}`)}</Description></RegistrationInfo>
  <Triggers><CalendarTrigger><StartBoundary>2026-01-01T${time}:00</StartBoundary><Enabled>true</Enabled>${schedule}</CalendarTrigger></Triggers>
  <Principals><Principal id="Author"><LogonType>InteractiveToken</LogonType><RunLevel>LeastPrivilege</RunLevel></Principal></Principals>
  <Settings><MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy><DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries><StopIfGoingOnBatteries>false</StopIfGoingOnBatteries><StartWhenAvailable>true</StartWhenAvailable><ExecutionTimeLimit>PT30M</ExecutionTimeLimit><Enabled>true</Enabled></Settings>
  <Actions Context="Author"><Exec><Command>${xml(command)}</Command><Arguments>${xml(args)}</Arguments></Exec></Actions>
</Task>`
}

const list = async (plans = {}) => {
  const { tasks } = await runScript('task-list')
  const registered = new Map(asArray(tasks).map((t) => [t.name, t]))
  return Object.entries(TASKS).map(([name, label]) => ({ name, label, registered: registered.has(name), ...registered.get(name), plan: plans[name] || null }))
}
const set = (plan, command, args) => runScript('task-set', { name: check(plan).name, xml: taskXml(plan, command, args) })
const remove = (name) => { if (!Object.hasOwn(TASKS, name)) throw new Error('Tâche inconnue.'); return runScript('task-remove', { name }) }

module.exports = { TASKS, taskXml, list, set, remove }
