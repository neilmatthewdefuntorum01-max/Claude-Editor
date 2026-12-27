// Drives the built app in Chromium at phone size: auto edit and export in one run, script and batch in another, side by side.
// Needs ffmpeg and playwright. CAPTIONS=1 also downloads the caption model and uses it.
const { chromium } = require('playwright')
const { execFileSync, spawn } = require('node:child_process')
const { existsSync, mkdirSync } = require('node:fs')
const assert = require('node:assert')
const out = __dirname + '/out/'
mkdirSync(out, { recursive: true })
const ff = (...a) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...a])
const probe = f => JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', f]))
if (!existsSync(out + 'talk.webm')) {
  // Stands in for speech when there is no recording: bursts of tone with real pauses.
  if (!existsSync(out + 'jfk.wav')) ff('-f', 'lavfi', '-i', "aevalsrc='0.3*sin(2*PI*220*t)*lt(mod(t,3),2)':d=11", out + 'jfk.wav')
  ff('-f', 'lavfi', '-i', 'testsrc2=s=1280x720:r=30:d=17', '-i', out + 'jfk.wav', '-filter_complex', '[1:a]apad=pad_dur=2,atrim=0:13[a];[1:a]atrim=0:4[b];[a][b]concat=n=2:v=0:a=1[o]', '-map', '0:v', '-map', '[o]', '-vf', 'setpts=PTS+0.3/TB', '-c:v', 'libvpx', '-b:v', '2M', '-c:a', 'libopus', out + 'talk.webm')
}
if (!existsSync(out + 'quiet.webm')) ff('-f', 'lavfi', '-i', 'mandelbrot=s=720x1280:r=30', '-t', '5', '-c:v', 'libvpx', '-b:v', '2M', out + 'quiet.webm')
if (!existsSync(out + 'photo.jpg')) ff('-f', 'lavfi', '-i', 'gradients=s=1600x1066:c0=0x224466:c1=0xee9944:d=1', '-frames:v', '1', out + 'photo.jpg')

const part = process.argv[2]
const port = '4199'
if (!part) {
  const server = spawn('node', ['node_modules/vite/bin/vite.js', 'preview', '--port', port, '--strictPort'], { cwd: __dirname + '/..', stdio: 'ignore' })
  const runs = ['auto', 'script', 'modes'].map(p => new Promise(ok => spawn(process.execPath, [__filename, p], { stdio: 'inherit' }).on('exit', ok)))
  return void Promise.all(runs).then(codes => (server.kill(), process.exit(codes.every(c => c === 0) ? 0 : 1)))
}
const captions = !!process.env.CAPTIONS
const step = s => console.log(`${((Date.now() - began) / 1000).toFixed(1)}s  ${s}`)
const began = Date.now()

;(async () => {
  for (let i = 0; i < 60 && !(await fetch(`http://localhost:${port}`).catch(() => 0)); i++) await new Promise(r => setTimeout(r, 250))
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'], ...(captions && process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY, bypass: 'localhost' } } : {}) })
  const page = await browser.newPage({ viewport: { width: 412, height: 892 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })
  const errors = []
  page.on('pageerror', e => (errors.push(e.message), console.log('PAGE ERROR', e.message)))
  page.on('console', m => m.type() === 'error' && console.log('console:', m.text()))
  const shot = n => page.screenshot({ path: `${out}${n}.png` })
  const files = async (click, ...names) => {
    const [c] = await Promise.all([page.waitForEvent('filechooser'), click()])
    await c.setFiles(names.map(n => out + n))
  }
  const button = name => page.getByRole('button', { name })
  const length = async () => { const [m, s] = (await page.locator('.transport span').last().textContent()).split(':'); return m * 60 + +s }
  const exported = async name => {
    await button('Export').click()
    await page.getByRole('button', { name: '720p' }).click()
    const [d] = await Promise.all([page.waitForEvent('download', { timeout: 240e3 }), page.locator('dialog footer button').click()])
    await d.saveAs(out + name)
    await page.getByRole('button', { name: 'Close' }).click()
    const p = probe(out + name)
    return { duration: +p.format.duration, v: p.streams.find(s => s.codec_type === 'video'), a: p.streams.find(s => s.codec_type === 'audio') }
  }

  await page.goto(`http://localhost:${port}`)
  await page.getByText('Auto Edit').waitFor()
  if (part === 'auto') {
  await shot('1-home')
  await files(() => page.locator('.start.main').click(), 'talk.webm', 'quiet.webm')
  await page.locator('dialog').waitFor()
  if (!captions) await page.getByRole('switch').nth(1).uncheck()
  else { await page.getByRole('button', { name: 'English' }).click(); await page.getByRole('button', { name: /Fast/ }).click() }
  await page.locator('dialog .body').evaluate(e => e.scrollTo(0, 0))
  await shot('2-cursors')
  const full = await length()
  await button('Start').click()
  await page.waitForTimeout(1500)
  await shot('3-working')
  await button('Watch').waitFor({ timeout: 200e3 })
  await shot('4-done')
  console.log((await page.locator('.crew li').allInnerTexts()).map(t => '   ' + t.replace(/\s+/g, ' ')).join('\n'))
  assert.equal(await page.locator('.crew li[data-state=failed]').count(), 0)
  const cut = await length()
  step(`cut ${full} -> ${cut}`)
  assert(cut < full - 2, 'silence was cut')
  const lit = () => page.locator('.stage canvas').evaluate(c => Math.max(...c.getContext('2d').getImageData(0, c.height / 2, c.width, 1).data.filter((_, i) => i % 4 < 3)))
  assert(await lit() > 100, 'the first frame shows even when the picture starts after the sound')
  await button('Watch').click()
  await page.waitForTimeout(3000)
  const played = await page.locator('.transport span').first().textContent()
  await shot('5-playing')
  await button('Pause').click()
  step(`played to ${played}`)
  assert.notEqual(played, '0:00.0')

  const n = await page.locator('.clip').count()
  await page.locator('.scroller').evaluate(e => (e.scrollLeft = 60)) // well inside the first clip
  await page.getByText('0:01.0').waitFor()
  await button('Split').click()
  assert.equal(await page.locator('.clip').count(), n + 1)
  await page.getByLabel('Undo').click()
  assert.equal(await page.locator('.clip').count(), n)
  await page.locator('.tabs').getByText('Caption').click()
  await shot('6-caption')
  await page.getByRole('button', { name: 'Close' }).click()

  await page.locator('.tabs').getByText('Look').click()
  const pixels = () => page.locator('.stage canvas').evaluate(c => [...c.getContext('2d').getImageData(0, c.height / 2, c.width, 1).data].join())
  const looks = new Set([await pixels()])
  for (const s of ['VHS', 'Thermal', '1-bit', 'Comic']) {
    await button(s).click()
    await page.waitForTimeout(500)
    looks.add(await pixels())
    await shot(`6b-${s}`)
  }
  assert.equal(looks.size, 5, 'every style changes the picture')
  await page.getByRole('button', { name: 'Close' }).click()

  const e = await exported('auto.mp4')
  step(`exported ${e.v.width}x${e.v.height} ${e.v.codec_name}/${e.a.codec_name} ${e.duration}s`)
  assert.equal(e.v.width, 720)
  assert.equal(e.a.codec_name, 'aac')
  assert(Math.abs(e.duration - cut) < 0.2, 'export is as long as the timeline')

  await button('Back').click()
  await page.locator('.project').first().waitFor()
  await page.reload()
  await page.locator('.project').first().waitFor()
  assert.equal(await page.locator('.project').count(), 1, 'project survives a restart')
  } else if (part === 'modes') {
    for (const [name, slug] of [['Affiliate', 'affiliate'], ['Explainer', 'explainer'], ['Storytelling', 'story'], ['Montage', 'montage'], ['Documentary', 'documentary']]) {
      await page.getByRole('tab', { name }).click()
      if (name === 'Affiliate') await shot('m0-home')
      await files(() => page.locator('.start.main').click(), 'talk.webm', 'quiet.webm')
      await page.locator('dialog').waitFor()
      if (name !== 'Montage') await page.getByRole('switch').nth(1).uncheck()
      else await shot('m1-montage-sheet')
      await button('Start').click()
      await button('Watch').waitFor({ timeout: 60e3 })
      assert.equal(await page.locator('.crew li[data-state=failed]').count(), 0)
      console.log(`  ${name}:`, (await page.locator('.crew li').first().innerText()).replace('\n', ' '), await length())
      await button('Watch').click()
      await button('Pause').click()
      if (name === 'Documentary') {
        await page.locator('.tabs').getByText('Caption').click()
        await page.getByLabel('Opening title').fill('Manila, 1945')
        await page.getByLabel('Opening title').blur()
        await page.getByRole('button', { name: 'Close' }).click()
      }
      const at = name === 'Affiliate' ? await length() - 1.5 : 1.6
      await page.locator('.scroller').evaluate((e, t) => (e.scrollLeft = t * 60), at)
      await page.waitForTimeout(500)
      await shot(`m-${slug}`)
      if (name === 'Montage') {
        const m = await exported('montage.mp4')
        assert(Math.abs(m.duration - await length()) < 0.2)
      }
      await button('Back').click()
    }
    step('five modes')

    // Higgsfield, played by this test: one lost answer, then the app is left before the video is ready.
    const calls = [], cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization,content-type,idempotency-key,x-amz-tagging', 'access-control-allow-methods': '*' }
    let ready = false, lost = true
    const model = 'kling-video/v3.0-turbo/image-to-video'
    await page.route(/higgsfield\.ai|storage\.test/, r => {
      const q = r.request(), path = new URL(q.url()).pathname.slice(1), say = (json, status = 200) => r.fulfill({ status, headers: cors, json })
      if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors })
      calls.push({ path, method: q.method(), auth: q.headers().authorization, once: q.headers()['idempotency-key'], body: q.method() === 'POST' ? q.postDataJSON() : null })
      if (path === 'in.jpg') return say({})
      if (path === 'out.mp4') return r.fulfill({ headers: cors, contentType: 'video/mp4', path: out + 'quiet.webm' })
      if (q.headers().authorization !== 'Key good:secret') return say({ detail: 'Invalid credentials' }, 401)
      if (path === 'files/generate-upload-url') return say({ upload_url: 'https://storage.test/in.jpg', public_url: 'https://storage.test/seen.jpg', upload_headers: { 'x-amz-tagging': 'a=b' } })
      if (path === 'estimate/' + model) return say({ usd: '0.336' })
      if (path === model) return lost ? ((lost = false), say({}, 502)) : say({ status: 'queued', request_id: 'r1' })
      return say(ready ? { status: 'completed', video: { url: 'https://storage.test/out.mp4' } } : { status: 'in_progress' })
    })
    await page.getByRole('tab', { name: 'Auto' }).click()
    await files(() => page.locator('.start.main').click(), 'photo.jpg')
    await page.getByRole('button', { name: 'Close' }).click()
    const connect = async id => {
      await page.getByLabel('Key ID').fill(id)
      await page.getByLabel('Key secret').fill('secret')
      if (id === 'good') await shot('h1-key')
      await button('Save key').click()
    }
    await page.locator('.tabs').getByText('Add').click()
    await button('AI video from a picture (paid)').click()
    await connect('bad')
    await page.getByLabel('What should happen').fill('Waves roll in.')
    await button('Check price').click()
    await page.getByText('did not accept this key').waitFor()
    await button('Change key').click()
    await connect('good')
    await page.getByLabel('What should happen').fill('Waves roll in.')
    await button('Orbit').click()
    await button('Check price').click()
    await button('Make video for $0.34').waitFor()
    await shot('h2-price')
    assert(!calls.some(c => c.path === model), 'nothing is ordered before the price is accepted')
    await button('1080p').click()
    await button('Check price').click() // another setting, another price
    await button('Make video for $0.34').click()
    await page.getByText('being made').waitFor()
    await shot('h3-making')
    await button('Back').click()
    ready = true
    await page.locator('.project').first().click()
    await page.getByText('in place of its picture').waitFor()
    await page.waitForTimeout(500)
    await shot('h4-done')
    assert.equal(await page.locator('.clip').count(), 1)
    assert(await length() > 4, 'the clip is as long as the video')
    const orders = calls.filter(c => c.path === model)
    assert.equal(orders.length, 2)
    assert(orders[0].once && orders[0].once === orders[1].once, 'the retry cannot be charged twice')
    assert.deepEqual(orders[1].body, { prompt: 'Waves roll in. The camera orbits around the subject.', image_url: 'https://storage.test/seen.jpg', duration: 3, resolution: '1080p' })
    assert(calls.filter(c => /in\.jpg|out\.mp4/.test(c.path)).every(c => !c.auth), 'the key goes only to Higgsfield')
    assert.equal(await page.evaluate(() => localStorage.getItem('higgsfield-orders')), '[]')
    // The refused key and the lost answer are logged on purpose.
    errors.splice(0, errors.length, ...errors.filter(e => !/did not accept this key|status of (401|502)/.test(e)))
    step('AI video')
  } else {

  await page.locator('.start', { hasText: 'Script' }).click()
  await page.locator('textarea').fill('Do you know why the sea is salty? Rain carries salt from 1000 mountains.\nSo please never drink it!')
  await files(() => button('Choose files').click(), 'quiet.webm')
  // The real service is tried in the phone test; here its answers are canned.
  // Without internet pictures get a flat zoom; CAPTIONS=1 uses the real depth model.
  if (!captions) await page.route('https://huggingface.co/**', r => r.abort())
  const cors = { 'access-control-allow-origin': '*' }
  await page.route('https://commons.wikimedia.org/**', r => r.fulfill({ headers: cors, json: { query: { pages: { 1: { title: 'File:Sea.jpg', index: 1, imageinfo: [{ url: 'https://upload.wikimedia.org/sea.jpg', thumburl: 'https://upload.wikimedia.org/330px-sea.jpg', width: 1600, mime: 'image/jpeg', extmetadata: { LicenseShortName: { value: 'CC0' } } }] } } } } }))
  await page.route('https://upload.wikimedia.org/**', r => r.fulfill({ headers: cors, path: out + 'photo.jpg' }))
  await button('Free pictures').click()
  await page.getByLabel('Search pictures').fill('sea')
  await button('Search').click()
  await page.getByRole('button', { name: 'Sea', exact: true }).click()
  await shot('6c-free')
  await button('Use 1 picture').click()
  await button('2 files chosen').waitFor()
  await shot('7-script')
  await button('Build video').click()
  await button('Watch').waitFor({ timeout: 60e3 })
  const zoomed = await page.locator('.crew li').nth(3).innerText()
  await button('Watch').click()
  await page.waitForTimeout(1200)
  await button('Pause').click()
  await shot('8-script-done')
  assert.equal(await page.locator('.clip').count(), 4) // three scenes; the 5s video starts over inside the last one
  console.log('  zoom:', zoomed)
  assert.match(zoomed, captions ? /1 3D move/ : /Flat zoom/)
  const s = await exported('script.mp4')
  step(`script video ${s.duration}s`)

  await button('Back').click()
  await page.locator('.start', { hasText: 'Batch' }).click()
  await files(() => button('Choose videos').click(), 'quiet.webm')
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 120e3 }), button('Edit and save all').click()])
  await d.saveAs(out + 'batch.mp4')
  await page.getByText('Saved', { exact: true }).waitFor()
  await shot('9-batch')
  step('batch saved')
  }
  assert.deepEqual(errors, [])
  await browser.close()
  console.log('OK', part)
})().then(() => 0, e => (console.error(e), 1)).then(code => process.exit(code))
