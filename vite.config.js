import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const fromSrc = (dir) =>
  fileURLToPath(new URL("./src/" + dir, import.meta.url));

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@/teacher-portal": fromSrc("teacher-portal"),
      "@/student-portal": fromSrc("student-portal"),
      "@/admin-portal": fromSrc("admin-portal"),
      "@/clerk-portal": fromSrc("clerk-portal"),
      "@/shared": fromSrc("shared"),
      "@/config": fromSrc("config"),
      "@/assets": fromSrc("assets"),
      "@": fromSrc(""),
    },
  },
});
