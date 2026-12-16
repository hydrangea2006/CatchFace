import test from 'node:test'
import assert from 'node:assert/strict'
import { train, poses, personalize } from '../src/utils/personalize.ts'
import { computeExpressions } from '../src/utils/arkitsToExpression.ts'

const frame = (left = 0.1, right = 0.08) => ({
  head: { rotation: { x: 0.2, y: 0, z: 0 }, position: [0,0,0] },
  blendshapes: { eyeBlinkLeft: left, eyeBlinkRight: right, eyeLookInLeft: 0.15, jawOpen: 0 },
})
test('calibration centers rest, preserves gaze and independent winks', () => {
  const batches = poses.map(() => Array.from({length: 10}, () => frame()))
  batches[poses.findIndex(p => p.keys.includes('eyeBlinkLeft'))] = Array.from({length: 10}, () => frame(0.55, 0.7))
  batches[0][2] = frame(1,1)
  const profile = train(batches)
  const wink = personalize(frame(0.55), profile)
  assert.ok(wink.blendshapes.eyeBlinkLeft > 0.95)
  assert.equal(wink.blendshapes.eyeBlinkRight, 0)
  assert.equal(wink.blendshapes.eyeLookInLeft, 0.15)
  assert.equal(wink.head.rotation.x, 0)
  assert.equal(profile.channels.jawOpen.gain, 1)
})
test('derived shapes release when action ends', () => {
  const smile = computeExpressions({mouthSmileLeft: 1, mouthSmileRight: 1})
  assert.ok(smile.eye_smile_L > 0)
  assert.equal(computeExpressions({}).eye_smile_L, 0)
})

import { relativeHead, naturalFace } from '../src/utils/motion.ts'

test('head follows three axes with limits and recenters', () => {
  const origin = { rotation: {x:0.1,y:0.2,z:0}, translation:[0,0,-0.5] }
  assert.deepEqual(relativeHead(origin, origin).position, [0,0,0])
  const pose = relativeHead({...origin, translation:[0.2,-0.1,-0.2]}, origin)
  const [x,y,z] = pose.position
  assert.ok(x > 0 && x <= 0.135 && y < 0 && y >= -0.085 && z > 0 && z <= 0.18)
  assert.equal(pose.rotation.y, 0)
})

test('closed eyelid suppresses competing shapes only on that side', () => {
  const face = naturalFace({eyeBlinkLeft:1, eyeSquintLeft:0.5, eyeWideLeft:0.5, eyeWideRight:0.8})
  assert.equal(face.eyeSquintLeft, 0)
  assert.equal(face.eyeWideLeft, 0)
  assert.equal(face.eyeWideRight, 0.8)
})

import { gaze, smoothFace } from '../src/utils/motion.ts'

test('gaze stays conjugate through a wink and calibration cancels drift', () => {
  const input = {eyeBlinkLeft:1, eyeLookInLeft:1, eyeLookInRight:0.4, eyeLookOutRight:0.1}
  const output = naturalFace(input)
  assert.ok(output.eyeLookInRight > 0.35)
  assert.equal(output.eyeLookInRight, output.eyeLookOutLeft)
  assert.equal(output.eyeLookOutRight, 0)
  assert.equal(naturalFace(input, gaze(input)).eyeLookInRight, 0)
})

test('squint lowers lids, smile lifts cheeks and rounded lips reduce stretch', () => {
  const face = naturalFace({eyeSquintLeft:0.8, mouthSmileRight:0.7, mouthPucker:1, mouthStretchRight:1})
  assert.ok(face.eyeBlinkLeft > 0.15 && face.eyeBlinkLeft < 0.4)
  assert.equal(face.eyeSquintLeft, 0)
  assert.ok(face.cheekSquintRight > 0)
  assert.equal(face.mouthStretchRight, 0)
})

test('interpolation is independent of refresh rate and preserves brief blinks', () => {
  const current = { eyeBlinkLeft:0, jawOpen:0 }
  const target = { eyeBlinkLeft:1, jawOpen:1 }
  const once = smoothFace({...current},target,1/30)
  const twice = smoothFace(smoothFace({...current},target,1/60),target,1/60)
  assert.ok(once.eyeBlinkLeft > 0.96)
  assert.ok(Math.abs(once.jawOpen - twice.jawOpen) < 1e-6)
})

test('round lips share a contraction limit across speech and closed pouts', () => {
  for (const jawOpen of [0, 0.25, 0.6, 1]) {
    let previous = 0
    for (let i = 0; i <= 100; i++) {
      const face = naturalFace({mouthPucker:i/100, mouthFunnel:i/100, jawOpen})
      const inward = 13.54 * face.mouthPucker + 15.02 * face.mouthFunnel
      assert.ok(inward >= previous && inward + 4.78 * face.jawOpen < 10)
      previous = inward
    }
    assert.ok(previous > 4)
  }
})

test('closed pout favors pucker, open vowel favors funnel and both release', () => {
  const lips = {mouthPucker:0.8, mouthFunnel:0.8, mouthRollUpper:1}
  const closed = naturalFace(lips)
  const open = naturalFace({...lips, jawOpen:0.8})
  assert.ok(closed.mouthPucker > closed.mouthFunnel)
  assert.ok(open.mouthFunnel > open.mouthPucker)
  assert.ok(open.mouthRollUpper < 0.5)
  assert.equal(naturalFace({}).mouthPucker, 0)
  const relaxed = smoothFace(open, naturalFace({}), 0.15)
  assert.ok(relaxed.mouthPucker + relaxed.mouthFunnel < 0.01)
})

import { openEyeBaseline } from '../src/utils/motion.ts'

test('resting narrow eyes stay open, even after blinking during setup', () => {
  const history = [[], []]
  const track = (left, right) => naturalFace(openEyeBaseline({
    eyeBlinkLeft:left, eyeBlinkRight:right, eyeSquintLeft:0.48, eyeSquintRight:0.5
  }, history))
  for (let i=0; i<40; i++) track(i%6 ? 0.48 : 0.93, 0.35)
  assert.equal(track(0.52,0.39).eyeBlinkLeft, 0)
  const wink = track(0.93,0.35)
  assert.equal(wink.eyeBlinkLeft, 1)
  assert.equal(wink.eyeBlinkRight, 0)
  for (let i=0; i<90; i++) track(0.95,0.96)
  assert.equal(track(0.95,0.96).eyeBlinkRight, 1)
  assert.equal(track(0.48,0.35).eyeBlinkLeft, 0)
})

test('light pouts respond on the first render and remain distinct from open vowels', () => {
  const lips = naturalFace({mouthPucker:0.1})
  assert.ok(lips.mouthPucker > 0.21)
  assert.ok(smoothFace({mouthPucker:0}, lips, 1/60).mouthPucker > 0.16)
  assert.ok(naturalFace({mouthFunnel:0.2}).mouthPucker > 0.15)
  assert.equal(naturalFace({mouthFunnel:0.2, jawOpen:1}).mouthPucker, 0)
})

test('personal pout samples increase response while preserving neutral lips', () => {
  const sample = mouthPucker => ({...frame(), blendshapes:{mouthPucker}})
  const batches = poses.map(p => Array.from({length:10}, () =>
    sample(p.keys.includes('mouthPucker') ? 0.32 : 0.08)))
  const profile = train(batches)
  assert.equal(personalize(sample(0.08),profile).blendshapes.mouthPucker, 0)
  assert.ok(personalize(sample(0.18),profile).blendshapes.mouthPucker > 0.16)
})

import { detectPout } from '../src/utils/motion.ts'

test('lip contraction drives a pout even if the classifier returns zero', () => {
  const neutral = {mouthPucker:0}
  const shape = naturalFace(detectPout(neutral, 0.46, 0.5))
  assert.ok(shape.mouthPucker > 0.5)
  assert.ok(shape.mouthShrugLower > 0.2)
  assert.equal(detectPout(neutral,0.495,0.5).mouthPucker, 0)
  assert.equal(detectPout({...neutral, jawOpen:0.6},0.42,0.5).mouthPucker, 0)
  assert.equal(detectPout({...neutral, mouthSmileLeft:1},0.43,0.5).mouthPucker, 0)
  assert.equal(detectPout(neutral,undefined,0.5).mouthPucker, 0)
})

test('pout calibration uses the personal measured contraction', () => {
  const samples = poses.map(p => {
    const data = frame()
    data.head.lipRatio = p.keys.includes('mouthPucker') ? 0.45 : 0.5
    return [data]
  })
  const profile = train(samples)
  assert.ok(Math.abs(profile.lipSpan - 0.075) < 0.001)
})

import { avatarPout, roundVowel } from '../src/utils/motion.ts'

test('closed pout and open O select distinct avatar shapes', () => {
  const lips = {mouthPucker:1, mouthFunnel:0.4}
  const closed = avatarPout({...naturalFace(lips), roundVowel:roundVowel(lips,0,0.39,0.5)})
  assert.ok(closed['facial1.mouth_neko'] > 0.3)
  assert.ok(closed['facial1.mouth_O'] < 0.1)
  const open = {jawOpen:0.45, mouthFunnel:0.36}
  const vowel = avatarPout({...naturalFace(open), roundVowel:roundVowel(open,0.36,0.39,0.5)})
  assert.ok(vowel['facial1.mouth_O'] > 0.9)
  assert.equal(vowel.jawOpen, 0)
  assert.equal(vowel.mouthFunnel, 0)
  assert.equal(vowel['facial1.mouth_neko'], 0)
  assert.equal(avatarPout({})['facial1.mouth_O'], 0)
})

test('lip geometry detects O without model scores while wide A stays open', () => {
  assert.equal(roundVowel({},0.4,0.38,0.5),1)
  assert.equal(roundVowel({jawOpen:0.7},0.4,0.5,0.5),0)
  assert.equal(roundVowel({mouthFunnel:1},0,0.35,0.5),0)
})
