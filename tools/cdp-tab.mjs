// Attach a fresh tab via flattened CDP sessions and run <expr-file>, optionally screenshot.
// node cdp-tab.mjs <url> <expr.js|-> <out.png|-> [light|dark] [waitMs]
const ENDPOINT = 'http://127.0.0.1:9222'

const [url, exprArg, out, scheme = 'dark', waitMs = '5000'] = process.argv.slice(2)
const { readFile, writeFile } = await import('node:fs/promises')

const version = await (await fetch(`${ENDPOINT}/json/version`)).json()
const ws = new WebSocket(version.webSocketDebuggerUrl)
await new Promise((res, rej) => {
  ws.addEventListener('open', res, { once: true })
  ws.addEventListener('error', rej, { once: true })
})

let nextId = 0
const pending = new Map()
ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data)
  if (msg.id !== undefined && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id)
    pending.delete(msg.id)
    msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result)
  }
})

function send(method, params = {}, sessionId) {
  const id = ++nextId
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject })
    ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }))
  })
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const { targetId } = await send('Target.createTarget', { url: 'about:blank' })
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true })

await send('Page.enable', {}, sessionId)
await send('Runtime.enable', {}, sessionId)
await send('Emulation.setDeviceMetricsOverride', {
  width: 1440,
  height: 960,
  deviceScaleFactor: 2,
  mobile: false,
}, sessionId)
await send('Emulation.setEmulatedMedia', {
  features: [{ name: 'prefers-color-scheme', value: scheme }],
}, sessionId)
await send('Page.navigate', { url }, sessionId)
await sleep(Number(waitMs))

if (exprArg !== '-') {
  const expression = exprArg.startsWith('@') ? await readFile(exprArg.slice(1), 'utf8') : exprArg
  const res = await send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
  }, sessionId)
  const value = res.exceptionDetails
    ? { error: res.exceptionDetails.text ?? 'eval failed' }
    : res.result.value
  console.log(typeof value === 'string' ? value : JSON.stringify(value, null, 2))
}

if (out !== '-') {
  const { data } = await send('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: false,
  }, sessionId)
  await writeFile(out, Buffer.from(data, 'base64'))
  console.log(JSON.stringify({ out, bytes: data.length }))
}

await send('Target.closeTarget', { targetId })
process.exit(0)
