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
      <div style={{ width: '100%', height }}>
        <Canvas
          dpr={[1, 1.5]}
          camera={{ position: cameraPos, fov: 37 }}
          gl={{ antialias: true, alpha: true }}
        >
          <ambientLight intensity={0.55} />
          <hemisphereLight args={['#bae6fd', '#0f172a', 0.7]} />
          <directionalLight position={[2.8, 3.8, 3.2]} intensity={1.4} />
          <directionalLight position={[-3, 1.5, -2]} intensity={0.8} color="#22d3ee" />
          <HumanAnatomyModel
            activeSystem={system}
            layerState={layerState}
            selectedId={selectedId}
            autoRotate={autoRotate}
            disablePointer
          />
          <OrbitControls enableZoom={false} enablePan={false} target={[0, 0.45, 0]} />
        </Canvas>
      </div>
    </ErrorBoundary>
  );
}
