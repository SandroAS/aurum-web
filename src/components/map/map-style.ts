"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";

export const MAP_STYLE_LIGHT = "https://tiles.openfreemap.org/styles/positron";
export const MAP_STYLE_DARK = "https://tiles.openfreemap.org/styles/dark";

/** Key-less OpenFreeMap basemap that follows the site theme. */
export function useMapStyle() {
  const { resolvedTheme } = useTheme();
  return resolvedTheme === "dark" ? MAP_STYLE_DARK : MAP_STYLE_LIGHT;
}

/** null while checking, then whether WebGL is available (MapLibre requires it). */
export function useWebGLSupport() {
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => {
    try {
      const canvas = document.createElement("canvas");
      setOk(Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl")));
    } catch {
      setOk(false);
    }
  }, []);
  return ok;
}
