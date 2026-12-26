import type { PathwaySimulation } from '../types/brain';

/* ============================================================================
 * 7 Physiologically Authentic Neural Circuits & Functional Networks
 * Every regionId and tractId maps directly to STRUCTURES_BY_ID.
 * ============================================================================ */

export const PATHWAYS: PathwaySimulation[] = [
  {
    id: 'dmn',
    name: 'Default Mode Network',
    subtitle: 'Daydreaming, Self & Autobiographical Memory',
    description:
      'Baseline resting network that brightens during quiet introspection, imagining the future, and understanding others’ minds—silencing abruptly when you lock onto external tasks.',
    color: '#c084fc',
    steps: [
      {
        regionIds: ['medialorbitofrontal', 'rostralanteriorcingulate', 'superiorfrontal'],
        tractIds: ['tract_cingulum'],
        label: 'vmPFC & anterior midline weigh personal relevance, mood, and future goals.',
        durationSec: 3.0,
      },
      {
        regionIds: ['posteriorcingulate', 'precuneus', 'isthmuscingulate'],
        tractIds: ['tract_cingulum', 'tract_corpus_callosum'],
        label: 'PCC & precuneus integrate a vivid first-person mental workspace.',
        durationSec: 3.2,
      },
      {
        regionIds: ['inferiorparietal', 'parahippocampal', 'left_hippocampus', 'right_hippocampus'],
        tractIds: ['tract_fornix_mfb', 'tract_slf'],
        label: 'Angular gyrus & hippocampus weave episodic memories into narrative scenes.',
        durationSec: 3.2,
      },
    ],
    eegBandWeights: { delta: 0.16, theta: 0.34, alpha: 0.85, beta: 0.24, gamma: 0.18 },
    educationalInsight:
      'Posterior alpha waves (8–12 Hz) bloom whenever eyes close and the DMN settles into calm idle synchrony; early disconnection in PCC/precuneus is a hallmark of Alzheimer’s pathology.',
  },
  {
    id: 'visual',
    name: 'Visual Processing Stream',
    subtitle: 'Photons → Edges → Objects, Faces & Action',
    description:
      'Follows light relayed from the thalamus (LGN) into primary striate cortex V1, then splitting into the ventral "what" object stream and dorsal "where/how" spatial stream.',
    color: '#a78bfa',
    steps: [
      {
        regionIds: ['left_thalamus', 'right_thalamus'],
        tractIds: ['tract_optic_radiation'],
        label: 'Thalamic LGN relays crisp contrast maps along the optic radiation.',
        durationSec: 2.5,
      },
      {
        regionIds: ['pericalcarine', 'cuneus', 'lingual'],
        tractIds: ['tract_optic_radiation', 'tract_corpus_callosum'],
        label: 'V1, cuneus & lingual gyrus extract oriented edges, depth, and color constancy.',
        durationSec: 2.8,
      },
      {
        regionIds: ['lateraloccipital', 'fusiform', 'inferiortemporal'],
        tractIds: ['tract_corpus_callosum'],
        label: 'Ventral "what" stream recognizes whole objects, faces (FFA), and printed words.',
        durationSec: 3.0,
      },
      {
        regionIds: ['superiorparietal', 'caudalmiddlefrontal'],
        tractIds: ['tract_slf'],
        label: 'Dorsal "where/how" stream updates 3D space to guide eyes and reaching.',
        durationSec: 2.8,
      },
    ],
    eegBandWeights: { delta: 0.12, theta: 0.2, alpha: 0.3, beta: 0.62, gamma: 0.88 },
    educationalInsight:
      'Active visual binding desynchronizes resting occipital alpha and drives crisp 30–80 Hz gamma bursts that stitch color, motion, and identity into one instantaneous percept.',
  },
  {
    id: 'language',
    name: 'Language & Speech Loop',
    subtitle: 'Wernicke → Arcuate Fasciculus → Broca',
    description:
      'Traces the classic left-dominant perisylvian circuit from hearing phonemes and grasping meaning to assembling grammar and commanding fluent speech muscles.',
    color: '#38bdf8',
    steps: [
      {
        regionIds: ['transversetemporal', 'superiortemporal', 'bankssts'],
        tractIds: ['tract_arcuate'],
        label: 'A1 & posterior STG (Wernicke’s) turn sound waves into phonemes and meaning.',
        durationSec: 2.8,
      },
      {
        regionIds: ['middletemporal', 'inferiorparietal', 'supramarginal'],
        tractIds: ['tract_arcuate', 'tract_slf'],
        label: 'Lexical & phonological hubs hold heard syllables online across the parietal loop.',
        durationSec: 2.9,
      },
      {
        regionIds: ['parstriangularis', 'parsopercularis', 'parsorbitalis'],
        tractIds: ['tract_arcuate', 'tract_uncinate'],
        label: 'Broca’s area (BA 44/45) builds grammatical trees and articulatory speech plans.',
        durationSec: 3.0,
      },
      {
        regionIds: ['precentral', 'left_cerebellum', 'right_cerebellum'],
        tractIds: ['tract_corticospinal'],
        label: 'Face M1 & cerebellum trigger smooth millisecond timing of lips, tongue, and larynx.',
        durationSec: 2.6,
      },
    ],
    eegBandWeights: { delta: 0.14, theta: 0.42, alpha: 0.35, beta: 0.78, gamma: 0.64 },
    educationalInsight:
      'Theta rhythms (4–7 Hz) naturally pace spoken syllables (~4 per second), coupling seamlessly with faster gamma bursts inside auditory cortex to segment rapid speech.',
  },
  {
    id: 'motor',
    name: 'Voluntary Motor Loop',
    subtitle: 'Premotor → Basal Ganglia → M1 → Spine',
    description:
      'Shows how an intended movement is planned, vetted by the basal ganglia’s Go/No-Go gate, refined by cerebellar prediction, and launched down the corticospinal tract.',
    color: '#34d399',
    steps: [
      {
        regionIds: ['superiorfrontal', 'caudalmiddlefrontal', 'rostralmiddlefrontal'],
        tractIds: ['tract_slf'],
        label: 'SMA & premotor cortex assemble motor timing and target coordinates.',
        durationSec: 2.6,
      },
      {
        regionIds: ['left_putamen', 'right_putamen', 'left_pallidum', 'right_pallidum', 'left_thalamus', 'right_thalamus'],
        tractIds: ['tract_corticospinal'],
        label: 'Striatum & globus pallidus lift the thalamic brake to release the chosen action.',
        durationSec: 2.9,
      },
      {
        regionIds: ['precentral', 'paracentral', 'brainstem'],
        tractIds: ['tract_corticospinal', 'tract_corpus_callosum'],
        label: 'M1 Betz cells blast commands down the pyramidal tract toward spinal neurons.',
        durationSec: 2.6,
      },
      {
        regionIds: ['left_cerebellum', 'right_cerebellum', 'postcentral'],
        tractIds: ['tract_corticospinal'],
        label: 'Cerebellum & S1 compare actual touch feedback against prediction to smooth errors.',
        durationSec: 2.8,
      },
    ],
    eegBandWeights: { delta: 0.14, theta: 0.22, alpha: 0.32, beta: 0.92, gamma: 0.56 },
    educationalInsight:
      'Motor cortex idles in strong sensorimotor beta (~18–25 Hz) while holding still; the moment movement begins, beta plunges sharply ("event-related desynchronization").',
  },
  {
    id: 'limbic',
    name: 'Limbic Emotion & Memory',
    subtitle: 'Amygdala, Hippocampus & vmPFC Extinction',
    description:
      'Captures the delicate tug-of-war between fast threat alarms in the amygdala, contextual memory in the hippocampus, and calm top-down emotional appraisal from prefrontal cortex.',
    color: '#fb7185',
    steps: [
      {
        regionIds: ['left_amygdala', 'right_amygdala', 'insula'],
        tractIds: ['tract_uncinate'],
        label: 'Amygdala & insula trigger immediate emotional salience and bodily arousal.',
        durationSec: 2.7,
      },
      {
        regionIds: ['entorhinal', 'left_hippocampus', 'right_hippocampus', 'fornix'],
        tractIds: ['tract_fornix_mfb', 'tract_cingulum'],
        label: 'Hippocampus & fornix stamp where and when the emotional event occurred.',
        durationSec: 3.0,
      },
      {
        regionIds: ['hypothalamus', 'pituitary', 'brainstem'],
        tractIds: ['tract_fornix_mfb'],
        label: 'Hypothalamus mobilizes heart rate, alertness, and HPA stress hormones.',
        durationSec: 2.6,
      },
      {
        regionIds: ['medialorbitofrontal', 'rostralanteriorcingulate', 'caudalanteriorcingulate'],
        tractIds: ['tract_uncinate', 'tract_cingulum'],
        label: 'vmPFC & ACC reappraise context and calm the amygdala via the uncinate fasciculus.',
        durationSec: 3.2,
      },
    ],
    eegBandWeights: { delta: 0.2, theta: 0.88, alpha: 0.32, beta: 0.58, gamma: 0.44 },
    educationalInsight:
      'Hippocampal-amygdala-prefrontal circuits synchronize tightly in the theta band (4–8 Hz) whenever emotionally charged memories are encoded or extinguished.',
  },
  {
    id: 'dopamine',
    name: 'Dopamine Reward Pathway',
    subtitle: 'VTA → Nucleus Accumbens → Prefrontal Drive',
    description:
      'Traces the mesolimbic and mesocortical dopamine signaling axis that computes surprise rewards, fuels curiosity and habit learning, and sustains goal-directed motivation.',
    color: '#e879f9',
    steps: [
      {
        regionIds: ['brainstem', 'hypothalamus'],
        tractIds: ['tract_fornix_mfb'],
        label: 'Midbrain VTA bursts dopamine upward when outcomes beat expectation.',
        durationSec: 2.6,
      },
      {
        regionIds: ['left_accumbens', 'right_accumbens', 'left_caudate', 'right_caudate'],
        tractIds: ['tract_fornix_mfb'],
        label: 'Nucleus accumbens & striatum convert reward surprise into motivational vigor.',
        durationSec: 3.0,
      },
      {
        regionIds: ['medialorbitofrontal', 'lateralorbitofrontal', 'rostralmiddlefrontal'],
        tractIds: ['tract_uncinate', 'tract_cingulum'],
        label: 'Orbitofrontal & dlPFC weigh effort cost, value, and long-term choice strategy.',
        durationSec: 3.0,
      },
    ],
    eegBandWeights: { delta: 0.14, theta: 0.55, alpha: 0.28, beta: 0.82, gamma: 0.72 },
    educationalInsight:
      'Dopamine signals "better than expected" rather than pleasure itself—spiking right when a rewarding cue is first learned, then falling silent if a promised reward fails to arrive.',
  },
  {
    id: 'sleep_delta',
    name: 'Slow-Wave Sleep & Consolidation',
    subtitle: 'Deep Delta Oscillations & Memory Replay',
    description:
      'Simulates non-REM Stage 3 deep sleep as cortical columns march in massive slow delta sweeps while thalamus spins protective spindles and hippocampus replays the day’s memories.',
    color: '#67e8f9',
    steps: [
      {
        regionIds: ['pineal', 'hypothalamus', 'brainstem'],
        tractIds: ['tract_fornix_mfb'],
        label: 'Circadian SCN & pineal melatonin quiet arousal nuclei to initiate sleep.',
        durationSec: 3.0,
      },
      {
        regionIds: ['left_thalamus', 'right_thalamus', 'ventricles'],
        tractIds: ['tract_cingulum', 'tract_corpus_callosum'],
        label: 'Thalamus generates 12–14 Hz sleep spindles while glymphatic CSF clears waste.',
        durationSec: 3.4,
      },
      {
        regionIds: ['left_hippocampus', 'right_hippocampus', 'superiorfrontal', 'posteriorcingulate', 'precuneus'],
        tractIds: ['tract_fornix_mfb', 'tract_corpus_callosum', 'tract_cingulum'],
        label: 'Slow delta waves (0.5–4 Hz) synchronize hippocampal replay into lasting cortex.',
        durationSec: 3.6,
      },
    ],
    eegBandWeights: { delta: 0.96, theta: 0.42, alpha: 0.14, beta: 0.08, gamma: 0.06 },
    educationalInsight:
      'During deep delta sleep, interstitial spaces widen by ~60%, allowing pulsing CSF waves to wash away metabolic debris like amyloid-beta while fragile memories harden in cortex.',
  },
];

export const PATHWAYS_BY_ID: Record<string, PathwaySimulation> = Object.fromEntries(
  PATHWAYS.map((p) => [p.id, p]),
);

export function getPathwayById(id: string | null | undefined): PathwaySimulation | undefined {
  if (!id) return undefined;
  return PATHWAYS_BY_ID[id];
}
