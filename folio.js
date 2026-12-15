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
  if (item?.kind === "tiktok") {
    const wrapper = document.createElement("div");
    wrapper.className = "folio-tiktok";
    const player = document.createElement("iframe");
    player.title = `TikTok de ${project.title}`;
    player.allow = "fullscreen";
    player.src = `https://www.tiktok.com/player/v1/${project.tiktok_url.split("/").pop()}?rel=0`;
    const link = document.createElement("a");
    link.href = project.tiktok_url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "Ver en TikTok ↗";
    wrapper.append(player, link);
    return wrapper;
  }
  const image = document.createElement("img");
  image.src = item.src;
  image.alt = `Foto ${position + 1} de ${project.title}`;
  image.loading = position > 1 ? "lazy" : "eager";
  image.decoding = "async";
  image.width = item.width;
  image.height = item.height;
  return image;
}

function renderProjectMedia(container, project) {
  $$("video", container).forEach((video) => video.pause());
  const items = project.tiktok_url ? [{ kind: "tiktok" }, ...project.items] : project.items || [];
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
  const index = visibleProjects.findIndex((project) => project.id === button.dataset.work);
  if (index === -1) return;
  openViewer(visibleProjects, index, button);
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
  const button = event.target.closest("[data-work]");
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
  $(".folio-tiktok iframe", projectDialog)?.remove();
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
