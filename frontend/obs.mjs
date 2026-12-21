import { execFileSync, spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import { createServer } from 'vite'

const root = fileURLToPath(new URL('../', import.meta.url))
const python = join(root, '.venv', 'Scripts', 'python.exe')
const obs = join(process.env.ProgramFiles, 'obs-studio', 'bin', '64bit', 'obs64.exe')
const site = 'http://localhost:5173'
const health = 'http://127.0.0.1:5000/health'
const children = new Set()
let vite

async function available(url, check, headers = {}) {
  try {
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(1500) })
    return await check(response)
  } catch {
    return false
  }
}

function startPython(args) {
  const child = spawn(python, ['-u', ...args], { cwd: root, stdio: 'inherit' })
  child.on('error', error => console.error(error.message))
  children.add(child)
  child.once('exit', () => children.delete(child))
  return child
}

// Windows 上虚拟环境的 python.exe 可能会再启动一个解释器。
function stopChildren() {
  for (const child of children) {
    if (!child.pid || child.exitCode !== null) continue
    try {
      execFileSync('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
    } catch {
      console.warn('请检查采集或转发进程是否已退出', child.pid)
    }
  }
  children.clear()
}

async function start() {
  if (!existsSync(obs)) throw new Error('找不到 OBS，预期路径为 ' + obs)
  if (!existsSync(python)) throw new Error('请先在项目根目录配置 .venv')
  const running = execFileSync('tasklist.exe', ['/FI', 'IMAGENAME eq obs64.exe', '/NH'])
  if (running.toString().toLowerCase().includes('obs64.exe')) {
    throw new Error('OBS 已运行。请先退出 OBS，再双击 CatchFace OBS.cmd。')
  }

  const healthy = () => available(health, async response => (await response.json()).status === 'ok')
  if (!await healthy()) {
    const server = startPython(['-c', [
      'from Flask_server.app import app,socketio',
      'socketio.server.eio.logger.disabled=True',
      'socketio.server.logger.disabled=True',
      "socketio.run(app,host='127.0.0.1',port=5000,debug=False)",
    ].join('; ')])
    const deadline = Date.now() + 20000
    while (!await healthy()) {
      if (server.exitCode !== null || !server.pid || Date.now() >= deadline) {
        throw new Error('面捕服务启动失败，请检查 5000 端口和 Python 环境。')
      }
      await delay(250)
    }
  }

  if (!await available(site + '/__catchface/calibration', response => {
    response.body?.cancel()
    return response.headers.get('content-type')?.startsWith('text/event-stream')
  })) {
    vite = await createServer({ server: { host: 'localhost', port: 5173, strictPort: true, open: false } })
    await vite.listen()
  }
  const camera = await available('http://127.0.0.1:5001/camera', response => {
    response.body?.cancel()
    return response.headers.has('x-landmarks')
  }, { Origin: site })
  if (!camera) {
    const capture = startPython(['visual_Algorithm/visual.py'])
    capture.on('exit', () => console.log('采集端已停止，调试台仍可测试模拟表情。'))
  }
  console.log('调试台', site + '/obs-control')
  console.log('请保留本窗口，退出 OBS 后会自动停止本次启动的服务。')
  await new Promise((resolve, reject) => {
    const app = spawn(obs, ['--scene', 'CatchFace', '--startvirtualcam'], {
      cwd: dirname(obs), stdio: 'ignore',
    })
    app.once('error', reject)
    app.once('exit', code => {
      if (code) reject(new Error('OBS 异常退出，退出码 ' + code))
      else resolve()
    })
  })
}

process.on('exit', stopChildren)
process.on('SIGINT', () => process.exit(0))
try {
  await start()
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
} finally {
  stopChildren()
  await vite?.close()
}
