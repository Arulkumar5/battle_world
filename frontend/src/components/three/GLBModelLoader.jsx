import React, { useEffect, useMemo, useState } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';

/**
 * Ready-to-integrate GLB/GLTF model loader.
 * Supports licensed external files placed in /public/models/*.glb OR local user-dropped Object URLs.
 * Automatically centers and normalizes scale, enumerates sub-meshes for click selection,
 * and reports whether the asset supports individual mesh dissection.
 */
export default function GLBModelLoader({ url, onSelectMesh, onMetaLoaded, autoRotate, modelGroupRef }) {
  const { scene } = useGLTF(url);
  const [selectedMeshName, setSelectedMeshName] = useState(null);

  const { clonedScene, meshNames, scaleFactor, offset } = useMemo(() => {
    const clone = scene.clone(true);
    const names = [];
    clone.traverse((child) => {
      if (child.isMesh) {
        if (!child.name) child.name = `Anatomical_Mesh_${names.length + 1}`;
        names.push(child.name);
        child.castShadow = true;
        child.receiveShadow = true;
        // Clone material so highlight edits do not mutate shared GLTF cache
        if (child.material) {
          child.material = child.material.clone();
        }
      }
    });

    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    const maxDim = Math.max(size.x, size.y, size.z) || 1;
    const scale = 2.15 / maxDim;
    return { clonedScene: clone, meshNames: names, scaleFactor: scale, offset: center };
  }, [scene]);

  useEffect(() => {
    if (onMetaLoaded) {
      onMetaLoaded({
        meshCount: meshNames.length,
        supportsIndividualSelection: meshNames.length > 1,
        meshNames: meshNames.slice(0, 60),
      });
    }
  }, [meshNames, onMetaLoaded]);

  useEffect(() => {
    clonedScene.traverse((child) => {
      if (child.isMesh && child.material && 'emissive' in child.material) {
        const isSel = child.name === selectedMeshName;
        child.material.emissive.set(isSel ? '#22d3ee' : '#000000');
        child.material.emissiveIntensity = isSel ? 0.5 : 0;
      }
    });
  }, [selectedMeshName, clonedScene]);

  return (
    <group
      ref={modelGroupRef}
      position={[0, 0.48, 0]}
      onClick={(e) => {
        e.stopPropagation();
        const name = e.object?.name || 'Unnamed Structure';
        setSelectedMeshName(name);
        if (onSelectMesh) onSelectMesh(name);
      }}
      onPointerOver={() => {
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'auto';
      }}
    >
      <primitive
        object={clonedScene}
        scale={[scaleFactor, scaleFactor, scaleFactor]}
        position={[-offset.x * scaleFactor, -offset.y * scaleFactor, -offset.z * scaleFactor]}
      />
    </group>
  );
}
