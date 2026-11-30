#!/usr/bin/env node
/**
 * Post-upgrade self-check.
 *
 * attention-notify leans on two Host waters. Run this after every DSH upgrade:
 * it reports whether those waters still exist in the installation you are now
 * running, so a rename shows up in three seconds instead of one missed approval.
 *
 *   node check.mjs                 # uses $DSH_INSTALL_DIR
 *   node check.mjs /path/to/dsh    # any @deepseek-ai/dsh package directory
 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const anchor = process.argv[2] ?? process.env.DSH_INSTALL_DIR
if (anchor === undefined || anchor === '') {
  console.error('attention-notify: pass the DSH installation directory, or run inside a dsh shell ($DSH_INSTALL_DIR is unset).')
  process.exit(2)
}

const probes = [
  {
    pkg: '@deepseek-ai/dsh-user-approval',
    file: 'lib/index.js',
    symbols: ['approval/request'],
    why: 'the water that fires when a tool waits for your decision',
  },
  {
    pkg: '@deepseek-ai/dsh-user-questions',
    file: 'lib/index.js',
    symbols: ['user-questions/request'],
    why: 'the water that fires when the agent asks and waits',
  },
  {
    pkg: '@deepseek-ai/dsh-client-ui-session',
    file: 'lib/client.js',
    symbols: ['pendingInteractions'],
    why: 'the Client seam the page half subscribes to',
  },
  {
    pkg: '@deepseek-ai/dsh-client-ui-workspace',
    file: 'lib/client.js',
    symbols: ['openSession'],
    why: 'opening the Session when a card is clicked',
  },
]

/** Hoisted layouts differ, so look in every ancestor's node_modules, nearest first. */
function packageDir(name) {
  const parts = name.split('/')
  let directory = anchor
  for (;;) {
    const candidate = join(directory, 'node_modules', ...parts)
    if (existsSync(join(candidate, 'package.json'))) return candidate
    const parent = dirname(directory)
    if (parent === directory) return undefined
    directory = parent
  }
}

function versionOf(directory) {
  try {
    return JSON.parse(readFileSync(join(directory, 'package.json'), 'utf8')).version ?? 'unknown'
  } catch {
    return 'unknown'
  }
}

let failures = 0
console.log(`attention-notify: checking ${anchor}`)

for (const probe of probes) {
  const directory = packageDir(probe.pkg)
  if (directory === undefined) {
    failures += 1
    console.log(`  MISSING  ${probe.pkg} — not found in this installation`)
    console.log(`           needed for: ${probe.why}`)
    continue
  }
  const source = join(directory, probe.file)
  if (!existsSync(source)) {
    failures += 1
    console.log(`  MISSING  ${probe.pkg}@${versionOf(directory)} has no ${probe.file}`)
    continue
  }
  const text = readFileSync(source, 'utf8')
  const absent = probe.symbols.filter(symbol => !text.includes(symbol))
  if (absent.length > 0) {
    failures += 1
    console.log(`  CHANGED  ${probe.pkg}@${versionOf(directory)} no longer mentions ${absent.join(', ')}`)
    console.log(`           needed for: ${probe.why}`)
    console.log('           read docs/upgrade-guide/ in the installation, retarget index.js, then reinstall.')
  } else {
    console.log(`  OK       ${probe.pkg}@${versionOf(directory)} — ${probe.symbols.join(', ')}`)
  }
}

if (failures === 0) {
  console.log('attention-notify: all four seams are present. No action needed.')
  process.exit(0)
}

console.log('attention-notify: a water moved. The plugin logs one line and stops notifying instead of failing requests; fix index.js and recompose the row.')
process.exit(1)
