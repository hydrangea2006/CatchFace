import cv2
import mediapipe as mp
from mediapipe.tasks import python
from mediapipe.tasks.python import vision
import time
from pathlib import Path
from preview import PreviewServer
from camera_rate import fixed_frame_rate
from expression_tracker import ExpressionTracker, camera_pose, lip_ratio, lip_opening
from ldtransformer import land_mark_transformer
from network_sender import FaceNetSender

class FaceCatcher:
    def __init__(self):
        # 1. 配置 MediaPipe 的人工智能模型参数
        base_options = python.BaseOptions(model_asset_path=str(
            Path(__file__).resolve().with_name("face_landmarker_v2_with_blendshapes.task")
        ))
        self.options = vision.FaceLandmarkerOptions(
            base_options = base_options,
            output_face_blendshapes = True,
            output_facial_transformation_matrixes = True,
            running_mode = vision.RunningMode.LIVE_STREAM,  # 开启异步直播流模式
            result_callback = self.result_callback,         # 指定计算完后的"交货"回调函数
            num_faces = 1
        )
        
        self.processed = self.detected = 0
        self.preview = None
        self.tracker = ExpressionTracker(sensitivity=1.35)
        # 模型未返回表情时使用几何解算
        self.ld_transformer = land_mark_transformer(mincutoff=1.2, beta=0.005, dcutoff=1.0)

        # 网络发送实例初始化
        self.net_sender = FaceNetSender(server_ip="127.0.0.1", port=5000, limit_fps=60)
        self.net_sender.connect()

    def start_stream(self):
        # 创建面部关键点检测器
        self.face_landmarker = vision.FaceLandmarker.create_from_options(self.options)
        # 打开电脑的默认摄像头（0代表第一个摄像头）
        try:
            self.preview = PreviewServer()
        except OSError as exc:
            print("预览不可用，继续面捕", exc)
        self.cap = cv2.VideoCapture(0)
        if self.cap.isOpened():
            # 优先使用压缩传输，避免 USB 带宽限制导致低帧率。
            self.cap.set(cv2.CAP_PROP_FOURCC, cv2.VideoWriter_fourcc(*"MJPG"))
            self.cap.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
            self.cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)
            self.cap.set(cv2.CAP_PROP_FPS, 30)
            self.cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
            print("摄像头协商帧率", self.cap.get(cv2.CAP_PROP_FPS))
        else:
            print("无法打开摄像头")
        started = time.monotonic()
        captured = self.processed = self.detected = 0
        timestamp = -1
        
        try:
            while self.cap.isOpened():
                success, image = self.cap.read()
                if not success:
                    print("无法从摄像头获取画面...")
                    continue
                captured += 1
                elapsed = time.monotonic() - started
                if elapsed >= 5:
                    print(f"FPS 采集 {captured/elapsed:.1f} 推理 {self.processed/elapsed:.1f} 人脸 {self.detected/elapsed:.1f}")
                    captured = self.processed = self.detected = 0
                    started = time.monotonic()
                image = cv2.flip(image, 1)
                # MediaPipe 需要 RGB 格式，而 OpenCV 默认读出的是 BGR 格式，所以需要转换
                rbg_img = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
                # 将转换后的图像包装成 MediaPipe 专属的 Image 对象
                mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rbg_img)
                
                # 获取当前精确的毫秒级时间戳（MediaPipe 异步流要求必须提供递增的时间戳）
                timestamp = max(timestamp + 1, time.monotonic_ns() // 1_000_000)
                
                # 【核心动作】把图像异步扔给 AI 模型去检测，AI 算完后会自动调用 result_callback
                self.face_landmarker.detect_async(mp_image, timestamp)

        except KeyboardInterrupt:
            print("\n正在接收退出指令...")
        finally:
            # 无论如何，最后都要释放摄像头并关闭 AI 实例，否则后台线程会卡死
            self.cap.release()
            self.face_landmarker.close()
            if self.preview:
                self.preview.close()

            # 释放网络连接
            self.net_sender.release()
            print("程序已安全关闭。")

    # 核心数据处理工厂（回调函数）：只要 AI 识别出一帧结果，就会自动进到这里
    def result_callback(self, result, output_image, s_timestamp):
        # 安全检查：如果画面里没有人脸，result 里面没东西，就直接返回，防止程序崩溃
        self.processed += 1
        if self.preview and output_image is not None:
            self.preview.update(output_image, result.face_landmarks[0] if result and result.face_landmarks else ())
        if not result or not result.face_landmarks:
            return
            
        self.detected += 1
        points = result.face_landmarks[0]
        if result.face_blendshapes and result.face_blendshapes[0]:
            frame = self.tracker.update(points, result.face_blendshapes[0], s_timestamp)
        else:
            frame = self.ld_transformer.get_arkit_blendshapes_response(points)
        if result.facial_transformation_matrixes:
            frame["head"].update(camera_pose(result.facial_transformation_matrixes[0]))
        frame["head"]["lipRatio"] = lip_ratio(points, output_image.width / output_image.height)
        frame["head"]["lipOpening"] = lip_opening(points, output_image.width / output_image.height)
        self.net_sender.send_face_pack(frame)

if __name__ == "__main__":
    catcher = FaceCatcher()
    with fixed_frame_rate("/dev/video0"):
        catcher.start_stream()