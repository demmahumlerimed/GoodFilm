import { Suspense, lazy } from "react";
import { Routes, Route } from "react-router-dom";
import App from "./App";

// Detail pages are only needed once a title/person is opened — keep them out of
// the first-load bundle so Home paints sooner.
const MediaDetail = lazy(() => import("./pages/MediaDetail"));
const PersonDetail = lazy(() => import("./pages/PersonDetail"));

const PageFallback = <div className="min-h-screen bg-[#0C0D11]" aria-busy="true" />;

export default function AppRouter() {
  return (
    <Suspense fallback={PageFallback}>
      <Routes>
        <Route path="/media/movie/:id" element={<MediaDetail mediaType="movie" />} />
        <Route path="/media/tv/:id"    element={<MediaDetail mediaType="tv" />} />
        <Route path="/person/:id"      element={<PersonDetail />} />
        <Route path="*"                element={<App />} />
      </Routes>
    </Suspense>
  );
}
