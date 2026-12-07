// Minimal CDP driver for the local DSH web UI.
// Usage:
//   node cdp.mjs shot <url> <out.png> [width] [height] [light|dark]
//   node cdp.mjs eval <url> <expression> [light|dark]
//   node cdp.mjs probe <file.html> [light|dark]      # runs an html file, prints document.title
// Requires Chrome started with --remote-debugging-port=9222.

const ENDPOINT = 'http://127.0.0.1:9222'

async function targets() {
  const res = await fetch(`${ENDPOINT}/json/list`)
  return res.json()
}

class Session {
  constructor(ws) {
    this.ws = ws
    this.id = 0
    this.pending = new Map()
    this.events = []
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data)
      if (msg.id !== undefined && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id)
        this.pending.delete(msg.id)
        msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result)
      } else if (msg.method) {
        this.events.push(msg)
      }
    })
  }

  send(method, params = {}) {
    const id = ++this.id
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.ws.send(JSON.stringify({ id, method, params }))
    })
  }

  async waitEvent(method, timeout = 15000) {
    const started = Date.now()
    while (Date.now() - started < timeout) {
      const hit = this.events.findIndex((e) => e.method === method)
      if (hit !== -1) return this.events.splice(hit, 1)[0]
      await sleep(40)
    }
    throw new Error(`timeout waiting for ${method}`)
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function open(params) {
  const list = await targets()
  const page = list.find((t) => t.type === 'page')
  if (!page) throw new Error('no page target')
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true })
    ws.addEventListener('error', reject, { once: true })
  })
  const session = new Session(ws)
  await session.send('Page.enable')
  await session.send('Runtime.enable')
  if (params.width) {
    await session.send('Emulation.setDeviceMetricsOverride', {
      width: params.width,
      height: params.height,
      deviceScaleFactor: 2,
      mobile: false,
    })
  }
  if (params.scheme) {
    await session.send('Emulation.setEmulatedMedia', {
      features: [
        { name: 'prefers-color-scheme', value: params.scheme },
        { name: 'prefers-reduced-motion', value: 'no-preference' },
      ],
    })
  }
  return session
}

async function goto(session, url, settle = 1800) {
  session.events.length = 0
  await session.send('Page.navigate', { url })
  await session.waitEvent('Page.loadEventFired').catch(() => {})
  await sleep(settle)
}

async function evaluate(session, expression) {
  const result = await session.send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
  })
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.text ?? 'evaluation failed')
  }
  return result.result.value
}

const [mode, ...rest] = process.argv.slice(2)

if (mode === 'shot') {
  const [url, out, width = '1440', height = '960', scheme = 'dark'] = rest
  const session = await open({ width: Number(width), height: Number(height), scheme })
  await goto(session, url)
  const { data } = await session.send('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: false,
  })
  const { writeFile } = await import('node:fs/promises')
  await writeFile(out, Buffer.from(data, 'base64'))
  console.log(JSON.stringify({ out, bytes: data.length }))
  process.exit(0)
}

if (mode === 'eval') {
  const [url, exprOrFile, scheme = 'dark'] = rest
  let expression = exprOrFile
  if (expression.startsWith('@')) {
    const { readFile } = await import('node:fs/promises')
    expression = await readFile(expression.slice(1), 'utf8')
  }
  const session = await open({ width: 1440, height: 960, scheme })
  await goto(session, url)
  const value = await evaluate(session, expression)
  console.log(typeof value === 'string' ? value : JSON.stringify(value, null, 2))
  process.exit(0)
}

// node cdp.mjs demo <url> <inject.js> <out.png> [light|dark]
if (mode === 'demo') {
  const [url, injectFile, out, scheme = 'dark'] = rest
  const { readFile, writeFile } = await import('node:fs/promises')
  const expression = await readFile(injectFile, 'utf8')
  const session = await open({ width: 1440, height: 960, scheme })
  await goto(session, url)
  const injected = await evaluate(session, expression)
  await sleep(600)
  const { data } = await session.send('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: false,
  })
  await writeFile(out, Buffer.from(data, 'base64'))
  console.log(JSON.stringify({ out, injected, bytes: data.length }))
  process.exit(0)
}

if (mode === 'console') {
  const [url, waitMs = '4000', scheme = 'dark'] = rest
  const session = await open({ width: 1440, height: 960, scheme })
  session.events.length = 0
  await goto(session, url, Number(waitMs))
  const lines = []
  for (const ev of session.events) {
    if (ev.method === 'Runtime.consoleAPICalled') {
      const parts = ev.params.args.map((a) => (a.value !== undefined ? String(a.value) : a.description ?? a.type))
      lines.push(`${ev.params.type}: ${parts.join(' ')}`)
    } else if (ev.method === 'Runtime.exceptionThrown') {
      const d = ev.params.exceptionDetails
      lines.push(`exception: ${d.exception?.description ?? d.text}`)
    }
  }
  console.log(lines.join('\n') || '(no console output)')
  process.exit(0)
}

if (mode === 'probe') {
  const [file, scheme = 'dark'] = rest
  const session = await open({ width: 1440, height: 960, scheme })
  await goto(session, `file://${file}`, 2500)
  const value = await evaluate(session, 'document.title')
  console.log(value)
  process.exit(0)
}

throw new Error(`unknown mode: ${mode}`)
