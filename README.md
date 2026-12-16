# CatchFace

用普通摄像头实时驱动 VRM 角色。OpenCV 采集镜像画面，MediaPipe 识别人脸关键点、表情和头部姿态，Flask-SocketIO 将结果转发给 React Three Fiber 和 three-vrm 渲染的角色。

**只想看模型**可以直接启动前端，默认的「本地模拟」会循环播放预设表情。要让角色跟随自己，请启动三个进程并选择「在线驱动」。

## 安装

准备 Python、[uv](https://docs.astral.sh/uv/) 和 Node.js。当前 Linux 环境使用 Python 3.14 和 Node.js 22.24。以下命令均从仓库根目录运行。

```bash
uv venv .venv
uv pip install flask flask-socketio gevent gevent-websocket "python-socketio[client]" mediapipe==0.10.35 opencv-contrib-python numpy
npm ci --prefix frontend
```

仓库自带 [MediaPipe 模型](visual_Algorithm/face_landmarker_v2_with_blendshapes.task) 和 [VRM 角色](frontend/public/models/avatar.vrm)。上面的 Python 安装命令使用当前运行所需的依赖，旧版 `requirements.txt` 中的 Socket.IO 版本组合与当前前端不匹配。

## 启动

分别打开三个终端。每个运行 Python 的终端先执行 `source .venv/bin/activate`，Windows PowerShell 用 `.\.venv\Scripts\Activate.ps1`。

**1. 启动本机转发服务**

```bash
python -c "from Flask_server.app import app,socketio; socketio.server.eio.logger.disabled=True; socketio.server.logger.disabled=True; socketio.run(app,host='127.0.0.1',port=5000,debug=False)"
```

打开 [健康检查](http://127.0.0.1:5000/health)，确认状态为 `ok`。

**2. 启动摄像头采集**

```bash
python visual_Algorithm/visual.py
```

**3. 启动前端**

```bash
npm --prefix frontend run dev -- --strictPort
```

打开 [http://localhost:5173](http://localhost:5173)，点击底部「在线驱动」。右上角显示有效面捕帧率。退出时在各终端按 Ctrl+C。关闭网页或收起预览不会关闭摄像头，停止采集进程才会释放设备。

## 对照画面与校准

- **镜像预览**在左上角。点击「描点」切换原画与 478 个关键点，唇部和虹膜用黄色标记。点击「收起」可停止网页请求画面。预览由采集进程在本机 5001 端口提供，不写入磁盘。
- **头部回中**以当前坐姿为基准。左右移动、升降或靠近摄像头时，角色会跟随位移，胸部与脖子会配合转头。单目摄像头估计的前后距离仅用于相对移动。
- **个人校准**依次保持自然睁眼、微笑、张大嘴、抬眉、闭嘴轻嘟唇、闭眼，每项约 2 秒。第一步不用刻意瞪眼。校准参数保存在当前页面内存中，点击「重置」、切换模式或刷新页面会清除。
- **嘴型对照**先放松，再闭嘴嘟唇，最后保持嘴角收拢、上下唇分开发「哦」。闭唇时角色收拢嘴角并形成唇峰。张嘴时根据内唇间隙、嘴宽和表情分数混合角色的 O 口型。普通张嘴仍由下颌驱动。整个过程不使用麦克风。

## 常见问题

| 现象 | 检查方法 |
| --- | --- |
| 一直等待人脸 | 在左上角确认脸部完整入镜，查看采集终端是否成功打开摄像头。默认设备编号为 0。 |
| 预览正常，角色不动 | 检查 5000 端口的健康检查和采集端连接日志。服务端重启后若仍未连接，重新启动采集端。 |
| 预览不可用 | 确认网页地址是 localhost 或 127.0.0.1 的 5173 端口，采集端的 5001 端口没有被占用。 |
| 动作卡顿 | 采集端每 5 秒显示采集、推理和有效人脸帧率。改善正面光照。Linux 下程序会尝试关闭自动曝光降帧，正常退出时恢复。 |
| 眼睛常闭或嘴型不准 | 正视镜头、放松嘴唇后重新校准。观察描点是否能跟随内唇开合，避免手或麦克风遮挡。 |

## 开发与测试

[角色动作清单](AVATAR.md) 列出模型的形变和骨骼。传输保留 52 个 ARKit 字段，MediaPipe 未提供的 `tongueOut` 默认为零。模型缺少表情输出时回退到几何解算。修改采集端代码后需要重启采集进程。

```bash
python -m unittest discover -s visual_Algorithm
node --experimental-strip-types --test frontend/tests/*.test.mjs
npm --prefix frontend run build
```

## 团队分工

- 算法端负责图像采集、面部推理、几何解算与滤波。
- 后端负责 Socket.IO 连接和表情数据转发。
- 前端负责个人校准、实时预览、表情映射与 VRM 渲染。
