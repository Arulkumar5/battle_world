export const STUDY_LESSONS = [
  {
    id: 'lesson-1',
    track: 'Beginner Anatomy',
    title: 'Anatomical Position & Planes of Reference',
    duration: '8 min',
    difficulty: 'Beginner',
    summary:
      'Learn the universal baseline orientation clinicians and anatomists use to describe direction, depth, and spatial relationships.',
    keyPoints: [
      'Standard anatomical position: standing upright, feet parallel, eyes forward, palms facing anteriorly.',
      'Sagittal plane divides the body into left and right sections; coronal divides anterior vs. posterior.',
      'Transverse (axial) plane slices superior vs. inferior — the primary view in CT and MRI imaging.',
      'Superficial vs. deep describes distance relative to the outer skin surface.',
    ],
    viewerTarget: { system: 'all', structureId: 'skin-shell' },
  },
  {
    id: 'lesson-2',
    track: 'Skeletal Structure',
    title: 'Axial vs. Appendicular Skeleton',
    duration: '12 min',
    difficulty: 'Beginner',
    summary:
      'Explore how the 206 bones divide into the protective central axis and the mobile upper/lower limb girdles.',
    keyPoints: [
      'Axial skeleton (80 bones): cranium, vertebral column, sternum, and 12 pairs of ribs.',
      'Appendicular skeleton (126 bones): pectoral/pelvic girdles plus arms, forearms, thighs, and legs.',
      'Long bones like the femur act as levers and contain red/yellow marrow.',
      'The pelvis bridges upper-body load into the lower limbs through the acetabulum.',
    ],
    viewerTarget: { system: 'skeletal', structureId: 'femur' },
  },
  {
    id: 'lesson-3',
    track: 'Muscle Identification',
    title: 'Upper Limb Movers: Deltoid, Biceps & Triceps',
    duration: '15 min',
    difficulty: 'Intermediate',
    summary:
      'Understand agonist-antagonist muscle pairing around the shoulder and elbow joints using real origin-insertion mechanics.',
    keyPoints: [
      'Deltoid covers the shoulder joint and acts as prime arm abductor beyond the first 15°.',
      'Biceps brachii (anterior) flexes the elbow and powerfully supinates the forearm.',
      'Triceps brachii (posterior) opposes the biceps as the primary elbow extensor.',
      'Pectoralis major adducts and medially rotates the humerus across the chest.',
    ],
    viewerTarget: { system: 'muscular', structureId: 'biceps-brachii' },
  },
  {
    id: 'lesson-4',
    track: 'Muscle Identification',
    title: 'Lower Limb Powerhouse: Glutes, Quads & Calves',
    duration: '14 min',
    difficulty: 'Intermediate',
    summary:
      'Study how the strongest muscles in the human body cooperate during standing, walking, climbing, and sprinting.',
    keyPoints: [
      'Gluteus maximus is the most powerful hip extensor and keeps the trunk upright.',
      'Quadriceps femoris extends the knee via the patella and patellar ligament.',
      'Gastrocnemius drives plantarflexion through the Achilles tendon during toe-off.',
      'Together with deep stabilizers, these groups absorb multi-times-body-weight landing forces.',
    ],
    viewerTarget: { system: 'muscular', structureId: 'quadriceps' },
  },
  {
    id: 'lesson-5',
    track: 'Body Systems',
    title: 'Cardiopulmonary Axis: Heart, Lungs & Diaphragm',
    duration: '16 min',
    difficulty: 'Intermediate',
    summary:
      'See how the thoracic cage unites the respiratory pump and the four-chambered heart inside the mediastinum.',
    keyPoints: [
      'The trachea bifurcates into primary bronchi feeding the 3-lobed right and 2-lobed left lungs.',
      'The heart sits slightly leftward inside the cardiac notch of the left lung.',
      'Oxygenated blood exits through the aortic arch; venous blood returns via the vena cava.',
      'Diaphragm contraction lowers thoracic pressure to draw air passively into the alveoli.',
    ],
    viewerTarget: { system: 'circulatory', structureId: 'heart' },
  },
  {
    id: 'lesson-6',
    track: 'Body Systems',
    title: 'Central & Peripheral Nervous Control',
    duration: '15 min',
    difficulty: 'Advanced',
    summary:
      'Trace neural command pathways from the cerebral cortex through the spinal cord to peripheral nerve trunks.',
    keyPoints: [
      'The brain integrates perception, cognition, equilibrium, and voluntary motor execution.',
      'The spinal cord transmits ascending sensory and descending motor pathways inside the spine.',
      'Brachial and lumbosacral plexuses redistribute nerve roots into arm and leg nerves.',
      'Fast reflex arcs loop directly through the spinal cord for protective response speed.',
    ],
    viewerTarget: { system: 'nervous', structureId: 'brain' },
  },
];
