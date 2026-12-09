"use client";

import { Component, type ReactNode } from "react";
import { MapFallback } from "./map-fallback";

/** Keeps the page usable if MapLibre throws (no WebGL, context lost, style failure). */
export class MapErrorBoundary extends Component<{ children: ReactNode; className?: string }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <MapFallback className={this.props.className} message="The map couldn't load. Results are still listed." /> : this.props.children;
  }
}
