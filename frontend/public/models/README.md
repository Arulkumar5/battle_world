# Custom 3D Anatomy Models Directory

Place licensed `.glb` or `.gltf` human anatomy models in this folder (for example, `human_body.glb`).

The frontend `GLBModelLoader` component (`src/components/three/GLBModelLoader.jsx`) is ready to load any model placed here via `/models/<filename>.glb`. Users can also load a local `.glb` / `.gltf` file directly inside the **Explore 3D Anatomy** viewer toolbar.

By default, when no `.glb` asset is configured, ANATOMY 3D renders a modular procedural 3D human anatomy model built from **separate, individually named, selectable Three.js meshes** organized by both **body system** (6 systems) and **anatomical layer** (5 layers), so raycast selection, hover highlighting, 3D labels, and layer-by-layer dissection all function genuinely out of the box.

Recommended free/open-license sources for production `.glb` upgrades:
- BodyParts3D / Anatomography (CC BY-SA 2.1 JP)
- Z-Anatomy (CC BY-SA 4.0)
- Sketchfab CC-licensed anatomical scans (verify individual license & attribution)
