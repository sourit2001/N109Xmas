/**
 * HandGestureController — 摄像头实时手势控制模块
 *
 * 使用 MediaPipe HandLandmarker 识别手掌开合：
 * - 张开手掌 (open)   -> 圣诞树星河散开
 * - 收起手掌/握拳 (closed) -> 圣诞树汇聚成树
 */

const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

const WASM_ROOT = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/wasm';
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

function dist2D(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export class HandGestureController {
  constructor({ videoEl, canvasEl, onGesture, onStatus }) {
    this.videoEl = videoEl;
    this.canvasEl = canvasEl;
    this.ctx = canvasEl ? canvasEl.getContext('2d') : null;
    this.onGesture = onGesture;
    this.onStatus = onStatus;

    this.landmarker = null;
    this.stream = null;
    this.isRunning = false;
    this.rafId = null;
    this.lastVideoTime = -1;

    // 防抖状态
    this.pendingGesture = null;
    this.pendingFrames = 0;
    this.activeGesture = null;
  }

  async _ensureLandmarker() {
    if (this.landmarker) return this.landmarker;
    if (this.onStatus) this.onStatus('正在加载手势模型…');

    const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
    const vision = await FilesetResolver.forVisionTasks(WASM_ROOT);

    try {
      this.landmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: MODEL_URL,
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numHands: 1,
        minHandDetectionConfidence: 0.55,
        minHandPresenceConfidence: 0.55,
        minTrackingConfidence: 0.5,
      });
    } catch {
      // GPU 不可用时自动降级 CPU
      this.landmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: MODEL_URL,
          delegate: 'CPU',
        },
        runningMode: 'VIDEO',
        numHands: 1,
        minHandDetectionConfidence: 0.55,
        minHandPresenceConfidence: 0.55,
        minTrackingConfidence: 0.5,
      });
    }

    return this.landmarker;
  }

  async start() {
    if (this.isRunning) return true;
    if (!navigator.mediaDevices?.getUserMedia) {
      if (this.onStatus) this.onStatus('当前浏览器不支持摄像头');
      return false;
    }

    try {
      if (this.onStatus) this.onStatus('正在请求摄像头权限…');
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 320 },
          height: { ideal: 240 },
          facingMode: 'user',
        },
        audio: false,
      });

      this.videoEl.srcObject = this.stream;
      await this.videoEl.play();

      await this._ensureLandmarker();

      this.isRunning = true;
      this.lastVideoTime = -1;
      this.pendingGesture = null;
      this.pendingFrames = 0;
      this.activeGesture = null;

      if (this.onStatus) this.onStatus('请对准镜头：张手散开 / 握拳合拢');
      this._loop();
      return true;
    } catch (err) {
      this.stop();
      if (this.onStatus) {
        this.onStatus(err?.name === 'NotAllowedError' ? '未授予摄像头权限' : '手势启动失败');
      }
      return false;
    }
  }

  stop() {
    this.isRunning = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.videoEl) {
      this.videoEl.srcObject = null;
    }
    if (this.ctx && this.canvasEl) {
      this.ctx.clearRect(0, 0, this.canvasEl.width, this.canvasEl.height);
    }
    this.pendingGesture = null;
    this.pendingFrames = 0;
    this.activeGesture = null;
  }

  _classifyHand(landmarks) {
    const wrist = landmarks[0];
    const midMcp = landmarks[9];
    const palmSize = Math.max(0.001, dist2D(wrist, midMcp));

    const fingers = [
      [8, 6],   // 食指
      [12, 10], // 中指
      [16, 14], // 无名指
      [20, 18], // 小指
    ];

    let extendedCount = 0;
    let tipRatioSum = 0;

    for (const [tipIdx, pipIdx] of fingers) {
      const tipDist = dist2D(landmarks[tipIdx], wrist);
      const pipDist = dist2D(landmarks[pipIdx], wrist);
      tipRatioSum += tipDist / palmSize;
      if (tipDist > pipDist * 1.12) {
        extendedCount += 1;
      }
    }

    const avgRatio = tipRatioSum / fingers.length;

    if (extendedCount >= 4 && avgRatio > 1.52) {
      return 'open';
    }
    if (extendedCount <= 1 || avgRatio < 1.15) {
      return 'closed';
    }
    return null;
  }

  _drawOverlay(landmarks, gesture) {
    if (!this.ctx || !this.canvasEl) return;
    const w = this.canvasEl.width;
    const h = this.canvasEl.height;
    this.ctx.clearRect(0, 0, w, h);

    if (!landmarks) return;

    const strokeCol =
      gesture === 'open'
        ? 'rgba(255, 214, 128, 0.92)'
        : gesture === 'closed'
          ? 'rgba(235, 76, 102, 0.92)'
          : 'rgba(218, 178, 107, 0.65)';

    this.ctx.save();
    // 与镜像视频对齐
    this.ctx.translate(w, 0);
    this.ctx.scale(-1, 1);

    this.ctx.strokeStyle = strokeCol;
    this.ctx.lineWidth = 2;
    this.ctx.beginPath();
    for (const [a, b] of HAND_CONNECTIONS) {
      this.ctx.moveTo(landmarks[a].x * w, landmarks[a].y * h);
      this.ctx.lineTo(landmarks[b].x * w, landmarks[b].y * h);
    }
    this.ctx.stroke();

    this.ctx.fillStyle = '#fff3d6';
    for (const pt of landmarks) {
      this.ctx.beginPath();
      this.ctx.arc(pt.x * w, pt.y * h, 2.5, 0, Math.PI * 2);
      this.ctx.fill();
    }
    this.ctx.restore();
  }

  _loop = () => {
    if (!this.isRunning) return;

    if (this.videoEl.readyState >= 2 && this.videoEl.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = this.videoEl.currentTime;
      try {
        const res = this.landmarker.detectForVideo(this.videoEl, performance.now());
        const hand = res?.landmarks?.[0] ?? null;

        if (hand) {
          const gesture = this._classifyHand(hand);
          this._drawOverlay(hand, gesture);

          if (gesture) {
            if (gesture === this.pendingGesture) {
              this.pendingFrames += 1;
            } else {
              this.pendingGesture = gesture;
              this.pendingFrames = 1;
            }

            if (this.pendingFrames >= 5 && this.activeGesture !== gesture) {
              this.activeGesture = gesture;
              if (this.onStatus) {
                this.onStatus(gesture === 'open' ? '🖐 已识别：张开 · 星河散开' : '✊ 已识别：收起 · 汇聚成树');
              }
              if (this.onGesture) this.onGesture(gesture);
            }
          }
        } else {
          this._drawOverlay(null, null);
          this.pendingGesture = null;
          this.pendingFrames = 0;
        }
      } catch {
        // ignore transient frame errors
      }
    }

    this.rafId = requestAnimationFrame(this._loop);
  };
}
