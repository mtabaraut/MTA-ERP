import { Routes, Route } from "react-router-dom";
import ComingSoon from "../pages/ComingSoon.jsx";

export default function AdminRoutes() {
  return (
    <Routes>
      <Route path="*" element={<ComingSoon />} />
    </Routes>
  );
}
