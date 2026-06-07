const musicPlayers = document.querySelectorAll("[data-music-player]");
const playbackDelay = 1000;

function formatMusicTime(totalSeconds) {
  if (!Number.isFinite(totalSeconds)) {
    return "0:00";
  }

  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.floor(totalSeconds % 60);
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

function parseMusicTracks(player) {
  try {
    return JSON.parse(player.dataset.musicTracks || "[]");
  } catch {
    return [];
  }
}

musicPlayers.forEach((player) => {
  let tracks = parseMusicTracks(player);
  const audio = new Audio();
  const previousButton = player.querySelector("[data-music-previous]");
  const toggleButton = player.querySelector("[data-music-toggle]");
  const loopButton = player.querySelector("[data-music-loop]");
  const nextButton = player.querySelector("[data-music-next]");
  const trackLabel = player.querySelector("[data-music-track]");
  const timeLabel = player.querySelector("[data-music-time]");
  const titleLabel = player.querySelector("[data-music-title]");
  const volumeSlider = player.querySelector("[data-music-volume]");
  let currentTrack = 0;
  let isPlaying = false;
  let isLooping = false;
  let delayId = null;

  function hasTracks() {
    return tracks.length > 0;
  }

  function currentSong() {
    return tracks[currentTrack];
  }

  function clearPlaybackDelay() {
    if (delayId) {
      window.clearTimeout(delayId);
      delayId = null;
    }
  }

  function renderPlayer() {
    trackLabel.textContent = hasTracks() ? `Track ${currentTrack + 1}/${tracks.length}` : "Track 0/0";
    timeLabel.textContent = `${formatMusicTime(audio.currentTime)} / ${formatMusicTime(audio.duration)}`;
    titleLabel.textContent = hasTracks() ? currentSong().title : "";
    toggleButton.classList.toggle("is-paused", !isPlaying);
    toggleButton.setAttribute("aria-label", isPlaying ? "Pause music" : "Play music");
    previousButton.disabled = !hasTracks();
    toggleButton.disabled = !hasTracks();
    nextButton.disabled = !hasTracks();
    loopButton.disabled = !hasTracks();
    loopButton.classList.toggle("is-active", isLooping);
    loopButton.setAttribute("aria-pressed", isLooping.toString());
  }

  function renderVolume() {
    const volume = Number(volumeSlider.value);
    const thumbSize = 8 + Math.round((volume / 100) * 14);
    audio.volume = volume / 100;
    volumeSlider.style.setProperty("--volume-thumb-size", `${thumbSize}px`);
  }

  player.PerfectFFTMusicPlayer = {
    audio
  };

  function loadTrack(trackIndex) {
    if (!hasTracks()) {
      return;
    }

    currentTrack = (trackIndex + tracks.length) % tracks.length;
    audio.src = currentSong().src;
    audio.currentTime = 0;
    renderPlayer();
  }

  function playImmediately() {
    if (!hasTracks()) {
      return;
    }

    clearPlaybackDelay();
    isPlaying = true;
    renderPlayer();
    audio.play().catch(() => {
      isPlaying = false;
      renderPlayer();
    });
  }

  function setTracks(nextTracks, trackIndex, shouldPlay) {
    const normalizedTracks = Array.isArray(nextTracks) ? nextTracks.filter((track) => track && track.title && track.src) : [];
    clearPlaybackDelay();
    audio.pause();
    tracks = normalizedTracks;
    currentTrack = 0;
    isPlaying = false;

    if (!hasTracks()) {
      audio.removeAttribute("src");
      audio.load();
      renderPlayer();
      return;
    }

    loadTrack(Number.isInteger(trackIndex) ? trackIndex : 0);

    if (shouldPlay) {
      playImmediately();
    }
  }

  function playAfterDelay() {
    if (!hasTracks()) {
      return;
    }

    clearPlaybackDelay();
    isPlaying = true;
    renderPlayer();
    delayId = window.setTimeout(() => {
      audio.play().catch(() => {
        isPlaying = false;
        renderPlayer();
      });
    }, playbackDelay);
  }

  function pausePlayback() {
    clearPlaybackDelay();
    audio.pause();
    isPlaying = false;
    renderPlayer();
  }

  function setTrack(trackIndex, shouldDelayPlayback) {
    if (!hasTracks()) {
      return;
    }

    clearPlaybackDelay();
    audio.pause();
    loadTrack(trackIndex);

    if (shouldDelayPlayback) {
      playAfterDelay();
    } else {
      isPlaying = false;
      renderPlayer();
    }
  }

  previousButton.addEventListener("click", () => setTrack(currentTrack - 1, isPlaying));
  nextButton.addEventListener("click", () => setTrack(currentTrack + 1, isPlaying));
  loopButton.addEventListener("click", () => {
    isLooping = !isLooping;
    renderPlayer();
  });
  volumeSlider.addEventListener("input", renderVolume);
  toggleButton.addEventListener("click", () => {
    if (!hasTracks()) {
      return;
    }

    if (isPlaying) {
      pausePlayback();
      return;
    }

    playImmediately();
  });
  audio.addEventListener("loadedmetadata", renderPlayer);
  audio.addEventListener("timeupdate", renderPlayer);
  audio.addEventListener("ended", () => {
    if (isLooping) {
      setTrack(currentTrack, true);
      return;
    }

    setTrack(currentTrack + 1, true);
  });

  renderPlayer();
  renderVolume();

  if (hasTracks()) {
    loadTrack(0);
  }

  player.addEventListener("perfectfft:music-tracks-change", (event) => {
    const detail = event.detail || {};
    setTracks(detail.tracks, detail.currentTrack, Boolean(detail.play));
  });
});
