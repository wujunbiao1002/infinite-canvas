import { defineConfig } from "vite";
import { workbenchViteConfig } from "../../packages/workbench/vite";

export default defineConfig(({ command, isPreview }) => ({
    ...workbenchViteConfig(new URL("./", import.meta.url)),
    base: process.env.VITE_BASE || (command === "build" || isPreview ? "/infinite-canvas-v1/" : "/"),
}));
