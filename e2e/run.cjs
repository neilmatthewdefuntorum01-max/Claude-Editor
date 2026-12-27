// Drives the built app in Chromium at phone size: auto edit, export, script to video.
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

const captions = !!process.env.CAPTIONS
const server = spawn('node', ['node_modules/vite/bin/vite.js', 'preview', '--port', '4199', '--strictPort'], { cwd: __dirname + '/..', stdio: 'ignore' })
const step = s => console.log(`${((Date.now() - began) / 1000).toFixed(1)}s  ${s}`)
const began = Date.now()

;(async () => {
  await new Promise(r => setTimeout(r, 1200))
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
    await button('I-export').click()
    await page.getByRole('button', { name: '720p' }).click()
    const [d] = await Promise.all([page.waitForEvent('download', { timeout: 240e3 }), page.locator('dialog footer button').click()])
    await d.saveAs(out + name)
    await page.getByRole('button', { name: 'Isara' }).click()
    const p = probe(out + name)
    return { duration: +p.format.duration, v: p.streams.find(s => s.codec_type === 'video'), a: p.streams.find(s => s.codec_type === 'audio') }
  }

  await page.goto('http://localhost:4199')
  await page.getByText('Auto Edit').waitFor()
  await shot('1-home')
  await files(() => page.locator('.start.main').click(), 'talk.webm', 'quiet.webm')
  await page.locator('dialog').waitFor()
  if (!captions) await page.getByRole('switch').nth(1).uncheck()
  else { await page.getByRole('button', { name: 'English' }).click(); await page.getByRole('button', { name: /Mabilis/ }).click() }
  await page.locator('dialog .body').evaluate(e => e.scrollTo(0, 0))
  await shot('2-cursors')
  const full = await length()
  await button('Simulan').click()
  await page.waitForTimeout(1500)
  await shot('3-working')
  await button('Panoorin').waitFor({ timeout: 200e3 })
  await shot('4-done')
  console.log((await page.locator('.crew li').allInnerTexts()).map(t => '   ' + t.replace(/\s+/g, ' ')).join('\n'))
  assert.equal(await page.locator('.crew li[data-state=failed]').count(), 0)
  const cut = await length()
  step(`cut ${full} -> ${cut}`)
  assert(cut < full - 2, 'silence was cut')
  const lit = () => page.locator('.stage canvas').evaluate(c => Math.max(...c.getContext('2d').getImageData(0, c.height / 2, c.width, 1).data.filter((_, i) => i % 4 < 3)))
  assert(await lit() > 100, 'the first frame shows even when the picture starts after the sound')
  await button('Panoorin').click()
  await page.waitForTimeout(3000)
  const played = await page.locator('.transport span').first().textContent()
  await shot('5-playing')
  await button('Ihinto').click()
  step(`played to ${played}`)
  assert.notEqual(played, '0:00.0')

  const n = await page.locator('.clip').count()
  await page.locator('.scroller').evaluate(e => (e.scrollLeft = 60)) // well inside the first clip
  await page.getByText('0:01.0').waitFor()
  await button('Hatiin').click()
  assert.equal(await page.locator('.clip').count(), n + 1)
  await page.getByLabel('I-undo').click()
  assert.equal(await page.locator('.clip').count(), n)
  await page.locator('.tabs').getByText('Caption').click()
  await shot('6-caption')
  await page.getByRole('button', { name: 'Isara' }).click()

  const e = await exported('auto.mp4')
  step(`exported ${e.v.width}x${e.v.height} ${e.v.codec_name}/${e.a.codec_name} ${e.duration}s`)
  assert.equal(e.v.width, 720)
  assert.equal(e.a.codec_name, 'aac')
  assert(Math.abs(e.duration - cut) < 0.2, 'export is as long as the timeline')

  await button('Bumalik').click()
  await page.locator('.project').first().waitFor()
  await page.reload()
  await page.locator('.project').first().waitFor()
  assert.equal(await page.locator('.project').count(), 1, 'project survives a restart')

  await page.locator('.start', { hasText: 'Script' }).click()
  await page.locator('textarea').fill('Alam mo ba kung bakit maalat ang dagat? Dinadala ng ulan ang asin mula sa 1000 bundok.\nKaya huwag mong inumin!')
  await files(() => button('Pumili ng mga larawan').click(), 'photo.jpg', 'quiet.webm')
  await shot('7-script')
  await button('Buuin ang video').click()
  await button('Panoorin').waitFor({ timeout: 60e3 })
  await button('Panoorin').click()
  await page.waitForTimeout(1200)
  await button('Ihinto').click()
  await shot('8-script-done')
  assert.equal(await page.locator('.clip').count(), 3)
  const s = await exported('script.mp4')
  step(`script video ${s.duration}s`)

  await button('Bumalik').click()
  await page.locator('.start', { hasText: 'Batch' }).click()
  await files(() => button('Pumili ng mga video').click(), 'quiet.webm')
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 120e3 }), button('I-edit at i-save lahat').click()])
  await d.saveAs(out + 'batch.mp4')
  await page.getByText('Na-save na').waitFor()
  await shot('9-batch')
  step('batch saved')
  assert.deepEqual(errors, [])
  await browser.close()
  console.log('OK')
})().then(() => 0, e => (console.error(e), 1)).then(code => { server.kill(); process.exit(code) })
