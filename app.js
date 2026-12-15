import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const config = window.MVFPS_CONFIG ?? {};
const isConfigured = Boolean(config.supabaseUrl && config.supabaseAnonKey);
const supabase = isConfigured
  ? createClient(config.supabaseUrl, config.supabaseAnonKey)
  : null;

const featured = document.querySelector("#featured-version");
const versionList = document.querySelector("#version-list");
const versionCount = document.querySelector("#version-count");
const siteStatus = document.querySelector("#site-status");
const adminToggle = document.querySelector("#admin-toggle");
const adminPanel = document.querySelector("#admin-panel");
const loginForm = document.querySelector("#login-form");
const publishForm = document.querySelector("#publish-form");
const signOutButton = document.querySelector("#sign-out");
const adminStatus = document.querySelector("#admin-status");
const tutorialDialog = document.querySelector("#tutorial-dialog");
const tutorialVideo = document.querySelector("#tutorial-video");
const tutorialTitle = document.querySelector("#tutorial-title");
const tutorialHint = document.querySelector("#tutorial-hint");
const downloadLink = document.querySelector("#download-link");

let currentUser = null;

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

function setAdminMessage(message, kind = "") {
  adminStatus.textContent = message;
  adminStatus.dataset.kind = kind;
}

function publicUrl(bucket, path, download = false) {
  const options = download ? { download: true } : undefined;
  return supabase.storage.from(bucket).getPublicUrl(path, options).data.publicUrl;
}

function openTutorial(version) {
  tutorialVideo.pause();
  tutorialVideo.removeAttribute("src");
  tutorialVideo.load();
  downloadLink.hidden = true;
  downloadLink.removeAttribute("href");
  downloadLink.removeAttribute("download");
  tutorialHint.textContent = "Assista ao tutorial até o fim para liberar o download.";
  tutorialTitle.textContent = `Tutorial ${version.name} ${version.version}`;
  tutorialVideo.src = publicUrl("tutorial-videos", version.tutorial_path);
  downloadLink.href = publicUrl("game-files", version.game_path, true);
  downloadLink.download = version.game_filename;
  tutorialDialog.showModal();
  tutorialVideo.play().catch(() => {
    tutorialHint.textContent = "Pressione play para assistir ao tutorial.";
  });
}

function renderVersions(versions) {
  versionCount.textContent = `${versions.length} ${versions.length === 1 ? "versão" : "versões"}`;

  if (!versions.length) {
    featured.innerHTML = '<p class="muted">A primeira versão será publicada em breve.</p>';
    versionList.innerHTML =
      '<p class="empty-state">Nenhuma versão publicada ainda.</p>';
    return;
  }

  const latest = versions[0];
  featured.innerHTML = `
    <button class="hero-cta" type="button" data-version-id="${escapeHtml(latest.id)}">
      Instalar agora
    </button>
    <p class="featured-meta">
      ${escapeHtml(latest.name)} · v${escapeHtml(latest.version)} · ${escapeHtml(formatSize(latest.game_size))}
    </p>
  `;
  featured.querySelector("button").addEventListener("click", () => openTutorial(latest));

  versionList.innerHTML = versions
    .map(
      (version) => `
        <article class="version-card">
          <div>
            <h3>${escapeHtml(version.name)} <span>v${escapeHtml(version.version)}</span></h3>
            <p>${escapeHtml(version.game_filename)} · ${escapeHtml(formatSize(version.game_size))} · ${escapeHtml(formatDate(version.created_at))}</p>
          </div>
          <button
            class="download-version"
            type="button"
            data-version-id="${escapeHtml(version.id)}"
            aria-label="Assistir tutorial e baixar ${escapeHtml(version.name)} versão ${escapeHtml(version.version)}"
          >Baixar</button>
        </article>
      `,
    )
    .join("");

  versionList.querySelectorAll("[data-version-id]").forEach((button) => {
    button.addEventListener("click", () => {
      const version = versions.find((item) => item.id === button.dataset.versionId);
      if (version) openTutorial(version);
    });
  });
}

async function loadVersions() {
  const { data, error } = await supabase
    .from("game_versions")
    .select(
      "id, name, version, game_path, game_filename, game_size, tutorial_path, created_at",
    )
    .order("created_at", { ascending: false });

  if (error) throw error;
  renderVersions(data);
}

async function updateAdminState(user) {
  currentUser = user;
  if (!user) {
    loginForm.hidden = false;
    publishForm.hidden = true;
    signOutButton.hidden = true;
    setAdminMessage("");
    return;
  }

  const { data, error } = await supabase
    .from("mvfps_admins")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    loginForm.hidden = false;
    publishForm.hidden = true;
    signOutButton.hidden = false;
    setAdminMessage(`Não foi possível verificar o acesso ADM: ${error.message}`, "error");
    return;
  }

  loginForm.hidden = true;
  signOutButton.hidden = false;
  publishForm.hidden = !data;
  setAdminMessage(data ? "Acesso de administrador confirmado." : "Este usuário não tem permissão de ADM.", data ? "success" : "error");
}

function safeFilename(filename) {
  const cleaned = filename
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || "arquivo";
}

async function uploadFile(bucket, file, userId) {
  const path = `${userId}/${crypto.randomUUID()}-${safeFilename(file.name)}`;
  const { error } = await supabase.storage.from(bucket).upload(path, file, {
    cacheControl: "3600",
    contentType: file.type || "application/octet-stream",
    upsert: false,
  });
  if (error) throw error;
  return path;
}

adminToggle.addEventListener("click", () => {
  const isExpanded = !adminPanel.hidden;
  adminPanel.hidden = isExpanded;
  adminToggle.setAttribute("aria-expanded", String(!isExpanded));
  if (!isExpanded) adminPanel.scrollIntoView({ behavior: "smooth", block: "start" });
});

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  setAdminMessage("Entrando…");
  const formData = new FormData(loginForm);
  const { data, error } = await supabase.auth.signInWithPassword({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (error) {
    setAdminMessage(`Não foi possível entrar: ${error.message}`, "error");
    return;
  }

  await updateAdminState(data.user);
});

signOutButton.addEventListener("click", async () => {
  const { error } = await supabase.auth.signOut();
  if (error) {
    setAdminMessage(`Não foi possível sair: ${error.message}`, "error");
    return;
  }
  await updateAdminState(null);
});

publishForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!currentUser) {
    setAdminMessage("Entre novamente para publicar uma versão.", "error");
    return;
  }

  const formData = new FormData(publishForm);
  const name = String(formData.get("name")).trim();
  const version = String(formData.get("version")).trim();
  const gameFile = formData.get("game");
  const tutorialFile = formData.get("tutorial");
  if (!(gameFile instanceof File) || !gameFile.size || !(tutorialFile instanceof File) || !tutorialFile.size) {
    setAdminMessage("Selecione o arquivo do jogo e o vídeo tutorial.", "error");
    return;
  }
  if (!tutorialFile.type.startsWith("video/")) {
    setAdminMessage("O tutorial precisa ser um arquivo de vídeo.", "error");
    return;
  }

  const submitButton = publishForm.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  setAdminMessage("Enviando arquivos… não feche esta página.");
  const uploaded = [];
  let published = false;
  try {
    const gamePath = await uploadFile("game-files", gameFile, currentUser.id);
    uploaded.push({ bucket: "game-files", path: gamePath });
    const tutorialPath = await uploadFile("tutorial-videos", tutorialFile, currentUser.id);
    uploaded.push({ bucket: "tutorial-videos", path: tutorialPath });

    const { error } = await supabase.from("game_versions").insert({
      name,
      version,
      game_path: gamePath,
      game_filename: gameFile.name,
      game_size: gameFile.size,
      tutorial_path: tutorialPath,
      tutorial_filename: tutorialFile.name,
      tutorial_size: tutorialFile.size,
    });
    if (error) throw error;
    published = true;

    publishForm.reset();
    setAdminMessage("Versão publicada com sucesso.", "success");
    try {
      await loadVersions();
    } catch (refreshError) {
      setAdminMessage(
        `Versão publicada, mas o catálogo não atualizou: ${refreshError.message}`,
        "error",
      );
    }
  } catch (error) {
    if (uploaded.length && !published) {
      const cleanupResults = await Promise.all(
        uploaded.map(({ bucket, path }) =>
          supabase.storage.from(bucket).remove([path]),
        ),
      );
      const cleanupError = cleanupResults.find((result) => result.error)?.error;
      const cleanupNote = cleanupError
        ? ` Os arquivos enviados não puderam ser removidos: ${cleanupError.message}`
        : "";
      setAdminMessage(`Falha ao publicar: ${error.message}.${cleanupNote}`, "error");
    } else if (!published) {
      setAdminMessage(`Falha ao enviar os arquivos: ${error.message}`, "error");
    }
  } finally {
    submitButton.disabled = false;
  }
});

document.querySelector("#close-tutorial").addEventListener("click", () => {
  tutorialVideo.pause();
  tutorialDialog.close();
});

tutorialVideo.addEventListener("ended", () => {
  downloadLink.hidden = false;
  tutorialHint.textContent = "Tutorial concluído. Seu download está liberado.";
});

tutorialDialog.addEventListener("close", () => {
  tutorialVideo.pause();
});

if (!isConfigured) {
  featured.innerHTML = '<p class="muted">Configure o Supabase para carregar o catálogo.</p>';
  versionList.innerHTML =
    '<p class="empty-state">Adicione a URL e a chave publishable do Supabase em config.js para ativar o catálogo.</p>';
  showSiteError("O site ainda precisa ser conectado ao Supabase. Veja as instruções no README.");
  loginForm.hidden = true;
} else {
  Promise.all([
    loadVersions().catch((error) => {
      showSiteError(`Não foi possível carregar o catálogo: ${error.message}`);
    }),
    supabase.auth.getSession().then(({ data, error }) => {
      if (error) throw error;
      return updateAdminState(data.session?.user ?? null);
    }),
  ]).catch((error) => {
    showSiteError(`Não foi possível conectar ao Supabase: ${error.message}`);
  });

  supabase.auth.onAuthStateChange((_event, session) => {
    setTimeout(() => {
      updateAdminState(session?.user ?? null);
    }, 0);
  });
}
