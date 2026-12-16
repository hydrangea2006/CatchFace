"""低延迟表情驱动，使用采集时间计算滤波间隔。"""
import math
import time

from arkit_solver import ARKIT_KEYS, solve_head_rotation
from oefilter import oefilter


class ExpressionTracker:
    def __init__(self, sensitivity=1.35):
        self.sensitivity = sensitivity
        self.last_ms = None
        self.values = {}
        self.head_filters = {}

    def update(self, points, categories, timestamp_ms):
        dt = 0 if self.last_ms is None else (timestamp_ms - self.last_ms) / 1000
        self.last_ms = timestamp_ms
        if not 0 < dt <= 0.25:
            self.values.clear()
            self.head_filters = {i: oefilter(2.5, 12, 2) for i in (21, 251, 397, 172)}
            dt = 1 / 30

        mesh = {}
        for i, smooth in self.head_filters.items():
            point = points[i]
            mesh[i] = smooth(point.x, point.y, point.z, dt)
        pose = solve_head_rotation(mesh)

        scores = {c.category_name: float(c.score) for c in categories}
        for key in ARKIT_KEYS:
            score = scores.get(key, 0.0)
            # 保留大动作的动态范围，主要增强轻微表情。视线方向保持原比例。
            if key.startswith(("eyeBlink", "mouthSmile", "brow")) or key == "jawOpen":
                score = max(0, (score - 0.01) / 0.99)
                score *= 1 + (self.sensitivity - 1) * (1 - score)
            target = min(1.0, max(0.0, score))
            previous = self.values.get(key, target)
            # 小波动慢跟随，大幅变化快速跟随，尤其是短暂眨眼。
            speed = min(1.0, abs(target - previous) / 0.15)
            fast_tau = 0.008 if key.startswith("eyeBlink") else 0.016
            tau = 0.065 + speed * (fast_tau - 0.065)
            self.values[key] = target + (previous - target) * math.exp(-dt / tau)

        return {
            "timestamp": time.time_ns() // 1_000_000,
            "head": {
                "rotation": {axis: float(pose["rad_" + axis]) for axis in "xyz"},
                "position": pose["position"].tolist(),
            },
            "blendshapes": self.values.copy(),
        }


def camera_pose(matrix):
    """相机空间 YXZ 欧拉角和米制相对位移输入。保留原 position 兼容旧客户端。"""
    if matrix.shape != (4, 4) or not all(math.isfinite(v) for v in matrix.flat):
        return {}
    return {
        "rotation": {
            "x": math.atan2(-matrix[1, 2], math.hypot(matrix[0, 2], matrix[2, 2])),
            "y": math.atan2(matrix[0, 2], matrix[2, 2]),
            "z": math.atan2(matrix[1, 0], matrix[1, 1]),
        },
        "translation": [float(v) / 100 for v in matrix[:3, 3]],
    }


def lip_ratio(points, aspect):
    """嘴角宽度相对外眼角间距，z 与 x 同尺度，减小转头和远近变化的影响。"""
    def distance(i, j):
        a, b = points[i], points[j]
        return math.hypot(a.x - b.x, (a.y - b.y) / aspect, a.z - b.z)

    span = distance(33, 263)
    return distance(61, 291) / span if span > 0.01 else None


def lip_opening(points, aspect):
    """内唇间隙除以嘴宽，使用画面平面距离避免闭嘴时的前后深度差。"""
    def distance(i, j):
        a, b = points[i], points[j]
        return math.hypot(a.x - b.x, (a.y - b.y) / aspect)

    width = distance(61, 291)
    return distance(13, 14) / width if width > 0.01 else None
