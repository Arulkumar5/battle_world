// Cleanly separated AI Anatomy Assistant service.
// When a FastAPI / Gemini backend is connected (set VITE_API_BASE_URL), requests route to the live API.
// In standalone frontend prototype mode, structured educational sample responses are returned clearly labeled.

const API_BASE = import.meta.env.VITE_API_BASE_URL || '';

const DEMO_KNOWLEDGE = [
  {
    match: ['biceps', 'elbow flex', 'supinat'],
    title: 'Biceps Brachii — Function & Attachments',
    answer:
      'The **biceps brachii** is the prominent two-headed muscle of the anterior upper arm.\n\n' +
      '• **Primary Functions:** Elbow flexion (strongest when forearm is supinated) and **forearm supination** (turning the palm upward — its most powerful action).\n' +
      '• **Origin:** Short head at the coracoid process; long head at the supraglenoid tubercle of the scapula.\n' +
      '• **Insertion:** Radial tuberosity and bicipital aponeurosis.\n' +
      '• **Innervation:** Musculocutaneous nerve (C5–C6).\n\n' +
      'Tip: Open the **3D Anatomy Viewer** and select the Muscular System to highlight the Biceps Brachii directly.',
  },
  {
    match: ['skeletal', 'bones', '206', 'axial', 'appendicular'],
    title: 'Overview of the Skeletal System',
    answer:
      'The adult human **skeletal system** consists of **206 bones** divided into two functional divisions:\n\n' +
      '• **Axial Skeleton (80 bones):** Skull, vertebral column, sternum, and 12 pairs of ribs — protects the brain, spinal cord, heart, and lungs.\n' +
      '• **Appendicular Skeleton (126 bones):** Shoulder girdle, pelvis, and upper/lower limb bones — built for mobility and force leverage.\n' +
      '• **Key Roles:** Mechanical support, vital organ protection, red bone marrow hematopoiesis, and calcium/phosphate storage.',
  },
  {
    match: ['tendon', 'ligament'],
    title: 'Tendons vs. Ligaments',
    answer:
      'Both tendons and ligaments are made of dense regular collagenous connective tissue, but they connect different structures:\n\n' +
      '• **Tendons** attach **muscle → bone**, transmitting contractile force to move joints (e.g., Achilles tendon linking gastrocnemius to the calcaneus).\n' +
      '• **Ligaments** attach **bone → bone**, stabilizing joints and preventing excessive motion (e.g., ACL inside the knee).\n' +
      '• **Injury Terms:** Damage to a muscle/tendon is a **strain**; damage to a ligament is a **sprain**.',
  },
  {
    match: ['deltoid'],
    title: 'Deltoid — Origin, Insertion & Action',
    answer:
      'The **deltoid** forms the rounded cap of the shoulder joint and has three distinct functional fiber groups:\n\n' +
      '• **Origin:** Lateral third of clavicle, acromion, and spine of the scapula.\n' +
      '• **Insertion:** Deltoid tuberosity on the lateral midshaft of the humerus.\n' +
      '• **Actions:** Anterior fibers flex & medially rotate; middle fibers abduct (15°–90°); posterior fibers extend & laterally rotate the arm.\n' +
      '• **Innervation:** Axillary nerve (C5–C6).',
  },
  {
    match: ['heart', 'circulat', 'aorta', 'blood'],
    title: 'Heart & Circulatory System',
    answer:
      'The **heart** is a four-chambered muscular pump positioned slightly left of center in the mediastinum:\n\n' +
      '• **Right Circuit (Pulmonary):** Receives deoxygenated blood from the superior/inferior vena cava and pumps it to the lungs.\n' +
      '• **Left Circuit (Systemic):** Receives oxygenated blood from the lungs and ejects it through the **aorta** to the entire body.\n' +
      '• At rest, the heart beats ~60–100 times/min and circulates roughly 5 liters of blood per minute.',
  },
  {
    match: ['lung', 'respirat', 'diaphragm', 'breath'],
    title: 'Respiratory System & Mechanics of Breathing',
    answer:
      'Gas exchange happens inside millions of **alveoli** within the paired lungs:\n\n' +
      '• Air travels: larynx → **trachea** → primary bronchi → bronchioles → alveoli.\n' +
      '• **Right lung:** 3 lobes. **Left lung:** 2 lobes with a cardiac notch for the heart.\n' +
      '• **Diaphragm (C3–C5 phrenic nerve):** Contracts downward during inhalation, creating negative intrathoracic pressure that draws air in.',
  },
  {
    match: ['brain', 'nervous', 'spinal', 'neuron'],
    title: 'Central & Peripheral Nervous System',
    answer:
      'The **nervous system** coordinates rapid electrochemical communication:\n\n' +
      '• **Central Nervous System (CNS):** Brain (cerebrum, cerebellum, brainstem) and spinal cord.\n' +
      '• **Peripheral Nervous System (PNS):** Cranial and spinal nerves branching out to muscles, organs, and skin.\n' +
      '• Spinal reflexes can execute protective movement even before the signal finishes reaching conscious awareness.',
  },
  {
    match: ['liver', 'stomach', 'digest', 'intestin'],
    title: 'Digestive Organs at a Glance',
    answer:
      'The **digestive system** breaks down nutrients mechanically and chemically:\n\n' +
      '• **Stomach:** Secretes acid and enzymes to form chyme.\n' +
      '• **Liver:** Largest internal gland — produces bile, stores glycogen, and detoxifies blood.\n' +
      '• **Small & Large Intestines:** Absorb the vast majority of nutrients and water before elimination.',
  },
  {
    match: ['quadriceps', 'knee', 'femur', 'gastroc', 'calf', 'gluteus'],
    title: 'Lower Limb Kinetic Chain',
    answer:
      'Key lower-limb power muscles work together for upright gait and jumping:\n\n' +
      '• **Gluteus Maximus:** Primary hip extensor (inferior gluteal nerve).\n' +
      '• **Quadriceps Femoris:** Extends the knee via the patella (femoral nerve, L2–L4).\n' +
      '• **Gastrocnemius:** Plantarflexes the ankle through the Achilles tendon (tibial nerve, S1–S2).',
  },
];

export const SUGGESTED_QUESTIONS = [
  'What is the function of the biceps brachii?',
  'Explain the skeletal system.',
  'What is the difference between tendons and ligaments?',
  'Explain the origin and insertion of the deltoid.',
  'How does the diaphragm help us breathe?',
  'Compare the right and left sides of the heart.',
];

export function isLiveAIConnected() {
  return Boolean(API_BASE);
}

/**
 * Send a prompt to the backend Gemini proxy when VITE_API_BASE_URL is configured;
 * otherwise return a structured educational demo response clearly tagged as prototype data.
 */
export async function askAnatomyAssistant(question) {
  if (API_BASE) {
    const res = await fetch(`${API_BASE}/api/ai/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question }),
    });
    if (!res.ok) {
      throw new Error(`AI backend returned HTTP ${res.status}`);
    }
    const data = await res.json();
    return {
      text: data.answer || data.text || 'No response received from backend.',
      source: 'live-api',
      model: data.model || 'Gemini (via FastAPI)',
    };
  }

  // Simulated network latency for realistic chat feel
  await new Promise((r) => setTimeout(r, 420));

  const q = question.toLowerCase();
  const match = DEMO_KNOWLEDGE.find((item) => item.match.some((kw) => q.includes(kw)));

  if (match) {
    return {
      title: match.title,
      text: match.answer,
      source: 'demo-local',
      model: 'Sample Prototype Response (No Gemini API connected)',
    };
  }

  return {
    title: 'Prototype Anatomy Guidance',
    text:
      `Great question about "${question.trim()}".\n\n` +
      'This frontend prototype is currently running **without a live Gemini API / FastAPI backend connection**, so responses come from a curated offline anatomy knowledge set.\n\n' +
      'Try asking about:\n' +
      '• **Biceps brachii** or **deltoid** origin/insertion\n' +
      '• **Skeletal system** divisions (axial vs. appendicular)\n' +
      '• **Tendons vs. ligaments**\n' +
      '• **Heart, lungs, diaphragm, liver, brain**, or **quadriceps**',
    source: 'demo-local',
    model: 'Sample Prototype Response (No Gemini API connected)',
  };
}
