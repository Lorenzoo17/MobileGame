import { Component, type ReactNode } from 'react'

/** Se il telefono non riesce ad avviare il 3D, lo spazio resta vuoto ma la pagina continua a funzionare. */
export class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? null : this.props.children
  }
}
