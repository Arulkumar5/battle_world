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

const IMAGE_HOTSPOTS = [
  { id: 'brain', label: 'Brain', system: 'nervous', x: 50, y: 12 },
  { id: 'cranium', label: 'Cranium', system: 'skeletal', x: 54, y: 14 },
  { id: 'clavicle', label: 'Clavicle', system: 'skeletal', x: 44, y: 23 },
  { id: 'trachea', label: 'Trachea', system: 'respiratory', x: 50, y: 24 },
  { id: 'deltoid', label: 'Deltoid', system: 'muscular', x: 37, y: 27 },
  { id: 'pectoralis-major', label: 'Pectoralis Major', system: 'muscular', x: 45, y: 31 },
  { id: 'lungs', label: 'Lungs', system: 'respiratory', x: 56, y: 31 },
  { id: 'heart', label: 'Heart', system: 'circulatory', x: 51, y: 34 },
  { id: 'biceps-brachii', label: 'Biceps Brachii', system: 'muscular', x: 35, y: 36 },
  { id: 'rib-cage', label: 'Rib Cage', system: 'skeletal', x: 43, y: 38 },
  { id: 'liver', label: 'Liver', system: 'digestive', x: 46, y: 41 },
  { id: 'stomach', label: 'Stomach', system: 'digestive', x: 54, y: 42 },
  { id: 'rectus-abdominis', label: 'Rectus Abdominis', system: 'muscular', x: 50, y: 46 },
  { id: 'intestines', label: 'Intestines', system: 'digestive', x: 50, y: 50 },
  { id: 'pelvis', label: 'Pelvis', system: 'skeletal', x: 50, y: 54 },
  { id: 'quadriceps', label: 'Quadriceps', system: 'muscular', x: 44, y: 65 },
  { id: 'femur', label: 'Femur', system: 'skeletal', x: 56, y: 65 },
  { id: 'patella', label: 'Patella', system: 'skeletal', x: 45, y: 74 },
  { id: 'tibia-fibula', label: 'Tibia & Fibula', system: 'skeletal', x: 55, y: 82 },
];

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
  const [hoveredHotspot, setHoveredHotspot] = useState(null);
  const [imgYaw, setImgYaw] = useState(0);
  const [imgZoom, setImgZoom] = useState(1);
  const dragRef = useRef(null);

  // Sync camera preset buttons (Front / Back / Left / Right / Reset) to image view
  useEffect(() => {
    if (glbUrl) return;
    if (cameraPreset === 'front' || cameraPreset === 'reset') {
      setImgYaw(0);
      setImgZoom(1);
    } else if (cameraPreset === 'back') {
      setImgYaw(180);
    } else if (cameraPreset === 'left') {
      setImgYaw(-32);
    } else if (cameraPreset === 'right') {
      setImgYaw(32);
    } else if (cameraPreset === 'top') {
      setImgYaw(0);
      setImgZoom(1.25);
    }
  }, [cameraPreset, presetTick, glbUrl]);

  // Continuous gentle rotation when Spin (autoRotate) is toggled on
  useEffect(() => {
    if (glbUrl || !autoRotate) return undefined;
    const id = setInterval(() => {
      setImgYaw((prev) => (prev + 1.4) % 360);
    }, 30);
    return () => clearInterval(id);
  }, [autoRotate, glbUrl]);

  const defaultLayers = layerState || {
    skin: { visible: false, opacity: 0.28 },
    'superficial-muscles': { visible: true, opacity: 0.92 },
    'deep-muscles': { visible: true, opacity: 0.95 },
    bones: { visible: true, opacity: 1 },
    'internal-organs': { visible: true, opacity: 1 },
  };

  return (
    <ErrorBoundary>
      <div style={{ width: '100%', height: '100%', position: 'relative', background: '#07101f' }}>
        {!glbUrl ? (
          (() => {
            const activeSpot = selectedId
              ? IMAGE_HOTSPOTS.find((s) => s.id === selectedId)
              : null;
            const effectiveScale = activeSpot ? Math.max(imgZoom, 2.15) : imgZoom;
            const originX = activeSpot ? `${activeSpot.x}%` : '50%';
            const originY = activeSpot ? `${activeSpot.y}%` : '50%';
            const normalizedYaw = ((imgYaw % 360) + 360) % 360;
            const isBackView = normalizedYaw > 90 && normalizedYaw < 270;

            return (
              <div
                onClick={() => {
                  if (dragRef.current?.moved) return;
                  if (onSelect) onSelect(null);
                }}
                onPointerDown={(e) => {
                  dragRef.current = { startX: e.clientX, startYaw: imgYaw, moved: false };
                }}
                onPointerMove={(e) => {
                  if (!dragRef.current) return;
                  const dx = e.clientX - dragRef.current.startX;
                  if (Math.abs(dx) > 4) dragRef.current.moved = true;
                  setImgYaw(dragRef.current.startYaw + dx * 0.45);
                }}
                onPointerUp={() => {
                  setTimeout(() => {
                    dragRef.current = null;
                  }, 0);
                }}
                onPointerLeave={() => {
                  dragRef.current = null;
                }}
                onWheel={(e) => {
                  e.preventDefault();
                  setImgZoom((z) => Math.min(3, Math.max(0.85, z - e.deltaY * 0.0012)));
                }}
                style={{
                  width: '100%',
                  height: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  position: 'relative',
                  background: '#07101f',
                  overflow: 'hidden',
                  perspective: '1100px',
                  cursor: dragRef.current ? 'grabbing' : activeSpot ? 'zoom-out' : 'grab',
                }}
              >
                {/* Reference Grid Overlay when Grid toggle is active */}
                {showGrid && (
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      pointerEvents: 'none',
                      backgroundImage:
                        'linear-gradient(rgba(34,211,238,0.12) 1px, transparent 1px), linear-gradient(90deg, rgba(34,211,238,0.12) 1px, transparent 1px)',
                      backgroundSize: '44px 44px',
                      opacity: 0.55,
                    }}
                  />
                )}

                <div
                  style={{
                    position: 'relative',
                    height: '100%',
                    aspectRatio: '1 / 1',
                    maxWidth: '100%',
                    transformStyle: 'preserve-3d',
                    transform: `scale(${effectiveScale}) rotateY(${imgYaw}deg)`,
                    transformOrigin: `${originX} ${originY}`,
                    transition: dragRef.current
                      ? 'none'
                      : 'transform 0.55s cubic-bezier(0.22, 1, 0.36, 1), transform-origin 0.55s cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                >
                  <img
                    src="/images/hero-anatomy.jpg"
                    alt={`3D Human Anatomy - ${activeSystem} view`}
                    draggable={false}
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'contain',
                      display: 'block',
                      userSelect: 'none',
                      filter: isBackView ? 'brightness(0.88) hue-rotate(-10deg)' : 'none',
                    }}
                  />

                  {/* Spotlight dim overlay around the selected part */}
                  {activeSpot && (
                    <div
                      style={{
                        position: 'absolute',
                        inset: 0,
                        pointerEvents: 'none',
                        background: `radial-gradient(circle 11% at ${activeSpot.x}% ${activeSpot.y}%, rgba(34,211,238,0.22) 0%, rgba(34,211,238,0.1) 55%, rgba(4,10,24,0.68) 100%)`,
                        transition: 'background 0.4s ease',
                        zIndex: 8,
                      }}
                    />
                  )}

                  {IMAGE_HOTSPOTS.map((spot) => {
                    const isSelected = selectedId === spot.id;
                    const isHovered = hoveredHotspot === spot.id;
                    const systemMatch = !activeSystem || activeSystem === 'all' || activeSystem === spot.system;
                    const showLabel = showLabels || isSelected || isHovered;

                    return (
                      <button
                        key={spot.id}
                        type="button"
                        aria-label={`Select ${spot.label}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (onSelect) onSelect(isSelected ? null : spot.id);
                        }}
                        onMouseEnter={() => {
                          setHoveredHotspot(spot.id);
                          if (onHover) onHover(spot.id);
                        }}
                        onMouseLeave={() => {
                          setHoveredHotspot(null);
                          if (onHover) onHover(null);
                        }}
                        style={{
                          position: 'absolute',
                          left: `${spot.x}%`,
                          top: `${spot.y}%`,
                          transform: 'translate(-50%, -50%)',
                          width: isSelected ? 42 : 12,
                          height: isSelected ? 42 : 12,
                          borderRadius: '50%',
                          border: isSelected ? '2px solid #22d3ee' : '1.5px solid #22d3ee',
                          background: isSelected ? 'rgba(34, 211, 238, 0.24)' : 'rgba(34, 211, 238, 0.35)',
                          boxShadow: isSelected
                            ? '0 0 0 4px rgba(34, 211, 238, 0.28), 0 0 26px rgba(34, 211, 238, 0.95), inset 0 0 14px rgba(34, 211, 238, 0.45)'
                            : '0 0 8px rgba(34, 211, 238, 0.5)',
                          cursor: 'pointer',
                          padding: 0,
                          opacity: activeSpot && !isSelected ? 0.18 : systemMatch || isSelected ? 1 : 0.25,
                          transition: 'all 0.22s ease',
                          zIndex: isSelected ? 20 : isHovered ? 15 : 5,
                        }}
                      >
                        {showLabel && (
                          <span
                            style={{
                              position: 'absolute',
                              left: '125%',
                              top: '50%',
                              transform: 'translateY(-50%)',
                              whiteSpace: 'nowrap',
                              padding: '2px 7px',
                              borderRadius: 5,
                              fontSize: isSelected ? '0.45rem' : '0.68rem',
                              fontWeight: isSelected ? 700 : 500,
                              color: isSelected ? '#04101f' : '#e2e8f0',
                              background: isSelected ? '#22d3ee' : 'rgba(4, 10, 24, 0.88)',
                              border: isSelected ? '1px solid #67e8f9' : '1px solid rgba(34, 211, 238, 0.45)',
                              boxShadow: '0 4px 12px rgba(0,0,0,0.45)',
                              pointerEvents: 'none',
                            }}
                          >
                            {spot.label}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })()
        ) : (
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
        )}
      </div>
    </ErrorBoundary>
  );
}
