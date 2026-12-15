const RELEASES_URL =
  "https://api.github.com/repos/mvedite-oss/Mvfps2/releases?per_page=100";
const GAME_EXTENSIONS = /\.(zip|apk|exe|7z|rar)$/i;
const VIDEO_EXTENSIONS = /\.(mp4|webm|m4v|ogv)$/i;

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
const downloadLink = document.querySelector("#download-link");

const ADM_PASSWORD = "360";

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
  tutorialVideo.removeAttribute("src");
  tutorialVideo.load();
  tutorialError.hidden = true;
  tutorialError.textContent = "";
  downloadLink.hidden = true;
  downloadLink.removeAttribute("href");
  downloadLink.removeAttribute("download");
  tutorialHint.textContent = "Assista ao tutorial até o fim para liberar o download.";
  tutorialTitle.textContent = `Tutorial ${version.name} ${version.version}`;
  tutorialVideo.src = version.tutorial.browser_download_url;
  downloadLink.href = version.game.browser_download_url;
  downloadLink.download = version.game.name;
  tutorialDialog.showModal();
  tutorialVideo.play().catch(() => {
    tutorialHint.textContent = "Pressione play para assistir ao tutorial.";
  });
}

function getVersion(release) {
  const game = release.assets.find((asset) =>
    GAME_EXTENSIONS.test(asset.name),
  );
  if (!game) return null;

  const tutorial = release.assets.find((asset) =>
    VIDEO_EXTENSIONS.test(asset.name),
  );
  const version = release.tag_name.replace(/^v/i, "");
  const releaseName = release.name || "MV FPS";
  const name = releaseName.replace(/\s+v?\d[\w.-]*$/i, "").trim() || "MV FPS";

  return {
    id: release.id,
    name,
    version,
    game,
    tutorial,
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
  tutorialDialog.close();
});

tutorialVideo.addEventListener("ended", () => {
  downloadLink.hidden = false;
  tutorialHint.textContent = "Tutorial concluído. Seu download está liberado.";
});

tutorialVideo.addEventListener("error", () => {
  tutorialError.textContent =
    "Não foi possível reproduzir este vídeo. Publique o tutorial em formato MP4 ou WebM.";
  tutorialError.hidden = false;
});

tutorialDialog.addEventListener("close", () => {
  tutorialVideo.pause();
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
