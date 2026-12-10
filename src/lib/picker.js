// Selector de archivos de Google Drive. Solo los archivos elegidos quedan accesibles (permiso drive.file).
import { api } from './api'

let loading
function loadPicker() {
  if (window.google?.picker) return Promise.resolve()
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://apis.google.com/js/api.js'
    s.onload = () => window.gapi.load('picker', { callback: resolve, onerror: reject })
    s.onerror = () => reject(new Error('No se pudo cargar el selector de Google'))
    document.head.appendChild(s)
  })
  return loading
}

export async function pickFiles() {
  const [{ accessToken, apiKey, appId }] = await Promise.all([api('google/picker'), loadPicker()])
  const g = window.google.picker
  return new Promise((resolve) => {
    const view = new g.DocsView(g.ViewId.DOCS).setIncludeFolders(true).setSelectFolderEnabled(false).setMode(g.DocsViewMode.LIST)
    const picker = new g.PickerBuilder()
      .setTitle('Elige el archivo de Portfolio Performance y tu hoja de cartera')
      .setLocale('es')
      .addView(view)
      .enableFeature(g.Feature.MULTISELECT_ENABLED)
      .setOAuthToken(accessToken)
      .setDeveloperKey(apiKey)
      .setAppId(appId)
      .setCallback((data) => {
        if (data.action === g.Action.PICKED) {
          const docs = data.docs.map((d) => ({ id: d.id, name: d.name, mimeType: d.mimeType }))
          resolve({
            portfolio: docs.find((d) => /\.portfolio$/i.test(d.name) && !/backup/i.test(d.name)) ?? null,
            excel: docs.find((d) => d.mimeType === 'application/vnd.google-apps.spreadsheet' || /\.xlsx$/i.test(d.name)) ?? null,
            ignored: docs.filter((d) => !/\.portfolio$/i.test(d.name) && !(d.mimeType === 'application/vnd.google-apps.spreadsheet' || /\.xlsx$/i.test(d.name))),
          })
        } else if (data.action === g.Action.CANCEL) resolve(null)
      })
      .build()
    picker.setVisible(true)
  })
}
