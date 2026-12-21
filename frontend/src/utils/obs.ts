export const presets = {
  live: '真人面捕',
  loop: '循环演示',
  neutral: '自然',
  blink: '闭眼',
  smile: '微笑',
  jaw: '张嘴',
  pout: '嘟嘴',
}
export type Preset = keyof typeof presets
export type Output = { preset: Preset; connected: boolean }
export const calibrationUrl = '/__catchface/calibration'

/** 完整的 ARkit blendshapes 默认模板（52 个参数，全部为 0） */
export const blankBlendshapes: Record<string, number> = {
  eyeBlinkLeft: 0, eyeBlinkRight: 0,
  eyeLookDownLeft: 0, eyeLookDownRight: 0,
  eyeLookInLeft: 0, eyeLookInRight: 0,
  eyeLookOutLeft: 0, eyeLookOutRight: 0,
  eyeLookUpLeft: 0, eyeLookUpRight: 0,
  eyeSquintLeft: 0, eyeSquintRight: 0,
  eyeWideLeft: 0, eyeWideRight: 0,
  browDownLeft: 0, browDownRight: 0,
  browInnerUp: 0,
  browOuterUpLeft: 0, browOuterUpRight: 0,
  jawOpen: 0,
  jawForward: 0, jawLeft: 0, jawRight: 0,
  mouthClose: 0, mouthFunnel: 0, mouthPucker: 0,
  mouthLeft: 0, mouthRight: 0,
  mouthSmileLeft: 0, mouthSmileRight: 0,
  mouthFrownLeft: 0, mouthFrownRight: 0,
  mouthStretchLeft: 0, mouthStretchRight: 0,
  mouthDimpleLeft: 0, mouthDimpleRight: 0,
  mouthPressLeft: 0, mouthPressRight: 0,
  mouthRollLower: 0, mouthRollUpper: 0,
  mouthShrugLower: 0, mouthShrugUpper: 0,
  mouthUpperUpLeft: 0, mouthUpperUpRight: 0,
  mouthLowerDownLeft: 0, mouthLowerDownRight: 0,
  cheekPuff: 0, cheekSquintLeft: 0, cheekSquintRight: 0,
  noseSneerLeft: 0, noseSneerRight: 0,
  tongueOut: 0,
}
