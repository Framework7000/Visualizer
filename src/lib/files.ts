// Saved programs, shown on the Files page.
export type FolderColor = 'purple' | 'cyan' | 'green' | 'red' | 'amber' | 'white'

export interface SavedFile {
  id: string
  name: string
  language: 'python' | 'learn' | 'java'
  code: string
  starred?: boolean
  color?: FolderColor
}

export const FILES_KEY = 'gradenext_user_files'

export function saveFile(name: string, language: SavedFile['language'], code: string, starters: SavedFile[] = []): void {
  let files = starters
  try { files = JSON.parse(localStorage.getItem(FILES_KEY) ?? 'null') ?? starters } catch { /* start fresh */ }
  const same = files.find((f) => f.name === name && f.language === language)
  const file: SavedFile = same ? { ...same, code } : { id: `file-${Date.now()}`, name, language, code, color: language === 'python' ? 'green' : language === 'java' ? 'amber' : 'purple' }
  localStorage.setItem(FILES_KEY, JSON.stringify([file, ...files.filter((f) => f !== same)]))
}
