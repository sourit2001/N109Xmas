import { AMBIENT_AUDIO_CONFIG } from '../config/voiceLines.js';

/**
 * AudioManager — 音频与语音解耦管理器
 *
 * 核心能力：
 * 1. 首次点击屏幕解锁浏览器 AudioContext，启动 BGM 与壁炉柴火白噪音循环。
 *    （若 public/audio/*.mp3 尚未放入，自动启用内置 Web Audio 柔和合成音作为无缝降级）
 * 2. Audio Ducking（语音闪避）：角色语音播放时，平滑将 BGM 与壁炉音量压低至 15%，结束后平滑恢复。
 * 3. 缺省容错机制：语音文件不存在或解码失败时绝不报错中断，自动按 durationFallback 维持字幕与闪避时长。
 */
export class AudioManager {
  constructor() {
    this.ctx = null;
    this.isUnlocked = false;

    this.bgmMuted = false;
    this.ambientMuted = false;
    this.fireLevel = 2; // 1: 低火, 2: 中火, 3: 旺火
    this.isDucking = false;

    // 外部音频元素与 Web Audio 增益节点
    this.bgmGain = null;
    this.fireplaceGain = null;
    this.bgmEl = null;
    this.fireplaceEl = null;

    // 当前语音状态
    this.currentVoiceEl = null;
    this.fallbackTimer = null;

    // 程序化降级音频定时器与节点
    this.synthFireplaceNode = null;
    this.synthCrackleTimer = null;
    this.synthJazzTimer = null;
    this.synthChordIdx = 0;

    // 真实乌鸦录音解码缓冲（零延迟播放）
    this.crowBuffer = null;

    // 用户自定义黑胶 BGM
    this.customBgmUrl = null;
    this.customBgmTrackName = '内置圣诞八音盒联奏';
    this.isCustomBgm = false;
  }

  /**
   * 在首次用户交互时调用，解锁 AudioContext 并启动环境音循环
   */
  async unlock() {
    if (this.isUnlocked) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        if (this.ctx.state === 'suspended') {
          await this.ctx.resume();
        }
        this.bgmGain = this.ctx.createGain();
        this.bgmGain.gain.value = AMBIENT_AUDIO_CONFIG.bgm.baseVolume;
        this.bgmGain.connect(this.ctx.destination);

        this.fireplaceGain = this.ctx.createGain();
        this.fireplaceGain.gain.value = this._targetFireplaceGain();
        this.fireplaceGain.connect(this.ctx.destination);

        // 后台预加载真实乌鸦叫声 MP3 缓冲
        this._preloadCrowBuffer();
      }
      this.isUnlocked = true;

      // 优先尝试加载用户放入的真实 MP3，失败则无感降级为内置 Web Audio 氛围音
      this._initLoopTrack('bgm', AMBIENT_AUDIO_CONFIG.bgm.path);
      this._initLoopTrack('fireplace', AMBIENT_AUDIO_CONFIG.fireplace.path);
    } catch {
      this.isUnlocked = true;
    }
  }

  async _preloadCrowBuffer() {
    if (!this.ctx || this.crowBuffer) return;
    try {
      const res = await fetch('/audio/sfx/crow_caw.mp3');
      if (!res.ok) return;
      const arr = await res.arrayBuffer();
      this.crowBuffer = await this.ctx.decodeAudioData(arr);
    } catch {
      // ignore
    }
  }

  _initLoopTrack(type, url) {
    const audio = new Audio(url);
    audio.loop = true;
    audio.crossOrigin = 'anonymous';

    const onFallback = () => {
      if (type === 'bgm') {
        this._startSynthJazzLoop();
      } else {
        this._startSynthFireplace();
      }
    };

    audio.addEventListener('error', onFallback, { once: true });

    try {
      if (this.ctx) {
        const source = this.ctx.createMediaElementSource(audio);
        source.connect(type === 'bgm' ? this.bgmGain : this.fireplaceGain);
      }
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          onFallback();
        });
      }
      if (type === 'bgm') this.bgmEl = audio;
      else this.fireplaceEl = audio;
    } catch {
      onFallback();
    }
  }

  _targetBgmGain() {
    if (this.bgmMuted) return 0;
    const base = AMBIENT_AUDIO_CONFIG.bgm.baseVolume;
    return this.isDucking ? base * 0.15 : base;
  }

  _targetFireplaceGain() {
    if (this.ambientMuted) return 0;
    const scale = this.fireLevel === 1 ? 0.55 : this.fireLevel === 3 ? 1.25 : 1.0;
    const base = AMBIENT_AUDIO_CONFIG.fireplace.baseVolume * scale;
    return this.isDucking ? base * 0.15 : base;
  }

  _applyGainsSmooth(rampSeconds = 0.28) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.bgmGain) {
      this.bgmGain.gain.cancelScheduledValues(now);
      this.bgmGain.gain.setTargetAtTime(this._targetBgmGain(), now, rampSeconds / 3);
    }
    if (this.fireplaceGain) {
      this.fireplaceGain.gain.cancelScheduledValues(now);
      this.fireplaceGain.gain.setTargetAtTime(this._targetFireplaceGain(), now, rampSeconds / 3);
    }
  }

  setFireLevel(level) {
    this.fireLevel = Math.max(1, Math.min(3, level));
    this._applyGainsSmooth(0.35);
  }

  toggleBgmMute() {
    this.bgmMuted = !this.bgmMuted;
    this._applyGainsSmooth(0.15);
    return this.bgmMuted;
  }

  /**
   * 黑胶唱片机互动：载入用户本地音乐文件作为客厅 BGM（自动接入 15% 语音闪避与静音控制）
   * @param {File} file
   * @returns {Promise<string>} 曲目显示名
   */
  async loadCustomBgm(file) {
    if (!this.isUnlocked) {
      await this.unlock();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }

    // 停止内置合成圣诞八音盒循环
    if (this.synthJazzTimer) {
      clearTimeout(this.synthJazzTimer);
      this.synthJazzTimer = null;
    }

    // 停止旧的 BGM 音频元素并释放旧 ObjectURL
    if (this.bgmEl) {
      try {
        this.bgmEl.pause();
        this.bgmEl.src = '';
      } catch {
        // ignore
      }
      this.bgmEl = null;
    }
    if (this.customBgmUrl) {
      URL.revokeObjectURL(this.customBgmUrl);
      this.customBgmUrl = null;
    }

    const objectUrl = URL.createObjectURL(file);
    this.customBgmUrl = objectUrl;
    const displayName = file.name.replace(/\.[^/.]+$/, '') || '自定义黑胶唱片';
    this.customBgmTrackName = displayName;
    this.isCustomBgm = true;
    this.bgmMuted = false;

    const audio = new Audio(objectUrl);
    audio.loop = true;
    audio.crossOrigin = 'anonymous';
    if (this.ctx && this.bgmGain) {
      const source = this.ctx.createMediaElementSource(audio);
      source.connect(this.bgmGain);
    }
    this.bgmEl = audio;
    this._applyGainsSmooth(0.2);
    await audio.play();
    return displayName;
  }

  /**
   * 切回默认内置圣诞八音盒联奏
   */
  restoreDefaultBgm() {
    if (this.bgmEl) {
      try {
        this.bgmEl.pause();
        this.bgmEl.src = '';
      } catch {
        // ignore
      }
      this.bgmEl = null;
    }
    if (this.customBgmUrl) {
      URL.revokeObjectURL(this.customBgmUrl);
      this.customBgmUrl = null;
    }
    this.isCustomBgm = false;
    this.customBgmTrackName = '内置圣诞八音盒联奏';
    this.bgmMuted = false;
    this._applyGainsSmooth(0.2);
    this._startSynthJazzLoop();
    return this.customBgmTrackName;
  }

  toggleAmbientMute() {
    this.ambientMuted = !this.ambientMuted;
    this._applyGainsSmooth(0.15);
    return this.ambientMuted;
  }

  /**
   * 播放角色语音，自动执行 15% Audio Ducking，并在缺失音频文件时平滑回退到 durationFallback
   * @param {object} lineConfig - 来自 voiceLines.js 的单条台词配置
   * @param {{ onStart?: () => void, onEnd?: () => void }} callbacks
   */
  playVoice(lineConfig, callbacks = {}) {
    this.stopCurrentVoice();

    const durationFallback = lineConfig?.durationFallback ?? 4500;
    this.isDucking = true;
    this._applyGainsSmooth(0.22);
    if (callbacks.onStart) callbacks.onStart();

    const finishVoice = () => {
      if (this.fallbackTimer) {
        clearTimeout(this.fallbackTimer);
        this.fallbackTimer = null;
      }
      this.currentVoiceEl = null;
      this.isDucking = false;
      this._applyGainsSmooth(0.45);
      if (callbacks.onEnd) callbacks.onEnd();
    };

    const runFallbackTimer = () => {
      if (this.fallbackTimer) clearTimeout(this.fallbackTimer);
      this.fallbackTimer = setTimeout(finishVoice, durationFallback);
    };

    if (!lineConfig?.audioPath) {
      runFallbackTimer();
      return;
    }

    try {
      const voice = new Audio(lineConfig.audioPath);
      voice.volume = 1.0;
      this.currentVoiceEl = voice;

      let settled = false;
      const safeFinish = () => {
        if (settled) return;
        settled = true;
        finishVoice();
      };
      const safeFallback = () => {
        if (settled) return;
        settled = true;
        runFallbackTimer();
      };

      voice.addEventListener('ended', safeFinish, { once: true });
      voice.addEventListener('error', safeFallback, { once: true });

      const playPromise = voice.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(safeFallback);
      }
    } catch {
      runFallbackTimer();
    }
  }

  stopCurrentVoice() {
    if (this.fallbackTimer) {
      clearTimeout(this.fallbackTimer);
      this.fallbackTimer = null;
    }
    if (this.currentVoiceEl) {
      try {
        this.currentVoiceEl.pause();
        this.currentVoiceEl.currentTime = 0;
      } catch {
        // ignore
      }
      this.currentVoiceEl = null;
    }
    this.isDucking = false;
    this._applyGainsSmooth(0.2);
  }

  /**
   * 精致的交互音效（挂饰叮当声 / 乌鸦轻鸣 / 相机快门）
   */
  playSfx(kind = 'chime') {
    if (!this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      if (kind === 'chime') {
        [659.25, 987.77, 1318.5].forEach((freq, i) => {
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now + i * 0.055);
          gain.gain.setValueAtTime(0.0001, now + i * 0.055);
          gain.gain.linearRampToValueAtTime(0.08, now + i * 0.055 + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.055 + 0.55);
          osc.connect(gain);
          gain.connect(this.ctx.destination);
          osc.start(now + i * 0.055);
          osc.stop(now + i * 0.055 + 0.6);
        });
      } else if (kind === 'crow') {
        // 优先使用已解码的真实乌鸦录音 AudioBuffer（零延迟、原声真实质感）
        if (this.crowBuffer && this.ctx) {
          const src = this.ctx.createBufferSource();
          src.buffer = this.crowBuffer;
          const g = this.ctx.createGain();
          g.gain.value = 0.85;
          src.connect(g);
          g.connect(this.ctx.destination);
          src.start(now);
          return;
        }
        const crowAudio = new Audio('/audio/sfx/crow_caw.mp3');
        crowAudio.volume = 0.85;
        crowAudio.play().catch(() => {
          this._preloadCrowBuffer();
        });
      } else if (kind === 'firework') {
        // 柔和烟花升空 + 金色星火散开微响
        const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * 0.25, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i += 1) {
          data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (data.length * 0.35));
        }
        const src = this.ctx.createBufferSource();
        src.buffer = buffer;
        const bpf = this.ctx.createBiquadFilter();
        bpf.type = 'bandpass';
        bpf.frequency.value = 1800;
        const gain = this.ctx.createGain();
        gain.gain.value = 0.16;
        src.connect(bpf);
        bpf.connect(gain);
        gain.connect(this.ctx.destination);
        src.start(now);

        [880, 1174.66, 1567.98].forEach((freq, i) => {
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now + 0.08 + i * 0.05);
          g.gain.setValueAtTime(0.0001, now + 0.08 + i * 0.05);
          g.gain.linearRampToValueAtTime(0.06, now + 0.1 + i * 0.05);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.55 + i * 0.05);
          osc.connect(g);
          g.connect(this.ctx.destination);
          osc.start(now + 0.08 + i * 0.05);
          osc.stop(now + 0.65 + i * 0.05);
        });
      } else if (kind === 'lighting') {
        // 圣诞树自下而上点亮仪式：2.5 八度升腾竖琴星光琶音 + 树顶璀璨和弦
        const scale = [
          261.63, 329.63, 392.0, 493.88, 523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51, 1567.98,
        ];
        scale.forEach((freq, i) => {
          const t0 = now + i * 0.27;
          const osc = this.ctx.createOscillator();
          const over = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          const overGain = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, t0);
          over.type = 'triangle';
          over.frequency.setValueAtTime(freq * 2, t0);
          overGain.gain.value = 0.22;

          gain.gain.setValueAtTime(0.0001, t0);
          gain.gain.linearRampToValueAtTime(0.075, t0 + 0.025);
          gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.05);

          osc.connect(gain);
          over.connect(overGain);
          overGain.connect(gain);
          gain.connect(this.ctx.destination);
          osc.start(t0);
          over.start(t0);
          osc.stop(t0 + 1.1);
          over.stop(t0 + 1.1);
        });

        // 3.45s 树顶星芒点亮刹那：璀璨高音三和弦
        const finaleTime = now + 3.35;
        [523.25, 659.25, 783.99, 1046.5, 1567.98].forEach((freq) => {
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, finaleTime);
          g.gain.setValueAtTime(0.0001, finaleTime);
          g.gain.linearRampToValueAtTime(0.055, finaleTime + 0.04);
          g.gain.exponentialRampToValueAtTime(0.0001, finaleTime + 1.8);
          osc.connect(g);
          g.connect(this.ctx.destination);
          osc.start(finaleTime);
          osc.stop(finaleTime + 1.85);
        });
      } else if (kind === 'shutter') {
        const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * 0.07, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i += 1) {
          data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (data.length * 0.25));
        }
        const src = this.ctx.createBufferSource();
        src.buffer = buffer;
        const gain = this.ctx.createGain();
        gain.gain.value = 0.22;
        src.connect(gain);
        gain.connect(this.ctx.destination);
        src.start(now);
      }
    } catch {
      // ignore
    }
  }

  /* ========================================================================
   * 以下为缺省内置程序化氛围音（当用户尚未放入 mp3 文件时自动生效）
   * ======================================================================== */

  _startSynthFireplace() {
    if (!this.ctx || !this.fireplaceGain || this.synthFireplaceNode) return;
    try {
      const len = this.ctx.sampleRate * 3;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const out = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i += 1) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.02 * w) / 1.02;
        out[i] = last * 2.6;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const lpf = this.ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.value = 250;

      const bed = this.ctx.createGain();
      bed.gain.value = 0.32;

      src.connect(lpf);
      lpf.connect(bed);
      bed.connect(this.fireplaceGain);
      src.start();
      this.synthFireplaceNode = src;

      this.synthCrackleTimer = setInterval(() => {
        if (!this.ctx || !this.fireplaceGain || this.ambientMuted || Math.random() > 0.45) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(1400 + Math.random() * 1600, now);
        osc.frequency.exponentialRampToValueAtTime(260, now + 0.03);
        g.gain.setValueAtTime(0.05, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
        osc.connect(g);
        g.connect(this.fireplaceGain);
        osc.start(now);
        osc.stop(now + 0.04);
      }, 620);
    } catch {
      // ignore
    }
  }

  _startSynthJazzLoop() {
    if (!this.ctx || !this.bgmGain || this.synthJazzTimer) return;

    // 真实圣诞旋律八音盒/钢片琴连奏：
    // 1. We Wish You a Merry Christmas
    // 2. Silent Night (平安夜)
    // 3. Jingle Bells
    const N = {
      C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, Bb4: 466.16, B4: 493.88,
      C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.0,
      G3: 196.0, A3: 220.0, B3: 246.94, C3: 130.81, F3: 174.61, D3: 146.83, E3: 164.81,
    };

    // [音符频率, 拍数(每拍=380ms), 低音伴奏频率(可选)]
    const carolMedley = [
      // --- We Wish You a Merry Christmas ---
      [N.D4, 1, N.G3], [N.G4, 1, null], [N.G4, 0.5, null], [N.A4, 0.5, null], [N.G4, 0.5, null], [N.F4 * 1.05946, 0.5, null],
      [N.E4, 1, N.C3], [N.E4, 1, null], [N.E4, 1, null],
      [N.A4, 1, N.D3], [N.A4, 0.5, null], [N.B4, 0.5, null], [N.A4, 0.5, null], [N.G4, 0.5, null],
      [N.F4 * 1.05946, 1, N.D3], [N.D4, 1, null], [N.D4, 1, null],
      [N.B4, 1, N.G3], [N.B4, 0.5, null], [N.C5, 0.5, null], [N.B4, 0.5, null], [N.A4, 0.5, null],
      [N.G4, 1, N.E3], [N.E4, 1, null], [N.D4, 0.5, null], [N.D4, 0.5, null],
      [N.E4, 1, N.C3], [N.A4, 1, N.D3], [N.F4 * 1.05946, 1, null],
      [N.G4, 2.5, N.G3],

      // --- Silent Night (平安夜) ---
      [N.G4, 1.5, N.C3], [N.A4, 0.5, null], [N.G4, 1, null], [N.E4, 3, N.C3],
      [N.G4, 1.5, N.C3], [N.A4, 0.5, null], [N.G4, 1, null], [N.E4, 3, N.C3],
      [N.D5, 2, N.G3], [N.D5, 1, null], [N.B4, 3, N.G3],
      [N.C5, 2, N.C3], [N.C5, 1, null], [N.G4, 3, N.C3],
      [N.A4, 2, N.F3], [N.A4, 1, null], [N.C5, 1.5, N.F3], [N.B4, 0.5, null], [N.A4, 1, null],
      [N.G4, 1.5, N.C3], [N.A4, 0.5, null], [N.G4, 1, null], [N.E4, 3, N.C3],

      // --- Jingle Bells ---
      [N.E4, 1, N.C3], [N.E4, 1, null], [N.E4, 2, null],
      [N.E4, 1, N.C3], [N.E4, 1, null], [N.E4, 2, null],
      [N.E4, 1, N.G3], [N.G4, 1, null], [N.C4, 1.5, N.C3], [N.D4, 0.5, null], [N.E4, 3, null],
      [N.F4, 1, N.F3], [N.F4, 1, null], [N.F4, 1.5, null], [N.F4, 0.5, null],
      [N.F4, 1, N.C3], [N.E4, 1, null], [N.E4, 1, null], [N.E4, 0.5, null], [N.E4, 0.5, null],
      [N.E4, 1, N.G3], [N.D4, 1, null], [N.D4, 1, null], [N.E4, 1, null], [N.D4, 2, N.G3], [N.G4, 2, null],
    ];

    // 柔和暖色调低通滤波器 + 轻微回声
    const warmFilter = this.ctx.createBiquadFilter();
    warmFilter.type = 'lowpass';
    warmFilter.frequency.value = 2400;
    warmFilter.connect(this.bgmGain);

    const playCelestaNote = (freq, durationSec, vol = 0.085, isBass = false) => {
      if (!this.ctx || this.bgmMuted) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const overtone = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const gOver = this.ctx.createGain();

      osc.type = isBass ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);

      overtone.type = 'sine';
      overtone.frequency.setValueAtTime(freq * 2, now);
      gOver.gain.value = isBass ? 0.12 : 0.24;

      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(vol, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

      osc.connect(g);
      overtone.connect(gOver);
      gOver.connect(g);
      g.connect(warmFilter);

      osc.start(now);
      overtone.start(now);
      osc.stop(now + durationSec + 0.05);
      overtone.stop(now + durationSec + 0.05);
    };

    const stepNext = () => {
      if (!this.ctx || !this.bgmGain) return;
      const [freq, beats, bassFreq] = carolMedley[this.synthChordIdx % carolMedley.length];
      this.synthChordIdx += 1;

      const beatMs = 370;
      const durSec = Math.max(0.45, (beats * beatMs) / 1000 * 1.45);
      if (!this.bgmMuted) {
        playCelestaNote(freq, durSec, 0.095, false);
        if (bassFreq) {
          playCelestaNote(bassFreq, durSec * 1.6, 0.055, true);
        }
      }

      this.synthJazzTimer = setTimeout(stepNext, beats * beatMs);
    };

    stepNext();
  }
}
