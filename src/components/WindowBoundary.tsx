import { Component, type ReactNode } from "react";

/**
 * Around everything drawn from a program's window file. A program can write that file itself, so it
 * may hold anything: a window that can't be drawn gets a sentence in its place, where React would
 * otherwise take the whole page away. Another window (`of`) is tried afresh.
 */
export default class WindowBoundary extends Component<{ of: unknown; children: ReactNode }, { failed: boolean; of: unknown }> {
  state = { failed: false, of: this.props.of };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  static getDerivedStateFromProps(props: { of: unknown }, state: { of: unknown }) {
    return props.of === state.of ? null : { failed: false, of: props.of };
  }

  render() {
    return this.state.failed ? <p className="fx-none">This window can't be drawn: the program's window file isn't one that Java Arena's JavaFX writes.</p> : this.props.children;
  }
}
