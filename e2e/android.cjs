// Installs the debug APK on the connected phone or emulator, edits a video made on the spot, exports it, and checks the file.
const { execFileSync } = require('node:child_process')
const { mkdirSync, readFileSync, writeFileSync } = require('node:fs')
const assert = require('node:assert')
const out = __dirname + '/out/'
mkdirSync(out, { recursive: true })
const adb = (...a) => execFileSync('adb', a, { maxBuffer: 1e9 })
const sleep = ms => new Promise(r => setTimeout(r, ms))
const shot = n => writeFileSync(`${out}${n}.png`, adb('exec-out', 'screencap', '-p'))
const until = async (what, fn, ms) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(1000)) { const v = await fn().catch(() => 0); if (v) return v }
  throw new Error('Timed out: ' + what)
}

async function main() {
  adb('install', '-r', process.argv[2])
  adb('logcat', '-c')
  adb('shell', 'am', 'start', '-W', '-n', 'app.siyam.editor/.MainActivity')
  const page = await until('webview', async () => {
    const pid = String(adb('shell', 'pidof', 'app.siyam.editor')).trim()
    adb('forward', 'tcp:9333', `localabstract:webview_devtools_remote_${pid}`)
    console.log((await (await fetch('http://localhost:9333/json/version')).json())['Browser'])
    return (await (await fetch('http://localhost:9333/json')).json()).find(t => t.type === 'page' && t.url.includes('localhost'))
  }, 60e3)
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no })
  ws.onclose = () => { console.error('The app closed'); process.exit(1) }
  let id = 0
  const waiting = new Map()
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data)
    waiting.get(m.id)?.(m)
    if (m.method === 'Runtime.exceptionThrown') console.log('PAGE ERROR', m.params.exceptionDetails.exception?.description)
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') console.log('console:', ...m.params.args.map(a => a.description ?? a.value))
  }
  const send = (method, params = {}) => new Promise(ok => { waiting.set(++id, ok); ws.send(JSON.stringify({ id, method, params })) })
  const run = async fn => {
    const { result, error } = await send('Runtime.evaluate', { expression: `(${fn})()`, awaitPromise: true, returnByValue: true, userGesture: true })
    if (error || result.exceptionDetails) throw new Error(JSON.stringify(error ?? result.exceptionDetails.exception?.description))
    return result.result.value
  }
  await send('Runtime.enable')
  await until('home', () => run(() => !!document.querySelector('.start.main')), 30e3)
  await sleep(1500)
  shot('phone-1-home')

  console.log(await run(async () => {
    // A short clip with tone, a pause, and tone again, recorded inside the WebView.
    const c = Object.assign(document.createElement('canvas'), { width: 640, height: 360 }), g = c.getContext('2d')
    const a = new AudioContext(), o = a.createOscillator(), v = a.createGain(), d = a.createMediaStreamDestination()
    await a.resume()
    o.connect(v).connect(d); o.start()
    v.gain.value = 0.4; v.gain.setValueAtTime(0, a.currentTime + 2); v.gain.setValueAtTime(0.4, a.currentTime + 4)
    const paint = setInterval(() => { g.fillStyle = `hsl(${Date.now() / 20 % 360} 80% 50%)`; g.fillRect(0, 0, 640, 360); g.fillStyle = '#fff'; g.fillRect(Date.now() / 5 % 640, 100, 60, 160) }, 33)
    const r = new MediaRecorder(new MediaStream([...c.captureStream(30).getTracks(), ...d.stream.getTracks()]))
    const parts = []
    r.ondataavailable = e => parts.push(e.data)
    r.start()
    await new Promise(ok => setTimeout(ok, 6000))
    await new Promise(ok => { r.onstop = ok; r.stop() })
    clearInterval(paint)
    const file = new File(parts, 'subok.webm', { type: r.mimeType })
    window.trail = []
    addEventListener('contextlost', e => trail.push('lost ' + e.target.className), true)
    addEventListener('contextrestored', () => trail.push('restored'), true)
    const paintImage = CanvasRenderingContext2D.prototype.drawImage
    CanvasRenderingContext2D.prototype.drawImage = function (img, ...a) { if (this.canvas.width === 540) window.last = { img, a, filter: this.filter, n: (window.last?.n ?? 0) + 1 }; return paintImage.call(this, img, ...a) }
    HTMLInputElement.prototype.click = function () { const t = new DataTransfer(); t.items.add(file); this.files = t.files; this.dispatchEvent(new Event('change')) }
    document.querySelector('.start.main').click()
    const probe = Object.assign(document.createElement('video'), { src: URL.createObjectURL(file), muted: true })
    await new Promise(ok => { probe.onloadeddata = ok; probe.load() })
    const enc = { first: probe.currentTime }
    for (const codec of ['avc1.640028', 'hvc1.1.6.L120.90']) enc[codec] = (await VideoEncoder.isConfigSupported({ codec, width: 1080, height: 1920, bitrate: 9e6 })).supported
    enc.aac = (await AudioEncoder.isConfigSupported({ codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, bitrate: 160e3 })).supported
    return JSON.stringify({ size: file.size, type: r.mimeType, enc })
  }))
  await until('cursor sheet', () => run(() => !!document.querySelector('dialog .job')), 30e3)
  await sleep(1000)
  shot('phone-2-cursors')
  await run(() => {
    const press = t => [...document.querySelectorAll('dialog button')].find(b => b.textContent.startsWith(t)).click()
    press('Mabilis'); press('Simulan')
  })
  await sleep(2500)
  shot('phone-3-working')
  await until('auto edit', () => run(() => [...document.querySelectorAll('.crew button')].some(b => b.textContent === 'Panoorin')), 300e3).catch(async e => { shot('phone-stuck'); throw e })
  shot('phone-4-done')
  const crew = await run(() => [...document.querySelectorAll('.crew li')].map(l => `${l.dataset.state} ${l.innerText.replace(/\s+/g, ' ')}`))
  console.log(crew.join('\n'))
  assert(!crew.some(c => c.startsWith('failed')), 'all cursors finished')
  await run(() => [...document.querySelectorAll('.crew button')].at(-1).click())
  await sleep(2500)
  shot('phone-5-playing')
  const time = await run(() => document.querySelector('.transport span').textContent)
  console.log('played to', time)
  assert.notEqual(time, '0:00.0')
  const seen = () => run(() => {
    const c = document.querySelector('.stage canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
    let max = 0
    for (let i = 0; i < d.length; i += 4) max = Math.max(max, d[i], d[i + 1], d[i + 2])
    const probe = new OffscreenCanvas(8, 8).getContext('2d')
    if (window.last) probe.drawImage(last.img, 0, 0, 8, 8)
    const ctx = c.getContext('2d')
    return JSON.stringify({ trail, lost: ctx.isContextLost?.(), alpha: d[3], last: window.last && [last.n, last.img.constructor.name, last.img.width, last.a.map(Math.round), last.filter], source: [...probe.getImageData(4, 1, 1, 1).data], thumbHeight: document.querySelector('.clip i')?.offsetHeight, time: document.querySelector('.transport span').textContent, brightest: max, thumbs: [...document.querySelectorAll('.clip i')].map(i => i.style.backgroundImage.length) })
  })
  for (let i = 0; i < 6; i++) { console.log('seen', await seen()); await sleep(1500) }
  shot('phone-5b-paused')
  await run(() => { [...document.querySelectorAll('.bar button')].at(-1).click(); document.querySelector('dialog footer button').click() })
  const note = await until('export', () => run(() => { const t = document.querySelector('dialog').innerText; return /Tapos na|Hindi natapos/.test(t) && t }), 240e3).catch(async e => { shot('phone-stuck'); throw e })
  shot('phone-6-exported')
  assert(/Tapos na/.test(note), note)
  adb('pull', '/sdcard/Movies/Siyam/subok.mp4', out + 'phone.mp4')
  const p = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', out + 'phone.mp4']))
  console.log(p.streams.map(s => `${s.codec_name} ${s.width ?? ''}x${s.height ?? ''} ${s.duration}`).join('\n'))
  execFileSync('ffmpeg', ['-v', 'error', '-xerror', '-i', out + 'phone.mp4', '-f', 'null', '-'])
  assert(p.streams.some(s => s.width === 1080 && s.height === 1920) && p.streams.some(s => s.codec_type === 'audio'))
  console.log('first picture at', String(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'packet=pts_time', '-of', 'csv=p=0', '-read_intervals', '%+#1', out + 'phone.mp4'])).trim())
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', out + 'phone.mp4', '-vf', 'fps=2,scale=175:-1,tile=8x1', '-frames:v', '1', out + 'film.png'])
  adb('shell', 'input', 'keyevent', '4')
  await until('Back closes the sheet', () => run(() => !document.querySelector('dialog') && !!document.querySelector('.editor')), 10e3)
  adb('shell', 'input', 'keyevent', '4')
  await until('Back goes home', () => run(() => !!document.querySelector('.project')), 10e3)
  // Artifacts need a login to open; the log does not.
  execFileSync('ffmpeg', ['-y', '-v', 'error', ...['1-home', '3-working', '5-playing', '5b-paused'].flatMap(n => ['-i', `${out}phone-${n}.png`]), '-i', out + 'film.png', '-filter_complex', '[0][1][2][3]hstack=4,scale=1400:-1[a];[4]scale=1400:-1[b];[a][b]vstack', '-q:v', '6', out + 'phone.jpg'])
  for (const part of readFileSync(out + 'phone.jpg').toString('base64').match(/.{1,4000}/g)) console.log('SCREENS ' + part)
  assert(+p.format.duration > 3 && +p.format.duration < 5.5, 'the pause was cut')
  console.log('OK')
}
main().then(() => 0, e => { console.error(e); try { writeFileSync(out + 'logcat.txt', adb('logcat', '-d')); shot('phone-failed') } catch {} return 1 }).then(c => process.stdout.write('', () => process.exit(c))) // let the log drain first
