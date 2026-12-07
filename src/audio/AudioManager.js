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

    this.bgmMuted = true;
    this.ambientMuted = false;
    this.sfxMuted = false;
    this.bgmVolume = AMBIENT_AUDIO_CONFIG.bgm.baseVolume;
    this.ambientVolume = AMBIENT_AUDIO_CONFIG.fireplace.baseVolume;
    this.fireLevel = 2; // 1: 低火, 2: 中火, 3: 旺火
    this.isDucking = false;

    // 外部音频元素与 Web Audio 增益节点
    this.bgmGain = null;
    this.fireplaceGain = null;
    this.bgmEl = null;
    this.bgmDirectAudio = null; // 在线外链直链（不经 CORS WebAudio，直接控制 volume）
    this.isExternalEmbed = false; // 网易云 iframe 外链模式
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

    // 用户自定义黑胶 BGM（默认静默，不播放合成音乐）
    this.customBgmUrl = null;
    this.customBgmTrackName = '未放入黑胶唱片';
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

      // 仅启动真实壁炉白噪音循环（默认不播放合成音乐，由用户在黑胶唱片机自行选曲）
      this._initLoopTrack('fireplace', AMBIENT_AUDIO_CONFIG.fireplace.path);
    } catch {
      this.isUnlocked = true;
    }
  }

  async _preloadCrowBuffer() {
    if (!this.ctx || this.crowBuffer) return;
    try {
      const res = await fetch('audio/sfx/crow_caw.mp3');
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
    const base = this.bgmVolume;
    return this.isDucking ? base * 0.15 : base;
  }

  _targetFireplaceGain() {
    if (this.ambientMuted) return 0;
    const scale = this.fireLevel === 1 ? 0.55 : this.fireLevel === 3 ? 1.25 : 1.0;
    const base = this.ambientVolume * scale;
    return this.isDucking ? base * 0.15 : base;
  }

  setBgmVolume(val) {
    this.bgmVolume = Math.max(0, Math.min(1, Number(val)));
    this._applyGainsSmooth(0.12);
  }

  setAmbientVolume(val) {
    this.ambientVolume = Math.max(0, Math.min(1, Number(val)));
    this._applyGainsSmooth(0.12);
  }

  _applyGainsSmooth(rampSeconds = 0.28) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.bgmGain) {
      this.bgmGain.gain.cancelScheduledValues(now);
      this.bgmGain.gain.setTargetAtTime(this._targetBgmGain(), now, rampSeconds / 3);
    }
    if (this.bgmDirectAudio) {
      this.bgmDirectAudio.volume = Math.max(0, Math.min(1, this._targetBgmGain()));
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
    if (!this.bgmEl && !this.bgmDirectAudio && !this.isExternalEmbed) {
      this.bgmMuted = true;
      return this.bgmMuted;
    }
    this.bgmMuted = !this.bgmMuted;
    this._applyGainsSmooth(0.15);
    return this.bgmMuted;
  }

  _stopAllBgmSources() {
    if (this.synthJazzTimer) {
      clearTimeout(this.synthJazzTimer);
      this.synthJazzTimer = null;
    }
    if (this.bgmEl) {
      try {
        this.bgmEl.pause();
        this.bgmEl.src = '';
      } catch {
        // ignore
      }
      this.bgmEl = null;
    }
    if (this.bgmDirectAudio) {
      try {
        this.bgmDirectAudio.pause();
        this.bgmDirectAudio.src = '';
      } catch {
        // ignore
      }
      this.bgmDirectAudio = null;
    }
    if (this.customBgmUrl) {
      URL.revokeObjectURL(this.customBgmUrl);
      this.customBgmUrl = null;
    }
    this.isExternalEmbed = false;
  }

  /**
   * 播放任意在线音频直链（MP3 / WAV / OGG / M4A 等）
   * 注意：必须在用户点击的同步调用栈内直接调用 audio.play()，以兼容 iOS Safari
   */
  loadCustomBgmUrl(url, displayName = '在线黑胶音乐') {
    if (!this.isUnlocked) {
      this.unlock();
    }
    this._stopAllBgmSources();

    const audio = new Audio();
    audio.preload = 'auto';
    audio.loop = true;
    audio.playsInline = true;
    audio.volume = this._targetBgmGain();
    audio.src = url;
    this.bgmDirectAudio = audio;
    this.customBgmTrackName = displayName;
    this.isCustomBgm = true;
    this.bgmMuted = false;
    this._applyGainsSmooth(0.2);
    return audio.play().then(() => displayName);
  }

  /**
   * 标记网易云官方外链 iframe 正在播放
   */
  setExternalEmbedPlaying(trackName = '网易云在线黑胶') {
    this._stopAllBgmSources();
    this.isExternalEmbed = true;
    this.isCustomBgm = true;
    this.bgmMuted = false;
    this.customBgmTrackName = trackName;
    return trackName;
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

    this._stopAllBgmSources();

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
   * 停止当前自定义黑胶唱片，恢复安静状态
   */
  restoreDefaultBgm() {
    this._stopAllBgmSources();
    this.isCustomBgm = false;
    this.customBgmTrackName = '未放入黑胶唱片';
    this.bgmMuted = true;
    this._applyGainsSmooth(0.2);
    return this.customBgmTrackName;
  }

  toggleAmbientMute() {
    this.ambientMuted = !this.ambientMuted;
    this._applyGainsSmooth(0.15);
    return this.ambientMuted;
  }

  toggleSfxMute() {
    this.sfxMuted = !this.sfxMuted;
    return this.sfxMuted;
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
    this._applyGainsSmooth(0.12);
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
    if (!this.ctx || this.sfxMuted) return;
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
        const crowAudio = new Audio('audio/sfx/crow_caw.mp3');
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
        // 圣诞树魔法点亮仪式：魔法星光气流 + Lydian 梦幻竖琴流光琶音 + 星尘闪烁 + 树顶璀璨魔法和弦
        const master = this.ctx.createGain();
        master.gain.setValueAtTime(0.88, now);
        master.connect(this.ctx.destination);

        // 轻量立体声魔法回声（营造冬夜大厅的梦幻空间余韵）
        const delayL = this.ctx.createDelay(1.0);
        const delayR = this.ctx.createDelay(1.0);
        delayL.delayTime.value = 0.21;
        delayR.delayTime.value = 0.31;
        const fbL = this.ctx.createGain();
        const fbR = this.ctx.createGain();
        fbL.gain.value = 0.36;
        fbR.gain.value = 0.34;
        const echoFilter = this.ctx.createBiquadFilter();
        echoFilter.type = 'lowpass';
        echoFilter.frequency.value = 3400;
        const wetGain = this.ctx.createGain();
        wetGain.gain.value = 0.38;

        const panL = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
        const panR = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
        if (panL && panR) {
          panL.pan.value = -0.55;
          panR.pan.value = 0.55;
          delayL.connect(fbL);
          fbL.connect(delayR);
          delayR.connect(fbR);
          fbR.connect(echoFilter);
          echoFilter.connect(delayL);
          delayL.connect(panL);
          delayR.connect(panR);
          panL.connect(wetGain);
          panR.connect(wetGain);
        } else {
          delayL.connect(fbL);
          fbL.connect(echoFilter);
          echoFilter.connect(delayL);
          delayL.connect(wetGain);
        }
        wetGain.connect(master);

        // Layer 1: 魔法流光升腾气流（丝滑扫频星尘风，0s -> 3.6s）
        const swellDur = 3.7;
        const swellBuf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * swellDur), this.ctx.sampleRate);
        const swellData = swellBuf.getChannelData(0);
        for (let i = 0; i < swellData.length; i += 1) {
          swellData[i] = Math.random() * 2 - 1;
        }
        const swellSrc = this.ctx.createBufferSource();
        swellSrc.buffer = swellBuf;
        const swellFilter = this.ctx.createBiquadFilter();
        swellFilter.type = 'bandpass';
        swellFilter.Q.value = 3.2;
        swellFilter.frequency.setValueAtTime(340, now);
        swellFilter.frequency.exponentialRampToValueAtTime(2800, now + 3.35);
        const swellGain = this.ctx.createGain();
        swellGain.gain.setValueAtTime(0.0001, now);
        swellGain.gain.linearRampToValueAtTime(0.045, now + 1.4);
        swellGain.gain.linearRampToValueAtTime(0.085, now + 3.25);
        swellGain.gain.exponentialRampToValueAtTime(0.0001, now + swellDur);
        swellSrc.connect(swellFilter);
        swellFilter.connect(swellGain);
        swellGain.connect(master);
        swellGain.connect(delayL);
        swellSrc.start(now);

        // 辅助函数：晶莹魔法水晶琴/竖琴单音
        const playMagicNote = (freq, startAt, dur, vol, panVal = 0, bellMix = 0.14) => {
          const osc1 = this.ctx.createOscillator();
          const osc2 = this.ctx.createOscillator();
          const oscBell = this.ctx.createOscillator();
          const env = this.ctx.createGain();
          const g2 = this.ctx.createGain();
          const gBell = this.ctx.createGain();

          osc1.type = 'sine';
          osc1.frequency.setValueAtTime(freq, startAt);
          osc2.type = 'sine';
          osc2.frequency.setValueAtTime(freq * 2, startAt);
          osc2.detune.value = 3.5;
          g2.gain.value = 0.28;

          // 轻灵金属钟琴泛音（增加魔法闪烁质感）
          oscBell.type = 'sine';
          oscBell.frequency.setValueAtTime(freq * 3, startAt);
          gBell.gain.setValueAtTime(bellMix, startAt);
          gBell.gain.exponentialRampToValueAtTime(0.0001, startAt + Math.min(0.45, dur * 0.45));

          env.gain.setValueAtTime(0.0001, startAt);
          env.gain.linearRampToValueAtTime(vol, startAt + 0.018);
          env.gain.exponentialRampToValueAtTime(0.0001, startAt + dur);

          osc1.connect(env);
          osc2.connect(g2);
          g2.connect(env);
          oscBell.connect(gBell);
          gBell.connect(env);

          if (this.ctx.createStereoPanner) {
            const p = this.ctx.createStereoPanner();
            p.pan.value = panVal;
            env.connect(p);
            p.connect(master);
          } else {
            env.connect(master);
          }
          env.connect(delayL);

          osc1.start(startAt);
          osc2.start(startAt);
          oscBell.start(startAt);
          osc1.stop(startAt + dur + 0.05);
          osc2.stop(startAt + dur + 0.05);
          oscBell.stop(startAt + dur + 0.05);
        };

        // Layer 2: C Lydian 梦幻魔法流光琶音（含 #F 增四度奇幻色彩，略微加速攀升至树顶）
        const lydianClimb = [
          261.63, // C4
          293.66, // D4
          329.63, // E4
          369.99, // F#4
          392.0,  // G4
          493.88, // B4
          523.25, // C5
          587.33, // D5
          659.25, // E5
          739.99, // F#5
          783.99, // G5
          987.77, // B5
          1046.5, // C6
          1318.51, // E6
          1479.98, // F#6
          1567.98, // G6
        ];
        let cursor = now + 0.05;
        lydianClimb.forEach((freq, i) => {
          const progress = i / (lydianClimb.length - 1);
          const step = 0.24 - progress * 0.11; // 从舒缓渐趋轻盈流淌
          const pan = Math.sin(i * 1.15) * 0.45;
          playMagicNote(freq, cursor, 1.25 + progress * 0.45, 0.052 + progress * 0.015, pan, 0.16);
          cursor += step;
        });

        // Layer 3: 魔法星尘微粒（攀升期零星闪烁 + 树顶亮起时仙尘洒满）
        const sparkleFreqs = [2093.0, 2349.32, 2637.02, 2959.96, 3135.96, 3951.07, 4186.01];
        for (let i = 0; i < 12; i += 1) {
          const tSpark = now + 0.55 + i * 0.22 + (Math.random() * 0.08 - 0.04);
          const f = sparkleFreqs[Math.floor(Math.random() * sparkleFreqs.length)];
          playMagicNote(f, tSpark, 0.42, 0.016, Math.random() * 1.2 - 0.6, 0.08);
        }

        // Layer 4: 3.35s 树顶星芒魔法绽放（Cmaj9#11 温暖光环和弦 + 璀璨星尘瀑布）
        const finaleTime = now + 3.32;
        const padChord = [261.63, 392.0, 493.88, 587.33, 739.99, 1046.5];
        padChord.forEach((freq, idx) => {
          const oscA = this.ctx.createOscillator();
          const oscB = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          oscA.type = 'sine';
          oscB.type = 'triangle';
          oscA.frequency.setValueAtTime(freq, finaleTime);
          oscB.frequency.setValueAtTime(freq, finaleTime);
          oscB.detune.value = idx % 2 === 0 ? 5 : -5;

          const lpf = this.ctx.createBiquadFilter();
          lpf.type = 'lowpass';
          lpf.frequency.setValueAtTime(2200, finaleTime);
          lpf.frequency.exponentialRampToValueAtTime(900, finaleTime + 2.6);

          g.gain.setValueAtTime(0.0001, finaleTime);
          g.gain.linearRampToValueAtTime(0.036, finaleTime + 0.14);
          g.gain.exponentialRampToValueAtTime(0.0001, finaleTime + 2.8);

          oscA.connect(lpf);
          oscB.connect(lpf);
          lpf.connect(g);
          g.connect(master);
          g.connect(delayL);
          oscA.start(finaleTime);
          oscB.start(finaleTime);
          oscA.stop(finaleTime + 2.9);
          oscB.stop(finaleTime + 2.9);
        });

        // 树顶点亮瞬间洒开的 10 颗晶莹星尘
        for (let i = 0; i < 10; i += 1) {
          const tBurst = finaleTime + 0.02 + i * 0.075 + Math.random() * 0.03;
          const f = sparkleFreqs[(i + Math.floor(Math.random() * 3)) % sparkleFreqs.length];
          playMagicNote(f, tBurst, 0.75, 0.026 * (1 - i * 0.06), Math.random() * 1.4 - 0.7, 0.12);
        }
      } else if (kind === 'fireplace') {
        // 点击壁炉拨旺炉火：温暖火焰呼啸燃起 + 几声清脆干柴噼啪火花
        const sr = this.ctx.sampleRate;
        const dur = 1.15;
        const buf = this.ctx.createBuffer(1, Math.floor(sr * dur), sr);
        const data = buf.getChannelData(0);
        let last = 0;
        for (let i = 0; i < data.length; i += 1) {
          const w = Math.random() * 2 - 1;
          last = (last + 0.06 * w) / 1.06;
          data[i] = w * 0.45 + last * 1.4;
        }
        const src = this.ctx.createBufferSource();
        src.buffer = buf;

        // 火焰呼地燃起的带通扫频
        const bpf = this.ctx.createBiquadFilter();
        bpf.type = 'bandpass';
        bpf.Q.value = 0.85;
        bpf.frequency.setValueAtTime(220, now);
        bpf.frequency.exponentialRampToValueAtTime(760, now + 0.24);
        bpf.frequency.exponentialRampToValueAtTime(300, now + dur);

        const whooshGain = this.ctx.createGain();
        whooshGain.gain.setValueAtTime(0.0001, now);
        whooshGain.gain.linearRampToValueAtTime(0.42, now + 0.16);
        whooshGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

        src.connect(bpf);
        bpf.connect(whooshGain);
        whooshGain.connect(this.ctx.destination);
        src.start(now);

        // 伴随 4 声清脆干柴火星噼啪
        [0.08, 0.21, 0.34, 0.56].forEach((offset, idx) => {
          const popLen = Math.floor(sr * 0.028);
          const popBuf = this.ctx.createBuffer(1, popLen, sr);
          const pd = popBuf.getChannelData(0);
          for (let i = 0; i < popLen; i += 1) {
            pd[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sr * 0.0042));
          }
          const popSrc = this.ctx.createBufferSource();
          popSrc.buffer = popBuf;

          const popFilter = this.ctx.createBiquadFilter();
          popFilter.type = 'bandpass';
          popFilter.frequency.value = 2200 + idx * 550 + Math.random() * 600;
          popFilter.Q.value = 1.5;

          const pg = this.ctx.createGain();
          pg.gain.setValueAtTime(0.24 - idx * 0.03, now + offset);
          pg.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.025);

          popSrc.connect(popFilter);
          popFilter.connect(pg);
          pg.connect(this.ctx.destination);
          popSrc.start(now + offset);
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
      // 1. 生成 8 秒无缝循环立体声粉红+布朗混合白噪音（自然温暖炉火基底）
      const sr = this.ctx.sampleRate;
      const len = sr * 8;
      const buf = this.ctx.createBuffer(2, len, sr);
      const fadeSamples = Math.floor(sr * 0.5);

      for (let ch = 0; ch < 2; ch += 1) {
        const out = buf.getChannelData(ch);
        let b0 = 0;
        let b1 = 0;
        let b2 = 0;
        let b3 = 0;
        let b4 = 0;
        let b5 = 0;
        let b6 = 0;
        let brown = 0;

        for (let i = 0; i < len; i += 1) {
          const white = Math.random() * 2 - 1;
          // Paul Kellet 粉红噪声滤波器
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.969 * b2 + white * 0.153852;
          b3 = 0.8665 * b3 + white * 0.3104856;
          b4 = 0.55 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.016898;
          const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
          b6 = white * 0.115926;

          // 柔和布朗低频 + 清晰粉红噪声基底
          brown = (brown + 0.022 * white) / 1.022;
          out[i] = Math.max(-0.95, Math.min(0.95, pink * 1.45 + brown * 2.2));
        }

        // 首尾 0.5s 交叉淡化，确保无缝循环
        for (let i = 0; i < fadeSamples; i += 1) {
          const t = i / fadeSamples;
          const tailIdx = len - fadeSamples + i;
          out[tailIdx] = out[tailIdx] * (1 - t) + out[i] * t;
        }
      }

      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      // 通道 A：低频温暖炉火呼呼气流（Cozy Hearth Rumble）
      const rumbleLpf = this.ctx.createBiquadFilter();
      rumbleLpf.type = 'lowpass';
      rumbleLpf.frequency.value = 320;
      rumbleLpf.Q.value = 0.65;

      const rumbleGain = this.ctx.createGain();
      rumbleGain.gain.value = 0.78;

      // 通道 B：中频清晰火焰燃烧沙沙白噪音（Realistic Flame Roar / White Noise）
      const flameBpf = this.ctx.createBiquadFilter();
      flameBpf.type = 'bandpass';
      flameBpf.frequency.value = 960;
      flameBpf.Q.value = 0.65;

      const flameGain = this.ctx.createGain();
      flameGain.gain.value = 0.36;

      // 缓慢双 LFO 呼吸调制，模拟炉火自然跃动与呼啸起伏
      const lfoRumble = this.ctx.createOscillator();
      lfoRumble.type = 'sine';
      lfoRumble.frequency.value = 0.26;
      const lfoRumbleDepth = this.ctx.createGain();
      lfoRumbleDepth.gain.value = 85;
      lfoRumble.connect(lfoRumbleDepth);
      lfoRumbleDepth.connect(rumbleLpf.frequency);
      lfoRumble.start();

      const lfoFlame = this.ctx.createOscillator();
      lfoFlame.type = 'sine';
      lfoFlame.frequency.value = 0.43;
      const lfoFlameDepth = this.ctx.createGain();
      lfoFlameDepth.gain.value = 0.11;
      lfoFlame.connect(lfoFlameDepth);
      lfoFlameDepth.connect(flameGain.gain);
      lfoFlame.start();

      src.connect(rumbleLpf);
      rumbleLpf.connect(rumbleGain);
      rumbleGain.connect(this.fireplaceGain);

      src.connect(flameBpf);
      flameBpf.connect(flameGain);
      flameGain.connect(this.fireplaceGain);

      src.start();
      this.synthFireplaceNode = src;

      // 通道 C：真实干柴火花微爆裂脉冲（纯白噪双频段瞬态，温暖清晰、毫无电子味）
      const crackleBufLen = Math.floor(sr * 0.036);
      const crackleBuf = this.ctx.createBuffer(1, crackleBufLen, sr);
      const crackleData = crackleBuf.getChannelData(0);
      for (let i = 0; i < crackleBufLen; i += 1) {
        const decay = Math.exp(-i / (sr * 0.0042));
        crackleData[i] = (Math.random() * 2 - 1) * decay;
      }

      const scheduleCrackle = () => {
        const nextDelayMs = 160 + Math.random() * 680;
        this.synthCrackleTimer = setTimeout(() => {
          if (this.ctx && this.fireplaceGain && !this.ambientMuted) {
            const now = this.ctx.currentTime;
            const burstCount = Math.random() < 0.35 ? (Math.random() < 0.4 ? 3 : 2) : 1;
            for (let b = 0; b < burstCount; b += 1) {
              const offset = b * (0.015 + Math.random() * 0.045);
              const popSrc = this.ctx.createBufferSource();
              popSrc.buffer = crackleBuf;

              // 一半偏清脆火花（2400-5200Hz），一半偏温暖木柴微裂（600-1400Hz）
              const isSpark = Math.random() > 0.38;
              const bpf = this.ctx.createBiquadFilter();
              bpf.type = 'bandpass';
              bpf.frequency.value = isSpark
                ? 2400 + Math.random() * 2800
                : 620 + Math.random() * 820;
              bpf.Q.value = isSpark ? 1.5 + Math.random() * 1.4 : 1.0 + Math.random() * 0.8;

              const g = this.ctx.createGain();
              const amp = isSpark
                ? 0.11 + Math.random() * 0.15
                : 0.14 + Math.random() * 0.14;
              g.gain.setValueAtTime(amp, now + offset);
              g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.026);

              popSrc.connect(bpf);
              bpf.connect(g);
              if (this.ctx.createStereoPanner) {
                const pan = this.ctx.createStereoPanner();
                pan.pan.value = Math.random() * 0.8 - 0.4;
                g.connect(pan);
                pan.connect(this.fireplaceGain);
              } else {
                g.connect(this.fireplaceGain);
              }
              popSrc.start(now + offset);
            }
          }
          scheduleCrackle();
        }, nextDelayMs);
      };

      scheduleCrackle();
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
