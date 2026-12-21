import { useEffect, useState, type ReactNode } from 'react'
import { calibrationUrl, presets, type Output, type Preset } from '../utils/obs'
import CameraPreview from './CameraPreview'
import './ObsControl.css'

interface Props {
  stage: ReactNode
  output: Output
  children: ReactNode
}

export default function ObsControl({ stage, output, children }: Props) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(false)
  useEffect(() => { document.title = 'CatchFace · OBS 调试台' }, [])

  async function select(preset: Preset) {
    setPending(true)
    try {
      const response = await fetch(calibrationUrl + '?output', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ preset }),
      })
      setError(response.status !== 204)
    } catch {
      setError(true)
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="studio">
      <header>
        <h1>CatchFace <span>/</span> OBS 调试台</h1>
        <span className="source-status" data-connected={output.connected}>
          {output.connected ? 'OBS 浏览器源已连接' : '等待 OBS 浏览器源'}
        </span>
      </header>
      <div className="studio-grid">
        <section>
          <div className="stage">{stage}</div>
          <div className="stage-caption">
            <strong>角色预览 · {presets[output.preset]}</strong>
            <a href="/?obs=1" target="_blank" rel="noreferrer">打开纯净画面 ↗</a>
          </div>
          <h2>测试 OBS 输出</h2>
          <div className="preset-list">
            {(Object.keys(presets) as Preset[]).map(key =>
              <button key={key} disabled={pending} aria-pressed={output.preset === key}
                onClick={() => select(key)}>{presets[key]}</button>)}
          </div>
          <p>测试表情会同步到 OBS。选择「真人面捕」或关闭所有调试台即可结束测试。</p>
          {error && <p role="alert">切换失败，请检查前端服务后重试。</p>}
        </section>
        <section className="monitor">
          <h2>摄像头预览</h2>
          <CameraPreview />
          <h2>面捕校准</h2>
          {children}
          <p>{output.preset !== 'live' ? '切回真人面捕后可校准。' : '请正对镜头，检测到人脸后即可回中或校准。'}</p>
        </section>
      </div>
    </main>
  )
}
