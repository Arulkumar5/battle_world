import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { STRUCTURE_BY_ID } from '../../data/structures';

// Builds a smooth TubeGeometry from an array of [x, y, z] control points
function makeTube(points, radius = 0.015, tubularSegments = 24, radialSegments = 10, closed = false) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  return new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, closed);
}

// Reusable clickable, layer-aware, system-aware anatomical mesh wrapper
function AnatomyPart({
  structureId,
  system,
  layer,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = [1, 1, 1],
  geometry,
  color,
  roughness = 0.45,
  metalness = 0.06,
  baseOpacity = 1,
  emissive = '#000000',
  emissiveIntensity = 0,
  layerState,
  activeSystem,
  selectedId,
  hoveredId,
  onSelect,
  onHover,
  disablePointer = false,
  depthWrite,
  children,
}) {
  const lConfig = layerState?.[layer] || { visible: true, opacity: 1 };
  if (!lConfig.visible) return null;

  const isSelected = selectedId === structureId;
  const isHovered = hoveredId === structureId;
  const systemMatch = !activeSystem || activeSystem === 'all' || activeSystem === system;

  // Dim non-matching systems cleanly while keeping anatomical silhouette readable
  let opacity = baseOpacity * lConfig.opacity;
  if (!systemMatch && !isSelected) {
    opacity *= layer === 'skin' ? 0.35 : 0.16;
  }

  if (opacity <= 0.02) return null;

  const transparent = opacity < 0.99 || !systemMatch;
  const effectiveDepthWrite = depthWrite !== undefined ? depthWrite : opacity > 0.72;

  const finalEmissive = isSelected ? '#22d3ee' : isHovered ? '#38bdf8' : emissive;
  const finalEmissiveIntensity = isSelected ? 0.62 : isHovered ? 0.35 : emissiveIntensity;

  const handleClick = (e) => {
    if (disablePointer || !onSelect) return;
    e.stopPropagation();
    onSelect(structureId);
  };

  const handleOver = (e) => {
    if (disablePointer || !onHover) return;
    e.stopPropagation();
    onHover(structureId);
    document.body.style.cursor = 'pointer';
  };

  const handleOut = (e) => {
    if (disablePointer || !onHover) return;
    e.stopPropagation();
    onHover(null);
    document.body.style.cursor = 'auto';
  };

  const matProps = {
    color: isSelected ? '#67e8f9' : color,
    roughness: isSelected ? 0.28 : roughness,
    metalness,
    transparent,
    opacity,
    emissive: finalEmissive,
    emissiveIntensity: finalEmissiveIntensity,
    depthWrite: effectiveDepthWrite,
  };

  if (children) {
    return (
      <group
        name={structureId}
        position={position}
        rotation={rotation}
        scale={scale}
        onClick={handleClick}
        onPointerOver={handleOver}
        onPointerOut={handleOut}
      >
        {React.Children.map(children, (child) =>
          React.isValidElement(child) && child.props['data-mat'] !== false
            ? React.cloneElement(child, { _matProps: matProps, _partName: structureId })
            : child
        )}
      </group>
    );
  }

  return (
    <mesh
      name={structureId}
      geometry={geometry}
      position={position}
      rotation={rotation}
      scale={scale}
      castShadow={layer !== 'skin' && opacity > 0.6}
      receiveShadow
      onClick={handleClick}
      onPointerOver={handleOver}
      onPointerOut={handleOut}
    >
      <meshStandardMaterial {...matProps} />
    </mesh>
  );
}

// Helper inside multi-part AnatomyPart children
function MatMesh({ geometry, position, rotation, scale, _matProps, _partName, castShadow = true }) {
  return (
    <mesh
      name={_partName}
      geometry={geometry}
      position={position}
      rotation={rotation}
      scale={scale}
      castShadow={castShadow}
      receiveShadow
    >
      <meshStandardMaterial {..._matProps} />
    </mesh>
  );
}

/**
 * Modular Procedural 3D Human Anatomy Model.
 * Every bone, muscle group, organ, nerve, and vessel is a separate identifiable Three.js mesh
 * organized by BOTH body system (6 systems) and anatomical layer (5 layers).
 */
export default function HumanAnatomyModel({
  activeSystem = 'all',
  layerState,
  selectedId = null,
  showLabels = false,
  autoRotate = false,
  onSelect,
  onHover,
  disablePointer = false,
  modelGroupRef,
}) {
  const internalGroupRef = useRef();
  const groupRef = modelGroupRef || internalGroupRef;
  const heartRef = useRef();
  const leftLungRef = useRef();
  const rightLungRef = useRef();
  const diaphragmRef = useRef();
  const [hoveredId, setHoveredId] = useState(null);

  const handleHover = (id) => {
    setHoveredId(id);
    if (onHover) onHover(id);
  };

  // Precompute all sculpted organic geometries once via useMemo for crisp 60fps rendering
  const geo = useMemo(() => {
    const sphere = new THREE.SphereGeometry(1, 24, 18);
    const sphereHi = new THREE.SphereGeometry(1, 32, 24);
    const capsule = new THREE.CapsuleGeometry(0.1, 0.35, 10, 18);
    const cylinder = new THREE.CylinderGeometry(1, 1, 1, 16);
    const disc = new THREE.CylinderGeometry(0.036, 0.036, 0.022, 14);
    const box = new THREE.BoxGeometry(1, 1, 1);

    // Sculpted rib cage curves (10 pairs)
    const ribsLeft = [];
    const ribsRight = [];
    for (let i = 0; i < 10; i++) {
      const t = i / 9;
      const y = 1.32 - t * 0.34;
      const width = 0.145 + Math.sin(t * Math.PI * 0.85) * 0.068;
      const depth = 0.115 + Math.sin(t * Math.PI * 0.85) * 0.035;
      const frontY = y - 0.022 - t * 0.012;
      const isFalse = i >= 7;
      const frontX = isFalse ? 0.07 + (i - 7) * 0.022 : 0.024;
      const ptsR = [
        [0.022, y + 0.012, -0.095],
        [width * 0.72, y + 0.008, -depth * 0.72],
        [width, y - 0.012, 0.0],
        [width * 0.74, frontY, depth * 0.82],
        [frontX, frontY + (isFalse ? 0.004 : 0.012), depth * 0.92],
      ];
      const ptsL = ptsR.map(([x, py, z]) => [-x, py, z]);
      ribsRight.push(makeTube(ptsR, 0.0082 - t * 0.001, 22, 7));
      ribsLeft.push(makeTube(ptsL, 0.0082 - t * 0.001, 22, 7));
    }

    // Clavicles (S-curve)
    const clavicleR = makeTube(
      [
        [0.02, 1.35, 0.1],
        [0.085, 1.365, 0.115],
        [0.165, 1.355, 0.06],
        [0.225, 1.37, 0.015],
      ],
      0.012,
      18,
      8
    );
    const clavicleL = makeTube(
      [
        [-0.02, 1.35, 0.1],
        [-0.085, 1.365, 0.115],
        [-0.165, 1.355, 0.06],
        [-0.225, 1.37, 0.015],
      ],
      0.012,
      18,
      8
    );

    // Mandible (jawline)
    const mandible = makeTube(
      [
        [-0.072, 1.545, -0.01],
        [-0.064, 1.48, 0.032],
        [-0.032, 1.456, 0.078],
        [0, 1.452, 0.088],
        [0.032, 1.456, 0.078],
        [0.064, 1.48, 0.032],
        [0.072, 1.545, -0.01],
      ],
      0.013,
      24,
      8
    );

    // Pelvis iliac wings
    const iliacR = makeTube(
      [
        [0.03, 0.69, -0.085],
        [0.145, 0.74, -0.04],
        [0.165, 0.67, 0.045],
        [0.105, 0.59, 0.075],
        [0.015, 0.57, 0.082],
      ],
      0.024,
      22,
      10
    );
    const iliacL = makeTube(
      [
        [-0.03, 0.69, -0.085],
        [-0.145, 0.74, -0.04],
        [-0.165, 0.67, 0.045],
        [-0.105, 0.59, 0.075],
        [-0.015, 0.57, 0.082],
      ],
      0.024,
      22,
      10
    );

    // Spine S-curve
    const spineCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 1.45, -0.04),
      new THREE.Vector3(0, 1.32, -0.065),
      new THREE.Vector3(0, 1.14, -0.105),
      new THREE.Vector3(0, 0.92, -0.068),
      new THREE.Vector3(0, 0.74, -0.088),
      new THREE.Vector3(0, 0.59, -0.095),
    ]);

    // Spinal cord
    const spinalCord = makeTube(
      [
        [0, 1.52, -0.028],
        [0, 1.34, -0.052],
        [0, 1.14, -0.09],
        [0, 0.92, -0.056],
        [0, 0.78, -0.072],
      ],
      0.011,
      28,
      8
    );

    // Peripheral Nerves
    const nerveArmR = makeTube(
      [
        [0.02, 1.36, -0.04],
        [0.14, 1.33, -0.01],
        [0.26, 1.27, 0.0],
        [0.32, 1.0, -0.01],
        [0.36, 0.72, 0.02],
        [0.39, 0.52, 0.03],
      ],
      0.0052,
      24,
      6
    );
    const nerveArmL = makeTube(
      [
        [-0.02, 1.36, -0.04],
        [-0.14, 1.33, -0.01],
        [-0.26, 1.27, 0.0],
        [-0.32, 1.0, -0.01],
        [-0.36, 0.72, 0.02],
        [-0.39, 0.52, 0.03],
      ],
      0.0052,
      24,
      6
    );
    const nerveLegR = makeTube(
      [
        [0.02, 0.78, -0.06],
        [0.085, 0.65, -0.04],
        [0.12, 0.34, -0.025],
        [0.115, 0.0, -0.02],
        [0.112, -0.45, -0.015],
      ],
      0.006,
      26,
      6
    );
    const nerveLegL = makeTube(
      [
        [-0.02, 0.78, -0.06],
        [-0.085, 0.65, -0.04],
        [-0.12, 0.34, -0.025],
        [-0.115, 0.0, -0.02],
        [-0.112, -0.45, -0.015],
      ],
      0.006,
      26,
      6
    );

    // Aorta & Arteries
    const aortaArch = makeTube(
      [
        [0.02, 1.19, 0.04],
        [0.01, 1.28, 0.045],
        [-0.015, 1.26, -0.01],
        [-0.015, 1.06, -0.028],
        [-0.014, 0.76, -0.02],
      ],
      0.014,
      28,
      10
    );
    const carotidR = makeTube(
      [
        [0.005, 1.275, 0.03],
        [0.028, 1.38, 0.028],
        [0.034, 1.5, 0.025],
      ],
      0.0065,
      16,
      7
    );
    const carotidL = makeTube(
      [
        [-0.012, 1.272, 0.02],
        [-0.028, 1.38, 0.028],
        [-0.034, 1.5, 0.025],
      ],
      0.0065,
      16,
      7
    );
    const artLegR = makeTube(
      [
        [0.014, 0.76, -0.02],
        [0.075, 0.63, 0.015],
        [0.105, 0.34, 0.018],
        [0.105, 0.0, 0.01],
        [0.105, -0.42, 0.01],
      ],
      0.007,
      24,
      7
    );
    const artLegL = makeTube(
      [
        [-0.014, 0.76, -0.02],
        [-0.075, 0.63, 0.015],
        [-0.105, 0.34, 0.018],
        [-0.105, 0.0, 0.01],
        [-0.105, -0.42, 0.01],
      ],
      0.007,
      24,
      7
    );

    // Vena Cava & Veins
    const venaCava = makeTube(
      [
        [-0.04, 1.48, 0.012],
        [-0.038, 1.32, 0.01],
        [-0.034, 1.18, 0.015],
        [-0.036, 0.96, -0.018],
        [-0.034, 0.75, -0.018],
      ],
      0.013,
      24,
      9
    );
    const veinLegR = makeTube(
      [
        [0.028, 0.75, -0.018],
        [0.09, 0.62, 0.01],
        [0.122, 0.34, 0.012],
        [0.122, -0.38, 0.005],
      ],
      0.006,
      22,
      7
    );
    const veinLegL = makeTube(
      [
        [-0.028, 0.75, -0.018],
        [-0.09, 0.62, 0.01],
        [-0.122, 0.34, 0.012],
        [-0.122, -0.38, 0.005],
      ],
      0.006,
      22,
      7
    );

    // Trachea & Bronchi
    const tracheaTube = makeTube(
      [
        [0, 1.42, 0.03],
        [0, 1.32, 0.025],
        [0, 1.24, 0.015],
      ],
      0.017,
      16,
      12
    );
    const bronchusR = makeTube(
      [
        [0, 1.24, 0.015],
        [0.055, 1.2, 0.01],
        [0.09, 1.17, 0.0],
      ],
      0.011,
      12,
      8
    );
    const bronchusL = makeTube(
      [
        [0, 1.24, 0.015],
        [-0.055, 1.2, 0.01],
        [-0.09, 1.17, 0.0],
      ],
      0.011,
      12,
      8
    );

    // Stomach J-curve
    const stomachTube = makeTube(
      [
        [0.012, 1.0, 0.025],
        [0.055, 0.96, 0.055],
        [0.095, 0.91, 0.06],
        [0.078, 0.85, 0.058],
        [0.025, 0.845, 0.048],
      ],
      0.036,
      22,
      14
    );

    // Large intestine frame (colon)
    const colon = makeTube(
      [
        [-0.095, 0.67, 0.055],
        [-0.108, 0.81, 0.052],
        [-0.05, 0.835, 0.068],
        [0.05, 0.835, 0.068],
        [0.108, 0.81, 0.052],
        [0.1, 0.66, 0.045],
        [0.035, 0.625, 0.02],
        [0.0, 0.585, -0.02],
      ],
      0.024,
      36,
      12
    );

    // Small intestine coils
    const smallBowel = makeTube(
      [
        [-0.055, 0.785, 0.058],
        [0.055, 0.77, 0.068],
        [-0.06, 0.735, 0.062],
        [0.055, 0.71, 0.068],
        [-0.05, 0.678, 0.062],
        [0.04, 0.658, 0.056],
      ],
      0.02,
      44,
      10
    );

    // Translucent Skin Torso Lathe
    const skinProfile = [
      new THREE.Vector2(0.0, 0.52),
      new THREE.Vector2(0.16, 0.56),
      new THREE.Vector2(0.205, 0.67),
      new THREE.Vector2(0.175, 0.82),
      new THREE.Vector2(0.185, 0.96),
      new THREE.Vector2(0.228, 1.15),
      new THREE.Vector2(0.238, 1.29),
      new THREE.Vector2(0.145, 1.385),
      new THREE.Vector2(0.072, 1.415),
      new THREE.Vector2(0.068, 1.475),
      new THREE.Vector2(0.0, 1.49),
    ];
    const skinTorso = new THREE.LatheGeometry(skinProfile, 36);
    skinTorso.scale(1.06, 1, 0.74);

    return {
      sphere,
      sphereHi,
      capsule,
      cylinder,
      disc,
      box,
      ribsLeft,
      ribsRight,
      clavicleR,
      clavicleL,
      mandible,
      iliacR,
      iliacL,
      spineCurve,
      spinalCord,
      nerveArmR,
      nerveArmL,
      nerveLegR,
      nerveLegL,
      aortaArch,
      carotidR,
      carotidL,
      artLegR,
      artLegL,
      venaCava,
      veinLegR,
      veinLegL,
      tracheaTube,
      bronchusR,
      bronchusL,
      stomachTube,
      colon,
      smallBowel,
      skinTorso,
    };
  }, []);

  // Dispose procedurally created geometries on unmount to free GPU memory
  useEffect(() => {
    return () => {
      Object.values(geo).forEach((item) => {
        if (Array.isArray(item)) {
          item.forEach((g) => g?.dispose?.());
        } else {
          item?.dispose?.();
        }
      });
    };
  }, [geo]);

  // Subtle lifelike physiological animations (heartbeat, breathing lungs, diaphragm)
  useFrame((state, delta) => {
    const t = state.clock.getElapsedTime();
    if (autoRotate && groupRef?.current) {
      groupRef.current.rotation.y += delta * 0.32;
    }
    if (heartRef.current) {
      // Realistic subtle lub-dub pulse (~72 bpm)
      const beat = Math.pow(Math.max(0, Math.sin(t * 7.5)), 8) * 0.045 + Math.pow(Math.max(0, Math.sin(t * 7.5 - 0.5)), 12) * 0.025;
      heartRef.current.scale.setScalar(1 + beat);
    }
    const breath = Math.sin(t * 1.4) * 0.028;
    if (leftLungRef.current && rightLungRef.current) {
      leftLungRef.current.scale.set(1 + breath, 1 + breath * 0.6, 1 + breath);
      rightLungRef.current.scale.set(1 + breath, 1 + breath * 0.6, 1 + breath);
    }
    if (diaphragmRef.current) {
      diaphragmRef.current.position.y = 1.015 - breath * 0.45;
    }
  });

  // Spine vertebrae positions
  const vertebrae = useMemo(() => {
    const arr = [];
    for (let i = 0; i < 18; i++) {
      const u = i / 17;
      const pt = geo.spineCurve.getPoint(u);
      const scale = 0.78 + u * 0.48;
      arr.push({ pos: [pt.x, pt.y, pt.z], scale });
    }
    return arr;
  }, [geo.spineCurve]);

  const common = {
    layerState,
    activeSystem,
    selectedId,
    hoveredId,
    onSelect,
    onHover: handleHover,
    disablePointer,
  };

  // Pin labels shown when toggled or for the actively selected structure
  const labelStructures = showLabels
    ? ['brain', 'cranium', 'heart', 'lungs', 'liver', 'deltoid', 'biceps-brachii', 'pectoralis-major', 'intestines', 'pelvis', 'quadriceps', 'femur']
    : selectedId
      ? [selectedId]
      : [];

  return (
    <group ref={groupRef} position={[0, -0.42, 0]}>
      {/* ======================== SKELETAL SYSTEM (bones) ======================== */}
      <AnatomyPart structureId="cranium" system="skeletal" layer="bones" color="#e6dfd3" roughness={0.55} {...common}>
        <MatMesh geometry={geo.sphereHi} position={[0, 1.615, -0.005]} scale={[0.104, 0.122, 0.118]} />
        <MatMesh geometry={geo.sphere} position={[0, 1.545, 0.052]} scale={[0.072, 0.058, 0.058]} />
        {/* Eye socket recesses */}
        <mesh position={[0.036, 1.575, 0.092]} scale={[0.022, 0.017, 0.018]}>
          <sphereGeometry args={[1, 12, 10]} />
          <meshStandardMaterial color="#1e293b" roughness={0.9} />
        </mesh>
        <mesh position={[-0.036, 1.575, 0.092]} scale={[0.022, 0.017, 0.018]}>
          <sphereGeometry args={[1, 12, 10]} />
          <meshStandardMaterial color="#1e293b" roughness={0.9} />
        </mesh>
      </AnatomyPart>

      <AnatomyPart structureId="mandible" system="skeletal" layer="bones" geometry={geo.mandible} color="#dfd7c8" roughness={0.55} {...common} />

      <AnatomyPart structureId="spine" system="skeletal" layer="bones" color="#ddd5c7" roughness={0.58} {...common}>
        {vertebrae.map((v, idx) => (
          <MatMesh
            key={idx}
            geometry={geo.disc}
            position={v.pos}
            scale={[v.scale, 1.15, v.scale * 0.95]}
          />
        ))}
        {/* Sacrum wedge */}
        <MatMesh geometry={geo.sphere} position={[0, 0.61, -0.09]} scale={[0.068, 0.078, 0.038]} />
      </AnatomyPart>

      <AnatomyPart structureId="clavicle" system="skeletal" layer="bones" color="#e5ded0" roughness={0.52} {...common}>
        <MatMesh geometry={geo.clavicleR} />
        <MatMesh geometry={geo.clavicleL} />
      </AnatomyPart>

      <AnatomyPart structureId="sternum" system="skeletal" layer="bones" color="#e5ded0" roughness={0.5} {...common}>
        <MatMesh geometry={geo.box} position={[0, 1.29, 0.115]} scale={[0.056, 0.07, 0.018]} />
        <MatMesh geometry={geo.box} position={[0, 1.16, 0.12]} scale={[0.038, 0.19, 0.016]} />
        <MatMesh geometry={geo.sphere} position={[0, 1.045, 0.116]} scale={[0.014, 0.034, 0.01]} />
      </AnatomyPart>

      <AnatomyPart structureId="rib-cage" system="skeletal" layer="bones" color="#dfd8ca" roughness={0.56} {...common}>
        {geo.ribsRight.map((rg, i) => (
          <MatMesh key={`r-${i}`} geometry={rg} />
        ))}
        {geo.ribsLeft.map((lg, i) => (
          <MatMesh key={`l-${i}`} geometry={lg} />
        ))}
      </AnatomyPart>

      <AnatomyPart structureId="pelvis" system="skeletal" layer="bones" color="#e0d8c9" roughness={0.55} {...common}>
        <MatMesh geometry={geo.iliacR} />
        <MatMesh geometry={geo.iliacL} />
        <MatMesh geometry={geo.sphere} position={[0.105, 0.59, 0.02]} scale={[0.058, 0.072, 0.068]} />
        <MatMesh geometry={geo.sphere} position={[-0.105, 0.59, 0.02]} scale={[0.058, 0.072, 0.068]} />
      </AnatomyPart>

      <AnatomyPart structureId="humerus" system="skeletal" layer="bones" color="#e5dfd2" roughness={0.52} {...common}>
        <MatMesh geometry={geo.cylinder} position={[0.285, 1.11, 0.0]} rotation={[0, 0, 0.14]} scale={[0.022, 0.42, 0.022]} />
        <MatMesh geometry={geo.sphere} position={[0.255, 1.32, 0.0]} scale={[0.036, 0.036, 0.036]} />
        <MatMesh geometry={geo.cylinder} position={[-0.285, 1.11, 0.0]} rotation={[0, 0, -0.14]} scale={[0.022, 0.42, 0.022]} />
        <MatMesh geometry={geo.sphere} position={[-0.255, 1.32, 0.0]} scale={[0.036, 0.036, 0.036]} />
      </AnatomyPart>

      <AnatomyPart structureId="radius-ulna" system="skeletal" layer="bones" color="#dfd7c8" roughness={0.55} {...common}>
        <MatMesh geometry={geo.cylinder} position={[0.348, 0.72, 0.015]} rotation={[0.06, 0, 0.14]} scale={[0.013, 0.36, 0.013]} />
        <MatMesh geometry={geo.cylinder} position={[0.328, 0.72, 0.0]} rotation={[0.06, 0, 0.14]} scale={[0.012, 0.37, 0.012]} />
        <MatMesh geometry={geo.cylinder} position={[-0.348, 0.72, 0.015]} rotation={[0.06, 0, -0.14]} scale={[0.013, 0.36, 0.013]} />
        <MatMesh geometry={geo.cylinder} position={[-0.328, 0.72, 0.0]} rotation={[0.06, 0, -0.14]} scale={[0.012, 0.37, 0.012]} />
        {/* Hands */}
        <MatMesh geometry={geo.box} position={[0.372, 0.49, 0.024]} rotation={[0, 0, 0.14]} scale={[0.056, 0.11, 0.022]} />
        <MatMesh geometry={geo.box} position={[-0.372, 0.49, 0.024]} rotation={[0, 0, -0.14]} scale={[0.056, 0.11, 0.022]} />
      </AnatomyPart>

      <AnatomyPart structureId="femur" system="skeletal" layer="bones" color="#e6dfd3" roughness={0.5} {...common}>
        <MatMesh geometry={geo.cylinder} position={[0.125, 0.32, 0.0]} rotation={[0, 0, 0.06]} scale={[0.029, 0.56, 0.029]} />
        <MatMesh geometry={geo.sphere} position={[0.105, 0.59, 0.01]} scale={[0.036, 0.036, 0.036]} />
        <MatMesh geometry={geo.sphere} position={[0.112, 0.03, 0.0]} scale={[0.04, 0.03, 0.034]} />
        <MatMesh geometry={geo.cylinder} position={[-0.125, 0.32, 0.0]} rotation={[0, 0, -0.06]} scale={[0.029, 0.56, 0.029]} />
        <MatMesh geometry={geo.sphere} position={[-0.105, 0.59, 0.01]} scale={[0.036, 0.036, 0.036]} />
        <MatMesh geometry={geo.sphere} position={[-0.112, 0.03, 0.0]} scale={[0.04, 0.03, 0.034]} />
      </AnatomyPart>

      <AnatomyPart structureId="patella" system="skeletal" layer="bones" color="#ede7dc" roughness={0.45} {...common}>
        <MatMesh geometry={geo.sphere} position={[0.112, 0.032, 0.054]} scale={[0.026, 0.03, 0.016]} />
        <MatMesh geometry={geo.sphere} position={[-0.112, 0.032, 0.054]} scale={[0.026, 0.03, 0.016]} />
      </AnatomyPart>

      <AnatomyPart structureId="tibia-fibula" system="skeletal" layer="bones" color="#dfd7c8" roughness={0.54} {...common}>
        <MatMesh geometry={geo.cylinder} position={[0.108, -0.22, 0.006]} scale={[0.024, 0.48, 0.024]} />
        <MatMesh geometry={geo.cylinder} position={[0.132, -0.22, -0.012]} scale={[0.01, 0.46, 0.01]} />
        <MatMesh geometry={geo.cylinder} position={[-0.108, -0.22, 0.006]} scale={[0.024, 0.48, 0.024]} />
        <MatMesh geometry={geo.cylinder} position={[-0.132, -0.22, -0.012]} scale={[0.01, 0.46, 0.01]} />
        {/* Feet */}
        <MatMesh geometry={geo.box} position={[0.112, -0.465, 0.068]} scale={[0.078, 0.042, 0.195]} />
        <MatMesh geometry={geo.box} position={[-0.112, -0.465, 0.068]} scale={[0.078, 0.042, 0.195]} />
      </AnatomyPart>

      {/* ======================== INTERNAL ORGANS & VESSELS ======================== */}
      <AnatomyPart structureId="brain" system="nervous" layer="internal-organs" color="#f5b7c2" roughness={0.42} emissive="#facc15" emissiveIntensity={activeSystem === 'nervous' ? 0.25 : 0.05} {...common}>
        <MatMesh geometry={geo.sphereHi} position={[0.034, 1.635, -0.004]} scale={[0.048, 0.062, 0.08]} />
        <MatMesh geometry={geo.sphereHi} position={[-0.034, 1.635, -0.004]} scale={[0.048, 0.062, 0.08]} />
        {/* Cerebellum */}
        <MatMesh geometry={geo.sphere} position={[0, 1.56, -0.062]} scale={[0.056, 0.032, 0.036]} />
      </AnatomyPart>

      <AnatomyPart structureId="spinal-cord" system="nervous" layer="internal-organs" geometry={geo.spinalCord} color="#facc15" emissive="#facc15" emissiveIntensity={0.28} roughness={0.35} {...common} />

      <AnatomyPart structureId="peripheral-nerves" system="nervous" layer="internal-organs" color="#fde047" emissive="#eab308" emissiveIntensity={activeSystem === 'nervous' ? 0.42 : 0.14} roughness={0.3} {...common}>
        <MatMesh geometry={geo.nerveArmR} castShadow={false} />
        <MatMesh geometry={geo.nerveArmL} castShadow={false} />
        <MatMesh geometry={geo.nerveLegR} castShadow={false} />
        <MatMesh geometry={geo.nerveLegL} castShadow={false} />
      </AnatomyPart>

      {/* Pulsing Heart */}
      <group ref={heartRef} position={[0.032, 1.155, 0.045]}>
        <AnatomyPart structureId="heart" system="circulatory" layer="internal-organs" color="#e11d48" emissive="#be123c" emissiveIntensity={0.22} roughness={0.3} {...common}>
          <MatMesh geometry={geo.sphereHi} position={[0, 0, 0]} rotation={[0.1, 0, -0.35]} scale={[0.052, 0.068, 0.048]} />
          <MatMesh geometry={geo.sphere} position={[-0.025, 0.026, -0.005]} scale={[0.032, 0.034, 0.032]} />
        </AnatomyPart>
      </group>

      <AnatomyPart structureId="aorta" system="circulatory" layer="internal-organs" color="#ef4444" emissive="#dc2626" emissiveIntensity={activeSystem === 'circulatory' ? 0.3 : 0.1} roughness={0.32} {...common}>
        <MatMesh geometry={geo.aortaArch} castShadow={false} />
        <MatMesh geometry={geo.carotidR} castShadow={false} />
        <MatMesh geometry={geo.carotidL} castShadow={false} />
        <MatMesh geometry={geo.artLegR} castShadow={false} />
        <MatMesh geometry={geo.artLegL} castShadow={false} />
      </AnatomyPart>

      <AnatomyPart structureId="vena-cava" system="circulatory" layer="internal-organs" color="#3b82f6" emissive="#2563eb" emissiveIntensity={activeSystem === 'circulatory' ? 0.28 : 0.1} roughness={0.32} {...common}>
        <MatMesh geometry={geo.venaCava} castShadow={false} />
        <MatMesh geometry={geo.veinLegR} castShadow={false} />
        <MatMesh geometry={geo.veinLegL} castShadow={false} />
      </AnatomyPart>

      <AnatomyPart structureId="trachea" system="respiratory" layer="internal-organs" color="#7dd3fc" roughness={0.38} emissive="#0284c7" emissiveIntensity={activeSystem === 'respiratory' ? 0.22 : 0.05} {...common}>
        <MatMesh geometry={geo.tracheaTube} />
        <MatMesh geometry={geo.bronchusR} />
        <MatMesh geometry={geo.bronchusL} />
      </AnatomyPart>

      {/* Breathing Lungs */}
      <group ref={rightLungRef} position={[-0.088, 1.155, 0.01]}>
        <AnatomyPart structureId="lungs" system="respiratory" layer="internal-organs" color="#38bdf8" baseOpacity={0.82} roughness={0.38} emissive="#0ea5e9" emissiveIntensity={activeSystem === 'respiratory' ? 0.28 : 0.06} {...common}>
          <MatMesh geometry={geo.sphereHi} scale={[0.072, 0.14, 0.082]} />
        </AnatomyPart>
      </group>
      <group ref={leftLungRef} position={[0.092, 1.155, 0.01]}>
        <AnatomyPart structureId="lungs" system="respiratory" layer="internal-organs" color="#38bdf8" baseOpacity={0.82} roughness={0.38} emissive="#0ea5e9" emissiveIntensity={activeSystem === 'respiratory' ? 0.28 : 0.06} {...common}>
          <MatMesh geometry={geo.sphereHi} scale={[0.064, 0.135, 0.078]} />
        </AnatomyPart>
      </group>

      {/* Digestive Organs */}
      <AnatomyPart structureId="liver" system="digestive" layer="internal-organs" color="#a13d3d" roughness={0.36} emissive="#7c2d12" emissiveIntensity={activeSystem === 'digestive' ? 0.24 : 0.04} {...common}>
        <MatMesh geometry={geo.sphereHi} position={[-0.068, 0.96, 0.046]} rotation={[0.1, 0.2, 0.22]} scale={[0.092, 0.056, 0.068]} />
      </AnatomyPart>

      <AnatomyPart structureId="stomach" system="digestive" layer="internal-organs" geometry={geo.stomachTube} color="#fb923c" roughness={0.42} emissive="#ea580c" emissiveIntensity={activeSystem === 'digestive' ? 0.22 : 0.04} {...common} />

      <AnatomyPart structureId="intestines" system="digestive" layer="internal-organs" color="#f59e0b" roughness={0.46} emissive="#d97706" emissiveIntensity={activeSystem === 'digestive' ? 0.18 : 0.03} {...common}>
        <MatMesh geometry={geo.colon} />
        <MatMesh geometry={geo.smallBowel} />
      </AnatomyPart>

      {/* ======================== DEEP MUSCLES ======================== */}
      <group ref={diaphragmRef} position={[0, 1.015, 0.018]}>
        <AnatomyPart structureId="diaphragm" system="respiratory" layer="deep-muscles" color="#c04763" baseOpacity={0.92} roughness={0.5} {...common}>
          <MatMesh geometry={geo.sphereHi} scale={[0.165, 0.045, 0.105]} />
        </AnatomyPart>
      </group>

      <AnatomyPart structureId="external-obliques" system="muscular" layer="deep-muscles" color="#b83b5e" roughness={0.52} {...common}>
        <MatMesh geometry={geo.sphereHi} position={[0.135, 0.86, 0.025]} rotation={[0, 0.2, -0.18]} scale={[0.058, 0.16, 0.088]} />
        <MatMesh geometry={geo.sphereHi} position={[-0.135, 0.86, 0.025]} rotation={[0, -0.2, 0.18]} scale={[0.058, 0.16, 0.088]} />
      </AnatomyPart>

      <AnatomyPart structureId="latissimus-dorsi" system="muscular" layer="deep-muscles" color="#9f2a47" roughness={0.54} {...common}>
        <MatMesh geometry={geo.sphereHi} position={[0.115, 1.02, -0.095]} rotation={[0.1, -0.18, -0.25]} scale={[0.095, 0.185, 0.046]} />
        <MatMesh geometry={geo.sphereHi} position={[-0.115, 1.02, -0.095]} rotation={[0.1, 0.18, 0.25]} scale={[0.095, 0.185, 0.046]} />
      </AnatomyPart>

      {/* ======================== SUPERFICIAL MUSCLES ======================== */}
      <AnatomyPart structureId="pectoralis-major" system="muscular" layer="superficial-muscles" color="#dc4852" roughness={0.48} {...common}>
        <MatMesh geometry={geo.sphereHi} position={[0.1, 1.21, 0.125]} rotation={[0.08, -0.2, -0.16]} scale={[0.102, 0.088, 0.055]} />
        <MatMesh geometry={geo.sphereHi} position={[-0.1, 1.21, 0.125]} rotation={[0.08, 0.2, 0.16]} scale={[0.102, 0.088, 0.055]} />
      </AnatomyPart>

      <AnatomyPart structureId="deltoid" system="muscular" layer="superficial-muscles" color="#e3535b" roughness={0.46} {...common}>
        <MatMesh geometry={geo.sphereHi} position={[0.255, 1.305, 0.0]} rotation={[0, 0, -0.28]} scale={[0.068, 0.088, 0.072]} />
        <MatMesh geometry={geo.sphereHi} position={[-0.255, 1.305, 0.0]} rotation={[0, 0, 0.28]} scale={[0.068, 0.088, 0.072]} />
      </AnatomyPart>

      <AnatomyPart structureId="biceps-brachii" system="muscular" layer="superficial-muscles" color="#dc3f49" roughness={0.46} {...common}>
        <MatMesh geometry={geo.sphereHi} position={[0.296, 1.11, 0.036]} rotation={[0, 0, 0.15]} scale={[0.044, 0.115, 0.044]} />
        <MatMesh geometry={geo.sphereHi} position={[-0.296, 1.11, 0.036]} rotation={[0, 0, -0.15]} scale={[0.044, 0.115, 0.044]} />
      </AnatomyPart>

      <AnatomyPart structureId="triceps-brachii" system="muscular" layer="superficial-muscles" color="#b9323e" roughness={0.5} {...common}>
        <MatMesh geometry={geo.sphereHi} position={[0.292, 1.12, -0.034]} rotation={[0, 0, 0.15]} scale={[0.044, 0.118, 0.046]} />
        <MatMesh geometry={geo.sphereHi} position={[-0.292, 1.12, -0.034]} rotation={[0, 0, -0.15]} scale={[0.044, 0.118, 0.046]} />
      </AnatomyPart>

      <AnatomyPart structureId="trapezius" system="muscular" layer="superficial-muscles" color="#d44c58" roughness={0.5} {...common}>
        <MatMesh geometry={geo.sphereHi} position={[0, 1.29, -0.108]} scale={[0.165, 0.145, 0.046]} />
        <MatMesh geometry={geo.sphereHi} position={[0, 1.4, -0.068]} scale={[0.088, 0.085, 0.048]} />
      </AnatomyPart>

      <AnatomyPart structureId="rectus-abdominis" system="muscular" layer="superficial-muscles" color="#d6424c" roughness={0.48} {...common}>
        {[1.03, 0.94, 0.85, 0.75].map((y, i) => (
          <React.Fragment key={y}>
            <MatMesh geometry={geo.sphere} position={[0.042, y, 0.118 - i * 0.004]} scale={[0.036, 0.044, 0.028]} />
            <MatMesh geometry={geo.sphere} position={[-0.042, y, 0.118 - i * 0.004]} scale={[0.036, 0.044, 0.028]} />
          </React.Fragment>
        ))}
      </AnatomyPart>

      <AnatomyPart structureId="gluteus-maximus" system="muscular" layer="superficial-muscles" color="#c23846" roughness={0.5} {...common}>
        <MatMesh geometry={geo.sphereHi} position={[0.095, 0.61, -0.095]} scale={[0.094, 0.108, 0.082]} />
        <MatMesh geometry={geo.sphereHi} position={[-0.095, 0.61, -0.095]} scale={[0.094, 0.108, 0.082]} />
      </AnatomyPart>

      <AnatomyPart structureId="quadriceps" system="muscular" layer="superficial-muscles" color="#dc444f" roughness={0.46} {...common}>
        <MatMesh geometry={geo.sphereHi} position={[0.125, 0.34, 0.034]} rotation={[0, 0, 0.06]} scale={[0.066, 0.215, 0.064]} />
        <MatMesh geometry={geo.sphereHi} position={[-0.125, 0.34, 0.034]} rotation={[0, 0, -0.06]} scale={[0.066, 0.215, 0.064]} />
        <MatMesh geometry={geo.sphere} position={[0.15, 0.32, 0.002]} rotation={[0, 0, 0.06]} scale={[0.044, 0.19, 0.05]} />
        <MatMesh geometry={geo.sphere} position={[-0.15, 0.32, 0.002]} rotation={[0, 0, -0.06]} scale={[0.044, 0.19, 0.05]} />
      </AnatomyPart>

      <AnatomyPart structureId="gastrocnemius" system="muscular" layer="superficial-muscles" color="#cc3a45" roughness={0.48} {...common}>
        <MatMesh geometry={geo.sphereHi} position={[0.112, -0.15, -0.038]} scale={[0.054, 0.145, 0.052]} />
        <MatMesh geometry={geo.sphereHi} position={[-0.112, -0.15, -0.038]} scale={[0.054, 0.145, 0.052]} />
      </AnatomyPart>

      {/* ======================== SKIN (Translucent Outer Envelope) ======================== */}
      <AnatomyPart
        structureId="skin-shell"
        system="muscular"
        layer="skin"
        color="#8ecae6"
        baseOpacity={0.38}
        roughness={0.28}
        metalness={0.12}
        emissive="#0ea5e9"
        emissiveIntensity={0.14}
        depthWrite={false}
        {...common}
      >
        <MatMesh geometry={geo.skinTorso} castShadow={false} />
        {/* Head */}
        <MatMesh geometry={geo.sphereHi} position={[0, 1.595, 0.002]} scale={[0.118, 0.14, 0.13]} castShadow={false} />
        {/* Arms */}
        <MatMesh geometry={geo.capsule} position={[0.31, 0.94, 0.01]} rotation={[0.03, 0, 0.14]} scale={[0.68, 1.55, 0.68]} castShadow={false} />
        <MatMesh geometry={geo.capsule} position={[-0.31, 0.94, 0.01]} rotation={[0.03, 0, -0.14]} scale={[0.68, 1.55, 0.68]} castShadow={false} />
        {/* Legs */}
        <MatMesh geometry={geo.capsule} position={[0.12, 0.12, 0.0]} rotation={[0, 0, 0.025]} scale={[0.92, 2.15, 0.92]} castShadow={false} />
        <MatMesh geometry={geo.capsule} position={[-0.12, 0.12, 0.0]} rotation={[0, 0, -0.025]} scale={[0.92, 2.15, 0.92]} castShadow={false} />
      </AnatomyPart>

      {/* ======================== 3D PIN LABELS ======================== */}
      {labelStructures.map((id) => {
        const st = STRUCTURE_BY_ID[id];
        if (!st || !st.labelPos) return null;
        const lConf = layerState?.[st.layer];
        if (lConf && !lConf.visible) return null;
        const isSel = selectedId === id;
        if (!showLabels && !isSel) return null;
        return (
          <Html key={id} position={st.labelPos} center distanceFactor={3.6} zIndexRange={[20, 0]}>
            <div className={`anatomy-3d-label ${isSel ? 'selected' : ''}`}>{st.name}</div>
          </Html>
        );
      })}
    </group>
  );
}
