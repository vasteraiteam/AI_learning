import { createCollaborationServer } from './collaboration.mjs'

const port = Number(process.env.COLLAB_PORT || 8787)
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid COLLAB_PORT')
const { server } = createCollaborationServer(process.env.COLLAB_DB || 'collaboration.sqlite')
server.listen(port, '127.0.0.1', () => console.log(`Collaboration development API: http://127.0.0.1:${port}`))
