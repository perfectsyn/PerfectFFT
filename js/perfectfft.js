(() => {
  "use strict";

  const musicPlayer = document.querySelector("[data-music-player]");
  const trackButtons = [...document.querySelectorAll("[data-track-title][data-track-src]")];
  const modeButtons = [...document.querySelectorAll("[data-visualizer-mode]")];
  const seekControl = document.querySelector("[data-visualizer-seek]");
  const seekTime = document.querySelector("[data-visualizer-seek-time]");
  const audioUpload = document.querySelector("[data-audio-upload]");
  const canvas = document.getElementById("frequency-canvas");
  const infoModal = document.querySelector("[data-info-modal]");
  const infoOpenButton = document.querySelector("[data-info-open]");
  const infoCloseButton = document.querySelector("[data-info-close]");

  if (!musicPlayer || trackButtons.length === 0 || !canvas) {
    return;
  }

  const ctx = canvas.getContext("2d", { alpha: false });
  const tracks = trackButtons.map((button) => ({
    title: button.dataset.trackTitle,
    src: button.dataset.trackSrc
  }));
  const visualizer = {
    audioContext: null,
    sourceNode: null,
    analyser: null,
    frequencyData: null,
    timeData: null,
    mode: "frequency",
    spectrogramHistory: [],
    width: 0,
    height: 0,
    dpr: 1,
    isSeeking: false,
    uploadedAudioUrl: null
  };

  function openInfoModal() {
    if (!infoModal) {
      return;
    }

    infoModal.hidden = false;
    infoModal.setAttribute("aria-hidden", "false");
    infoCloseButton?.focus();
  }

  function closeInfoModal() {
    if (!infoModal) {
      return;
    }

    infoModal.hidden = true;
    infoModal.setAttribute("aria-hidden", "true");
    infoOpenButton?.focus();
  }

  function setActiveTrack(activeButton) {
    trackButtons.forEach((button) => {
      const isActive = button === activeButton;
      button.classList.toggle("is-active", isActive);
      button.setAttribute("aria-pressed", String(isActive));
    });
  }

  function clearActiveTracks() {
    trackButtons.forEach((button) => {
      button.classList.remove("is-active");
      button.setAttribute("aria-pressed", "false");
    });
  }

  function graphBounds() {
    const labelGutter = Math.min(70, Math.max(48, visualizer.width * 0.09));
    const bottomGutter = 44;
    const topGutter = 16;
    const rightGutter = 14;
    return {
      left: labelGutter,
      top: topGutter,
      right: visualizer.width - rightGutter,
      bottom: visualizer.height - bottomGutter,
      width: Math.max(1, visualizer.width - labelGutter - rightGutter),
      height: Math.max(1, visualizer.height - topGutter - bottomGutter)
    };
  }

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    visualizer.dpr = Math.min(window.devicePixelRatio || 1, 2);
    visualizer.width = Math.max(1, Math.floor(rect.width));
    visualizer.height = Math.max(1, Math.floor(rect.height));
    canvas.width = Math.floor(visualizer.width * visualizer.dpr);
    canvas.height = Math.floor(visualizer.height * visualizer.dpr);
    ctx.setTransform(visualizer.dpr, 0, 0, visualizer.dpr, 0, 0);
    visualizer.spectrogramHistory = visualizer.spectrogramHistory.slice(-Math.floor(graphBounds().width));
  }

  function initializeVisualizer() {
    if (visualizer.analyser) {
      return visualizer.audioContext.resume();
    }

    const playerApi = musicPlayer.PerfectFFTMusicPlayer;
    if (!playerApi || !playerApi.audio) {
      return Promise.resolve();
    }

    const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
    visualizer.audioContext = new AudioContextConstructor();
    visualizer.sourceNode = visualizer.audioContext.createMediaElementSource(playerApi.audio);
    visualizer.analyser = visualizer.audioContext.createAnalyser();
    visualizer.analyser.fftSize = 2048;
    visualizer.analyser.smoothingTimeConstant = 0.78;
    visualizer.frequencyData = new Uint8Array(visualizer.analyser.frequencyBinCount);
    visualizer.timeData = new Uint8Array(visualizer.analyser.fftSize);
    visualizer.sourceNode.connect(visualizer.analyser);
    visualizer.analyser.connect(visualizer.audioContext.destination);
    return visualizer.audioContext.resume();
  }

  function playerAudio() {
    return musicPlayer.PerfectFFTMusicPlayer?.audio || null;
  }

  function isAudioPlaying() {
    const audio = playerAudio();
    return Boolean(audio && !audio.paused && !audio.ended && audio.currentTime > 0);
  }

  function formatSeekTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) {
      return "0:00";
    }
    const minutes = Math.floor(seconds / 60);
    const remainder = Math.floor(seconds % 60).toString().padStart(2, "0");
    return `${minutes}:${remainder}`;
  }

  function updateSeekControl() {
    if (!seekControl || !seekTime) {
      return;
    }

    const audio = playerAudio();
    const duration = audio && Number.isFinite(audio.duration) ? audio.duration : 0;
    const currentTime = audio && Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
    seekControl.disabled = duration <= 0;
    seekControl.max = String(duration);

    if (!visualizer.isSeeking) {
      seekControl.value = String(Math.min(currentTime, duration));
    }

    seekTime.textContent = `${formatSeekTime(currentTime)} / ${formatSeekTime(duration)}`;
  }

  function bindSeekControl() {
    if (!seekControl) {
      return;
    }

    seekControl.addEventListener("input", () => {
      visualizer.isSeeking = true;
      const audio = playerAudio();
      if (!audio || !Number.isFinite(audio.duration)) {
        return;
      }
      audio.currentTime = Math.min(Number(seekControl.value), audio.duration);
      updateSeekControl();
    });

    seekControl.addEventListener("change", () => {
      visualizer.isSeeking = false;
      updateSeekControl();
    });

    seekControl.addEventListener("pointerdown", () => {
      visualizer.isSeeking = true;
    });

    seekControl.addEventListener("pointerup", () => {
      visualizer.isSeeking = false;
      updateSeekControl();
    });
  }

  function clearCanvas() {
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, visualizer.width, visualizer.height);
  }

  function drawGraphFrame(bounds, xLabels, yLabels, xTitle, yTitle) {
    ctx.save();
    ctx.font = "12px \"Times New Roman\", serif";
    ctx.textBaseline = "middle";
    ctx.strokeStyle = "rgba(238, 111, 122, 0.26)";
    ctx.fillStyle = "rgba(255, 255, 255, 0.78)";
    ctx.lineWidth = 1;

    yLabels.forEach((label) => {
      const y = bounds.bottom - label.position * bounds.height;
      ctx.beginPath();
      ctx.moveTo(bounds.left, y);
      ctx.lineTo(bounds.right, y);
      ctx.stroke();
      ctx.textAlign = "right";
      ctx.fillText(label.text, bounds.left - 8, y);
    });

    xLabels.forEach((label) => {
      const x = bounds.left + label.position * bounds.width;
      ctx.beginPath();
      ctx.moveTo(x, bounds.top);
      ctx.lineTo(x, bounds.bottom);
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.fillText(label.text, x, bounds.bottom + 18);
    });

    ctx.strokeStyle = "rgba(238, 111, 122, 0.82)";
    ctx.beginPath();
    ctx.moveTo(bounds.left, bounds.top);
    ctx.lineTo(bounds.left, bounds.bottom);
    ctx.lineTo(bounds.right, bounds.bottom);
    ctx.stroke();

    ctx.fillStyle = "rgba(238, 111, 122, 0.86)";
    ctx.textAlign = "center";
    ctx.fillText(xTitle, bounds.left + bounds.width / 2, visualizer.height - 8);
    ctx.save();
    ctx.translate(14, bounds.top + bounds.height / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(yTitle, 0, 0);
    ctx.restore();
    ctx.restore();
  }

  function frequencyLabels() {
    const sampleRate = visualizer.audioContext ? visualizer.audioContext.sampleRate : 44100;
    const nyquist = sampleRate / 2;
    const maxKhz = nyquist / 1000;
    return [0, 0.25, 0.5, 0.75, 1].map((position) => ({
      position,
      text: position === 0 ? "0" : `${Math.round(maxKhz * position)}k`
    }));
  }

  function drawStaticSignal(bounds) {
    ctx.fillStyle = "rgba(238, 111, 122, 0.2)";
    if (visualizer.mode === "waveform") {
      ctx.strokeStyle = "rgba(238, 111, 122, 0.5)";
      ctx.beginPath();
      ctx.moveTo(bounds.left, bounds.top + bounds.height * 0.5);
      ctx.lineTo(bounds.right, bounds.top + bounds.height * 0.5);
      ctx.stroke();
      return;
    }

    const barCount = 48;
    const barGap = 3;
    const barWidth = Math.max(2, (bounds.width - (barCount - 1) * barGap) / barCount);
    for (let index = 0; index < barCount; index += 1) {
      const height = index % 2 === 0 ? 8 : 12;
      const x = bounds.left + index * (barWidth + barGap);
      ctx.fillRect(x, bounds.bottom - height, barWidth, height);
    }
  }

  function drawFrequencyBars() {
    clearCanvas();
    const bounds = graphBounds();
    drawGraphFrame(
      bounds,
      frequencyLabels(),
      [
        { position: 0, text: "0" },
        { position: 0.25, text: "0.25" },
        { position: 0.5, text: "0.50" },
        { position: 0.75, text: "0.75" },
        { position: 1, text: "1.00" }
      ],
      "Frequency (Hz)",
      "Magnitude"
    );

    if (!visualizer.analyser || !visualizer.frequencyData || !isAudioPlaying()) {
      drawStaticSignal(bounds);
      return;
    }

    visualizer.analyser.getByteFrequencyData(visualizer.frequencyData);

    const barCount = 96;
    const step = Math.max(1, Math.floor(visualizer.frequencyData.length / barCount));
    const barGap = 2;
    const barWidth = Math.max(2, (bounds.width - (barCount - 1) * barGap) / barCount);

    for (let index = 0; index < barCount; index += 1) {
      let sum = 0;
      for (let bin = 0; bin < step; bin += 1) {
        sum += visualizer.frequencyData[index * step + bin] || 0;
      }

      const magnitude = sum / step / 255;
      const eased = Math.pow(magnitude, 1.35);
      const height = Math.max(2, eased * bounds.height);
      const x = bounds.left + index * (barWidth + barGap);
      const y = bounds.bottom - height;
      const alpha = 0.42 + eased * 0.58;

      ctx.fillStyle = `rgba(238, 111, 122, ${alpha})`;
      ctx.fillRect(x, y, barWidth, height);
      ctx.fillStyle = `rgba(255, 255, 255, ${0.18 + eased * 0.32})`;
      ctx.fillRect(x, y, barWidth, 1);
    }
  }

  function drawWaveform() {
    clearCanvas();
    const bounds = graphBounds();
    drawGraphFrame(
      bounds,
      [
        { position: 0, text: "0" },
        { position: 0.25, text: "25" },
        { position: 0.5, text: "50" },
        { position: 0.75, text: "75" },
        { position: 1, text: "100" }
      ],
      [
        { position: 0, text: "-1.0" },
        { position: 0.25, text: "-0.5" },
        { position: 0.5, text: "0.0" },
        { position: 0.75, text: "0.5" },
        { position: 1, text: "1.0" }
      ],
      "Sample Window (%)",
      "Amplitude"
    );

    if (!visualizer.analyser || !visualizer.timeData || !isAudioPlaying()) {
      drawStaticSignal(bounds);
      return;
    }

    visualizer.analyser.getByteTimeDomainData(visualizer.timeData);
    ctx.strokeStyle = "rgba(238, 111, 122, 0.92)";
    ctx.lineWidth = 2;
    ctx.beginPath();

    for (let index = 0; index < visualizer.timeData.length; index += 1) {
      const position = index / (visualizer.timeData.length - 1);
      const amplitude = (visualizer.timeData[index] - 128) / 128;
      const x = bounds.left + position * bounds.width;
      const y = bounds.top + (0.5 - amplitude * 0.5) * bounds.height;
      if (index === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    }

    ctx.stroke();
  }

  function readSpectrogramColumn() {
    const rowCount = 96;
    const column = new Uint8Array(rowCount);

    visualizer.analyser.getByteFrequencyData(visualizer.frequencyData);
    const step = Math.max(1, Math.floor(visualizer.frequencyData.length / rowCount));
    for (let row = 0; row < rowCount; row += 1) {
      let sum = 0;
      for (let bin = 0; bin < step; bin += 1) {
        sum += visualizer.frequencyData[row * step + bin] || 0;
      }
      column[row] = Math.round(sum / step);
    }
    return column;
  }

  function spectrogramColor(value) {
    const normalized = value / 255;
    const red = Math.round(40 + normalized * 215);
    const green = Math.round(12 + Math.pow(normalized, 1.7) * 120);
    const blue = Math.round(18 + Math.pow(normalized, 2.4) * 95);
    return `rgb(${red}, ${green}, ${blue})`;
  }

  function drawSpectrogram() {
    clearCanvas();
    const bounds = graphBounds();
    drawGraphFrame(
      bounds,
      [
        { position: 0, text: "-10s" },
        { position: 0.25, text: "-7.5" },
        { position: 0.5, text: "-5" },
        { position: 0.75, text: "-2.5" },
        { position: 1, text: "0" }
      ],
      frequencyLabels(),
      "Time",
      "Frequency (Hz)"
    );

    if (!visualizer.analyser || !visualizer.frequencyData || !isAudioPlaying()) {
      return;
    }

    visualizer.spectrogramHistory.push(readSpectrogramColumn());
    const maxColumns = Math.max(1, Math.floor(bounds.width));
    visualizer.spectrogramHistory = visualizer.spectrogramHistory.slice(-maxColumns);

    const rowCount = visualizer.spectrogramHistory[0]?.length || 96;
    const columnWidth = Math.max(1, bounds.width / maxColumns);
    const rowHeight = Math.max(1, bounds.height / rowCount);
    const startX = bounds.right - visualizer.spectrogramHistory.length * columnWidth;

    visualizer.spectrogramHistory.forEach((column, columnIndex) => {
      const x = startX + columnIndex * columnWidth;
      for (let row = 0; row < rowCount; row += 1) {
        const value = column[row] || 0;
        const y = bounds.bottom - (row + 1) * rowHeight;
        ctx.fillStyle = spectrogramColor(value);
        ctx.fillRect(x, y, columnWidth + 0.5, rowHeight + 0.5);
      }
    });
  }

  function tick() {
    updateSeekControl();
    if (visualizer.mode === "spectrogram") {
      drawSpectrogram();
    } else if (visualizer.mode === "waveform") {
      drawWaveform();
    } else {
      drawFrequencyBars();
    }
    window.requestAnimationFrame(tick);
  }

  function setVisualizerMode(mode) {
    visualizer.mode = ["frequency", "waveform", "spectrogram"].includes(mode) ? mode : "frequency";
    modeButtons.forEach((button) => {
      const isActive = button.dataset.visualizerMode === visualizer.mode;
      button.classList.toggle("is-active", isActive);
      button.setAttribute("aria-pressed", String(isActive));
    });
  }

  trackButtons.forEach((button, index) => {
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", async () => {
      setActiveTrack(button);
      await initializeVisualizer();
      musicPlayer.dispatchEvent(new CustomEvent("perfectfft:music-tracks-change", {
        detail: {
          tracks,
          currentTrack: index,
          play: true
        }
      }));
    });
  });

  if (audioUpload) {
    audioUpload.addEventListener("change", async () => {
      const file = audioUpload.files && audioUpload.files[0];
      if (!file) {
        return;
      }

      if (visualizer.uploadedAudioUrl) {
        URL.revokeObjectURL(visualizer.uploadedAudioUrl);
      }

      visualizer.uploadedAudioUrl = URL.createObjectURL(file);
      clearActiveTracks();
      await initializeVisualizer();
      musicPlayer.dispatchEvent(new CustomEvent("perfectfft:music-tracks-change", {
        detail: {
          tracks: [{
            title: file.name,
            src: visualizer.uploadedAudioUrl
          }],
          currentTrack: 0,
          play: true
        }
      }));
      audioUpload.value = "";
    });
  }

  modeButtons.forEach((button) => {
    button.addEventListener("click", () => setVisualizerMode(button.dataset.visualizerMode));
  });

  infoOpenButton?.addEventListener("click", openInfoModal);
  infoCloseButton?.addEventListener("click", closeInfoModal);
  infoModal?.addEventListener("click", (event) => {
    if (event.target === infoModal) {
      closeInfoModal();
    }
  });
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && infoModal && !infoModal.hidden) {
      closeInfoModal();
    }
  });

  setVisualizerMode("frequency");
  bindSeekControl();
  updateSeekControl();
  resizeCanvas();
  tick();
  window.addEventListener("resize", resizeCanvas);
})();
