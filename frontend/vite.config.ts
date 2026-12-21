import { defineConfig, type Connect } from 'vite'
import type { ServerResponse } from 'node:http'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'

// OBS 和普通浏览器不共享存储。只在本次前端服务运行期间保存最近一次校准。
function shareCalibration(server: { middlewares: Connect.Server }) {
  const clients = new Set<ServerResponse>()
  let latest = ''

  server.middlewares.use('/__catchface/calibration', (req, res) => {
    if (req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' })
      res.write(latest || ': connected\n\n')
      clients.add(res)
      res.on('close', () => clients.delete(res))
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
        if (!state.eyeCenter || !('profile' in state) || !('origin' in state)) {
          res.writeHead(400).end()
          return
        }
        latest = 'data: ' + JSON.stringify(state) + '\n\n'
        for (const client of clients) client.write(latest)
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
