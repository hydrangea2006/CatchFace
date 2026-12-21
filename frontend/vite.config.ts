import { defineConfig, type Connect } from 'vite'
import type { ServerResponse } from 'node:http'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import { presets, calibrationUrl } from './src/utils/obs'

// OBS 和普通浏览器不共享存储。只在本次前端服务运行期间保存最近一次校准。
function shareCalibration(server: { middlewares: Connect.Server }) {
  const clients = new Map<ServerResponse, string>()
  let latest = ''
  let preset = 'live'
  function broadcastOutput() {
    const roles = [...clients.values()]
    if (!roles.includes('control')) preset = 'live'
    const data = JSON.stringify({ preset, connected: roles.includes('obs') })
    for (const [client, role] of clients) {
      if (role) client.write('event: output\ndata: ' + data + '\n\n')
    }
  }

  server.middlewares.use(calibrationUrl, (req, res) => {
    const params = new URL(req.url ?? '/', 'http://localhost').searchParams
    if (req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' })
      res.write(latest || ': connected\n\n')
      clients.set(res, params.get('role') ?? '')
      broadcastOutput()
      res.on('close', () => {
        clients.delete(res)
        broadcastOutput()
      })
      return
    }

    if (req.method !== 'POST' || req.headers['content-type'] !== 'application/json' ||
        req.headers.origin !== 'http://' + req.headers.host) {
      res.writeHead(403).end()
      return
    }
    let body = ''
    req.setEncoding('utf8')
    req.on('data', chunk => {
      if (res.writableEnded) return
      body += chunk
      if (body.length > 16384) res.writeHead(413).end()
    })
    req.on('end', () => {
      if (res.writableEnded) return
      try {
        const state = JSON.parse(body)
        if (params.has('output')) {
          if (typeof state.preset !== 'string' || !Object.hasOwn(presets, state.preset)) {
            res.writeHead(400).end()
            return
          }
          preset = state.preset
          broadcastOutput()
          res.writeHead(204).end()
          return
        }
        if (!state.eyeCenter || !('profile' in state) || !('origin' in state)) {
          res.writeHead(400).end()
          return
        }
        latest = 'data: ' + JSON.stringify(state) + '\n\n'
        for (const client of clients.keys()) client.write(latest)
        res.writeHead(204).end()
      } catch {
        res.writeHead(400).end()
      }
    })
  })
}

export default defineConfig({
  plugins: [
    { name: 'catchface-calibration', configureServer: shareCalibration, configurePreviewServer: shareCalibration },
    react(),
    babel({ presets: [reactCompilerPreset()] })
  ],
})
