/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Optional API origin when frontend is hosted apart from FastAPI */
  readonly VITE_API_BASE?: string;
}
