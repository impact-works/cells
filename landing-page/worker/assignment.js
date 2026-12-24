// Set the headline before the first paint. Previews never touch storage.
{
  const query = new URLSearchParams(location.search)
  const arms = ['social', 'delegate']
  const requested = query.get('preview')
  const preview = arms.includes(requested) ? requested : ''
  let group = preview || 'direct'
  let source = query.get('utm_source') || 'direct'
  if (!/^[a-z0-9_-]{1,50}$/i.test(source)) source = 'direct'
  let id = crypto.randomUUID()

  if (!preview) {
    const campaign = query.get('test') === 'switch'
    const key = 'cells_interest_v6_' + (campaign ? 'trial' : 'regular')
    if (campaign) group = crypto.getRandomValues(new Uint8Array(1))[0] < 128 ? 'social' : 'delegate'
    try {
      const stored = JSON.parse(localStorage.getItem(key))
      if (stored && /^[a-f0-9-]{36}$/.test(stored.id) && (campaign ? arms : ['direct']).includes(stored.group)) {
        id = stored.id
        group = stored.group
        source = stored.source
      } else {
        localStorage.setItem(key, JSON.stringify({id, group, source}))
      }
    } catch {
      // Storage may be blocked. Keep the assignment for this page.
    }
  }

  document.documentElement.dataset.arm = group
  window.exposure = {id, group, source, preview}
}
