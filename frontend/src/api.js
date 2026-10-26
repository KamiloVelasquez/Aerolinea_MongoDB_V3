// VITE_API_URL is the BACKEND origin, without /api. Empty uses Vite's local proxy.
export const API = `${(import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '')}/api`;
