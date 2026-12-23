import React, { Suspense, useEffect, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Grid, OrbitControls, Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import HumanAnatomyModel from './HumanAnatomyModel';
import GLBModelLoader from './GLBModelLoader';
import ErrorBoundary from '../ErrorBoundary';

export const CAMERA_PRESETS = {
  front: { pos: [0, 0.62, 3.35], target: [0, 0.46, 0] },
  back: { pos: [0, 0.62, -3.35], target: [0, 0.46, 0] },
  left: { pos: [-3.3, 0.62, 0.1], target: [0, 0.46, 0] },
  right: { pos: [3.3, 0.62, 0.1], target: [0, 0.46, 0] },
  top: { pos: [0, 3.6, 0.6], target: [0, 0.46, 0] },
  reset: { pos: [0.45, 0.68, 3.45], target: [0, 0.46, 0] },
};

function CameraRig({ cameraPreset, customFocus, controlsRef, presetTick }) {
  const { camera } = useThree();
  const goalPos = useRef(null);
  const goalTarget = useRef(null);

  useEffect(() => {
    if (customFocus) {
      goalPos.current = new THREE.Vector3(customFocus[0], customFocus[1] - 0.35, customFocus[2]);
      goalTarget.current = new THREE.Vector3(0, customFocus[1] - 0.42, 0);
      return;
    }
    const preset = CAMERA_PRESETS[cameraPreset] || CAMERA_PRESETS.reset;
    goalPos.current = new THREE.Vector3(...preset.pos);
    goalTarget.current = new THREE.Vector3(...preset.target);
  }, [cameraPreset, customFocus, presetTick]);

  useFrame((_, delta) => {
    if (!goalPos.current || !goalTarget.current) return;
    const alpha = Math.min(1, delta * 5.2);
    camera.position.lerp(goalPos.current, alpha);
    if (controlsRef.current) {
      controlsRef.current.target.lerp(goalTarget.current, alpha);
      controlsRef.current.update();
    }
    if (camera.position.distanceTo(goalPos.current) < 0.025) {
      goalPos.current = null;
      goalTarget.current = null;
    }
  });

  return null;
}

export default function AnatomyCanvas({
  activeSystem = 'all',
  layerState,
  selectedId = null,
  showLabels = false,
  autoRotate = false,
  cameraPreset = 'reset',
  presetTick = 0,
  customFocus = null,
  onSelect,
  onHover,
  glbUrl = null,
  onGLBMeshSelect,
  onGLBMeta,
  compact = false,
  showGrid = true,
  highQuality = true,
}) {
  const controlsRef = useRef();
  const modelGroupRef = useRef();
  const [glbClearTick, setGlbClearTick] = useState(0);

  const defaultLayers = layerState || {
    skin: { visible: false, opacity: 0.28 },
    'superficial-muscles': { visible: true, opacity: 0.92 },
    'deep-muscles': { visible: true, opacity: 0.95 },
    bones: { visible: true, opacity: 1 },
    'internal-organs': { visible: true, opacity: 1 },
  };

  return (
    <ErrorBoundary>
      <div style={{ width: '100%', height: '100%', position: 'relative' }}>
        <Canvas
          shadows={highQuality}
          dpr={highQuality ? [1, 2] : [1, 1.25]}
          camera={{ position: [0.45, 0.68, 3.45], fov: 38, near: 0.1, far: 50 }}
          gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
          onPointerMissed={() => {
            if (onSelect) onSelect(null);
            if (glbUrl) {
              setGlbClearTick((t) => t + 1);
              if (onGLBMeshSelect) onGLBMeshSelect(null);
            }
          }}
        >
          {/* Medical dark studio lighting rig */}
          <ambientLight intensity={0.45} color="#cbd5e1" />
          <hemisphereLight args={['#bae6fd', '#0f172a', 0.65]} />
          <directionalLight
            position={[3.5, 4.5, 4]}
            intensity={1.55}
            color="#f8fafc"
            castShadow={highQuality}
            shadow-mapSize={[1024, 1024]}
          />
          <directionalLight position={[-3.5, 2.5, -2.5]} intensity={0.85} color="#22d3ee" />
          <pointLight position={[0, 1.8, 2.2]} intensity={0.65} color="#60a5fa" distance={8} />

          {/* Subtle holographic pedestal grid */}
          {showGrid && (
            <>
              <Grid
                position={[0, -0.92, 0]}
                args={[10, 10]}
                cellSize={0.35}
                cellThickness={0.5}
                cellColor="#0f2b4c"
                sectionSize={1.4}
                sectionThickness={1}
                sectionColor="#0e7490"
                fadeDistance={6.5}
                fadeStrength={1.6}
                infiniteGrid
              />
              <mesh position={[0, -0.91, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[0.55, 0.59, 64]} />
                <meshBasicMaterial color="#22d3ee" transparent opacity={0.55} />
              </mesh>
              <mesh position={[0, -0.91, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[0.85, 0.87, 64]} />
                <meshBasicMaterial color="#3b82f6" transparent opacity={0.32} />
              </mesh>
              <ContactShadows
                position={[0, -0.9, 0]}
                opacity={0.48}
                scale={3.6}
                blur={2.4}
                far={2.5}
                color="#020617"
              />
            </>
          )}

          {!compact && highQuality && (
            <Sparkles count={28} scale={[3.4, 3.2, 3.4]} size={1.6} speed={0.22} color="#38bdf8" opacity={0.35} />
          )}

          <Suspense fallback={null}>
            {glbUrl ? (
              <GLBModelLoader
                url={glbUrl}
                onSelectMesh={onGLBMeshSelect}
                onMetaLoaded={onGLBMeta}
                clearSelectionTick={glbClearTick}
                modelGroupRef={modelGroupRef}
              />
            ) : (
              <HumanAnatomyModel
                activeSystem={activeSystem}
                layerState={defaultLayers}
                selectedId={selectedId}
                showLabels={showLabels}
                autoRotate={autoRotate}
                onSelect={onSelect}
                onHover={onHover}
                modelGroupRef={modelGroupRef}
              />
            )}
          </Suspense>

          <OrbitControls
            ref={controlsRef}
            enableDamping
            dampingFactor={0.07}
            enablePan={!compact}
            minDistance={1.1}
            maxDistance={7.5}
            target={[0, 0.46, 0]}
            autoRotate={Boolean(glbUrl && autoRotate)}
            autoRotateSpeed={1.2}
          />
          <CameraRig
            cameraPreset={cameraPreset}
            customFocus={customFocus}
            controlsRef={controlsRef}
            presetTick={presetTick}
          />
        </Canvas>
      </div>
    </ErrorBoundary>
  );
}
