// Local preview that mimics Netlify's static routing closely enough to test SEO behaviour:
// static file (exact, <path>.html, <path>/index.html) first, then _redirects rules in order
// (200 rewrites, 301/302 redirects, 404 custom pages), plus _headers.
// Usage: node scripts/serve-dist.mjs [port]
import { createServer } from 'node:http'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'

const dist = resolve(import.meta.dirname, '..', 'dist')
const port = Number(process.argv[2] ?? 4321)
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.webm': 'video/webm' }

const rules = readFileSync(join(dist, '_redirects'), 'utf8').split('\n').map(line => line.trim()).filter(line => line && !line.startsWith('#')).map(line => {
  const [from, to, status = '301'] = line.split(/\s+/)
  return { from, to, status: Number(status) }
})

const headerBlocks = []
let current = null
for (const line of readFileSync(join(dist, '_headers'), 'utf8').split('\n')) {
  if (!line.trim() || line.trim().startsWith('#')) continue
  if (!/^\s/.test(line)) { current = { pattern: line.trim(), headers: {} }; headerBlocks.push(current) }
  else if (current) { const [key, ...rest] = line.trim().split(':'); current.headers[key.trim()] = rest.join(':').trim() }
}

const matches = (pattern, path) => pattern.endsWith('/*') ? path === pattern.slice(0, -2) || path.startsWith(pattern.slice(0, -1)) : pattern === path

function staticFile(path) {
  const clean = decodeURIComponent(path).replace(/\/+$/, '') || '/'
  const candidates = clean === '/' ? ['index.html'] : [clean.slice(1), `${clean.slice(1)}.html`, `${clean.slice(1)}/index.html`]
  for (const candidate of candidates) {
    const full = join(dist, candidate)
    if (full.startsWith(dist) && existsSync(full) && statSync(full).isFile()) return full
  }
  return null
}

createServer((request, response) => {
  const url = new URL(request.url, `http://localhost:${port}`)
  let path = url.pathname
  let status = 200
  let file = staticFile(path)
  if (!file) {
    const rule = rules.find(candidate => matches(candidate.from, path.replace(/\/+$/, '') || '/'))
    if (rule && (rule.status === 301 || rule.status === 302)) { response.writeHead(rule.status, { Location: rule.to }); response.end(); return }
    if (rule) { file = staticFile(rule.to); status = rule.status }
    else status = 404
  }
  const headers = { 'Content-Type': file ? types[extname(file)] ?? 'application/octet-stream' : 'text/plain' }
  for (const block of headerBlocks) if (matches(block.pattern, path)) Object.assign(headers, block.headers)
  response.writeHead(status, headers)
  response.end(file ? readFileSync(file) : 'Not found')
}).listen(port, () => console.log(`Serving dist/ like Netlify on http://localhost:${port}`))
