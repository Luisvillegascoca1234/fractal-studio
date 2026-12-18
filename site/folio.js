const $ = (s, r = document) => r.querySelector(s),
  $$ = (s, r = document) => [...r.querySelectorAll(s)];
const grid = $("#portfolio-grid");
const filters = $(".portfolio-filters");
const projectDialog = $("#project-dialog");
const works = JSON.parse($("#published-works").textContent);
const cards = new Map([...grid.children].map(card => [$("[data-work]", card).dataset.work, card]));
let visibleProjects = works;
let viewerProjects = [];
let viewerIndex = 0;
let activeCategory = $('[aria-pressed="true"]', filters).dataset.category;
let returnFocus;

function photographyOrder({ title, description }) {
  if (/^Karen Zabala$/i.test(title.trim())) return -2;
  if (/^Karla Zabala$/i.test(title.trim())) return -1;
  const carnival = /\b(carnaval de oruro|convite|diablada|morenada|caporales|tobas|tinkus|suri sicuris|kullawada|llamerada|wititis|waca waca)\b/i;
  if (carnival.test(title) || carnival.test(description)) return 0;
  if (/\bparejas?\b/i.test(title)) return 2;
  if (/\bmascotas?\b/i.test(title)) return 3;
  if (/\bexterior(es)?\b/i.test(title)) return 4;
  return 1;
}

function renderPortfolio() {
  visibleProjects = works.filter(work => activeCategory === "all" || work.category === activeCategory);
  if (activeCategory === "fotografia") visibleProjects.sort((a, b) => photographyOrder(a) - photographyOrder(b));
  $$("button", filters).forEach(button => {
    button.setAttribute("aria-pressed", String(button.dataset.category === activeCategory));
  });
  grid.replaceChildren(...visibleProjects.map(work => { const card = cards.get(work.id); card.hidden = false; return card; }));
  grid.hidden = visibleProjects.length === 0;
  $("#portfolio-empty").hidden = !grid.hidden;
}

function projectMedia(project, item, position) {
  if (item.kind === "video") {
    const video = document.createElement("video");
    video.controls = true;
    video.playsInline = true;
    video.preload = "metadata";
    video.poster = project.cover;
    video.src = item.src;
    video.setAttribute("aria-label", project.title);
    return video;
  }
  const image = document.createElement("img");
  image.src = item.src;
  image.alt = `Foto ${position + 1} de ${project.title}`;
  image.loading = position > 1 ? "lazy" : "eager";
  image.decoding = "async";
  if (item.width && item.height) {
    image.width = item.width;
    image.height = item.height;
  }
  return image;
}

function renderProjectMedia(container, project) {
  $$("video", container).forEach((video) => video.pause());
  const items = project.items;
  container.classList.toggle("folio-viewer-gallery", items.length > 1);
  if (items.length < 2) {
    container.replaceChildren(projectMedia(project, items[0], 0));
    return;
  }

  const content = document.createDocumentFragment();
  const isPortrait = (item) => item?.kind === "image" && item.width > 0 && item.width < item.height;
  let pairPending = false;
  items.forEach((item, index) => {
    const figure = document.createElement("figure");
    figure.className = "folio-viewer-item";
    const startsPair = !pairPending && isPortrait(item) && isPortrait(items[index + 1]);
    if (startsPair || pairPending) figure.classList.add("folio-viewer-pair");
    pairPending = startsPair;
    figure.append(projectMedia(project, item, index));
    content.append(figure);
  });
  container.replaceChildren(content);
}

function renderProject() {
  const project = viewerProjects[viewerIndex];
  $("#project-title").textContent = project.title;
  $("#project-category").textContent = project.category_name;
  $("#project-description").textContent = project.description;
  $("#project-description").hidden = !project.description;
  $("#project-position").textContent = `${viewerIndex + 1} / ${viewerProjects.length}`;
  $(".folio-viewer-nav").hidden = viewerProjects.length < 2;
  renderProjectMedia($("#project-image"), project);
  projectDialog.scrollTop = 0;
}

function openViewer(projects, index, button) {
  viewerProjects = projects;
  viewerIndex = index;
  returnFocus = button;
  renderProject();
  projectDialog.showModal();
}

function showWork(button) {
  const projects = visibleProjects.filter((project) => !project.tiktok_url || project.privatePreview);
  const index = projects.findIndex((project) => project.id === button.dataset.work);
  if (index === -1) return;
  openViewer(projects, index, button);
}

function stepProject(direction) {
  const count = viewerProjects.length;
  if (count < 2) return;
  viewerIndex = (viewerIndex + direction + count) % count;
  renderProject();
}
$$("[data-project-step]", projectDialog).forEach((button) => {
  button.addEventListener("click", () => stepProject(Number(button.dataset.projectStep)));
});
projectDialog.addEventListener("keydown", (event) => {
  if (event.target.closest("video") || viewerProjects.length < 2) return;
  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    event.preventDefault();
    stepProject(event.key === "ArrowLeft" ? -1 : 1);
  }
});

grid.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-work]");
  if (button) showWork(button);
});
filters.addEventListener("click", (event) => {
  const filter = event.target.closest("[data-category]");
  if (!filter) return;
  activeCategory = filter.dataset.category;
  renderPortfolio();
});
$("[data-close]", projectDialog).addEventListener("click", () => projectDialog.close());
projectDialog.addEventListener("close", () => {
  $$("video", projectDialog).forEach((video) => video.pause());
  if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
});
projectDialog.addEventListener("click", (event) => {
  if (event.target !== projectDialog) return;
  const { left, right, top, bottom } = projectDialog.getBoundingClientRect();
  if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) {
    projectDialog.close();
  }
});
renderPortfolio();

// Keep the original Pages galleries visible while the portal loads newer work.
async function loadPortalWorks() {
  const response = await fetch("/api/portfolio", { cache: "no-store" });
  if (!response.ok) throw new Error("No se pudo cargar el portafolio del portal.");
  const published = await response.json();
  if (!published.length) return;
  const names = {
    fotografia: "Fotografía",
    video: "Video",
    drones: "Drones",
    social: "Social media",
  };
  if (published.some(work => work.category === "social")) {
    const all = $('[data-category="all"]', filters);
    const social = all.cloneNode(false);
    social.dataset.category = "social";
    social.textContent = names.social;
    filters.dataset.dynamic = "";
    all.before(social);
  }
  const template = [...cards.values()].find(card => $("button[data-work]", card));
  const additions = [];
  for (const work of published) {
    if (cards.has(work.id)) continue;
    const base = `/api/portfolio/${work.id}`;
    const cover = base + "/cover";
    const card = template.cloneNode(true);
    card.removeAttribute("data-cover-layout");
    const button = $("button", card);
    const name = $(".folio-name", card);
    name.id = "work-" + work.id;
    name.textContent = work.title;
    button.dataset.work = work.id;
    button.setAttribute("aria-labelledby", name.id);
    $(".folio-kind", card).textContent = names[work.category];
    const image = $("img", card);
    image.loading = "lazy";
    image.src = cover;
    if (work.has_video) {
      const play = document.createElement("span");
      play.className = "portfolio-play";
      play.setAttribute("aria-hidden", "true");
      play.textContent = "▶";
      image.after(play);
    }
    cards.set(work.id, card);
    additions.push({
      ...work, cover, category_name: names[work.category],
      items: [work.has_video ? { kind: "video", src: base + "/video" } : { kind: "image", src: cover }],
    });
  }
  works.unshift(...additions);
  renderPortfolio();
}
loadPortalWorks().catch(error => console.error(error));
