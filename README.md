<div align="center">
  <img src="public/logo/logos/logo.png" alt="ABYSS.DB Logo" width="100" height="100">
  <h1>ABYSS.DB — Fondo Abisal</h1>
  <p><strong>Enciclopedia visual interactiva dedicada a la vida en las profundidades oceánicas</strong></p>
  <p>
    <a href="README.md"><img src="https://img.shields.io/badge/Idioma-Español-0284c7?style=for-the-badge" alt="Español"></a>
    <a href="README.en.md"><img src="https://img.shields.io/badge/Language-English-1e293b?style=for-the-badge" alt="English"></a>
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
