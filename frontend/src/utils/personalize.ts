import type { ArkitsFrame } from '../components/VrmModel'

export const poses = [
  { label: '自然睁眼看镜头，不用瞪眼', keys: [] },
  { label: '微笑，保持住', keys: ['mouthSmileLeft', 'mouthSmileRight'] },
  { label: '自然张大嘴', keys: ['jawOpen'] },
  { label: '抬起眉毛', keys: ['browInnerUp', 'browOuterUpLeft', 'browOuterUpRight'] },
  { label: '闭嘴轻轻嘟唇', keys: ['mouthPucker'] },
  { label: '闭眼保持两秒', keys: ['eyeBlinkLeft', 'eyeBlinkRight'] },
]

type Profile = {
  lipRest: number
  lipSpan: number
  channels: Record<string, { base: number, gain: number }>
  center: ArkitsFrame['head']['rotation']
}

function median(values: number[]) {
  return values.sort((a,b) => a-b)[Math.floor(values.length / 2)]
}

// 用放松帧估计零点和噪声，再用动作帧拟合各通道的正则化线性回归。
export function train(samples: ArkitsFrame[][]): Profile {
  const neutral = samples[0]
  const channels: Profile['channels'] = {}
  for (const key of Object.keys(neutral[0].blendshapes)) {
    if (key.startsWith('eyeLook')) continue
    const rest = neutral.map(f => f.blendshapes[key])
    const center = median(rest)
    const noise = median(rest.map(x => Math.abs(x - center)))
    const base = Math.min(key.startsWith('eyeBlink') ? 0.75 : 0.55, center + Math.min(0.04, noise))
    let gain = 1 / (1 - base)
    const index = poses.findIndex(p => p.keys.includes(key))
    if (index > 0) {
      const active = samples[index].map(f => f.blendshapes[key] - base)
      // 动作与噪声无法区分时保留默认增益，避免放大误识别。
      if (median(active) > Math.max(0.12, 4 * noise)) {
        const regularization = active.length * 0.003
        const xy = active.reduce((sum, x) => sum + Math.max(0, x), 0)
        const xx = active.reduce((sum, x) => sum + Math.max(0, x) ** 2, 0)
        gain = Math.min(3, Math.max(gain, (xy + regularization * gain) / (xx + regularization)))
      }
    }
    // 嘟嘴已有非线性增强，限制额外增益，避免轻微噪声触发满幅收缩。
    if (key === 'mouthPucker') gain = Math.min(gain, 1.8)
    channels[key] = { base, gain }
  }
  const angle = (axis: 'x'|'y'|'z') => median(neutral.map(f => f.head.rotation[axis]))
  const width = (frames: ArkitsFrame[]) => median(frames.map(f => f.head.lipRatio ?? 0).filter(v => v > 0)) || 0
  const lipRest = width(neutral)
  const pout = width(samples[poses.findIndex(p => p.keys.includes('mouthPucker'))])
  const shrink = lipRest && pout ? 1 - pout / lipRest : 0
  const lipSpan = shrink > 0.05 ? Math.max(0.065, Math.min(0.22, shrink - 0.025)) : 0.16
  return { channels, lipRest, lipSpan, center: { x: angle('x'), y: angle('y'), z: angle('z') } }
}

export function personalize(frame: ArkitsFrame, profile: Profile): ArkitsFrame {
  const blendshapes = { ...frame.blendshapes }
  for (const [key, { base, gain }] of Object.entries(profile.channels)) {
    blendshapes[key] = Math.min(1, Math.max(0, ((blendshapes[key] ?? 0) - base) * gain))
  }
  const { x, y, z } = frame.head.rotation
  const c = profile.center
  return { ...frame, blendshapes, head: { ...frame.head,
    rotation: { x: x - c.x, y: y - c.y, z: z - c.z } } }
}
