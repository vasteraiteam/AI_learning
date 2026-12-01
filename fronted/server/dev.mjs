import { createServer as createViteServer } from 'vite'
import { createCollaborationServer } from './collaboration.mjs'

// One command, one browser origin, one persistent database for all three roles.
const app = createCollaborationServer(process.env.COLLAB_DB || 'collaboration.sqlite')
await new Promise((resolve, reject) => {
  app.server.once('error', reject)
  app.server.listen(0, '127.0.0.1', resolve)
})
const apiUrl = `http://127.0.0.1:${app.server.address().port}`
let vite
try {
  vite = await createViteServer({ server: { host: '127.0.0.1', port: Number(process.env.PORT || 5173), proxy: { '/api/v1': { target: apiUrl, changeOrigin: true } } } })
  await vite.listen()
  vite.printUrls()
  const url = vite.resolvedUrls.local[0]
  console.log(`Unified login: ${url}login\nStudent: ${url}student\nTeacher: ${url}teacher\nParent: ${url}parent\nShared API: ${apiUrl}`)
} catch (error) { await app.close(); throw error }
let closing = false
async function close() { if (closing) return; closing = true; await vite.close(); await app.close(); process.exit(0) }
process.on('SIGINT', close)
process.on('SIGTERM', close)
