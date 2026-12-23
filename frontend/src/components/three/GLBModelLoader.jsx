import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { toSelectionPayload } from '../../utils/anatomyMapping.js';

/**
 * Ready-to-integrate GLB/GLTF model loader.
 * Supports licensed external files placed in /public/models/*.glb OR local user-dropped Object URLs.
 * Automatically centers and normalizes scale, enumerates sub-meshes for click selection,
 * safely saves/restores original material state, disposes GPU clones, and maps mesh names
 * through anatomyMapping.js.
 */
export default function GLBModelLoader({
  url,
  onSelectMesh,
  onSelectStructure,
  onMetaLoaded,
  clearSelectionTick = 0,
  modelGroupRef,
}) {
  const { scene } = useGLTF(url);
  const [selectedMeshName, setSelectedMeshName] = useState(null);
  const originalMaterialsRef = useRef(new WeakMap());

  const { clonedScene, meshNames, scaleFactor, offset } = useMemo(() => {
    const clone = scene.clone(true);
    const names = [];
    const seen = new Map();

    clone.traverse((child) => {
      if (!child.isMesh) return;

      let meshName = (child.name || '').trim() || `Anatomical_Mesh_${names.length + 1}`;
      const count = seen.get(meshName) || 0;
      seen.set(meshName, count + 1);
      if (count > 0 && !child.name) {
        meshName = `${meshName}_${count + 1}`;
      }
      child.name = meshName;
      names.push(meshName);
      child.castShadow = true;
      child.receiveShadow = true;

      // Clone material(s) safely (supports single Material AND multi-material arrays)
      const saveAndClone = (mat) => {
        if (!mat) return mat;
        const clonedMat = mat.clone();
        originalMaterialsRef.current.set(clonedMat, {
          emissive: clonedMat.emissive ? clonedMat.emissive.clone() : null,
          emissiveIntensity:
            typeof clonedMat.emissiveIntensity === 'number' ? clonedMat.emissiveIntensity : 0,
          color: clonedMat.color ? clonedMat.color.clone() : null,
        });
        return clonedMat;
      };

      if (Array.isArray(child.material)) {
        child.material = child.material.map(saveAndClone);
      } else if (child.material) {
        child.material = saveAndClone(child.material);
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

  // Dispose cloned materials on URL change or unmount to avoid GPU memory leaks
  useEffect(() => {
    return () => {
      clonedScene.traverse((child) => {
        if (!child.isMesh || !child.material) return;
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        mats.forEach((mat) => mat?.dispose());
      });
    };
  }, [clonedScene]);

  // Clear highlight when parent signals empty-canvas click
  useEffect(() => {
    setSelectedMeshName(null);
  }, [clearSelectionTick, url]);

  useEffect(() => {
    if (onMetaLoaded) {
      onMetaLoaded({
        meshCount: meshNames.length,
        supportsIndividualSelection: meshNames.length > 1,
        meshNames: meshNames.slice(0, 60),
      });
    }
  }, [meshNames, onMetaLoaded]);

  // Highlight selected mesh and restore original emissive/color on all others
  useEffect(() => {
    clonedScene.traverse((child) => {
      if (!child.isMesh || !child.material) return;
      const isSel = child.name === selectedMeshName;
      const mats = Array.isArray(child.material) ? child.material : [child.material];

      mats.forEach((mat) => {
        if (!mat) return;
        const orig = originalMaterialsRef.current.get(mat);
        if (isSel) {
          if (mat.emissive) {
            mat.emissive.set('#22d3ee');
            mat.emissiveIntensity = 0.55;
          } else if (mat.color && orig?.color) {
            mat.color.copy(orig.color).lerp(new THREE.Color('#22d3ee'), 0.5);
          }
        } else if (orig) {
          if (orig.emissive && mat.emissive) {
            mat.emissive.copy(orig.emissive);
            mat.emissiveIntensity = orig.emissiveIntensity;
          }
          if (orig.color && mat.color) {
            mat.color.copy(orig.color);
          }
        }
        mat.needsUpdate = true;
      });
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
        if (onSelectStructure) onSelectStructure(toSelectionPayload(name));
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
