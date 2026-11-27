<a id="español"></a>
<div align="center">
  <img src="public/logo/logos/logo.png" alt="ABYSS.DB Logo" width="100" height="100">
  <h1>ABYSS.DB — Fondo Abisal</h1>
  <p><strong>Enciclopedia visual interactiva dedicada a la vida en las profundidades oceánicas</strong></p>
  <p>
    <a href="#español"><img src="https://img.shields.io/badge/Idioma-Español-0284c7?style=for-the-badge" alt="Español"></a>
    <a href="#english"><img src="https://img.shields.io/badge/Language-English-1e293b?style=for-the-badge" alt="English"></a>
  </p>
  <p>
    <a href="https://imc89.github.io/ABYSS.DB/">Explorar la web en vivo</a> ·
    <a href="#características">Características</a> ·
    <a href="#zonas-de-profundidad">Zonas de profundidad</a> ·
    <a href="#estructura-del-proyecto">Estructura</a>
  </p>
</div>

---

## Acerca del proyecto

**ABYSS.DB** (*Fondo Abisal*) es una guía de consulta visual y bilingüe (Español / Inglés) sobre las especies marinas que habitan las distintas capas del océano profundo. Diseñada como una aplicación web estática ligera, sin dependencias externas ni frameworks, ofrece una experiencia inmersiva con iluminación abisal, transiciones fluidas y navegación rápida.

> *En memoria de **Grafish** (`www7a.biglobe.ne.jp/~grafish/index.html`, octubre de 2004 – noviembre de 2026), web de referencia sobre la vida abisal que inspiró este proyecto.*

---

## Características

- **Buscador inteligente**: búsqueda instantánea por **nombre común** o **nombre científico (latín)**, insensible a mayúsculas y **acentos/diacríticos**.
- **Navegación por zonas de profundidad**: exploración ordenada por capas oceánicas con diagramas interactivos.
- **Colecciones ilustradas**: láminas de especies con visor de imagen ampliable, zoom y marcadores interactivos que señalan cada especie en la lámina.
- **Fichas detalladas de especies**: taxonomía (familia), zona de profundidad, tipo de hábitat, longitud, peso, dieta, distribución geográfica y estado de conservación (**IUCN**).
- **Índice alfabético completo**: listado filtrable por familia y ordenable por nombre común o científico.
- **Bilingüe (ES / EN)**: cambio de idioma en tiempo real con efecto *scramble* y persistencia en `localStorage`.
- **Diseño adaptable**: interfaz responsiva para escritorio, tableta y móvil, con soporte para navegación por teclado (`←` / `→` y `Esc`).

---

## Zonas de profundidad

1. **Mesopelágica** *(200 m – 1.000 m)*
2. **Batipelágica superior** *(1.000 m – 2.500 m)*
3. **Batipelágica inferior** *(2.500 m – 4.000 m)*
4. **Abisopelágica / Abisal** *(4.000 m – 6.000 m)*
5. **Hadopelágica / Hadal** *(> 6.000 m)*

---

## Estructura del proyecto

```text
.
├── index.html                  # Documento principal y vistas de la aplicación
├── css/                        # Hojas de estilo modulares (tema, vistas, responsive)
├── js/
│   ├── app.js                  # Lógica principal, navegación, colecciones y fichas
│   ├── i18n.js                 # Internacionalización y buscador con normalización
│   ├── info.js                 # Sección de información y curiosidades
│   ├── zones-diagram.js        # Diagrama interactivo de zonas oceánicas
│   ├── image-viewer.js         # Visor de imágenes con zoom y etiquetas
│   ├── sea-canvas.js           # Fondo marino animado en Canvas
│   ├── search-toggle-fx.js     # Efectos visuales del selector de búsqueda
│   └── collection-info.js      # Descripciones extendidas de colecciones
└── public/
    ├── cursor/                 # Cursores personalizados
    ├── data/                   # Datos de especies, descripciones y translations.json
    ├── galleries/              # Láminas por zona
    ├── species_galleries/      # Fotografías e ilustraciones de especies
    └── logo/
        ├── aboutme/            # Imagen de la sección "Acerca de"
        ├── grafish/            # Imágenes del homenaje a Grafish
        └── logos/              # Logotipos del proyecto (logo.png, logo1.png)
```

---

## Despliegue

El sitio se despliega automáticamente como página estática en **GitHub Pages** desde la rama principal del repositorio: [imc89.github.io/ABYSS.DB](https://imc89.github.io/ABYSS.DB/).

Para ejecutarlo localmente, basta con abrir `index.html` o servir la carpeta con cualquier servidor estático:

```bash
python3 -m http.server 8080
```

---

## Autor

Desarrollado por **IMC89**.

---

<a id="english"></a>
<div align="center">
  <img src="public/logo/logos/logo.png" alt="ABYSS.DB Logo" width="100" height="100">
  <h1>ABYSS.DB — Abyssal Depth</h1>
  <p><strong>Interactive visual encyclopedia dedicated to life in the ocean depths</strong></p>
  <p>
    <a href="#español"><img src="https://img.shields.io/badge/Idioma-Español-1e293b?style=for-the-badge" alt="Español"></a>
    <a href="#english"><img src="https://img.shields.io/badge/Language-English-0284c7?style=for-the-badge" alt="English"></a>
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
