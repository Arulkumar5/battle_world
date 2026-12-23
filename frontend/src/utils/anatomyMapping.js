/**
 * anatomyMapping.js
 *
 * Reusable mapping between 3D GLB/GLTF mesh names, unique Member 2 structure IDs
 * (MUS001, SKL001, NRV001, CIR001, RSP001, DIG001), Member 4's canonical backend
 * registry IDs (structure_registry.json), and Member 1's frontend IDs (structures.js).
 *
 * IMPORTANT: Keep anatomical descriptions, functions, and clinical notes OUT of this file.
 * The backend database / parent application owns all educational content.
 */

export const ANATOMY_SYSTEMS = [
  'muscular',
  'skeletal',
  'nervous',
  'circulatory',
  'respiratory',
  'digestive',
];

export const ANATOMY_LAYERS = [
  'skin',
  'superficial-muscles',
  'deep-muscles',
  'bones',
  'internal-organs',
];

export const SYSTEM_LABEL_MAP = {
  muscular: 'muscular',
  'muscular system': 'muscular',
  skeletal: 'skeletal',
  'skeletal system': 'skeletal',
  nervous: 'nervous',
  'nervous system': 'nervous',
  circulatory: 'circulatory',
  'circulatory system': 'circulatory',
  cardiovascular: 'circulatory',
  'cardiovascular system': 'circulatory',
  respiratory: 'respiratory',
  'respiratory system': 'respiratory',
  digestive: 'digestive',
  'digestive system': 'digestive',
};

/**
 * Core mapping table (zero hardcoded descriptions).
 */
export const ANATOMY_MESH_MAP = [
  // ======================== MUSCULAR SYSTEM ========================
  {
    structure_id: 'MUS001',
    mesh_name: 'BicepsBrachii',
    system: 'muscular',
    layer: 'superficial-muscles',
    canonical_id: 'muscle_biceps_brachii',
    mesh_key: 'SM_Muscle_BicepsBrachii',
    frontend_id: 'biceps-brachii',
    aliases: ['Biceps', 'BicepsBrachii_L', 'BicepsBrachii_R', 'BicepsBrachiiLeft', 'BicepsBrachiiRight'],
  },
  {
    structure_id: 'MUS002',
    mesh_name: 'TricepsBrachii',
    system: 'muscular',
    layer: 'superficial-muscles',
    canonical_id: 'muscle_triceps_brachii',
    mesh_key: 'SM_Muscle_TricepsBrachii',
    frontend_id: 'triceps-brachii',
    aliases: ['Triceps', 'TricepsBrachii_L', 'TricepsBrachii_R'],
  },
  {
    structure_id: 'MUS003',
    mesh_name: 'Deltoid',
    system: 'muscular',
    layer: 'superficial-muscles',
    canonical_id: 'muscle_deltoid',
    mesh_key: 'SM_Muscle_Deltoid',
    frontend_id: 'deltoid',
    aliases: ['Deltoid_L', 'Deltoid_R', 'Deltoideus'],
  },
  {
    structure_id: 'MUS004',
    mesh_name: 'PectoralisMajor',
    system: 'muscular',
    layer: 'superficial-muscles',
    canonical_id: 'muscle_pectoralis_major',
    mesh_key: 'SM_Muscle_PectoralisMajor',
    frontend_id: 'pectoralis-major',
    aliases: ['PectoralisMajor_L', 'PectoralisMajor_R', 'PecMajor'],
  },
  {
    structure_id: 'MUS005',
    mesh_name: 'Trapezius',
    system: 'muscular',
    layer: 'superficial-muscles',
    canonical_id: null,
    mesh_key: 'SM_Muscle_Trapezius',
    frontend_id: 'trapezius',
    aliases: ['Trapezius_L', 'Trapezius_R'],
  },
  {
    structure_id: 'MUS006',
    mesh_name: 'RectusAbdominis',
    system: 'muscular',
    layer: 'superficial-muscles',
    canonical_id: 'muscle_rectus_abdominis',
    mesh_key: 'SM_Muscle_RectusAbdominis',
    frontend_id: 'rectus-abdominis',
    aliases: ['Abs', 'RectusAbdominis_L', 'RectusAbdominis_R'],
  },
  {
    structure_id: 'MUS007',
    mesh_name: 'ExternalObliques',
    system: 'muscular',
    layer: 'deep-muscles',
    canonical_id: null,
    mesh_key: 'SM_Muscle_ExternalObliques',
    frontend_id: 'external-obliques',
    aliases: ['Obliques', 'ExternalOblique_L', 'ExternalOblique_R'],
  },
  {
    structure_id: 'MUS008',
    mesh_name: 'LatissimusDorsi',
    system: 'muscular',
    layer: 'deep-muscles',
    canonical_id: 'muscle_latissimus_dorsi',
    mesh_key: 'SM_Muscle_LatissimusDorsi',
    frontend_id: 'latissimus-dorsi',
    aliases: ['Lats', 'LatissimusDorsi_L', 'LatissimusDorsi_R'],
  },
  {
    structure_id: 'MUS009',
    mesh_name: 'GluteusMaximus',
    system: 'muscular',
    layer: 'superficial-muscles',
    canonical_id: null,
    mesh_key: 'SM_Muscle_GluteusMaximus',
    frontend_id: 'gluteus-maximus',
    aliases: ['GluteusMaximus_L', 'GluteusMaximus_R'],
  },
  {
    structure_id: 'MUS010',
    mesh_name: 'QuadricepsFemoris',
    system: 'muscular',
    layer: 'superficial-muscles',
    canonical_id: 'muscle_quadriceps_femoris',
    mesh_key: 'SM_Muscle_QuadricepsFemoris',
    frontend_id: 'quadriceps',
    aliases: ['Quadriceps', 'Quadriceps_L', 'Quadriceps_R'],
  },
  {
    structure_id: 'MUS011',
    mesh_name: 'Gastrocnemius',
    system: 'muscular',
    layer: 'superficial-muscles',
    canonical_id: 'muscle_gastrocnemius',
    mesh_key: 'SM_Muscle_Gastrocnemius',
    frontend_id: 'gastrocnemius',
    aliases: ['Gastrocnemius_L', 'Gastrocnemius_R', 'Calf'],
  },

  // ======================== SKELETAL SYSTEM ========================
  {
    structure_id: 'SKL001',
    mesh_name: 'Cranium',
    system: 'skeletal',
    layer: 'bones',
    canonical_id: 'bone_skull_cranium',
    mesh_key: 'SM_Bone_Cranium',
    frontend_id: 'cranium',
    aliases: ['Skull', 'Neurocranium'],
  },
  {
    structure_id: 'SKL002',
    mesh_name: 'Mandible',
    system: 'skeletal',
    layer: 'bones',
    canonical_id: null,
    mesh_key: 'SM_Bone_Mandible',
    frontend_id: 'mandible',
    aliases: ['Jaw', 'LowerJaw'],
  },
  {
    structure_id: 'SKL003',
    mesh_name: 'Spine',
    system: 'skeletal',
    layer: 'bones',
    canonical_id: null,
    mesh_key: 'SM_Bone_Spine',
    frontend_id: 'spine',
    aliases: ['VertebralColumn', 'Vertebrae'],
  },
  {
    structure_id: 'SKL004',
    mesh_name: 'Clavicle',
    system: 'skeletal',
    layer: 'bones',
    canonical_id: 'bone_clavicle',
    mesh_key: 'SM_Bone_Clavicle',
    frontend_id: 'clavicle',
    aliases: ['Clavicle_L', 'Clavicle_R', 'Collarbone'],
  },
  {
    structure_id: 'SKL005',
    mesh_name: 'Scapula',
    system: 'skeletal',
    layer: 'bones',
    canonical_id: 'bone_scapula',
    mesh_key: 'SM_Bone_Scapula',
    frontend_id: null,
    aliases: ['Scapula_L', 'Scapula_R', 'ShoulderBlade'],
  },
  {
    structure_id: 'SKL006',
    mesh_name: 'Sternum',
    system: 'skeletal',
    layer: 'bones',
    canonical_id: null,
    mesh_key: 'SM_Bone_Sternum',
    frontend_id: 'sternum',
    aliases: ['Breastbone'],
  },
  {
    structure_id: 'SKL007',
    mesh_name: 'RibCage',
    system: 'skeletal',
    layer: 'bones',
    canonical_id: null,
    mesh_key: 'SM_Bone_RibCage',
    frontend_id: 'rib-cage',
    aliases: ['Ribs', 'ThoracicCage'],
  },
  {
    structure_id: 'SKL008',
    mesh_name: 'Humerus',
    system: 'skeletal',
    layer: 'bones',
    canonical_id: 'bone_humerus',
    mesh_key: 'SM_Bone_Humerus',
    frontend_id: 'humerus',
    aliases: ['Humerus_L', 'Humerus_R'],
  },
  {
    structure_id: 'SKL009',
    mesh_name: 'Radius',
    system: 'skeletal',
    layer: 'bones',
    canonical_id: 'bone_radius',
    mesh_key: 'SM_Bone_Radius',
    frontend_id: 'radius-ulna',
    aliases: ['Radius_L', 'Radius_R', 'RadiusUlna'],
  },
  {
    structure_id: 'SKL010',
    mesh_name: 'Ulna',
    system: 'skeletal',
    layer: 'bones',
    canonical_id: 'bone_ulna',
    mesh_key: 'SM_Bone_Ulna',
    frontend_id: 'radius-ulna',
    aliases: ['Ulna_L', 'Ulna_R'],
  },
  {
    structure_id: 'SKL011',
    mesh_name: 'Pelvis',
    system: 'skeletal',
    layer: 'bones',
    canonical_id: null,
    mesh_key: 'SM_Bone_Pelvis',
    frontend_id: 'pelvis',
    aliases: ['HipBone', 'OsCoxae'],
  },
  {
    structure_id: 'SKL012',
    mesh_name: 'Femur',
    system: 'skeletal',
    layer: 'bones',
    canonical_id: 'bone_femur',
    mesh_key: 'SM_Bone_Femur',
    frontend_id: 'femur',
    aliases: ['Femur_L', 'Femur_R'],
  },
  {
    structure_id: 'SKL013',
    mesh_name: 'Patella',
    system: 'skeletal',
    layer: 'bones',
    canonical_id: null,
    mesh_key: 'SM_Bone_Patella',
    frontend_id: 'patella',
    aliases: ['Patella_L', 'Patella_R', 'Kneecap'],
  },
  {
    structure_id: 'SKL014',
    mesh_name: 'Tibia',
    system: 'skeletal',
    layer: 'bones',
    canonical_id: 'bone_tibia',
    mesh_key: 'SM_Bone_Tibia',
    frontend_id: 'tibia-fibula',
    aliases: ['Tibia_L', 'Tibia_R', 'TibiaFibula'],
  },

  // ======================== NERVOUS SYSTEM ========================
  {
    structure_id: 'NRV001',
    mesh_name: 'Cerebrum',
    system: 'nervous',
    layer: 'internal-organs',
    canonical_id: 'organ_cerebrum',
    mesh_key: 'SM_Organ_Cerebrum',
    frontend_id: 'brain',
    aliases: ['Brain', 'CerebralHemispheres'],
  },
  {
    structure_id: 'NRV002',
    mesh_name: 'Cerebellum',
    system: 'nervous',
    layer: 'internal-organs',
    canonical_id: 'organ_cerebellum',
    mesh_key: 'SM_Organ_Cerebellum',
    frontend_id: 'brain',
    aliases: ['LittleBrain'],
  },
  {
    structure_id: 'NRV003',
    mesh_name: 'SpinalCord',
    system: 'nervous',
    layer: 'internal-organs',
    canonical_id: null,
    mesh_key: 'SM_Nerve_SpinalCord',
    frontend_id: 'spinal-cord',
    aliases: ['MedullaSpinalis'],
  },
  {
    structure_id: 'NRV004',
    mesh_name: 'MusculocutaneousNerve',
    system: 'nervous',
    layer: 'internal-organs',
    canonical_id: 'nerve_musculocutaneous',
    mesh_key: 'SM_Nerve_Musculocutaneous',
    frontend_id: 'peripheral-nerves',
    aliases: ['BrachialPlexus', 'ArmNerve'],
  },
  {
    structure_id: 'NRV005',
    mesh_name: 'RadialNerve',
    system: 'nervous',
    layer: 'internal-organs',
    canonical_id: 'nerve_radial',
    mesh_key: 'SM_Nerve_Radial',
    frontend_id: 'peripheral-nerves',
    aliases: ['RadialNerve_L', 'RadialNerve_R'],
  },
  {
    structure_id: 'NRV006',
    mesh_name: 'SciaticNerve',
    system: 'nervous',
    layer: 'internal-organs',
    canonical_id: 'nerve_sciatic',
    mesh_key: 'SM_Nerve_Sciatic',
    frontend_id: 'peripheral-nerves',
    aliases: ['SciaticNerve_L', 'SciaticNerve_R', 'PeripheralNerves'],
  },

  // ======================== CIRCULATORY SYSTEM ========================
  {
    structure_id: 'CIR001',
    mesh_name: 'Heart',
    system: 'circulatory',
    layer: 'internal-organs',
    canonical_id: 'organ_heart',
    mesh_key: 'SM_Organ_Heart',
    frontend_id: 'heart',
    aliases: ['Cor', 'Myocardium'],
  },
  {
    structure_id: 'CIR002',
    mesh_name: 'Aorta',
    system: 'circulatory',
    layer: 'internal-organs',
    canonical_id: 'vessel_aorta',
    mesh_key: 'SM_Vessel_Aorta',
    frontend_id: 'aorta',
    aliases: ['AorticArch', 'DescendingAorta'],
  },
  {
    structure_id: 'CIR003',
    mesh_name: 'VenaCava',
    system: 'circulatory',
    layer: 'internal-organs',
    canonical_id: null,
    mesh_key: 'SM_Vessel_VenaCava',
    frontend_id: 'vena-cava',
    aliases: ['SuperiorVenaCava', 'InferiorVenaCava'],
  },
  {
    structure_id: 'CIR004',
    mesh_name: 'BrachialArtery',
    system: 'circulatory',
    layer: 'internal-organs',
    canonical_id: 'vessel_brachial_artery',
    mesh_key: 'SM_Vessel_BrachialArtery',
    frontend_id: 'aorta',
    aliases: ['CarotidArteries', 'BrachialArtery_L', 'BrachialArtery_R'],
  },

  // ======================== RESPIRATORY SYSTEM ========================
  {
    structure_id: 'RSP001',
    mesh_name: 'Trachea',
    system: 'respiratory',
    layer: 'internal-organs',
    canonical_id: 'organ_trachea',
    mesh_key: 'SM_Organ_Trachea',
    frontend_id: 'trachea',
    aliases: ['Windpipe', 'Bronchi'],
  },
  {
    structure_id: 'RSP002',
    mesh_name: 'RightLung',
    system: 'respiratory',
    layer: 'internal-organs',
    canonical_id: 'organ_lungs',
    mesh_key: 'SM_Organ_Lungs',
    frontend_id: 'lungs',
    aliases: ['Lung_R', 'Lungs'],
  },
  {
    structure_id: 'RSP003',
    mesh_name: 'LeftLung',
    system: 'respiratory',
    layer: 'internal-organs',
    canonical_id: 'organ_lungs',
    mesh_key: 'SM_Organ_Lungs',
    frontend_id: 'lungs',
    aliases: ['Lung_L'],
  },
  {
    structure_id: 'RSP004',
    mesh_name: 'Diaphragm',
    system: 'respiratory',
    layer: 'deep-muscles',
    canonical_id: 'muscle_diaphragm',
    mesh_key: 'SM_Muscle_Diaphragm',
    frontend_id: 'diaphragm',
    aliases: ['ThoracicDiaphragm'],
  },

  // ======================== DIGESTIVE SYSTEM ========================
  {
    structure_id: 'DIG001',
    mesh_name: 'Liver',
    system: 'digestive',
    layer: 'internal-organs',
    canonical_id: 'organ_liver',
    mesh_key: 'SM_Organ_Liver',
    frontend_id: 'liver',
    aliases: ['Hepar'],
  },
  {
    structure_id: 'DIG002',
    mesh_name: 'Stomach',
    system: 'digestive',
    layer: 'internal-organs',
    canonical_id: 'organ_stomach',
    mesh_key: 'SM_Organ_Stomach',
    frontend_id: 'stomach',
    aliases: ['Gaster'],
  },
  {
    structure_id: 'DIG003',
    mesh_name: 'SmallIntestine',
    system: 'digestive',
    layer: 'internal-organs',
    canonical_id: null,
    mesh_key: 'SM_Organ_SmallIntestine',
    frontend_id: 'intestines',
    aliases: ['Intestines', 'SmallBowel'],
  },
  {
    structure_id: 'DIG004',
    mesh_name: 'LargeIntestine',
    system: 'digestive',
    layer: 'internal-organs',
    canonical_id: null,
    mesh_key: 'SM_Organ_LargeIntestine',
    frontend_id: 'intestines',
    aliases: ['Colon'],
  },
  {
    structure_id: 'DIG005',
    mesh_name: 'Pancreas',
    system: 'digestive',
    layer: 'internal-organs',
    canonical_id: 'organ_pancreas',
    mesh_key: 'SM_Organ_Pancreas',
    frontend_id: null,
    aliases: ['PancreaticGland'],
  },
];

// Build fast case-insensitive lookup indexes once
const BY_LOOKUP_KEY = new Map();
const BY_ID = new Map();

function normalizeKey(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\.\d+$/, '') // strip Blender duplicate suffix e.g. BicepsBrachii.001
    .replace(/[\s_-]+/g, '');
}

for (const entry of ANATOMY_MESH_MAP) {
  BY_ID.set(entry.structure_id.toLowerCase(), entry);
  if (entry.canonical_id && !BY_ID.has(entry.canonical_id.toLowerCase())) {
    BY_ID.set(entry.canonical_id.toLowerCase(), entry);
  }
  if (entry.frontend_id && !BY_ID.has(entry.frontend_id.toLowerCase())) {
    BY_ID.set(entry.frontend_id.toLowerCase(), entry);
  }

  const keys = [
    entry.mesh_name,
    entry.mesh_key,
    entry.structure_id,
    entry.canonical_id,
    entry.frontend_id,
    ...(entry.aliases || []),
  ].filter(Boolean);

  for (const key of keys) {
    const normalized = normalizeKey(key);
    if (!BY_LOOKUP_KEY.has(normalized)) {
      BY_LOOKUP_KEY.set(normalized, entry);
    }
  }
}

/**
 * Normalizes varied team system labels into one of the six canonical lowercase keys.
 * Example: "Cardiovascular System" -> "circulatory"
 */
export function normalizeSystemName(system) {
  if (!system) return 'unknown';
  const key = String(system).trim().toLowerCase();
  return SYSTEM_LABEL_MAP[key] || key;
}

/**
 * Finds a mapping entry by raw GLB mesh name, Blender node name, alias, or mesh_key.
 */
export function getStructureByMeshName(meshName) {
  if (!meshName) return null;
  const exactNormalized = normalizeKey(meshName);
  if (BY_LOOKUP_KEY.has(exactNormalized)) {
    return BY_LOOKUP_KEY.get(exactNormalized);
  }

  // Fallback: strip side suffix (_L, _R, Left, Right) before retrying lookup
  const withoutSide = exactNormalized.replace(/(left|right)$/, '');
  if (withoutSide && BY_LOOKUP_KEY.has(withoutSide)) {
    return BY_LOOKUP_KEY.get(withoutSide);
  }

  return null;
}

/**
 * Finds a mapping entry by structure_id (MUS001), canonical_id (muscle_biceps_brachii),
 * or frontend_id (biceps-brachii).
 */
export function getStructureById(id) {
  if (!id) return null;
  return BY_ID.get(String(id).trim().toLowerCase()) || getStructureByMeshName(id);
}

/**
 * Generates a deterministic fallback ID when an unmapped custom GLB mesh is clicked.
 */
function buildFallbackId(meshName, system) {
  const prefixMap = {
    muscular: 'MUS',
    skeletal: 'SKL',
    nervous: 'NRV',
    circulatory: 'CIR',
    respiratory: 'RSP',
    digestive: 'DIG',
  };
  const prefix = prefixMap[normalizeSystemName(system)] || 'ORG';
  const slug = String(meshName || 'UNKNOWN')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .toUpperCase();
  return `${prefix}_${slug || 'MESH'}`;
}

/**
 * Returns the exact integration callback contract expected by the parent application:
 * {
 *   structure_id: "MUS001",
 *   mesh_name: "BicepsBrachii",
 *   system: "muscular"
 * }
 */
export function toSelectionPayload(meshName, fallbackSystem = 'unknown') {
  const entry = getStructureByMeshName(meshName);
  if (entry) {
    return {
      structure_id: entry.structure_id,
      mesh_name: meshName || entry.mesh_name,
      system: normalizeSystemName(fallbackSystem !== 'unknown' ? fallbackSystem : entry.system),
    };
  }

  const normalizedSys = normalizeSystemName(fallbackSystem);
  return {
    structure_id: buildFallbackId(meshName, normalizedSys),
    mesh_name: meshName || 'UnnamedMesh',
    system: normalizedSys,
  };
}

/**
 * Returns extended metadata for modules bridging Member 1, Member 2, and Member 4 IDs.
 */
export function resolveFullStructureMeta(meshNameOrId, fallbackSystem = 'unknown') {
  const entry = getStructureByMeshName(meshNameOrId) || getStructureById(meshNameOrId);
  if (entry) {
    return {
      ...entry,
      system: normalizeSystemName(fallbackSystem !== 'unknown' ? fallbackSystem : entry.system),
    };
  }

  const normalizedSys = normalizeSystemName(fallbackSystem);
  return {
    structure_id: buildFallbackId(meshNameOrId, normalizedSys),
    mesh_name: meshNameOrId || 'UnnamedMesh',
    system: normalizedSys,
    layer: normalizedSys === 'skeletal' ? 'bones' : normalizedSys === 'muscular' ? 'superficial-muscles' : 'internal-organs',
    canonical_id: null,
    mesh_key: null,
    frontend_id: null,
    aliases: [],
  };
}

export function getStructuresBySystem(system) {
  const key = normalizeSystemName(system);
  return ANATOMY_MESH_MAP.filter((entry) => entry.system === key);
}

export function getStructuresByLayer(layer) {
  return ANATOMY_MESH_MAP.filter((entry) => entry.layer === layer);
}
