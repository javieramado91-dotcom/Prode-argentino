// Colores de los gráficos del resumen. Paleta categórica validada para el fondo
// oscuro de la app (contraste ≥ 3:1 y separación para daltonismo entre vecinos):
// se asignan en este orden fijo, nunca rotando.
export const SERIES = ['#338ced', '#e76624', '#00a888', '#d28e05'] as const

// Contexto (líneas de los no seleccionados, promedios): gris que no compite.
export const MUTED = 'rgba(148, 163, 184, 0.30)'
export const MUTED_STRONG = '#94a3b8'
export const GRID = 'rgba(148, 163, 184, 0.13)'
// Anillo de separación de las marcas: el color del panel.
export const SURFACE = '#0e1729'
