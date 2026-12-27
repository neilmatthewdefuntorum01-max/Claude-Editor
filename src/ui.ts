type Child = Node | string | null | undefined | false
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined) continue
    if (k === 'style') e.style.cssText = String(v)
    else if (k in e) (e as unknown as Record<string, unknown>)[k] = v
    else e.setAttribute(k, String(v))
  }
  e.append(...kids.filter((k): k is Node | string => !!k || k === ''))
  return e
}

const ICONS = {
  back: '<path d="M15 5l-7 7 7 7"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  undo: '<path d="M9 7L4 12l5 5M4 12h10a6 6 0 0 1 0 12" transform="translate(0 -2)"/>',
  redo: '<path d="M15 7l5 5-5 5M20 12H10a6 6 0 0 0 0 12" transform="translate(0 -2)"/>',
  play: '<path d="M7 4.5v15l12-7.5z" fill="currentColor"/>',
  pause: '<path d="M8 5v14M16 5v14" stroke-width="4"/>',
  cursor: '<path d="M5 3v16l4.3-3.8L12 21l3-1.300-2.700-5.800 5.700-.3z" fill="currentColor"/>',
  text: '<path d="M4 6h16v12H4zM8 11h3M14 11h2M8 14.500h8"/>',
  look: '<circle cx="12" cy="12" r="8"/><path d="M12 4v16a8 8 0 0 0 0-16" fill="currentColor"/>',
  sound: '<path d="M5 10v4M9 6v12M13 9v6M17 4v16M21 10v4"/>',
  add: '<path d="M12 5v14M5 12h14"/>',
  trash: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
}
export function icon(name: keyof typeof ICONS) {
  const t = document.createElement('template')
  t.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`
  return t.content.firstChild!
}
export function arrow(color: string) {
  const t = document.createElement('template')
  t.innerHTML = `<svg viewBox="-1 -1 20 27" aria-hidden="true"><path d="M0 0v21l5.600-5 3.600 8 3.800-1.700-3.500-7.700 7.500-.4z" fill="${color}" stroke="#17120f" stroke-width="1.300" stroke-linejoin="round"/></svg>`
  return t.content.firstChild!
}

let timer = 0
export function toast(text: string) {
  const el = document.getElementById('toast')!
  el.textContent = text
  el.classList.add('on')
  // Above any open sheet, which lives in the browser's top layer.
  ;(document.querySelector('dialog[open]:last-of-type') ?? document.body).append(el)
  clearTimeout(timer)
  timer = window.setTimeout(() => el.classList.remove('on'), 4000)
}
export function problem(e: unknown) {
  console.error(e)
  toast(e instanceof Error && e.message ? e.message : 'May naging problema. Subukan ulit.')
}

/** A bottom sheet. `half` keeps the preview visible above it. */
export function sheet(title: string, body: HTMLElement, o: { half?: boolean; footer?: HTMLElement; onClose?: () => void } = {}) {
  const d = h('dialog', { className: o.half ? 'half' : '', ariaLabel: title },
    h('header', {}, h('h2', {}, title), h('button', { className: 'plain', ariaLabel: 'Isara', onclick: () => d.close() }, icon('close'))),
    body, o.footer)
  body.classList.add('body')
  d.onclose = () => {
    const t = document.getElementById('toast')!
    if (d.contains(t)) document.body.append(t)
    d.remove()
    o.onClose?.()
  }
  d.onclick = e => { if (e.target === d && e.clientY < d.getBoundingClientRect().top) d.close() }
  document.body.append(d)
  d.showModal()
  return d
}

export function pick<T extends string>(label: string, value: T, options: Record<T, string>, onPick: (v: T) => void) {
  const group = h('div', { className: 'pick', role: 'group', ariaLabel: label })
  for (const [k, text] of Object.entries(options) as [T, string][])
    group.append(h('button', {
      ariaPressed: String(k === value),
      onclick: (e: Event) => {
        for (const b of group.children) b.setAttribute('aria-pressed', String(b === e.currentTarget))
        onPick(k)
      },
    }, text))
  return h('div', { className: 'field' }, h('span', {}, label), group)
}

export function slider(label: string, value: number, [min, max, step]: [number, number, number], show: (v: number) => string, onChange: (v: number) => void) {
  const out = h('output', {}, show(value))
  const input = h('input', { type: 'range', min, max, step, value, ariaLabel: label })
  input.oninput = () => (out.textContent = show(+input.value))
  input.onchange = () => onChange(+input.value)
  return h('div', { className: 'field' }, h('span', {}, label, out), input)
}

export function chooseFiles(accept: string, multiple = true) {
  return new Promise<File[]>(ok => {
    const i = h('input', { type: 'file', accept, multiple })
    i.onchange = () => ok([...(i.files ?? [])])
    i.oncancel = () => ok([])
    i.click()
  })
}
export const clock = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`
