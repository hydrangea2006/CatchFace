"""仅向本机开发页面提供最新一帧，不缓存历史或写入磁盘。"""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from time import monotonic

import cv2

ORIGINS = {"http://localhost:5173", "http://127.0.0.1:5173"}
LIPS = {0, 13, 14, 17, 37, 39, 40, 61, 78, 80, 81, 82, 84, 87, 88, 91, 95,
        146, 178, 181, 185, 191, 267, 269, 270, 291, 308, 310, 311, 312, 314,
        317, 318, 321, 324, 375, 402, 405, 409, 415}


def render(rgb, points):
    image = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
    h, w = image.shape[:2]
    for i, (x, y) in enumerate(points):
        color = (60, 205, 255) if i in LIPS or i >= 468 else (211, 255, 74)
        cv2.circle(image, (round(x * w), round(y * h)), 2 if i >= 468 else 1,
                   color, -1, cv2.LINE_AA)
    ok, jpeg = cv2.imencode(".jpg", image, [cv2.IMWRITE_JPEG_QUALITY, 82])
    return jpeg.tobytes() if ok else b""


class PreviewHandler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        origin = self.headers.get("Origin")
        if origin not in ORIGINS or self.path not in ("/camera", "/points"):
            self.send_error(403)
            return
        frame = self.server.latest
        body = b""
        count = 0
        if frame and monotonic() - frame[0] < 1:
            _, rgb, points = frame
            count = len(points)
            body = render(rgb, points if self.path == "/points" else ())
        self.send_response(200 if body else 204)
        self.send_header("Access-Control-Allow-Origin", origin)
        self.send_header("Access-Control-Expose-Headers", "X-Landmarks")
        self.send_header("X-Landmarks", str(count))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Type", "image/jpeg")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        try:
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            pass


class PreviewServer(ThreadingHTTPServer):
    latest = None

    def __init__(self, port=5001):
        super().__init__(("127.0.0.1", port), PreviewHandler)
        Thread(target=self.serve_forever, daemon=True).start()

    def update(self, image, points):
        self.latest = (monotonic(), image.numpy_view().copy(), [(p.x, p.y) for p in points])

    def close(self):
        self.shutdown()
        self.server_close()
        self.latest = None
