#!/usr/bin/env node
// Manual IndexNow submissions. Normally you don't need this: the Netlify build plugin in
// netlify/plugins/indexnow submits changed URLs automatically after each production deploy.
//
//   npm run indexnow -- --changed            # diff local dist/seo-manifest.json against the live site
//   npm run indexnow -- --all                # every URL in dist/seo-manifest.json (after a build)
//   npm run indexnow -- --url https://recepta.ca/pricing --url https://recepta.ca/blog
//   npm run indexnow -- --verify-key         # check that the key file is live
//   add --dry-run to print without sending
import { readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { diffManifests, fetchLiveManifest, keyLocation, submitUrls, verifyKeyFile } from './lib/indexnow.mjs'

const args = process.argv.slice(2)
const has = flag => args.includes(flag)
const dryRun = has('--dry-run')
const explicit = args.flatMap((arg, index) => (arg === '--url' ? [args[index + 1]] : [])).filter(Boolean)
const root = resolve(import.meta.dirname, '..')

async function localManifest() {
  try { return JSON.parse(await readFile(join(root, 'dist', 'seo-manifest.json'), 'utf8')) }
  catch { throw new Error('dist/seo-manifest.json not found. Run `npm run build` first.') }
}

async function main() {
  if (has('--verify-key')) {
    const result = await verifyKeyFile()
    console.log(`[indexnow] key file ${keyLocation()}: ${result.ok ? 'OK' : `NOT OK (HTTP ${result.status}${result.error ? `, ${result.error}` : ''})`}`)
    process.exit(result.ok ? 0 : 1)
  }

  let urls = explicit
  if (has('--all')) urls = Object.keys((await localManifest()).urls)
  else if (has('--changed')) {
    const live = await fetchLiveManifest()
    if (live.status === 'error') throw new Error(`could not read the live manifest: ${live.error}`)
    const diff = diffManifests(live.manifest, await localManifest())
    console.log(`[indexnow] added ${diff.added.length}, changed ${diff.changed.length}, removed ${diff.removed.length}`)
    urls = diff.all
  }
  if (!urls.length) { console.log('[indexnow] no URLs to submit. Use --all, --changed or --url <url>.'); return }

  if (!dryRun) {
    const key = await verifyKeyFile()
    if (!key.ok) throw new Error(`key file ${keyLocation()} is not live (HTTP ${key.status}). Deploy first; IndexNow rejects unverifiable keys.`)
  }
  const results = await submitUrls(urls, { dryRun })
  if (results.some(result => !result.ok)) process.exit(1)
}

main().catch(error => { console.error(`[indexnow] ${error.message}`); process.exit(1) })
