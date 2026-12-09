// Netlify build plugin: after a successful *production* deploy, tell IndexNow (Bing and partners)
// about public URLs that were added, changed or removed. It compares the live seo-manifest.json
// (fetched before the build replaces it) with the newly built one, so unchanged URLs are never
// resubmitted. It never fails or blocks a deploy.
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { diffManifests, fetchLiveManifest, submitUrls, verifyKeyFile } from '../../../scripts/lib/indexnow.mjs'

let previous = null

const isProduction = () => process.env.CONTEXT === 'production'
const log = message => console.log(message)

export const onPreBuild = async () => {
  if (!isProduction()) return
  previous = await fetchLiveManifest()
  log(`[indexnow] previous manifest: ${previous.status}${previous.error ? ` (${previous.error})` : ''}`)
}

export const onSuccess = async ({ constants }) => {
  if (!isProduction()) { log(`[indexnow] skipped for ${process.env.CONTEXT ?? 'unknown'} context`); return }
  if (process.env.INDEXNOW_DISABLED === 'true') { log('[indexnow] disabled by INDEXNOW_DISABLED'); return }
  try {
    if (!previous || previous.status === 'error') {
      log('[indexnow] previous manifest unavailable; skipping to avoid resubmitting unchanged URLs. Run `npm run indexnow -- --changed` manually if needed.')
      return
    }
    const next = JSON.parse(await readFile(join(constants.PUBLISH_DIR, 'seo-manifest.json'), 'utf8'))
    const diff = diffManifests(previous.manifest, next)
    log(`[indexnow] added ${diff.added.length}, changed ${diff.changed.length}, removed ${diff.removed.length}`)
    if (!diff.all.length) return
    const key = await verifyKeyFile()
    if (!key.ok) { log(`[indexnow] key file not reachable yet (HTTP ${key.status}); skipping this deploy`); return }
    await submitUrls(diff.all, { log })
  } catch (error) {
    log(`[indexnow] error (deploy unaffected): ${error.message}`)
  }
}
