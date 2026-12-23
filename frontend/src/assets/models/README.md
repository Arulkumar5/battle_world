# 3D Anatomy Model Assets

Three.js does **not** include built-in human anatomy models. Each folder below contains a **multi-mesh placeholder `.glb` file** (glTF 2.0 binary) so loading, Raycaster selection, highlighting, layer visibility, and dissection can be tested immediately.

| System Folder | Placeholder File | Included Named Meshes |
|---|---|---|
| `muscular/` | `muscular_system.glb` | `Deltoid`, `PectoralisMajor`, `BicepsBrachii`, `TricepsBrachii`, `RectusAbdominis`, `ExternalObliques`, `LatissimusDorsi`, `QuadricepsFemoris`, `Gastrocnemius` |
| `skeletal/` | `skeletal_system.glb` | `Cranium`, `Mandible`, `Spine`, `Clavicle`, `Sternum`, `RibCage`, `Humerus`, `Radius`, `Pelvis`, `Femur`, `Tibia` |
| `nervous/` | `nervous_system.glb` | `Cerebrum`, `Cerebellum`, `SpinalCord`, `MusculocutaneousNerve`, `SciaticNerve` |
| `circulatory/` | `circulatory_system.glb` | `Heart`, `Aorta`, `VenaCava`, `BrachialArtery` |
| `respiratory/` | `respiratory_system.glb` | `Trachea`, `RightLung`, `LeftLung`, `Diaphragm` |
| `digestive/` | `digestive_system.glb` | `Liver`, `Stomach`, `Pancreas`, `SmallIntestine`, `LargeIntestine` |

## Replacing Placeholders with Real Licensed Anatomy Assets
1. Download properly licensed human anatomy models:
   - **Z-Anatomy** (CC BY-SA 4.0)
   - **BodyParts3D / Anatomography** (CC BY-SA 2.1 JP)
   - Verified CC-licensed anatomical scans from Sketchfab (preserve attribution & license notice)
2. Inspect and prepare each model in **Blender**:
   - Separate structures into individually named meshes matching `frontend/src/utils/anatomyMapping.js` (e.g., `BicepsBrachii`, `Heart`, `RightLung`, `LeftLung`).
   - Apply scale/rotation and align all six systems to a shared origin (`feet at y = 0`, facing `+Z`).
   - Export as binary `.glb`.
3. Replace the corresponding `<system>_system.glb` file above (or pass custom URLs into `SystemModelManager` / `AnatomyViewer`).
