import { useEffect, useRef, useState } from 'react'

export default function CameraPreview() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [visible, setVisible] = useState(true)
  const [points, setPoints] = useState(true)
  const [status, setStatus] = useState('连接摄像头…')

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (!visible || !ctx) return
    const controller = new AbortController()
    let timer = 0
    async function refresh() {
      const start = performance.now()
      let interval = 50
      try {
        if (document.hidden) {
          interval = 500
          return
        }
        const response = await fetch('http://127.0.0.1:5001/' + (points ? 'points' : 'camera'), {
          signal: controller.signal, cache: 'no-store',
        })
        if (response.status !== 200) throw new Error()
        const bitmap = await createImageBitmap(await response.blob())
        if (!controller.signal.aborted) {
          ctx?.drawImage(bitmap, 0, 0, 640, 480)
          const count = Number(response.headers.get('X-Landmarks'))
          setStatus(count ? (points ? count + ' 点' : '原画') : '未检测到人脸')
        }
        bitmap.close()
      } catch {
        if (!controller.signal.aborted) {
          ctx?.clearRect(0, 0, 640, 480)
          setStatus('等待摄像头…')
          interval = 900
        }
      } finally {
        if (!controller.signal.aborted) {
          timer = window.setTimeout(refresh, Math.max(0, interval - (performance.now() - start)))
        }
      }
    }
    void refresh()
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [visible, points])

  return (
    <aside className="camera-preview" aria-label="本机摄像头预览">
      {visible && <canvas ref={canvas} width={640} height={480} aria-label="镜像面捕画面" />}
      <div>
        {visible && <>
          <span>{status}</span>
          <button aria-pressed={points} onClick={() => setPoints(!points)}>描点</button>
        </>}
        <button onClick={() => setVisible(!visible)}>{visible ? '收起' : '摄像头预览'}</button>
      </div>
    </aside>
  )
}
