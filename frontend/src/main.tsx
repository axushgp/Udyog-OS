import { StrictMode, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router";
import { MotionConfig } from "motion/react";
import ErrorPage from "./components/ErrorPage";
import { Shell } from "./components/Shell";
import Chat from "./pages/Chat";
import "./index.css";
import { fetchJSON } from "./lib/api";
import NotFound from "./pages/NotFound";

const MapPage = lazy(() => import("./pages/MapPage"));
const ZonesPage = lazy(() => import("./pages/ZonesPage"));
const Method = lazy(() => import("./pages/Method"));
const OSWorkspace = lazy(() => import("./pages/OSWorkspace"));
const ShareDossier = lazy(() => import("./pages/ShareDossier"));
const wait = <div className="h-[80vh]" />;

if ("scrollRestoration" in history) history.scrollRestoration = "manual";
try { sessionStorage.removeItem("react-router-scroll-positions"); } catch { /* storage blocked */ }

void fetchJSON("/api/overview").catch(() => { /* the page shows its own error state */ });

const router = createBrowserRouter([
  {
    path: "/", element: <Shell />, errorElement: <ErrorPage />, children: [
      { index: true, element: <Chat /> },
      { path: "os", element: <Suspense fallback={wait}><OSWorkspace /></Suspense> },
      { path: "map", element: <Suspense fallback={wait}><MapPage /></Suspense> },
      { path: "zones", element: <Suspense fallback={wait}><ZonesPage /></Suspense> },
      { path: "how-it-works", element: <Suspense fallback={wait}><Method /></Suspense> },
      { path: "share/:wsId", element: <Suspense fallback={wait}><ShareDossier /></Suspense> },
      { path: "*", element: <NotFound /> },
    ],
  },
]);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <RouterProvider router={router} />
    </MotionConfig>
  </StrictMode>,
);
