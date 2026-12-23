import React from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import HumanAnatomyModel from './HumanAnatomyModel';
import ErrorBoundary from '../ErrorBoundary';

/**
 * Compact interactive 3D preview used inside Body Systems cards and Muscle Library detail view.
 */
export default function BodySystemPreview({
  system = 'all',
  selectedId = null,
  height = 200,
  autoRotate = true,
  cameraPos = [0.45, 0.65, 3.35],
}) {
  const layerState = {
    skin: { visible: false, opacity: 0.18 },
    'superficial-muscles': {
      visible: system === 'all' || system === 'muscular' || Boolean(selectedId),
      opacity: system === 'muscular' || selectedId ? 0.96 : 0.25,
    },
    'deep-muscles': {
      visible: system === 'all' || system === 'muscular' || system === 'respiratory' || Boolean(selectedId),
      opacity: system === 'muscular' ? 0.9 : 0.35,
    },
    bones: {
      visible: true,
      opacity: system === 'skeletal' ? 1 : 0.52,
    },
    'internal-organs': {
      visible: ['all', 'nervous', 'circulatory', 'respiratory', 'digestive'].includes(system),
      opacity: 1,
    },
  };

  return (
    <ErrorBoundary fallback={() => <div style={{ height, display: 'grid', placeItems: 'center', fontSize: '0.8rem', color: 'var(--text-muted)' }}>3D Preview</div>}>
      <div style={{ width: '100%', height, background: '#07101f', overflow: 'hidden', borderRadius: 8 }}>
        <img
          src="/images/hero-anatomy.jpg"
          alt={`3D Human Anatomy Preview - ${system}`}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            objectPosition: 'center',
            display: 'block',
          }}
        />
      </div>
    </ErrorBoundary>
  );
}
