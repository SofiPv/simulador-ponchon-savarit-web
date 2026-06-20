# Simulador Ponchon-Savarit Web

Aplicación web didáctica para visualizar el método Ponchon-Savarit aplicado a destilación binaria.

El proyecto trabaja con diagramas entalpía-composición, puntos ficticios de operación, balances de materia y energía, línea de alimentación y construcción gráfica de etapas.

---

## Objetivo del proyecto

Crear una herramienta visual para reforzar el método Ponchon-Savarit en operaciones de destilación.

El sistema permite:

- Visualizar un diagrama entalpía-composición H-x-y.
- Graficar curva de líquido saturado.
- Graficar curva de vapor saturado.
- Visualizar un diagrama auxiliar x-y.
- Ubicar el punto del destilado D.
- Ubicar el punto ficticio superior V'.
- Ubicar el punto de fondos W.
- Ubicar el punto ficticio inferior M'.
- Trazar la línea de alimentación M'-F-V'.
- Construir etapas gráficas aproximadas.
- Diferenciar sección de rectificación y agotamiento.
- Consultar balances principales.
- Copiar la tabla de etapas.
- Descargar resumen del cálculo.

---

## Tecnologías utilizadas

- HTML
- CSS
- JavaScript
- Canvas API
- MathJax
- GitHub Pages

---

## Estructura del repositorio

```text
simulador-ponchon-savarit-web/
├── index.html
├── styles.css
├── app.js
└── README.md
```

---

## Parámetros ajustables

El usuario puede modificar:

- `xD`: composición del destilado.
- `xB`: composición del producto de fondos.
- `zF`: composición de alimentación.
- `α`: volatilidad relativa.
- `R`: relación externa de reflujo.
- `QD'`: punto ficticio superior.
- `QW'`: punto ficticio inferior.
- Número máximo de etapas.

---

## Conceptos incluidos

### Punto V'

Representa un punto ficticio usado para la construcción gráfica en la sección de rectificación.

### Punto M'

Representa un punto ficticio usado para la construcción gráfica en la sección de agotamiento.

### Línea de alimentación

La línea que une `M'`, `F` y `V'` conecta las secciones de la columna y permite identificar el cambio de zona de operación.

### Balance de energía

El método considera entalpías, por eso es más riguroso que una construcción basada únicamente en balance de materia.

---

## Cómo usar el proyecto

Abre el archivo:

```text
index.html
```

en cualquier navegador moderno.

No requiere instalación de dependencias locales.

---

## Publicación en GitHub Pages

Este proyecto puede publicarse como sitio estático desde GitHub Pages.

Pasos generales:

1. Subir los archivos al repositorio.
2. Entrar a **Settings**.
3. Abrir **Pages**.
4. Seleccionar la rama `main`.
5. Guardar.
6. Abrir el enlace publicado por GitHub.

---

## Enfoque académico

Este simulador convierte el método Ponchon-Savarit en una experiencia visual e interactiva.

El objetivo es que el usuario pueda observar cómo los balances de materia y energía se representan sobre un diagrama entalpía-composición y cómo se construyen etapas gráficas para una separación binaria.

---

## Autora

**Sofía Pacheco**  
GitHub: [SofiPv](https://github.com/SofiPv)

---

## Licencia

Este proyecto se distribuye bajo licencia MIT.
