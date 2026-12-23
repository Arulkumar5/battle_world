import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || 'Unexpected rendering error' };
  }

  componentDidCatch(error) {
    if (this.props.onError) this.props.onError(error);
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) return this.props.fallback(this.state.message, () => this.setState({ hasError: false, message: '' }));
      return (
        <div
          className="glass-card"
          style={{
            padding: 28,
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 12,
            margin: 16,
          }}
        >
          <AlertTriangle size={28} color="#fbbf24" />
          <h3>3D View Temporarily Unavailable</h3>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', maxWidth: 420 }}>
            {this.state.message}
          </p>
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => this.setState({ hasError: false, message: '' })}
          >
            <RotateCcw size={15} /> Retry View
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
