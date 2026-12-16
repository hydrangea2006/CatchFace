import type { HeadPose } from '../components/VrmModel'

function bounded(value: number, limit: number, dead = 0) {
  const magnitude = Math.max(0, Math.abs(value) - dead)
  return Math.sign(value) * limit * Math.tanh(magnitude / limit)
}

// 镜像相机的右、上、近分别为正。弱化深度抖动，限制位移以免越出画面。
export function relativeHead(head: HeadPose, origin: HeadPose): HeadPose {
  const t = head.translation
  const o = origin.translation
  const position = t && o ? [
    bounded((t[0] - o[0]) * 0.85, 0.135, 0.002),
    bounded((t[1] - o[1]) * 0.8, 0.085, 0.002),
    bounded((t[2] - o[2]) * 0.75, 0.18, 0.006),
  ] : [0, 0, 0]
  const r = head.rotation
  const c = origin.rotation
  return { position, rotation: {
    x: bounded(r.x - c.x, 0.72),
    y: bounded(r.y - c.y, 1.1),
    z: bounded(r.z - c.z, 0.78),
  } }
}

function unit(x: number) {
  return Math.max(0, Math.min(1, x))
}

// 双眼共享视线方向，闭眼时由另一只眼提供方向。先消除相反通道的公共偏差。
export function gaze(b: Record<string, number>) {
  const left = (1 - (b.eyeBlinkLeft ?? 0)) ** 2
  const right = (1 - (b.eyeBlinkRight ?? 0)) ** 2
  const total = Math.max(0.001, left + right)
  return {
    x: (left * ((b.eyeLookOutLeft ?? 0) - (b.eyeLookInLeft ?? 0))
      + right * ((b.eyeLookInRight ?? 0) - (b.eyeLookOutRight ?? 0))) / total,
    y: (left * ((b.eyeLookUpLeft ?? 0) - (b.eyeLookDownLeft ?? 0))
      + right * ((b.eyeLookUpRight ?? 0) - (b.eyeLookDownRight ?? 0))) / total,
  }
}

// avatar.vrm 在同一侧唇角附近，嘟嘴和圆唇最多分别内移 13.54、15.02 mm。
// 共享收缩量，按开口程度分配给两个形变，避免唇角越过中线。
function shapeMouth(face: Record<string, number>) {
  const jaw = unit(face.jawOpen ?? 0)
  face.jawOpen = jaw * (1 + 0.24 * (1 - jaw))
  face.mouthClose = Math.min(face.mouthClose ?? 0, face.jawOpen)
  const gap = face.jawOpen - face.mouthClose
  const pucker = unit(face.mouthPucker ?? 0)
  const funnel = unit(face.mouthFunnel ?? 0)
  const round = pucker + funnel - pucker * funnel
  // 闭唇时，模型有时只识别到 funnel。将一部分转给前突动作。
  const pout = (1 - gap) ** 2
  const closedWeight = pucker * (1 - 0.65 * gap) + 0.55 * pout * funnel
  const openWeight = funnel * (0.55 + 0.85 * gap)
  const total = closedWeight + openWeight
  // 张嘴本身也会收窄嘴角。保留轻微圆唇，强动作逐渐压缩。
  const inward = (7.2 - 2.4 * gap + 2.6 * pout) * Math.tanh((1.45 + 3.25 * pout) * round)
  face.mouthPucker = total ? inward * (closedWeight / total) / 13.54 : 0
  face.mouthFunnel = total ? inward * (openWeight / total) / 15.02 : 0

  for (const lip of ['Upper', 'Lower']) {
    // 利用模型的上下唇前突形变，避免继续挤压嘴角。
    const shrug = 'mouthShrug' + lip
    face[shrug] = Math.max(face[shrug] ?? 0, 0.45 * face.mouthPucker * pout)
    const key = 'mouthRoll' + lip
    face[key] = (face[key] ?? 0) * (1 - 0.65 * round)
  }
  for (const side of ['Left', 'Right']) {
    const key = 'mouthPress' + side
    face[key] = (face[key] ?? 0) * (1 - 0.55 * round)
  }
  return round
}

// 未做完整校准时，取最初 36 个有效样本的低分位，避免眨眼污染睁眼基线。
// 固定样本量后停止学习，长时间闭眼也不会被重新定义成睁眼。
export function openEyeBaseline(input: Record<string, number>, samples: number[][]) {
  const result = { ...input }
  for (const [i, side] of ['Left', 'Right'].entries()) {
    const key = 'eyeBlink' + side
    const score = input[key] ?? 0
    const history = samples[i]
    if (history.length < 36 && score < 0.72) {
      history.push(score)
      history.sort((a, b) => a - b)
    }
    const base = Math.min(0.58, history[Math.floor(history.length * 0.25)] ?? 0)
    result[key] = unit((score - base) / (1 - base))
  }
  return result
}

export function naturalFace(input: Record<string, number>, center = { x: 0, y: 0 }) {
  const face = { ...input }
  const look = gaze(input)
  const x = bounded((look.x - center.x) * 1.65, 0.93, 0.018)
  const y = bounded((look.y - center.y) * 1.85, 0.95, 0.025)
  const round = shapeMouth(face)
  for (const side of ['Left', 'Right']) {
    const smile = (input['mouthSmile' + side] ?? 0) * (1 - 0.55 * round)
    face['mouthSmile' + side] = smile * (1 + 0.32 * (1 - smile))
    face['mouthStretch' + side] = (input['mouthStretch' + side] ?? 0) * (1 - round)
    face['cheekSquint' + side] = Math.max(input['cheekSquint' + side] ?? 0, smile * 0.52)
    // avatar.vrm 的 eyeSquint 会抬高上眼睑。借用少量闭眼形变表现眯眼。
    const squint = unit(((input['eyeSquint' + side] ?? 0) - 0.52) / 0.38)
    const wide = input['eyeWide' + side] ?? 0
    const progress = unit(((input['eyeBlink' + side] ?? 0) - 0.12) / 0.68)
    const blink = progress * progress * (3 - 2 * progress)
    const lid = (0.22 * squint + 0.07 * smile + 0.055 * Math.max(0, -y)) * (1 - wide)
    const closed = blink + (1 - blink) * lid
    face['eyeBlink' + side] = closed
    face['eyeWide' + side] = Math.max(wide, 0.10 * (1 - squint)) * (1 - closed)
    face['eyeSquint' + side] = 0
    const horizontal = side === 'Left' ? x : -x
    face['eyeLookOut' + side] = Math.max(0, horizontal)
    face['eyeLookIn' + side] = Math.max(0, -horizontal)
    face['eyeLookUp' + side] = Math.max(0, y)
    face['eyeLookDown' + side] = Math.max(0, -y)
  }
  return face
}

// 摄像头帧之间按渲染时间插值。闭眼快、睁眼略缓，眉毛和脸颊较柔和。
export function smoothFace(current: Record<string, number>, target: Record<string, number>, dt: number) {
  for (const key of Object.keys(current)) {
    if (!(key in target)) delete current[key]
  }
  for (const [key, value] of Object.entries(target)) {
    const prev = current[key] ?? value
    const tau = key.startsWith('eyeBlink') ? (value > prev ? 0.009 : 0.018)
      : key.startsWith('eyeLook') ? 0.024
      : key === 'mouthPucker' || key === 'mouthFunnel' ? (value > prev ? 0.012 : 0.025)
      : key === 'roundVowel' ? 0.024
      : key === 'mouthClose' || key.startsWith('jaw') ? 0.014
      : key.startsWith('mouth') ? 0.024 : 0.038
    current[key] = value + (prev - value) * Math.exp(-dt / tau)
  }
  return current
}

// 闭嘴收唇时，即使分类器分数很低，也可以从嘴角距离的缩短估计嘟嘴。
export function detectPout(face: Record<string, number>, ratio: number | undefined,
  rest: number, span = 0.16) {
  if (!ratio || !rest) return face
  const shrink = 1 - ratio / rest
  const gap = unit((face.jawOpen ?? 0) - (face.mouthClose ?? 0))
  const smile = Math.max(face.mouthSmileLeft ?? 0, face.mouthSmileRight ?? 0)
  const strength = unit((shrink - 0.025) / span) * (1 - unit(gap * 2.5)) * (1 - smile)
  return { ...face, mouthPucker: Math.max(face.mouthPucker ?? 0, strength * 0.68) }
}

// 用内唇开口与嘴角收窄判断圆口。单独张大嘴时保留原本的 A 形。
export function roundVowel(face: Record<string, number>, opening?: number, width?: number, rest?: number) {
  const gap = opening ?? Math.max(0, (face.jawOpen ?? 0) - (face.mouthClose ?? 0))
  const narrow = rest && width ? unit((1 - width / rest - 0.045) / 0.14) : 0
  const rounded = Math.max(narrow, unit((face.mouthFunnel ?? 0) * 2.4),
    unit((face.mouthPucker ?? 0) * 1.8))
  const smile = Math.max(face.mouthSmileLeft ?? 0, face.mouthSmileRight ?? 0)
  return unit((gap - 0.045) / 0.27) * rounded * (1 - smile)
}

// 这个模型默认嘴角上扬，单独收窄时正面仍像微笑。
// 将部分横向收缩换成唇峰、浅开口和嘴角弧度；说话时释放预设。
export function avatarPout(input: Record<string, number>) {
  const face = { ...input }
  const pucker = input.mouthPucker ?? 0
  const gap = unit((input.jawOpen ?? 0) - (input.mouthClose ?? 0))
  const vowel = unit(input.roundVowel ?? 0)
  const strength = (1 - vowel) * unit((pucker - 0.035) / 0.61) * (1 - unit(gap / 0.38))
  face.mouthPucker = pucker * (1 - 0.24 * strength)
  // O 预设自身包含开口和收唇，淡出重复的下颌与唇部形变。
  for (const key of ['jawOpen', 'mouthClose', 'mouthPucker', 'mouthFunnel', 'mouthShrugUpper', 'mouthShrugLower']) {
    face[key] = (face[key] ?? 0) * (1 - vowel)
  }
  face['facial1.mouth_O'] = 0.09 * strength + 0.93 * vowel
  face['facial1.mouth_neko'] = 0.65 * strength
  for (const side of ['Left', 'Right']) {
    const frown = 'mouthFrown' + side
    const smile = 'mouthSmile' + side
    face[frown] = Math.max(face[frown] ?? 0, 0.48 * strength)
    face[smile] = (face[smile] ?? 0) * (1 - strength) * (1 - vowel)
  }
  return face
}
