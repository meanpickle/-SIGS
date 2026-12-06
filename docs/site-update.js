const updateNotice = document.querySelector('#site-update')
const resources = new Set([new URL(window.location.pathname, window.location.origin).href])
for (const element of document.querySelectorAll('script[src], link[rel="stylesheet"][href], link[rel="modulepreload"][href], img[src]')) {
  const url = new URL(element.src || element.href, document.baseURI)
  if (url.origin === window.location.origin) resources.add(url.href)
}

const checkInterval = 30000
const versions = new Map()
let checking = false

async function getVersion(resource) {
  const url = new URL(resource)
  url.searchParams.set('_pages_check', Math.floor(Date.now() / checkInterval))
  const response = await fetch(url, {
    method: 'HEAD',
    cache: 'no-store',
    signal: AbortSignal.timeout(6000),
  })
  if (!response.ok) return null
  return response.headers.get('ETag') || response.headers.get('Last-Modified')
}

async function checkForUpdate() {
  if (checking || !updateNotice.hidden || document.hidden) return
  checking = true
  try {
    const current = await Promise.all([...resources].map(async resource => [
      resource, await getVersion(resource).catch(() => null),
    ]))
    for (const [resource, version] of current) {
      if (!version) continue
      if (versions.has(resource) && versions.get(resource) !== version) {
        updateNotice.hidden = false
        return
      }
      versions.set(resource, version)
    }
  } finally {
    checking = false
  }
}

updateNotice.querySelector('button').addEventListener('click', () => window.location.reload())
document.addEventListener('visibilitychange', checkForUpdate)
setInterval(checkForUpdate, checkInterval)
checkForUpdate()
