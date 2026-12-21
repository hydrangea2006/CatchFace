// src/components/LocalArkitsSimulator.tsx
// 本地 ARkit 模拟数据源——无需后端即可测试表情驱动效果
// 交叉淡入淡出：表情之间平滑过渡，无"闪回"/"闪现"间隙
import React, { useEffect, useRef } from 'react';
import type { ArkitsFrame } from './VrmModel';
import { blankBlendshapes, type Preset } from '../utils/obs';

interface Props {
  frameRef: React.RefObject<ArkitsFrame | null>;
  enabled: boolean;
  preset?: Preset;
}

/** 表情预设 */
const EXPRESSION_PRESETS: Array<{ name: string; bs: Record<string, number> }> = [
  {
    name: '😐 默认',
    bs: {},
  },
  {
    name: '😉 双眼紧闭',
    bs: { eyeBlinkLeft: 1.0, eyeBlinkRight: 1.0 },
  },
  {
    name: '😮 大张嘴',
    bs: { jawOpen: 1.0, mouthFunnel: 0.3 },
  },
  {
    name: '😊 大笑',
    bs: {
      mouthSmileLeft: 1.0, mouthSmileRight: 1.0,
      mouthDimpleLeft: 0.5, mouthDimpleRight: 0.5,
      cheekSquintLeft: 0.4, cheekSquintRight: 0.4,
      eyeBlinkLeft: 0.2, eyeBlinkRight: 0.2,
    },
  },
  {
    name: '😡 生气',
    bs: {
      browDownLeft: 1.0, browDownRight: 1.0,
      eyeBlinkLeft: 0.3, eyeBlinkRight: 0.3,
      mouthPressLeft: 0.6, mouthPressRight: 0.6,
    },
  },
  {
    name: '😢 伤心',
    bs: {
      browInnerUp: 0.9,
      eyeBlinkLeft: 0.4, eyeBlinkRight: 0.4,
      mouthPressLeft: 0.5, mouthPressRight: 0.5,
    },
  },
  {
    name: '😲 惊讶',
    bs: {
      eyeWideLeft: 1.0, eyeWideRight: 1.0,
      jawOpen: 0.7,
    },
  },
  {
    name: '😗 噘嘴嘟嘟',
    bs: { mouthPucker: 1.0, jawOpen: 0.15 },
  },
  {
    name: '😴 疲惫',
    bs: {
      browInnerUp: 0.6,
      eyeBlinkLeft: 0.6, eyeBlinkRight: 0.6,
      mouthPressLeft: 0.4, mouthPressRight: 0.4,
    },
  },
  {
    name: '😒 嫌弃眼',
    bs: {
      eyeBlinkLeft: 0.5, eyeBlinkRight: 0.5,
    },
  },
  {
    name: '🐡 鼓脸',
    bs: { cheekPuff: 1.0 },
  },
];

const HOLD_DURATION = 2000;      // 表情稳定保持 ms
const TRANSITION_DURATION = 600;  // 淡入淡出过渡 ms

const LocalArkitsSimulator: React.FC<Props> = ({ frameRef, enabled, preset }) => {
  const frameIdRef = useRef<number>(0);

  useEffect(() => {
    if (!enabled) return;

    if (preset && preset !== 'live' && preset !== 'loop') {
      const index = { neutral: 0, blink: 1, jaw: 2, smile: 3, pout: 7 }[preset];
      frameRef.current = {
        timestamp: Date.now(),
        head: { rotation: { x: 0, y: 0, z: 0 }, position: [0, 0, 0] },
        blendshapes: { ...blankBlendshapes, ...EXPRESSION_PRESETS[index].bs },
      };
      return () => { frameRef.current = null; };
    }

    const start = performance.now();
    const duration = HOLD_DURATION + TRANSITION_DURATION;

    const loop = (now: number) => {
      // 调试台与 OBS 共用系统时钟，切换标签页或重连后仍显示同一表情。
      const elapsed = preset === 'loop' ? Date.now() : Math.max(0, now - start);
      const step = Math.floor(elapsed / duration);
      const currentIndex = step % EXPRESSION_PRESETS.length;
      const previous = Math.max(0, step - 1) % EXPRESSION_PRESETS.length;
      const stableBs = EXPRESSION_PRESETS[previous].bs;
      const reElapsed = elapsed % duration;
      const currPreset = EXPRESSION_PRESETS[currentIndex];
      const bs = { ...blankBlendshapes };

      if (reElapsed < TRANSITION_DURATION) {
        // ── 过渡阶段：从 stableBs lerp 到 currPreset ──
        const t = Math.min(reElapsed / TRANSITION_DURATION, 1);
        // easeOutCubic：开头快、结尾缓
        const easedT = 1 - Math.pow(1 - t, 3);

        for (const key of Object.keys(bs)) {
          const from = stableBs[key] || 0;
          const to = currPreset.bs[key] || 0;
          bs[key] = from + (to - from) * easedT;
        }

      } else {
        // ── 稳定阶段：直接输出目标值 ──
        for (const [key, value] of Object.entries(currPreset.bs)) {
          bs[key] = value;
        }
      }

      frameRef.current = {
        timestamp: Date.now(),
        head: { rotation: { x: 0, y: 0, z: 0 }, position: [0, 0, 0] },
        blendshapes: bs,
      };

      frameIdRef.current = requestAnimationFrame(loop);
    };

    frameIdRef.current = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(frameIdRef.current);
      frameRef.current = null;
      console.log('[LocalArkitsSimulator] ⏹ 已停止');
    };
  }, [enabled, frameRef, preset]);

  if (preset) return null;

  return (
    <div
      style={{
        position: 'absolute',
        top: 10,
        left: 10,
        background: '#000000cc',
        color: '#4caf50',
        padding: '8px 14px',
        borderRadius: 8,
        fontSize: '0.82em',
        fontFamily: '"SF Mono", Consolas, monospace',
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        lineHeight: 1.4,
      }}
    >
      <span
        style={{
          display: 'inline-block',
          width: 10,
          height: 10,
          borderRadius: '50%',
          background: '#4caf50',
          animation: 'pulse 1.5s infinite',
          flexShrink: 0,
        }}
      />
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <span style={{ fontWeight: 600 }}>🧪 本地模拟模式</span>
        <span style={{ color: '#aaa', fontSize: '0.9em' }}>
          循环: 默认→眨眼→张嘴→大笑→生气→伤心→惊讶→噘嘴→疲惫→嫌弃→鼓脸
        </span>
      </div>
    </div>
  );
};

export default LocalArkitsSimulator;
