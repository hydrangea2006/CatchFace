// src/components/ArkitsDriver.tsx
// ARkit 面部数据驱动组件
// - 通过 WebSocket (socket.io) 接收后端推送的 blendshapes + 头部姿态
// - 将数据写入共享 ref，供 VrmModel 每帧消费
// - 显示连接状态
import React, { useEffect, useRef, useState } from 'react';
import { roundVowel, detectPout, relativeHead, naturalFace, gaze, openEyeBaseline } from '../utils/motion';
import { train, poses, personalize } from '../utils/personalize';
import { io, Socket } from 'socket.io-client';
import type { ArkitsFrame } from './VrmModel';

import { blankBlendshapes, calibrationUrl, type Output } from '../utils/obs';

const neutralFrame: ArkitsFrame = {
  timestamp: 0,
  head: { rotation: { x: 0, y: 0, z: 0 }, position: [0, 0, 0] },
  blendshapes: { ...blankBlendshapes, roundVowel: 0 },
};
type Calibration = {
  origin: ArkitsFrame['head'] | null;
  eyeCenter: { x: number; y: number };
  profile: ReturnType<typeof train> | null;
};

interface Props {
  role?: 'control' | 'obs' | 'preview';
  onOutput?: (output: Output) => void;
  testing?: boolean;
  hideControls?: boolean;
  /** 后端 WebSocket 地址，例如 "http://localhost:5000" */
  serverUrl: string;
  /** 共享引用：ArkitsDriver 写入 → VrmModel useFrame 读取 */
  frameRef: React.RefObject<ArkitsFrame | null>;
}

const ArkitsDriver: React.FC<Props> = ({ serverUrl, frameRef, hideControls, role, onOutput, testing }) => {
  const [status, setStatus] = useState<'connecting' | 'connected' | 'disconnected'>('connecting');
  const recenter = useRef(false);
  const pending = useRef(Promise.resolve());
  const [syncError, setSyncError] = useState(false);

  const lipSamples = useRef<number[]>([]);
  const eyeSamples = useRef<number[][]>([[], []]);
  const eyeCenter = useRef({ x: 0, y: 0 });
  const origin = useRef<ArkitsFrame['head'] | null>(null);
  const profile = useRef<ReturnType<typeof train> | null>(null);
  const session = useRef<{ step: number, start: number, samples: ArkitsFrame[][] } | null>(null);
  const [hint, setHint] = useState('');
  const [fps, setFps] = useState(0);
  const [training, setTraining] = useState(false);

  function publishCalibration() {
    const state: Calibration = {
      origin: origin.current, eyeCenter: eyeCenter.current, profile: profile.current,
    };
    pending.current = pending.current.then(async () => {
      const response = await fetch(calibrationUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(state),
      });
      setSyncError(response.status !== 204);
    }).catch(() => setSyncError(true));
  }

  function toggleTraining() {
    if (session.current) {
      session.current = null;
      setTraining(false);
      setHint(profile.current ? '已校准' : '');
      return;
    }
    session.current = { step: 0, start: performance.now(), samples: poses.map(() => []) };
    setTraining(true);
    setHint('1/' + poses.length + ' ' + poses[0].label);
  }

  useEffect(() => {
    const socket: Socket = io(serverUrl, {
      transports: ['websocket'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
    });

    if (role) frameRef.current = neutralFrame;
    const updates = new EventSource(role ? calibrationUrl + '?role=' + role : calibrationUrl);
    if (onOutput) {
      updates.addEventListener('output', event => {
        const output: Output = JSON.parse(event.data);
        if (output.preset !== 'live' && session.current) {
          session.current = null;
          setTraining(false);
          setHint(profile.current ? '已校准' : '');
        }
        onOutput(output);
      });
    }
    updates.onmessage = event => {
      const state: Calibration = JSON.parse(event.data);
      origin.current = state.origin;
      eyeCenter.current = state.eyeCenter;
      profile.current = state.profile;
      eyeSamples.current = [[], []];
      lipSamples.current = [];
      if (!session.current) setHint(state.profile ? '已校准' : '');
    };
    updates.onerror = () => {
      setSyncError(true);
      onOutput?.({ connected: false, preset: 'live' });
    };
    updates.onopen = () => setSyncError(false);

    socket.on('connect', () => {
      console.log('[ArkitsDriver] 已连接:', serverUrl);
      setStatus('connected');
    });

    let count = 0;
    let last = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      if (role && !count) frameRef.current = neutralFrame;
      setFps(Math.round(count * 1000 / (now - last)));
      count = 0;
      last = now;
      if (session.current && now - session.current.start > 4500) {
        session.current = null;
        setTraining(false);
        setHint('采样不足，请正对镜头重试');
      }
    }, 1000);

    socket.on('face_data', (data: ArkitsFrame) => {
      count++;
      if (recenter.current || !origin.current || Boolean(origin.current.translation) !== Boolean(data.head.translation)) {
        origin.current = data.head;
        eyeSamples.current = [[], []];
        lipSamples.current = [];
        if (recenter.current) {
          recenter.current = false;
          publishCalibration();
        }
      }
      const run = session.current;
      if (run) {
        const now = performance.now();
        const elapsed = now - run.start;
        // 留出动作切换时间，只学习保持阶段。
        const frames = run.samples[run.step];
        if (elapsed >= 900) frames.push(data);
        if (elapsed >= 2000 && frames.length >= 6) {
          run.step++;
          run.start = now;
          if (run.step === poses.length) {
            profile.current = train(run.samples);
            const rest = run.samples[0];
            const looks = rest.map(f => gaze(f.blendshapes));
            const mid = (axis: 'x' | 'y') => looks.map(v => v[axis]).sort((a,b) => a-b)[Math.floor(looks.length / 2)];
            eyeCenter.current = { x: mid('x'), y: mid('y') };
            origin.current = { ...rest[Math.floor(rest.length / 2)].head, rotation: profile.current.center };
            publishCalibration();
            session.current = null;
            setTraining(false);
            setHint('已校准');
          } else {
            setHint((run.step + 1) + '/' + poses.length + ' ' + poses[run.step].label);
          }
        }
      }
      const face = profile.current ? personalize(data, profile.current).blendshapes
        : openEyeBaseline(data.blendshapes, eyeSamples.current);
      const ratio = data.head.lipRatio;
      const samples = lipSamples.current;
      if (ratio && samples.length < 36 && (face.jawOpen ?? 0) < 0.18 &&
          Math.max(face.mouthSmileLeft, face.mouthSmileRight, face.mouthPucker) < 0.3) {
        samples.push(ratio);
        samples.sort((a, b) => a - b);
      }
      const rest = profile.current?.lipRest || samples[Math.floor(samples.length / 2)];
      const combined = detectPout(face, ratio, rest, profile.current?.lipSpan);
      frameRef.current = {
        timestamp: data.timestamp,
        head: relativeHead(data.head, origin.current),
        blendshapes: {
          ...naturalFace(combined, eyeCenter.current),
          roundVowel: roundVowel(face, data.head.lipOpening, ratio, rest),
        },
      };
    });

    socket.on('disconnect', (reason) => {
      console.warn('[ArkitsDriver] 断开:', reason);
      setStatus('disconnected');
    });

    socket.on('connect_error', (err) => {
      console.error('[ArkitsDriver] 连接错误:', err.message);
      setStatus('disconnected');
    });

    return () => {
      updates.close();
      window.clearInterval(timer);
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, [serverUrl, frameRef, role, onOutput]);

  if (hideControls) return null;

  return (
    <div
      className="face-controls"
      style={{
        position: 'absolute',
        top: 10,
        right: 10,
        background: '#000000aa',
        color: '#fff',
        padding: '6px 12px',
        borderRadius: 6,
        fontSize: '0.8em',
        fontFamily: 'sans-serif',
        display: 'flex',
        alignItems: 'center',
        gap: 6,
      }}
    >
      <span
        style={{
          display: 'inline-block',
          width: 8,
          height: 8,
          borderRadius: '50%',
          background:
            status === 'connected'
              ? '#4caf50'
              : status === 'connecting'
                ? '#ff9800'
                : '#f44336',
        }}
      />
      {status === 'connected'
        ? (fps ? '面捕 ' + fps + ' FPS' : '等待人脸')
        : status === 'connecting'
          ? '连接中...'
          : '未连接'}
      <strong aria-live="polite">{hint}</strong>
      {syncError && <span role="alert">校准同步失败</span>}
      <button disabled={testing || training || !fps} onClick={() => { recenter.current = true; }}>头部回中</button>
      <button disabled={!training && (testing || !fps)} onClick={toggleTraining}>
        {training ? '取消' : '个人校准'}
      </button>
      {!training && hint && <button onClick={() => {
        eyeCenter.current = { x: 0, y: 0 };
        eyeSamples.current = [[], []];
        lipSamples.current = [];
        profile.current = null;
        publishCalibration();
        setHint('');
      }}>重置</button>}
    </div>
  );
};

export default ArkitsDriver;
