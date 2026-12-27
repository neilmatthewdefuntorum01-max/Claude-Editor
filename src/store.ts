import type { Project, Recipe } from './types'

// Everything lives in the app's private file system (OPFS); nothing is uploaded.
const root = navigator.storage.getDirectory()
const dir = async (name: string) => (await root).getDirectoryHandle(name, { create: true })

export async function writeFile(folder: string, name: string, data: Blob | string) {
  const w = await (await (await dir(folder)).getFileHandle(name, { create: true })).createWritable()
  try {
    await w.write(data) // swapped in on close, so a crash keeps the old file
    await w.close()
  } catch (e) {
    await w.abort().catch(() => {})
    throw e
  }
}
export const readFile = async (folder: string, name: string) => (await (await dir(folder)).getFileHandle(name)).getFile()
export const removeFile = async (folder: string, name: string) => (await dir(folder)).removeEntry(name).catch(() => {})
export const createFile = async (folder: string, name: string) => (await dir(folder)).getFileHandle(name, { create: true })

let chain: Promise<unknown> = Promise.resolve()
export function saveProject(p: Project) {
  p.updated = Date.now()
  const json = JSON.stringify(p)
  const run = chain.then(() => writeFile('projects', p.id + '.json', json))
  chain = run.catch(() => {})
  return run
}

export async function listProjects(): Promise<Project[]> {
  await chain // a file being swapped in cannot be read
  const out: Project[] = []
  for await (const name of (await dir('projects')).keys()) {
    if (!name.endsWith('.json')) continue
    try { out.push(JSON.parse(await (await readFile('projects', name)).text())) } catch { console.warn('unreadable project', name) }
  }
  return out.sort((a, b) => b.updated - a.updated)
}

export async function deleteProject(p: Project) {
  await chain
  await removeFile('projects', p.id + '.json')
  for (const m of p.media) { await removeFile('media', m.id); await removeFile('media', `${m.id}.depth`) }
}

export type Template = { name: string; recipe: Recipe }
export const loadTemplates = (): Template[] => JSON.parse(localStorage.getItem('templates') ?? '[]')
export const saveTemplates = (t: Template[]) => localStorage.setItem('templates', JSON.stringify(t))
