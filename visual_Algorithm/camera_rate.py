"""Linux UVC 自动曝光可降低帧率。会话结束时恢复设备原值。"""
import struct
import sys
from contextlib import contextmanager


@contextmanager
def fixed_frame_rate(device):
    if not sys.platform.startswith("linux"):
        yield
        return

    import fcntl
    # linux/videodev2.h: VIDIOC_G_CTRL / VIDIOC_S_CTRL, struct v4l2_control
    get_ctrl, set_ctrl = 0xC008561B, 0xC008561C
    priority = 0x009A0903  # V4L2_CID_EXPOSURE_AUTO_PRIORITY
    disabled = struct.pack("Ii", priority, 0)
    camera = None
    restore = None
    try:
        try:
            camera = open(device, "rb")
            original = fcntl.ioctl(camera, get_ctrl, disabled)
            if original != disabled:
                fcntl.ioctl(camera, set_ctrl, disabled)
                restore = original
        except OSError as exc:
            print("沿用设备默认帧率策略", exc)
        yield
    finally:
        if camera is not None:
            try:
                if restore is not None:
                    fcntl.ioctl(camera, set_ctrl, restore)
            except OSError as exc:
                print("恢复摄像头帧率策略失败", exc)
            finally:
                camera.close()
