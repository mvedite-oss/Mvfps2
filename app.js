const RELEASES_URL =
  "https://api.github.com/repos/mvedite-oss/Mvfps2/releases?per_page=100";
const GAME_EXTENSIONS = /\.(zip|apk|exe|7z|rar)$/i;
const VIDEO_EXTENSIONS = /\.(mp4|webm|m4v|ogv)$/i;
const YOUTUBE_URL_PATTERN =
  /https?:\/\/(?:www\.)?(?:youtube\.com\/[^\s)<>"']+|youtu\.be\/[^\s)<>"']+)/gi;

const featured = document.querySelector("#featured-version");
const versionList = document.querySelector("#version-list");
const versionCount = document.querySelector("#version-count");
const refreshButton = document.querySelector("#refresh-catalog");
const siteStatus = document.querySelector("#site-status");
const adminToggle = document.querySelector("#admin-toggle");
const adminPanel = document.querySelector("#admin-panel");
const adminLogin = document.querySelector("#admin-login");
const adminInstructions = document.querySelector("#admin-instructions");
const adminStatus = document.querySelector("#admin-status");
const tutorialDialog = document.querySelector("#tutorial-dialog");
const tutorialVideo = document.querySelector("#tutorial-video");
const tutorialTitle = document.querySelector("#tutorial-title");
const tutorialHint = document.querySelector("#tutorial-hint");
const tutorialError = document.querySelector("#tutorial-error");
const tutorialPlayerElement = document.querySelector("#tutorial-player");
const downloadLink = document.querySelector("#download-link");

const ADM_PASSWORD = "360";
let youtubeApiPromise;
let youtubePlayer;

function getYouTubeVideoId(text = "") {
  for (const match of text.matchAll(YOUTUBE_URL_PATTERN)) {
    try {
      const url = new URL(match[0].replace(/[.,;]+$/, ""));
      let videoId = "";
      if (url.hostname === "youtu.be") {
        videoId = url.pathname.split("/").filter(Boolean)[0] || "";
      } else if (url.hostname.endsWith("youtube.com")) {
        videoId =
          url.searchParams.get("v") ||
          url.pathname.match(/^\/(?:embed|shorts|live)\/([^/?]+)/)?.[1] ||
          "";
      }
      if (/^[A-Za-z0-9_-]{11}$/.test(videoId)) return videoId;
    } catch {
      // Ignore malformed links in release notes.
    }
  }
  return null;
}

function loadYouTubeApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (youtubeApiPromise) return youtubeApiPromise;

  youtubeApiPromise = new Promise((resolve, reject) => {
    const previousCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previousCallback?.();
      resolve(window.YT);
    };
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.onerror = () => {
      youtubeApiPromise = null;
      reject(new Error("Não foi possível carregar o player do YouTube."));
    };
    document.head.append(script);
  });
  return youtubeApiPromise;
}

function unlockDownload() {
  downloadLink.hidden = false;
  tutorialHint.textContent = "Tutorial concluído. Seu download está liberado.";
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });
}

function formatSize(bytes) {
  if (!Number.isFinite(Number(bytes)) || Number(bytes) < 0) return "Tamanho indisponível";
  if (Number(bytes) < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let size = Number(bytes) / 1024;
  let unitIndex = 0;
  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex += 1;
  }
  return `${size.toFixed(size < 10 ? 1 : 0)} ${units[unitIndex]}`;
}

function formatDate(value) {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(value));
}

function showSiteError(message) {
  siteStatus.textContent = message;
  siteStatus.dataset.kind = "error";
}

function openTutorial(version) {
  tutorialVideo.pause();
  youtubePlayer?.destroy();
  youtubePlayer = null;
  tutorialPlayerElement.replaceChildren();
  tutorialPlayerElement.hidden = true;
  tutorialVideo.hidden = true;
  tutorialVideo.removeAttribute("src");
  tutorialVideo.load();
  tutorialError.hidden = true;
  tutorialError.textContent = "";
  downloadLink.hidden = true;
  downloadLink.removeAttribute("href");
  downloadLink.removeAttribute("download");
  tutorialHint.textContent = "Assista ao tutorial até o fim para liberar o download.";
  tutorialTitle.textContent = `Tutorial ${version.name} ${version.version}`;
  downloadLink.href = version.game.browser_download_url;
  downloadLink.download = version.game.name;
  tutorialDialog.showModal();

  if (version.tutorial.youtubeId) {
    tutorialPlayerElement.hidden = false;
    loadYouTubeApi()
      .then((YT) => {
        youtubePlayer = new YT.Player(tutorialPlayerElement, {
          videoId: version.tutorial.youtubeId,
          playerVars: { playsinline: 1, origin: window.location.origin },
          events: {
            onReady: (event) => event.target.playVideo(),
            onStateChange: (event) => {
              if (event.data === YT.PlayerState.ENDED) unlockDownload();
            },
            onError: () => {
              tutorialError.textContent =
                "O YouTube não conseguiu reproduzir este vídeo. Confira se ele está público ou não listado.";
              tutorialError.hidden = false;
            },
          },
        });
      })
      .catch((error) => {
        tutorialError.textContent = error.message;
        tutorialError.hidden = false;
      });
    return;
  }

  tutorialVideo.hidden = false;
  tutorialVideo.src = version.tutorial.asset.browser_download_url;
  tutorialVideo.play().catch(() => {
    tutorialHint.textContent = "Pressione play para assistir ao tutorial.";
  });
}

function getVersion(release) {
  const game = release.assets.find((asset) =>
    GAME_EXTENSIONS.test(asset.name),
  );
  if (!game) return null;

  const tutorialAsset = release.assets.find((asset) =>
    VIDEO_EXTENSIONS.test(asset.name),
  );
  const youtubeId = getYouTubeVideoId(release.body);
  const version = release.tag_name.replace(/^v/i, "");
  const releaseName = release.name || "MV FPS";
  const name = releaseName.replace(/\s+v?\d[\w.-]*$/i, "").trim() || "MV FPS";

  return {
    id: release.id,
    name,
    version,
    game,
    tutorial: youtubeId
      ? { youtubeId }
      : tutorialAsset
        ? { asset: tutorialAsset }
        : null,
    created_at: release.published_at || release.created_at,
  };
}

function renderVersions(versions) {
  versionCount.textContent = `${versions.length} ${versions.length === 1 ? "versão" : "versões"}`;

  if (!versions.length) {
    featured.innerHTML = '<p class="muted">A primeira versão será publicada em breve pelo ADM.</p>';
    versionList.innerHTML =
      '<p class="empty-state">Ainda não há versões do jogo publicadas.</p>';
    return;
  }

  const latest = versions[0];
  featured.innerHTML = `
    <button class="hero-cta" type="button" data-version-id="${escapeHtml(latest.id)}" ${latest.tutorial ? "" : "disabled"}>
      Instalar agora
    </button>
    <p class="featured-meta">
      ${escapeHtml(latest.name)} · v${escapeHtml(latest.version)} · ${escapeHtml(formatSize(latest.game.size))}
    </p>
  `;
  if (latest.tutorial) {
    featured.querySelector("button").addEventListener("click", () => openTutorial(latest));
  }

  versionList.innerHTML = versions
    .map(
      (version) => `
        <article class="version-card">
          <div>
            <h3>${escapeHtml(version.name)} <span>v${escapeHtml(version.version)}</span></h3>
            <p>${escapeHtml(version.game.name)} · ${escapeHtml(formatSize(version.game.size))} · ${escapeHtml(formatDate(version.created_at))}</p>
          </div>
          <button
            class="download-version"
            type="button"
            data-version-id="${escapeHtml(version.id)}"
            ${version.tutorial ? "" : "disabled"}
            aria-label="Assistir tutorial e baixar ${escapeHtml(version.name)} versão ${escapeHtml(version.version)}"
          >${version.tutorial ? "Baixar" : "Sem tutorial"}</button>
        </article>
      `,
    )
    .join("");

  versionList.querySelectorAll("[data-version-id]").forEach((button) => {
    button.addEventListener("click", () => {
      const version = versions.find((item) => item.id === button.dataset.versionId);
      if (version?.tutorial) openTutorial(version);
    });
  });
}

async function loadVersions() {
  const response = await fetch(RELEASES_URL, {
    headers: { Accept: "application/vnd.github+json" },
  });
  if (!response.ok) {
    throw new Error(
      response.status === 404
        ? "O repositório ou o catálogo de versões não está disponível."
        : `O GitHub respondeu com erro ${response.status}.`,
    );
  }

  const releases = await response.json();
  const versions = releases
    .filter((release) => !release.draft && !release.prerelease)
    .map(getVersion)
    .filter(Boolean);
  renderVersions(versions);
}

adminToggle.addEventListener("click", () => {
  const isExpanded = !adminPanel.hidden;
  adminPanel.hidden = isExpanded;
  adminToggle.setAttribute("aria-expanded", String(!isExpanded));
  if (!isExpanded) {
    adminPanel.scrollIntoView({ behavior: "smooth", block: "start" });
    adminLogin.querySelector('input[name="password"]').focus();
  }
});

adminLogin.addEventListener("submit", (event) => {
  event.preventDefault();
  const password = new FormData(adminLogin).get("password");
  if (password !== ADM_PASSWORD) {
    adminStatus.textContent = "Senha incorreta.";
    adminStatus.dataset.kind = "error";
    return;
  }

  adminLogin.hidden = true;
  adminInstructions.hidden = false;
});

document.querySelector("#close-tutorial").addEventListener("click", () => {
  tutorialVideo.pause();
  youtubePlayer?.destroy();
  youtubePlayer = null;
  tutorialDialog.close();
});

tutorialVideo.addEventListener("ended", () => {
  unlockDownload();
});

tutorialVideo.addEventListener("error", () => {
  tutorialError.textContent =
    "Não foi possível reproduzir este vídeo. Publique o tutorial em formato MP4 ou WebM.";
  tutorialError.hidden = false;
});

tutorialDialog.addEventListener("close", () => {
  tutorialVideo.pause();
  youtubePlayer?.destroy();
  youtubePlayer = null;
  tutorialPlayerElement.replaceChildren();
});

refreshButton.addEventListener("click", async () => {
  refreshButton.disabled = true;
  refreshButton.textContent = "Atualizando…";
  siteStatus.textContent = "";
  delete siteStatus.dataset.kind;
  try {
    await loadVersions();
  } catch (error) {
    showSiteError(`Não foi possível atualizar o catálogo: ${error.message}`);
  } finally {
    refreshButton.disabled = false;
    refreshButton.textContent = "Atualizar";
  }
});

loadVersions().catch((error) => {
  featured.innerHTML = '<p class="muted">Catálogo indisponível no momento.</p>';
  versionList.innerHTML =
    '<p class="empty-state">Não foi possível carregar as versões.</p>';
  showSiteError(`Não foi possível carregar o catálogo: ${error.message}`);
});
