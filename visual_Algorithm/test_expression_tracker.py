import unittest
from types import SimpleNamespace

from expression_tracker import ExpressionTracker


class ExpressionTrackerTests(unittest.TestCase):
    def setUp(self):
        self.tracker = ExpressionTracker()
        self.points = {
            i: SimpleNamespace(x=x, y=y, z=0)
            for i, x, y in [(21, 0, 0), (251, 1, 0), (397, 1, 1), (172, 0, 1)]
        }

    def frame(self, ms, **scores):
        categories = [SimpleNamespace(category_name=k, score=v) for k, v in scores.items()]
        return self.tracker.update(self.points, categories, ms)["blendshapes"]

    def test_short_blink(self):
        initial = self.frame(0)
        blink = self.frame(33, eyeBlinkLeft=1, _neutral=1)
        self.assertEqual(len(blink), 52)
        self.assertNotIn("_neutral", blink)
        self.assertEqual(initial["eyeBlinkLeft"], 0)
        self.assertGreater(blink["eyeBlinkLeft"], 0.97)
        self.assertEqual(blink["eyeBlinkRight"], 0)
        self.assertLess(self.frame(66)["eyeBlinkLeft"], 0.03)

    def test_small_movements_and_noise(self):
        self.frame(0)
        self.assertLess(self.frame(33, jawOpen=0.02)["jawOpen"], 0.01)
        for ms in range(66, 300, 33):
            values = self.frame(ms, jawOpen=0.1, mouthSmileLeft=0.1)
        self.assertGreater(values["jawOpen"], 0.1)
        self.assertGreater(values["mouthSmileLeft"], 0.1)

    def test_tracking_gap(self):
        self.frame(0, jawOpen=1)
        self.assertEqual(self.frame(500)["jawOpen"], 0)


class CameraPoseTests(unittest.TestCase):
    def test_matrix_to_camera_space(self):
        import numpy as np
        from expression_tracker import camera_pose
        matrix = np.eye(4)
        matrix[:3, 3] = [10, 5, -50]
        matrix[:2, :2] = [[0, -1], [1, 0]]
        pose = camera_pose(matrix)
        self.assertEqual(pose["translation"], [0.1, 0.05, -0.5])
        self.assertAlmostEqual(pose["rotation"]["z"], np.pi / 2)
        matrix[0, 0] = np.nan
        self.assertEqual(camera_pose(matrix), {})


class LipRatioTests(unittest.TestCase):
    def test_distance_and_yaw(self):
        import math
        from expression_tracker import lip_ratio
        for angle, scale in [(0, 1), (0.45, 0.55)]:
            points = {i: SimpleNamespace(x=0.5+d*scale*math.cos(angle), y=0.4,
                                         z=d*scale*math.sin(angle))
                      for i, d in [(33, -0.2), (263, 0.2), (61, -0.1), (291, 0.1)]}
            self.assertAlmostEqual(lip_ratio(points, 4/3), 0.5)

    def test_opening_corrects_for_aspect_ratio(self):
        from expression_tracker import lip_opening
        points = {i: SimpleNamespace(x=x, y=y) for i, x, y in [
            (61, 0.4, 0.5), (291, 0.6, 0.5), (13, 0.5, 0.5), (14, 0.5, 0.6)]}
        self.assertAlmostEqual(lip_opening(points, 4 / 3), 0.375)
        points[14] = points[13]
        self.assertEqual(lip_opening(points, 4 / 3), 0)
