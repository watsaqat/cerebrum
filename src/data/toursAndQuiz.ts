import type { GuidedTour, QuizQuestion } from '../types/brain';

/* ============================================================================
 * 4 Cinematic Cross-Scale Guided Tours
 * ============================================================================ */

export const GUIDED_TOURS: GuidedTour[] = [
  {
    id: 'journey_to_synapse',
    title: 'Journey to a Single Synapse',
    subtitle: '18 cm Whole Brain → 2 mm Layers → 200 µm Neuron → 500 nm Cleft',
    durationLabel: '3 min',
    stops: [
      {
        title: 'The Bioluminescent Whole Brain',
        narration:
          'We begin above a real human brain reconstructed from FreeSurfer MRI—86 billion neurons folded into gyri and sulci to fit 2,400 cm² of thinking canvas inside a compact skull.',
        scaleLevel: 'macro',
        renderMode: 'bioluminescent',
        cortexOpacity: 0.88,
        inflateAmount: 0,
        cameraPos: [15.5, 5.2, 13.8],
        cameraTarget: [0, -0.3, 0],
      },
      {
        title: 'Inside Primary Motor Cortex (M1)',
        narration:
          'Zooming onto the precentral gyrus, millions of vertically stacked microcircuits convert your thoughts into crisp motor signals descending the corticospinal tract.',
        scaleLevel: 'macro',
        focusStructureId: 'precentral',
        renderMode: 'parcellation',
        cortexOpacity: 0.94,
        inflateAmount: 0,
      },
      {
        title: 'A Six-Layer Neocortical Column',
        narration:
          'Slice two millimeters into cortex and six crystalline layers emerge: sensory inputs arrive in Layer IV, ascend to Layers II/III, and fire downward out of towering Layer V pyramids.',
        scaleLevel: 'column',
        focusStructureId: 'layer_5',
        cameraPos: [7.4, 2.1, 8.2],
        cameraTarget: [0, -0.2, 0],
      },
      {
        title: 'One Hero Layer V Pyramidal Neuron',
        narration:
          'Isolating a single cell (~200 µm): thousands of EPSPs converge across dendritic spines until the Axon Hillock leaps past −55 mV, blasting spikes saltatorily across Nodes of Ranvier.',
        scaleLevel: 'neuron',
        focusStructureId: 'neuron_hillock',
        cameraPos: [9.5, 2.5, 11.5],
        cameraTarget: [0.3, 0.2, 0],
      },
      {
        title: 'The 20 nm Tripartite Synapse',
        narration:
          'Zoom 100,000× further onto a single spine head: Ca²⁺ surges trigger SNARE zippers to fuse vesicles, spilling glutamate across the cleft to open AMPA/NMDA memory gates!',
        scaleLevel: 'synapse',
        focusStructureId: 'synapse_nmda',
        cameraPos: [6.4, 1.8, 7.1],
        cameraTarget: [0, 0, 0],
      },
    ],
  },
  {
    id: 'read_and_speak',
    title: 'How You Read & Speak',
    subtitle: 'From Printed Letters to Spoken Words Across the Arcuate Highway',
    durationLabel: '2.5 min',
    stops: [
      {
        title: 'Spotting Letters in Visual Cortex (V1)',
        narration:
          'Every sentence you read strikes the retina and flashes along the optic radiation to pericalcarine V1, where oriented strokes and sharp black-on-white contrast are decoded.',
        scaleLevel: 'macro',
        focusStructureId: 'pericalcarine',
        pathwayId: 'language',
        renderMode: 'bioluminescent',
        cortexOpacity: 0.78,
      },
      {
        title: 'Instant Word Recognition (Fusiform)',
        narration:
          'Within 170 milliseconds, the left fusiform gyrus ("Visual Word Form Area") recognizes whole printed shapes—no matter the font or size—and links them to spoken sound.',
        scaleLevel: 'macro',
        focusStructureId: 'fusiform',
        pathwayId: 'language',
        renderMode: 'parcellation',
        cortexOpacity: 0.9,
      },
      {
        title: "Comprehension in Wernicke's Territory",
        narration:
          'Posterior superior temporal gyrus transforms phonemes into rich conceptual meaning, drawing on your lifelong vocabulary stored across adjacent middle temporal cortex.',
        scaleLevel: 'macro',
        focusStructureId: 'superiortemporal',
        pathwayId: 'language',
        renderMode: 'bioluminescent',
        cortexOpacity: 0.8,
      },
      {
        title: 'The Arcuate Fasciculus Express',
        narration:
          'Turn the cortex ghostly in Connectome mode to admire the emerald arcuate fasciculus arcing gracefully around the Sylvian fissure to carry speech patterns forward.',
        scaleLevel: 'macro',
        focusStructureId: 'tract_arcuate',
        pathwayId: 'language',
        renderMode: 'connectome',
        cortexOpacity: 0.25,
      },
      {
        title: "Grammar & Speech in Broca's Area",
        narration:
          'Pars opercularis (BA 44) and triangularis (BA 45) assemble syntax and dispatch precise lip, tongue, and vocal-cord motor plans straight to adjacent primary motor cortex.',
        scaleLevel: 'macro',
        focusStructureId: 'parsopercularis',
        pathwayId: 'language',
        renderMode: 'realistic',
        cortexOpacity: 0.92,
      },
    ],
  },
  {
    id: 'anatomy_of_memory',
    title: 'Anatomy of a Memory',
    subtitle: 'How Fleeting Experiences Harden into Lifelong Synaptic Circuits',
    durationLabel: '3 min',
    stops: [
      {
        title: 'Entering Through the Limbic Gateway',
        narration:
          'Making the cortex translucent exposes the deep golden seahorse of the hippocampus, flanked anteriorly by the crimson amygdala and arched overhead by the graceful fornix.',
        scaleLevel: 'macro',
        focusStructureId: 'left_hippocampus',
        pathwayId: 'limbic',
        renderMode: 'bioluminescent',
        cortexOpacity: 0.32,
      },
      {
        title: 'The Entorhinal Compass',
        narration:
          'Hexagonal grid cells inside the entorhinal cortex stamp your spatial coordinates and context into the hippocampus—and tragically show the earliest tau tangles in Alzheimer’s.',
        scaleLevel: 'macro',
        focusStructureId: 'entorhinal',
        pathwayId: 'limbic',
        renderMode: 'parcellation',
        cortexOpacity: 0.55,
      },
      {
        title: 'Emotional Tagging by the Amygdala',
        narration:
          'Why do you vividly remember first kisses and near-misses? The amygdala pours stress-and-salience cues onto the hippocampus, flagging critical moments for priority storage.',
        scaleLevel: 'macro',
        focusStructureId: 'left_amygdala',
        pathwayId: 'limbic',
        renderMode: 'bioluminescent',
        cortexOpacity: 0.3,
      },
      {
        title: 'Nightly Slow-Wave Replay',
        narration:
          'Hours later during deep delta sleep, the hippocampus replays the day’s activity across the posterior cingulate and prefrontal cortex—gradually transferring fragile traces to neocortex.',
        scaleLevel: 'macro',
        focusStructureId: 'posteriorcingulate',
        pathwayId: 'sleep_delta',
        renderMode: 'connectome',
        cortexOpacity: 0.28,
      },
      {
        title: 'Hebbian Plasticity (LTP) at the Spine',
        narration:
          'Down inside a single dendritic spine, high-frequency bursts kick the Mg²⁺ plug out of NMDA receptors—inserting fresh AMPA pores so the connection physically grows stronger.',
        scaleLevel: 'synapse',
        focusStructureId: 'synapse_ampa',
      },
    ],
  },
  {
    id: 'vision_light_to_meaning',
    title: 'Vision: From Light to Meaning',
    subtitle: 'Decoding Color, Depth, Faces, and Motion Across the Visual Stream',
    durationLabel: '2.5 min',
    stops: [
      {
        title: 'The Thalamic Relay & Optic Radiation',
        narration:
          'Visual impulses from both eyes cross partway at the chiasm and stop inside the thalamic LGN before fanning backward through the gleaming purple optic radiations.',
        scaleLevel: 'macro',
        focusStructureId: 'tract_optic_radiation',
        pathwayId: 'visual',
        renderMode: 'connectome',
        cortexOpacity: 0.24,
      },
      {
        title: 'Striate Cortex (V1) Edge Maps',
        narration:
          'Arriving on the banks of the calcarine sulcus, V1 turns raw retinal pixels into crisp lines, orientation, and stereoscopic depth—magnifying your central gaze 40-fold.',
        scaleLevel: 'macro',
        focusStructureId: 'pericalcarine',
        pathwayId: 'visual',
        renderMode: 'parcellation',
        cortexOpacity: 0.9,
      },
      {
        title: 'Color & Ventral Object Identity',
        narration:
          'Lingual and lateral occipital regions bind hues and contours into whole 3D objects, forwarding faces to right fusiform cortex and tools to inferior temporal cortex.',
        scaleLevel: 'macro',
        focusStructureId: 'lateraloccipital',
        pathwayId: 'visual',
        renderMode: 'bioluminescent',
        cortexOpacity: 0.85,
      },
      {
        title: 'Spatial Vision Meets Action',
        narration:
          'Meanwhile, the dorsal stream climbs upward into superior parietal cortex to track where objects move relative to your hands—so you catch a ball before consciously naming it.',
        scaleLevel: 'macro',
        focusStructureId: 'superiorparietal',
        pathwayId: 'visual',
        renderMode: 'bioluminescent',
        cortexOpacity: 0.85,
      },
    ],
  },
];

/* ============================================================================
 * 12 Engaging Clinical Case & Neuroanatomy Challenge Questions
 * ============================================================================ */

export const QUIZ_QUESTIONS: QuizQuestion[] = [
  {
    id: 'q1_broca',
    type: 'clinical',
    prompt: 'Click the cortical region most likely infarcted in this patient.',
    clinicalVignette:
      'A 64-year-old teacher understands complex questions effortlessly, yet speaks in slow, halting 2-word phrases ("want... coffee... table") and appears deeply frustrated by her speech errors.',
    targetStructureId: 'parsopercularis',
    scaleLevel: 'macro',
    hint: 'Look on the lower rear portion of the left frontal lobe, just ahead of face motor cortex.',
    explanation:
      'Non-fluent expressive (Broca’s) aphasia arises from dominant-hemisphere inferior frontal gyrus injury—centered on pars opercularis (BA 44) and pars triangularis (BA 45).',
  },
  {
    id: 'q2_wernicke',
    type: 'clinical',
    prompt: 'Identify the temporal region responsible for this receptive deficit.',
    clinicalVignette:
      'After a sudden stroke, a patient speaks fluently with natural melody and speed, yet utters nonsensical phrases ("blue clock drives swiftly under toast") and cannot follow a simple spoken instruction.',
    targetStructureId: 'superiortemporal',
    scaleLevel: 'macro',
    hint: 'Examine the upper lateral ribbon of the temporal lobe immediately below the Sylvian fissure.',
    explanation:
      'Fluent receptive (Wernicke’s) aphasia results from damage to the posterior superior temporal gyrus (BA 22), stripping intelligibility from heard and spoken language.',
  },
  {
    id: 'q3_precentral',
    type: 'locate',
    prompt: 'Locate the Primary Motor Cortex (M1 / Brodmann Area 4).',
    targetStructureId: 'precentral',
    scaleLevel: 'macro',
    hint: 'Find the vertical ridge running directly in front of the central sulcus on the frontal lobe.',
    explanation:
      'The precentral gyrus houses giant Layer V Betz pyramidal cells that launch voluntary commands down the corticospinal tract to contralateral muscles.',
  },
  {
    id: 'q4_pericalcarine',
    type: 'clinical',
    prompt: 'Click the visual hub damaged in this stroke presentation.',
    clinicalVignette:
      'A retired pilot notices he can no longer see cars or pedestrians anywhere to his right side in either eye, though his central pinpoint reading clarity stays spared.',
    targetStructureId: 'pericalcarine',
    scaleLevel: 'macro',
    hint: 'Rotate around to the rear medial surface of the occipital pole.',
    explanation:
      'Unilateral posterior cerebral artery stroke affecting primary visual cortex (pericalcarine / V1, BA 17) produces contralateral homonymous hemianopia with classic macular sparing.',
  },
  {
    id: 'q5_fusiform',
    type: 'clinical',
    prompt: 'Select the ventral occipitotemporal gyrus tied to this rare deficit.',
    clinicalVignette:
      'Following a focal inferior stroke, a violinist reads sheet music and spots birds crisply, yet cannot recognize his own wife’s face until she speaks aloud.',
    targetStructureId: 'fusiform',
    scaleLevel: 'macro',
    hint: 'Check the lower underside spanning between occipital and temporal lobes.',
    explanation:
      'Prosopagnosia ("face blindness") arises from damage to the Fusiform Face Area (FFA) within the ventral fusiform gyrus (BA 37), especially on the right hemisphere.',
  },
  {
    id: 'q6_hippocampus',
    type: 'clinical',
    prompt: 'Find the deep limbic structure crucial for forming new episodic memories.',
    clinicalVignette:
      'After bilateral medial temporal injury, a patient remembers his childhood vividly and learns to mirror-draw smoothly—yet forgets meeting his doctor just five minutes after every conversation.',
    targetStructureId: 'left_hippocampus',
    scaleLevel: 'macro',
    hint: 'Lower cortex opacity to peer deep inside the medial temporal arch (amber seahorse shape).',
    explanation:
      'The hippocampus consolidates new declarative facts and autobiographical events without storing procedural motor skills (which rely on basal ganglia and cerebellum).',
  },
  {
    id: 'q7_cerebellum',
    type: 'clinical',
    prompt: 'Locate the structure causing this ipsilateral coordination loss.',
    clinicalVignette:
      'A patient overshoots her nose when touching it with her LEFT index finger, shows an intention tremor nearing the target, and walks with a wide, staggering gait.',
    targetStructureId: 'left_cerebellum',
    scaleLevel: 'macro',
    hint: 'Look inferior and posterior beneath the occipital lobes on the left side.',
    explanation:
      'Because cerebellar pathways double-cross, damage to the left cerebellar hemisphere yields LEFT-sided (ipsilateral) dysmetria, ataxia, and intention tremor.',
  },
  {
    id: 'q8_amygdala',
    type: 'locate',
    prompt: 'Locate the Left Amygdala — the brain’s fast threat & emotional salience radar.',
    targetStructureId: 'left_amygdala',
    scaleLevel: 'macro',
    hint: 'Look deep inside the temporal lobe just IN FRONT of the curved left hippocampus.',
    explanation:
      'The amygdala sits immediately anterior to the hippocampal head, rapidly tagging sensory threats and emotional events to modulate arousal and memory priority.',
  },
  {
    id: 'q9_layer4',
    type: 'locate',
    prompt: 'Inside the Cortical Column, click the primary sensory "inbox" layer receiving thalamic axons.',
    targetStructureId: 'layer_4',
    scaleLevel: 'column',
    hint: 'Look near the middle-lower tier packed with golden spiny stellate cells.',
    explanation:
      'Layer IV (internal granular layer) receives dense thalamocortical input—thickest in primary sensory areas like V1 (stripe of Gennari) and nearly absent in M1.',
  },
  {
    id: 'q10_myelin',
    type: 'clinical',
    prompt: 'Click the axonal structure damaged in Multiple Sclerosis.',
    clinicalVignette:
      'A 29-year-old develops episodic blurry vision and leg weakness. Action potentials slow dramatically from ~80 m/s to ~4 m/s and attenuate across bare internodes.',
    targetStructureId: 'neuron_myelin',
    scaleLevel: 'neuron',
    hint: 'Look for the segmented pearl-cyan insulating sleeves wrapping the axon.',
    explanation:
      'Autoimmune demyelination destroys CNS myelin sheaths produced by oligodendrocytes, collapsing rapid saltatory conduction across Nodes of Ranvier.',
  },
  {
    id: 'q11_hillock',
    type: 'locate',
    prompt: 'Click the exact neuronal trigger zone packed with voltage-gated Na⁺ channels where spikes ignite.',
    targetStructureId: 'neuron_hillock',
    scaleLevel: 'neuron',
    hint: 'Inspect the tapering golden funnel where the axon emerges from the base of the soma.',
    explanation:
      'The Axon Hillock / Initial Segment (AIS) hosts ~50× denser Na⁺ channels than the soma—firing an all-or-none spike whenever summed potentials cross −55 mV.',
  },
  {
    id: 'q12_nmda',
    type: 'clinical',
    prompt: 'Click the coincidence-detecting receptor plugged by Mg²⁺ that unlocks Hebbian memory plasticity.',
    clinicalVignette:
      'High-frequency stimulation simultaneously binds glutamate and depolarizes the dendritic spine, ejecting a divalent ion cork so Ca²⁺ floods in to insert new AMPA pores.',
    targetStructureId: 'synapse_nmda',
    scaleLevel: 'synapse',
    hint: 'Find the taller magenta-plugged tetrameric channel sitting embedded in the PSD.',
    explanation:
      'NMDA receptors serve as molecular AND gates—requiring both glutamate and depolarization to expel their Mg²⁺ block and trigger Ca²⁺/CaMKII-driven LTP.',
  },
];
