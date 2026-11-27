<div align="center">
  <img src="public/logo/logos/logo.png" alt="ABYSS.DB Logo" width="100" height="100">
  <h1>ABYSS.DB — Abyssal Depth</h1>
  <p><strong>Interactive visual encyclopedia dedicated to life in the ocean depths</strong></p>
  <p>
    <a href="README.md"><img src="https://img.shields.io/badge/Idioma-Español-1e293b?style=for-the-badge" alt="Español"></a>
    <a href="README.en.md"><img src="https://img.shields.io/badge/Language-English-0284c7?style=for-the-badge" alt="English"></a>
  </p>
  <p>
    <a href="https://imc89.github.io/ABYSS.DB/">Explore Live Website</a> ·
    <a href="#features">Features</a> ·
    <a href="#depth-zones">Depth Zones</a> ·
    <a href="#project-structure">Project Structure</a>
  </p>
</div>

---

## About the Project

**ABYSS.DB** (*Fondo Abisal*) is a visual, bilingual (Spanish / English) reference guide to the marine species inhabiting the different layers of the deep ocean. Built as a lightweight static web application with no external dependencies or frameworks, it delivers an immersive experience with abyssal lighting, smooth transitions, and fast navigation.

> *In memory of **Grafish** (`www7a.biglobe.ne.jp/~grafish/index.html`, October 2004 – November 2026), a landmark website about deep-sea life that inspired this project.*

---

## Features

- **Smart Search**: instant search by **common name** or **scientific (Latin) name**, case-insensitive and **accent/diacritic-insensitive**.
- **Depth Zone Navigation**: organized exploration across ocean layers with interactive diagrams.
- **Illustrated Collections**: species plates with an expandable image viewer, zoom controls, and interactive markers highlighting each species on the plate.
- **Detailed Species Profiles**: taxonomy (family), depth zone, habitat type, length, weight, diet, geographic distribution, and **IUCN** conservation status.
- **Complete Alphabetical Index**: filterable by family and sortable by common or scientific name.
- **Bilingual (ES / EN)**: real-time language switching with a *scramble* effect and persistence in `localStorage`.
- **Responsive Design**: adaptive layout for desktop, tablet, and mobile, with keyboard navigation support (`←` / `→` and `Esc`).

---

## Depth Zones

1. **Mesopelagic** *(200 m – 1,000 m)*
2. **Upper Bathypelagic** *(1,000 m – 2,500 m)*
3. **Lower Bathypelagic** *(2,500 m – 4,000 m)*
4. **Abyssopelagic / Abyssal** *(4,000 m – 6,000 m)*
5. **Hadopelagic / Hadal** *(> 6,000 m)*

---

## Project Structure

```text
.
├── index.html                  # Main document and application views
├── css/                        # Modular stylesheets (theme, views, responsive)
├── js/
│   ├── app.js                  # Core logic, navigation, collections, and species profiles
│   ├── i18n.js                 # Internationalization and accent-insensitive search
│   ├── info.js                 # Info section and facts carousel
│   ├── zones-diagram.js        # Interactive ocean zones diagram
│   ├── image-viewer.js         # Image viewer with zoom and species labels
│   ├── sea-canvas.js           # Animated deep-sea Canvas background
│   ├── search-toggle-fx.js     # Visual effects for the search mode toggle
│   └── collection-info.js      # Extended collection descriptions
└── public/
    ├── cursor/                 # Custom cursors
    ├── data/                   # Species data, descriptions, and translations.json
    ├── galleries/              # Zone illustration plates
    ├── species_galleries/      # Species photographs and illustrations
    └── logo/
        ├── aboutme/            # "About" section image
        ├── grafish/            # Grafish tribute images
        └── logos/              # Project logos (logo.png, logo1.png)
```

---

## Deployment

The site is automatically deployed as a static website on **GitHub Pages** from the `main` branch: [imc89.github.io/ABYSS.DB](https://imc89.github.io/ABYSS.DB/).

To run it locally, open `index.html` or serve the directory with any static server:

```bash
python3 -m http.server 8080
```

---

## Author

Developed by **IMC89**.
