import type { AnatomicalStructure } from '../types/brain';

/* ============================================================================
 * Curated Scientific Palettes (Lobes & Desikan-Killiany Cortical Atlas)
 * ============================================================================ */

export const LOBE_COLORS: Record<string, string> = {
  Frontal: '#6ea8ff',
  Parietal: '#5fd4c2',
  Temporal: '#f4a261',
  Occipital: '#b689ff',
  Limbic: '#ff7b9c',
  Insular: '#ffd166',
  Subcortical: '#7dd3fc',
  Cerebellum: '#99f6e4',
  Brainstem: '#c4b5fd',
  Ventricular: '#38bdf8',
  'White Matter': '#e2e8f0',
};

/**
 * Harmonious pastel-scientific palette indexed by FreeSurfer Desikan-Killiany
 * cortical region IDs (matching manifest.corticalRegionIds).
 */
export const CORTICAL_REGION_COLORS: Record<string, string> = {
  unknown: '#334155',
  corpuscallosum: '#cbd5e1',

  // Frontal Lobe (cool celestial blues -> periwinkle)
  superiorfrontal: '#5c9cff',
  rostralmiddlefrontal: '#70a8ff',
  caudalmiddlefrontal: '#4c88f0',
  parsopercularis: '#3b7be6',
  parstriangularis: '#6495f5',
  parsorbitalis: '#83b4ff',
  lateralorbitofrontal: '#7ea2f0',
  medialorbitofrontal: '#95b2f8',
  frontalpole: '#a2c2ff',
  precentral: '#38bdf8',
  paracentral: '#52c7f7',

  // Parietal Lobe (seafoam teal -> mint)
  postcentral: '#2dd4bf',
  superiorparietal: '#4ad6c0',
  inferiorparietal: '#64dfc9',
  supramarginal: '#3bc4b5',
  precuneus: '#7ae8d4',

  // Temporal Lobe (warm amber -> apricot -> copper)
  superiortemporal: '#f59e0b',
  transversetemporal: '#fbbf24',
  bankssts: '#f28f3b',
  middletemporal: '#f4a261',
  inferiortemporal: '#e78a53',
  fusiform: '#d97757',
  temporalpole: '#f6b87b',
  entorhinal: '#e06d7a',
  parahippocampal: '#d9738e',

  // Occipital Lobe (luminous lavender -> amethyst)
  lateraloccipital: '#a78bfa',
  lingual: '#b894ff',
  cuneus: '#9c7bf2',
  pericalcarine: '#c4a5ff',

  // Limbic / Cingulate (rose-coral)
  rostralanteriorcingulate: '#fb7185',
  caudalanteriorcingulate: '#f4647d',
  posteriorcingulate: '#e879a0',
  isthmuscingulate: '#d878b2',

  // Insular Lobe (warm gold)
  insula: '#fcd34d',
};

/* ============================================================================
 * Complete Multi-Scale Neuroanatomy Encyclopedia (91 Structures)
 *   - 34 Desikan-Killiany cortical regions (macro)
 *   - 19 MRI aseg subcortical / cerebellar / ventricular / CC meshes (macro)
 *   -  4 core midline diencephalic/limbic landmarks (macro)
 *   -  8 major DTI white matter tracts (macro)
 *   -  6 neocortical laminar layers (column)
 *   - 10 hero pyramidal neuron & glial components (neuron)
 *   - 10 tripartite chemical synapse components (synapse)
 * ============================================================================ */

const CORTICAL_STRUCTURES: AnatomicalStructure[] = [
  {
    id: 'precentral',
    name: 'Primary Motor Cortex (M1)',
    latinName: 'Gyrus precentralis',
    category: 'cortical',
    lobe: 'Frontal',
    hemisphere: 'bilateral',
    brodmannAreas: ['BA 4'],
    color: CORTICAL_REGION_COLORS.precentral,
    summary:
      'Launches voluntary movement commands down the spinal cord via giant Betz pyramidal neurons.',
    detailedFunction:
      'Organized somatotopically as the classic motor homunculus: feet and legs map to the medial paracentral wall, trunk and arm span the dorsolateral crest, while hand, fingers, face, and tongue command disproportionate territory laterally. Layer V Betz cells integrate premotor, parietal, cerebellar, and basal ganglia signals to encode movement direction, velocity, and grip force.',
    clinicalSignificance:
      'Unilateral lesions (commonly MCA superior division stroke or parasagittal meningioma) produce contralateral hemiparesis with upper motor neuron signs—spasticity, hyperreflexia, and Babinski sign. Focal irritation triggers Jacksonian march seizures.',
    keyConnections: ['postcentral', 'caudalmiddlefrontal', 'tract_corticospinal', 'left_thalamus', 'left_putamen'],
    funFact:
      'Your thumb and lips occupy more cortical motor territory than your entire torso and legs combined.',
    scaleLevel: 'macro',
  },
  {
    id: 'postcentral',
    name: 'Primary Somatosensory Cortex (S1)',
    latinName: 'Gyrus postcentralis',
    category: 'cortical',
    lobe: 'Parietal',
    hemisphere: 'bilateral',
    brodmannAreas: ['BA 1', 'BA 2', 'BA 3a', 'BA 3b'],
    color: CORTICAL_REGION_COLORS.postcentral,
    summary:
      'First cortical destination for touch, vibration, temperature, pain, and body-position signals.',
    detailedFunction:
      'Separated from M1 by the central sulcus, S1 comprises four parallel strip-like subfields arranged in a mirror sensory homunculus. Area 3a processes muscle proprioception, 3b handles fine cutaneous touch, 1 detects surface texture, and 2 integrates size and shape stereognosis from contralateral VPL/VPM thalamic nuclei.',
    clinicalSignificance:
      'Damage impairs discriminative touch, two-point discrimination, graphesthesia, and stereognosis (identifying a coin or key by feel alone) on the opposite side of the body, causing sensory ataxia despite intact muscle strength.',
    keyConnections: ['precentral', 'superiorparietal', 'supramarginal', 'left_thalamus', 'tract_slf'],
    funFact:
      'Violists and Braille readers measurably expand the cortical finger representation in S1 over years of training.',
    scaleLevel: 'macro',
  },
  {
    id: 'superiorfrontal',
    name: 'Superior Frontal Gyrus',
    latinName: 'Gyrus frontalis superior',
    category: 'cortical',
    lobe: 'Frontal',
    hemisphere: 'bilateral',
    brodmannAreas: ['BA 6', 'BA 8', 'BA 9', 'BA 10'],
    color: CORTICAL_REGION_COLORS.superiorfrontal,
    summary:
      'Coordinates executive planning, working memory, self-awareness, and motor sequencing (SMA).',
    detailedFunction:
      'Spanning nearly a third of the frontal lobe, its posterior medial zone houses the Supplementary Motor Area (SMA) for internally cued bimanual sequences, while dorsolateral BA 9 sustains spatial working memory and strategic cognitive control. Medial BA 8–9 contributes to default-mode introspection and theory of mind.',
    clinicalSignificance:
      'Bilateral medial lesions produce abulia or akinetic mutism—profound loss of spontaneous initiation despite preserved wakefulness. SMA resection often causes transient contralateral motor neglect and speech arrest.',
    keyConnections: ['rostralmiddlefrontal', 'caudalmiddlefrontal', 'caudalanteriorcingulate', 'precuneus', 'tract_corpus_callosum'],
    funFact:
      'Functional MRI reveals the medial superior frontal gyrus activates strongly when you reflect on yourself versus strangers.',
    scaleLevel: 'macro',
  },
  {
    id: 'rostralmiddlefrontal',
    name: 'Rostral Middle Frontal Gyrus (dlPFC)',
    latinName: 'Gyrus frontalis medius (pars rostralis)',
    category: 'cortical',
    lobe: 'Frontal',
    hemisphere: 'bilateral',
    brodmannAreas: ['BA 9', 'BA 10', 'BA 46'],
    color: CORTICAL_REGION_COLORS.rostralmiddlefrontal,
    summary:
      'The brain’s central executive workspace for working memory, abstract reasoning, and cognitive flexibility.',
    detailedFunction:
      'Anchoring the dorsolateral prefrontal cortex (dlPFC), this region keeps task goals online across delays through persistent recurrent firing in Layer III pyramidal circuits. It arbitrates between competing impulses, updates mental rules, and orchestrates top-down attention across the frontoparietal control network.',
    clinicalSignificance:
      'Dysfunction produces dysexecutive syndrome—impaired planning, perseveration on card-sorting tasks, and poor distractibility filtering. It is the primary FDA-cleared target for repetitive TMS therapy in treatment-resistant depression.',
    keyConnections: ['superiorfrontal', 'inferiorparietal', 'parsopercularis', 'left_caudate', 'tract_slf'],
    funFact:
      'Working memory in dlPFC can hold roughly 4 distinct conceptual chunks actively refreshed before interference erodes them.',
    scaleLevel: 'macro',
  },
  {
    id: 'caudalmiddlefrontal',
    name: 'Caudal Middle Frontal Gyrus (Premotor / FEF)',
    latinName: 'Gyrus frontalis medius (pars caudalis)',
    category: 'cortical',
    lobe: 'Frontal',
    hemisphere: 'bilateral',
    brodmannAreas: ['BA 6', 'BA 8'],
    color: CORTICAL_REGION_COLORS.caudalmiddlefrontal,
    summary:
      'Translates visual targets into reaching plans and drives voluntary saccadic eye movements.',
    detailedFunction:
      'Contains the dorsal premotor cortex (PMd) and the Frontal Eye Field (FEF, BA 8). It integrates spatial cues from posterior parietal cortex to select context-appropriate motor programs before handing execution to M1, while FEF triggers rapid conjugate gaze shifts toward the contralateral visual field.',
    clinicalSignificance:
      'Acute unilateral FEF lesions cause conjugate gaze preference toward the side of the lesion ("eyes look toward the stroke"), whereas epileptic FEF discharges drive eyes forcefully away from the focus.',
    keyConnections: ['precentral', 'rostralmiddlefrontal', 'superiorparietal', 'tract_slf', 'left_thalamus'],
    funFact:
      'Even imagining pressing piano keys reliably lights up caudal middle frontal premotor circuits.',
    scaleLevel: 'macro',
  },
  {
    id: 'parsopercularis',
    name: "Broca's Area — Pars Opercularis",
    latinName: 'Pars opercularis gyri frontalis inferioris',
    category: 'cortical',
    lobe: 'Frontal',
    hemisphere: 'bilateral',
    brodmannAreas: ['BA 44'],
    color: CORTICAL_REGION_COLORS.parsopercularis,
    summary:
      'Assembles speech motor sequences, phonological timing, and hierarchical grammar.',
    detailedFunction:
      'Forming the posterior core of Broca’s region (typically left-dominant), BA 44 maps abstract syllables and syntactic trees onto precise articulatory plans for the lips, tongue, larynx, and diaphragm via premotor and M1 face areas. It receives direct feedback from auditory association cortex along the arcuate fasciculus.',
    clinicalSignificance:
      'Dominant-hemisphere infarction causes expressive (Broca’s) aphasia: effortful, telegraphic speech with intact comprehension and frustrating self-awareness of errors. Right-hemisphere injury impairs emotional prosody.',
    keyConnections: ['parstriangularis', 'precentral', 'superiortemporal', 'supramarginal', 'tract_arcuate'],
    funFact:
      'Paul Broca discovered this region in 1861 studying patient Leborgne, whose entire spoken vocabulary was reduced to the syllable "tan."',
    scaleLevel: 'macro',
  },
  {
    id: 'parstriangularis',
    name: "Broca's Area — Pars Triangularis",
    latinName: 'Pars triangularis gyri frontalis inferioris',
    category: 'cortical',
    lobe: 'Frontal',
    hemisphere: 'bilateral',
    brodmannAreas: ['BA 45'],
    color: CORTICAL_REGION_COLORS.parstriangularis,
    summary:
      'Bridges semantic retrieval and syntactic unification for fluent language production.',
    detailedFunction:
      'Situated immediately anterior to pars opercularis, BA 45 handles controlled semantic selection—choosing the right word from competing candidates—and resolves complex grammatical clauses. Together with BA 44 it anchors the anterior hub of the perisylvian language network.',
    clinicalSignificance:
      'Often affected in non-fluent aphasias and semantic selection deficits. Awake brain mapping during glioma surgery carefully protects BA 44/45 and surrounding arcuate fibers to prevent permanent expressive loss.',
    keyConnections: ['parsopercularis', 'parsorbitalis', 'middletemporal', 'tract_arcuate', 'tract_uncinate'],
    funFact:
      'In fluent bilinguals, first and second languages often weave together tightly inside overlapping sub-millimeter patches of BA 45.',
    scaleLevel: 'macro',
  },
  {
    id: 'parsorbitalis',
    name: 'Pars Orbitalis',
    latinName: 'Pars orbitalis gyri frontalis inferioris',
    category: 'cortical',
    lobe: 'Frontal',
    hemisphere: 'bilateral',
    brodmannAreas: ['BA 47'],
    color: CORTICAL_REGION_COLORS.parsorbitalis,
    summary:
      'Supports deep semantic meaning, musical syntax processing, and behavioral impulse inhibition.',
    detailedFunction:
      'The most anterior subdivision of the inferior frontal gyrus blends linguistic processing with emotional evaluation. It retrieves conceptual associations via the uncinate fasciculus and ventral language stream, and in the right hemisphere strongly engages response inhibition ("stop-signal" braking).',
    clinicalSignificance:
      'Atrophy or disconnection impairs abstract conceptual reasoning, emotional regulation, and impulse control, frequently seen in behavioral-variant frontotemporal dementia.',
    keyConnections: ['parstriangularis', 'lateralorbitofrontal', 'temporalpole', 'tract_uncinate'],
    funFact:
      'Unexpected chord resolutions in classical music activate BA 47 alongside the same syntax networks used for spoken sentences.',
    scaleLevel: 'macro',
  },
  {
    id: 'lateralorbitofrontal',
    name: 'Lateral Orbitofrontal Cortex',
    latinName: 'Gyrus orbitalis lateralis',
    category: 'cortical',
    lobe: 'Frontal',
    hemisphere: 'bilateral',
    brodmannAreas: ['BA 11', 'BA 12', 'BA 47'],
    color: CORTICAL_REGION_COLORS.lateralorbitofrontal,
    summary:
      'Tracks punishment, disappointment, and social norms to rapidly switch failing strategies.',
    detailedFunction:
      'Sitting directly above the bony eye sockets, lateral OFC integrates taste, smell, vision, and amygdala signals to encode expected negative outcomes and reversal learning—telling the rest of the brain when a previously rewarding choice has stopped paying off.',
    clinicalSignificance:
      'Damage or hyperactivity is strongly implicated in obsessive-compulsive disorder (persistent error/mismatch alarm) and poor reversal learning after negative feedback.',
    keyConnections: ['medialorbitofrontal', 'insula', 'left_amygdala', 'temporalpole', 'tract_uncinate'],
    funFact:
      'Orbitofrontal neurons fire dynamically for the exact same food when you are hungry and fall quiet once you feel satiated.',
    scaleLevel: 'macro',
  },
  {
    id: 'medialorbitofrontal',
    name: 'Medial Orbitofrontal Cortex (vmPFC)',
    latinName: 'Gyrus orbitalis medialis',
    category: 'cortical',
    lobe: 'Frontal',
    hemisphere: 'bilateral',
    brodmannAreas: ['BA 10', 'BA 11', 'BA 14', 'BA 32'],
    color: CORTICAL_REGION_COLORS.medialorbitofrontal,
    summary:
      'Computes subjective value, reward desirability, and emotional calmness during fear extinction.',
    detailedFunction:
      'Central to the ventromedial prefrontal cortex (vmPFC), it converts wildly different rewards (food, music, praise, money) into a common neural currency for decision-making. It also exerts top-down inhibition over the amygdala to extinguish outdated fear memories.',
    clinicalSignificance:
      'Classic orbitofrontal trauma (as in Phineas Gage) leaves IQ intact while devastating social judgment, empathy, and long-term risk assessment. Impaired vmPFC-amygdala gating is central to PTSD.',
    keyConnections: ['lateralorbitofrontal', 'rostralanteriorcingulate', 'left_accumbens', 'left_amygdala', 'tract_uncinate'],
    funFact:
      'Your brain’s vmPFC responds higher to the price tag of a wine during tasting—literally modulating perceived pleasure.',
    scaleLevel: 'macro',
  },
  {
    id: 'frontalpole',
    name: 'Frontal Pole (Frontopolar Cortex)',
    latinName: 'Polus frontalis',
    category: 'cortical',
    lobe: 'Frontal',
    hemisphere: 'bilateral',
    brodmannAreas: ['BA 10'],
    color: CORTICAL_REGION_COLORS.frontalpole,
    summary:
      'Apex of the frontal lobe devoted to long-horizon planning, metacognition, and multitasking.',
    detailedFunction:
      'Disproportionately expanded in humans compared to all other primates, BA 10 sits atop the executive hierarchy. Its extraordinarily arborized dendritic spines allow it to branch cognitive tasks—keeping an overarching goal paused in memory while pursuing an immediate sub-task.',
    clinicalSignificance:
      'Vulnerable to shearing and contusion in closed-head acceleration injuries, leading to impaired future foresight, inability to juggle concurrent responsibilities, and blunted self-monitoring.',
    keyConnections: ['superiorfrontal', 'rostralmiddlefrontal', 'medialorbitofrontal', 'posteriorcingulate'],
    funFact:
      'Neurons in human BA 10 carry markedly more dendritic spines per cell than almost any other cortical area—maximizing integration.',
    scaleLevel: 'macro',
  },
  {
    id: 'paracentral',
    name: 'Paracentral Lobule',
    latinName: 'Lobulus paracentralis',
    category: 'cortical',
    lobe: 'Frontal',
    hemisphere: 'bilateral',
    brodmannAreas: ['BA 4', 'BA 1', 'BA 2', 'BA 3', 'BA 5'],
    color: CORTICAL_REGION_COLORS.paracentral,
    summary:
      'Medial continuation of M1 and S1 governing the contralateral leg, foot, and pelvic floor.',
    detailedFunction:
      'Straddling the medial terminus of the central sulcus along the interhemispheric fissure, its anterior bank moves the ankle, toes, and leg while its posterior bank receives sensation from them and coordinates voluntary micturition and defecation.',
    clinicalSignificance:
      'Anterior cerebral artery (ACA) stroke or a midline parasagittal meningioma selectively causes contralateral leg weakness and sensory loss ("crural monoparesis") plus urge urinary incontinence.',
    keyConnections: ['precentral', 'postcentral', 'precuneus', 'tract_corticospinal'],
    funFact:
      'This medial tucked-away patch explains why an ACA stroke paralyzes the leg far worse than the arm or face.',
    scaleLevel: 'macro',
  },
  {
    id: 'superiorparietal',
    name: 'Superior Parietal Lobule',
    latinName: 'Lobulus parietalis superior',
    category: 'cortical',
    lobe: 'Parietal',
    hemisphere: 'bilateral',
    brodmannAreas: ['BA 5', 'BA 7'],
    color: CORTICAL_REGION_COLORS.superiorparietal,
    summary:
      'Builds a real-time 3D coordinate map of your body in space to guide reaching and attention.',
    detailedFunction:
      'Anchoring the dorsal "where/how" visual stream, it fuses somatosensory joint angles with peripheral vision and eye position. Neurons remap space continuously around the hand so you can catch a falling mug without consciously calculating joint torques.',
    clinicalSignificance:
      'Damage leads to optic ataxia (misreaching toward visible objects) and astereognosis. Bilateral parieto-occipital injury produces Bálint’s syndrome—simultanagnosia, optic ataxia, and ocular apraxia.',
    keyConnections: ['postcentral', 'inferiorparietal', 'lateraloccipital', 'caudalmiddlefrontal', 'tract_slf'],
    funFact:
      'Superior parietal cortex tracks the position of a wooden rake as part of your "body schema" within minutes of using it.',
    scaleLevel: 'macro',
  },
  {
    id: 'inferiorparietal',
    name: 'Inferior Parietal Lobule (Angular / DMN Hub)',
    latinName: 'Lobulus parietalis inferior',
    category: 'cortical',
    lobe: 'Parietal',
    hemisphere: 'bilateral',
    brodmannAreas: ['BA 39', 'BA 40'],
    color: CORTICAL_REGION_COLORS.inferiorparietal,
    summary:
      'Cross-modal convergence hub for spatial attention, reading comprehension, arithmetic, and episodic memory.',
    detailedFunction:
      'Encompassing the angular gyrus and adjacent lateral parietal association cortex, it binds visual letters, spoken sounds, conceptual meaning, and spatial coordinates into coherent thought. It serves as a core lateral node of the Default Mode Network (DMN) during mental simulation.',
    clinicalSignificance:
      'Dominant (left) angular gyrus lesions cause Gerstmann syndrome: acalculia, agraphia, finger agnosia, and left-right confusion. Non-dominant (right) lesions produce dramatic contralateral hemispatial neglect.',
    keyConnections: ['supramarginal', 'posteriorcingulate', 'precuneus', 'rostralmiddlefrontal', 'tract_slf'],
    funFact:
      'Einstein’s autopsy famously drew attention to unusually wide, undivided inferior parietal lobules—though causality remains debated.',
    scaleLevel: 'macro',
  },
  {
    id: 'supramarginal',
    name: 'Supramarginal Gyrus',
    latinName: 'Gyrus supramarginalis',
    category: 'cortical',
    lobe: 'Parietal',
    hemisphere: 'bilateral',
    brodmannAreas: ['BA 40'],
    color: CORTICAL_REGION_COLORS.supramarginal,
    summary:
      'Maintains the phonological loop for speech repetition, tool-use pantomime, and emotional empathy.',
    detailedFunction:
      'Wrapping around the posterior upturned tip of the Sylvian fissure, left BA 40 holds spoken syllables temporarily in working memory and links them to motor speech plans via the arcuate fasciculus. Right BA 40 helps separate your own emotional state from another person’s perspective.',
    clinicalSignificance:
      'Left lesions contribute to conduction aphasia (unable to repeat heard phrases accurately) and ideomotor apraxia (difficulty pantomiming how to brush teeth or use scissors).',
    keyConnections: ['postcentral', 'inferiorparietal', 'parsopercularis', 'superiortemporal', 'tract_arcuate'],
    funFact:
      'When judging someone else’s distress, right supramarginal gyrus fires up to stop your own bias from skewing your empathy.',
    scaleLevel: 'macro',
  },
  {
    id: 'precuneus',
    name: 'Precuneus',
    latinName: 'Praecuneus',
    category: 'cortical',
    lobe: 'Parietal',
    hemisphere: 'bilateral',
    brodmannAreas: ['BA 7', 'BA 31'],
    color: CORTICAL_REGION_COLORS.precuneus,
    summary:
      'Metabolically intense medial core of consciousness, visuospatial imagery, and autobiographical memory.',
    detailedFunction:
      'Tucked against the midline anterior to the parieto-occipital sulcus, the precuneus consumes among the highest baseline glucose levels of any cortical zone at rest. It coordinates first-person mental navigation, episodic memory retrieval, and integration of external space with inner self-awareness.',
    clinicalSignificance:
      'Early hypometabolism and amyloid accumulation strike the precuneus and adjacent posterior cingulate years before clinical symptoms of Alzheimer’s disease emerge. Disconnection also deepens disorders of consciousness.',
    keyConnections: ['posteriorcingulate', 'superiorparietal', 'inferiorparietal', 'superiorfrontal', 'tract_cingulum'],
    funFact:
      'During deep dreamless sleep and general anesthesia, precuneus metabolic activity plunges more steeply than almost anywhere else.',
    scaleLevel: 'macro',
  },
  {
    id: 'superiortemporal',
    name: "Superior Temporal Gyrus (Wernicke's & Auditory)",
    latinName: 'Gyrus temporalis superior',
    category: 'cortical',
    lobe: 'Temporal',
    hemisphere: 'bilateral',
    brodmannAreas: ['BA 22', 'BA 41', 'BA 42'],
    color: CORTICAL_REGION_COLORS.superiortemporal,
    summary:
      'Decodes speech sounds, voice identity, and language comprehension (posterior Wernicke’s territory).',
    detailedFunction:
      'Surrounding primary auditory cortex along the Sylvian fissure, STG transforms acoustic spectrograms into phonemes, words, and intonational melodies. In the dominant hemisphere its posterior third—Wernicke’s area—maps heard speech directly onto conceptual meaning and feeds Broca’s area via the arcuate fasciculus.',
    clinicalSignificance:
      'Left posterior STG stroke causes receptive (Wernicke’s) aphasia: effortless, melodic, grammatically fluent speech devoid of intelligible meaning ("word salad") coupled with poor comprehension and unawareness of errors.',
    keyConnections: ['transversetemporal', 'bankssts', 'middletemporal', 'parsopercularis', 'tract_arcuate'],
    funFact:
      'Neuronal ensembles in STG selectively track specific consonant bursts (plosives vs. fricatives) within 50 milliseconds of sound arrival.',
    scaleLevel: 'macro',
  },
  {
    id: 'transversetemporal',
    name: "Primary Auditory Cortex (Heschl's Gyrus / A1)",
    latinName: 'Gyrus temporalis transversus',
    category: 'cortical',
    lobe: 'Temporal',
    hemisphere: 'bilateral',
    brodmannAreas: ['BA 41', 'BA 42'],
    color: CORTICAL_REGION_COLORS.transversetemporal,
    summary:
      'First cortical relay for hearing, mapped tonotopically like a piano keyboard from low to high pitch.',
    detailedFunction:
      'Buried obliquely inside the lateral fissure, Heschl’s gyrus receives bilateral auditory input from the medial geniculate nucleus (MGN) of the thalamus. Anterior-lateral cells resonate to low bass frequencies while posterior-medial cells sharpen high trebles, preserving microsecond timing for sound localization.',
    clinicalSignificance:
      'Because input is strongly bilateral, unilateral damage rarely causes total deafness—instead impairing sound-source localization and subtle pitch perception. Rare bilateral destruction causes cortical deafness.',
    keyConnections: ['superiortemporal', 'bankssts', 'left_thalamus', 'insula'],
    funFact:
      'Professional musicians often develop thicker gray matter and enlarged surface area in Heschl’s gyrus.',
    scaleLevel: 'macro',
  },
  {
    id: 'bankssts',
    name: 'Banks of the Superior Temporal Sulcus (pSTS)',
    latinName: 'Sulcus temporalis superior (ripis)',
    category: 'cortical',
    lobe: 'Temporal',
    hemisphere: 'bilateral',
    brodmannAreas: ['BA 22', 'BA 37'],
    color: CORTICAL_REGION_COLORS.bankssts,
    summary:
      'Integrates moving faces, lip-reading, gaze direction, and biological motion for social insight.',
    detailedFunction:
      'Lining the deep cortical walls of the superior temporal sulcus, this audiovisual junction synchronizes seen lip movements with heard speech (driving the McGurk illusion) and rapidly parses human gestures, eye gaze shifts, and emotional body posture.',
    clinicalSignificance:
      'Atypical pSTS connectivity is widely studied in autism spectrum conditions, where fine decoding of gaze cues and audiovisual speech timing may follow distinct developmental profiles.',
    keyConnections: ['superiortemporal', 'middletemporal', 'supramarginal', 'fusiform', 'tract_arcuate'],
    funFact:
      'Watch a video of lips saying "ga" while hearing "ba" and your pSTS fuses them so strongly you genuinely hear "da."',
    scaleLevel: 'macro',
  },
  {
    id: 'middletemporal',
    name: 'Middle Temporal Gyrus',
    latinName: 'Gyrus temporalis medius',
    category: 'cortical',
    lobe: 'Temporal',
    hemisphere: 'bilateral',
    brodmannAreas: ['BA 21', 'BA 37'],
    color: CORTICAL_REGION_COLORS.middletemporal,
    summary:
      'Stores lexical-semantic word meaning, verbs, action concepts, and multimodal conceptual knowledge.',
    detailedFunction:
      'Running along the lateral temporal surface, MTG acts as a core lexical library connecting word forms heard in STG with distributed semantic memories. It collaborates with inferior frontal cortex during sentence comprehension and with parietal motion zones to decode tool actions.',
    clinicalSignificance:
      'Damage severely disrupts naming (anomia) and single-word comprehension. Progressive degeneration in semantic dementia strips concepts away from specific ("robin") toward generic ("bird", then "animal").',
    keyConnections: ['superiortemporal', 'inferiortemporal', 'parstriangularis', 'inferiorparietal', 'tract_slf'],
    funFact:
      'Verbs describing physical motion activate posterior MTG remarkably close to visual motion perception areas.',
    scaleLevel: 'macro',
  },
  {
    id: 'inferiortemporal',
    name: 'Inferior Temporal Gyrus',
    latinName: 'Gyrus temporalis inferior',
    category: 'cortical',
    lobe: 'Temporal',
    hemisphere: 'bilateral',
    brodmannAreas: ['BA 20', 'BA 37'],
    color: CORTICAL_REGION_COLORS.inferiortemporal,
    summary:
      'Culmination of the ventral "what" visual pathway recognizing complex objects invariant to angle or light.',
    detailedFunction:
      'Receiving hierarchically processed shape and color signals from occipital cortex, IT neurons respond selectively to entire objects—chairs, hands, animals, letters—whether viewed close up, in shadow, or rotated sideways, bridging sight directly into semantic memory.',
    clinicalSignificance:
      'Bilateral inferior temporal lesions cause visual object agnosia: patients see crisp lines and can draw an object perfectly from copy, yet cannot name what it is or explain its use by sight alone.',
    keyConnections: ['fusiform', 'lateraloccipital', 'middletemporal', 'temporalpole'],
    funFact:
      'A single IT cortex neuron recognizes your coffee mug consistently across wildly different viewing angles and lighting conditions.',
    scaleLevel: 'macro',
  },
  {
    id: 'fusiform',
    name: 'Fusiform Gyrus (FFA & Visual Word Form)',
    latinName: 'Gyrus fusiformis',
    category: 'cortical',
    lobe: 'Temporal',
    hemisphere: 'bilateral',
    brodmannAreas: ['BA 37', 'BA 19'],
    color: CORTICAL_REGION_COLORS.fusiform,
    summary:
      'Houses the specialized Fusiform Face Area (right) and Visual Word Form Area (left) for rapid reading.',
    detailedFunction:
      'Spanning the ventral occipitotemporal surface, the right fusiform face area (FFA) decodes subtle geometric ratios between eyes, nose, and mouth to identify individuals in ~170 ms. The symmetric left-hemisphere patch—recycled culturally by literacy—recognizes whole printed words instantly regardless of font.',
    clinicalSignificance:
      'Right fusiform injury causes prosopagnosia ("face blindness"), forcing patients to recognize spouses by voice or haircut. Left-hemisphere VWFA disconnection produces pure alexia (alexia without agraphia: able to write, unable to read).',
    keyConnections: ['lateraloccipital', 'lingual', 'inferiortemporal', 'parahippocampal', 'tract_optic_radiation'],
    funFact:
      'Humans only invented writing ~5,400 years ago—far too recently to evolve a gene for reading; literacy co-opts existing shape detectors in fusiform cortex.',
    scaleLevel: 'macro',
  },
  {
    id: 'temporalpole',
    name: 'Temporal Pole',
    latinName: 'Polus temporalis',
    category: 'cortical',
    lobe: 'Temporal',
    hemisphere: 'bilateral',
    brodmannAreas: ['BA 38'],
    color: CORTICAL_REGION_COLORS.temporalpole,
    summary:
      'Semantic and emotional "hub" linking faces, voices, personal memories, and social concepts.',
    detailedFunction:
      'Sitting at the anterior tip of the temporal lobe and wired straight into amygdala and orbitofrontal cortex via the uncinate fasciculus, BA 38 binds multimodal perceptual details with biographical knowledge—attaching a familiar person’s name, personality, and emotional warmth to their face.',
    clinicalSignificance:
      'Severe anterior temporal atrophy causes semantic dementia and, if bilateral with amygdala loss, Klüver-Bucy features (placidity, hyperorality, and loss of learned social-emotional associations).',
    keyConnections: ['lateralorbitofrontal', 'left_amygdala', 'entorhinal', 'inferiortemporal', 'tract_uncinate'],
    funFact:
      'The temporal pole helps generate the "I definitely know this person from somewhere" feeling even before the name pops up.',
    scaleLevel: 'macro',
  },
  {
    id: 'entorhinal',
    name: 'Entorhinal Cortex (GPS Grid Cells)',
    latinName: 'Cortex entorhinalis',
    category: 'cortical',
    lobe: 'Limbic',
    hemisphere: 'bilateral',
    brodmannAreas: ['BA 28', 'BA 34'],
    color: CORTICAL_REGION_COLORS.entorhinal,
    summary:
      'Primary gateway into the hippocampus containing hexagonal grid cells that compute spatial navigation.',
    detailedFunction:
      'Tucked on the anterior medial temporal surface, Layer II/III entorhinal stellate and pyramidal neurons form the perforant pathway—the main information superhighway entering the hippocampus. Grid cells fire in astonishing equilateral triangular lattices spanning any room you enter, updating position via velocity and direction.',
    clinicalSignificance:
      'Classically the VERY FIRST cortical region to accumulate neurofibrillary tau tangles in Alzheimer’s disease, explaining why disorientation in unfamiliar neighborhoods and lost recent memories strike earliest.',
    keyConnections: ['left_hippocampus', 'parahippocampal', 'left_amygdala', 'fornix', 'tract_cingulum'],
    funFact:
      'The discovery of entorhinal grid cells by May-Britt and Edvard Moser (with John O’Keefe’s place cells) won the 2014 Nobel Prize.',
    scaleLevel: 'macro',
  },
  {
    id: 'parahippocampal',
    name: 'Parahippocampal Gyrus',
    latinName: 'Gyrus parahippocampalis',
    category: 'cortical',
    lobe: 'Limbic',
    hemisphere: 'bilateral',
    brodmannAreas: ['BA 35', 'BA 36', 'BA 27'],
    color: CORTICAL_REGION_COLORS.parahippocampal,
    summary:
      'Encodes architectural layouts, landscapes, and contextual scenes (Parahippocampal Place Area).',
    detailedFunction:
      'Surrounding the medial edge of the hippocampus, the parahippocampal gyrus relays high-level cortical context into entorhinal cortex and hippocampus. Its posterior zone (PPA) responds vigorously to rooms, buildings, and street vistas rather than isolated faces or tools.',
    clinicalSignificance:
      'Damage produces topographical disorientation—patients recognize landmarks individually yet cannot link them into a navigable mental map to walk home.',
    keyConnections: ['entorhinal', 'left_hippocampus', 'fusiform', 'isthmuscingulate', 'tract_cingulum'],
    funFact:
      'Even imagining a beach or your kitchen lights up the parahippocampal place area almost as brightly as seeing a photograph.',
    scaleLevel: 'macro',
  },
  {
    id: 'pericalcarine',
    name: 'Primary Visual Cortex (V1 / Striate Cortex)',
    latinName: 'Cortex calcarinus (Area striata)',
    category: 'cortical',
    lobe: 'Occipital',
    hemisphere: 'bilateral',
    brodmannAreas: ['BA 17'],
    color: CORTICAL_REGION_COLORS.pericalcarine,
    summary:
      'First cortical canvas for vision—extracting crisp oriented edges, binocular depth, and contrast.',
    detailedFunction:
      'Lining the upper and lower banks of the calcarine sulcus, V1 displays the visible world in an inverted retinotopic map, with the tiny central fovea claiming nearly half of all tissue. Its famous white stripe of Gennari reflects dense myelinated optic-radiation axons entering Layer IVc.',
    clinicalSignificance:
      'Unilateral occipital (PCA) stroke produces contralateral homonymous hemianopia, often with "macular sparing" thanks to dual vascular supply. Some patients retain eerie unconscious motion tracking ("blindsight").',
    keyConnections: ['cuneus', 'lingual', 'lateraloccipital', 'left_thalamus', 'tract_optic_radiation'],
    funFact:
      'Your central 2 degrees of gaze—about the width of your thumbnail at arm’s length—gets magnified ~40× across V1 surface area.',
    scaleLevel: 'macro',
  },
  {
    id: 'cuneus',
    name: 'Cuneus',
    latinName: 'Cuneus',
    category: 'cortical',
    lobe: 'Occipital',
    hemisphere: 'bilateral',
    brodmannAreas: ['BA 17', 'BA 18', 'BA 19'],
    color: CORTICAL_REGION_COLORS.cuneus,
    summary:
      'Wedge-shaped medial occipital lobe processing the contralateral LOWER visual field.',
    detailedFunction:
      'Positioned superior to the calcarine fissure, the cuneus contains upper V1/V2/V3 maps fed by the parietal loop of the optic radiation. It detects motion contours, stereoscopic depth, and contrast shifts across the ground plane beneath your gaze.',
    clinicalSignificance:
      'Focal upper-bank PCA strokes cause a contralateral inferior quadrantanopia ("floor-side blind wedge"), classically described alongside parietal optic-radiation injuries.',
    keyConnections: ['pericalcarine', 'precuneus', 'lateraloccipital', 'tract_optic_radiation'],
    funFact:
      'Because the eye’s lens flips images upside down, your upper occipital wedge (cuneus) sees the lower half of the world.',
    scaleLevel: 'macro',
  },
  {
    id: 'lingual',
    name: 'Lingual Gyrus',
    latinName: 'Gyrus lingualis',
    category: 'cortical',
    lobe: 'Occipital',
    hemisphere: 'bilateral',
    brodmannAreas: ['BA 18', 'BA 19'],
    color: CORTICAL_REGION_COLORS.lingual,
    summary:
      'Processes the contralateral UPPER visual field, vivid color perception, and visual dreaming.',
    detailedFunction:
      'Lying directly below the calcarine fissure on the ventral occipital surface, the lingual gyrus merges into V4 color constancy circuits and the fusiform letter/word stream. It allows a ripe red apple to appear the same hue under noon sun or warm candlelight.',
    clinicalSignificance:
      'Infrequent ventral V4 strokes cause cerebral achromatopsia—stripping the world into washed-out shades of gray despite healthy retinal cones. Bilateral injury creates superior altitudinal field loss.',
    keyConnections: ['pericalcarine', 'fusiform', 'parahippocampal', 'tract_optic_radiation'],
    funFact:
      'Neuroimaging shows the lingual gyrus activates sharply during vivid REM visual dreaming and complex color imagery.',
    scaleLevel: 'macro',
  },
  {
    id: 'lateraloccipital',
    name: 'Lateral Occipital Complex (LOC)',
    latinName: 'Cortex occipitalis lateralis',
    category: 'cortical',
    lobe: 'Occipital',
    hemisphere: 'bilateral',
    brodmannAreas: ['BA 18', 'BA 19'],
    color: CORTICAL_REGION_COLORS.lateraloccipital,
    summary:
      'Assembles fragmented V1 edges into unified 3D shapes, figures, and moving object contours.',
    detailedFunction:
      'Bridging early visual cortex toward both the dorsal parietal "where" stream and ventral temporal "what" stream, LOC extracts object boundaries whether defined by brightness, texture, motion shimmer, or illusory Kanizsa contours.',
    clinicalSignificance:
      'Lesions cause apperceptive visual agnosia (inability to group edges into coherent shapes) or, near its anterior border (area V5/MT), akinetopsia—seeing motion as a sequence of jarring still snapshots.',
    keyConnections: ['pericalcarine', 'fusiform', 'inferiortemporal', 'superiorparietal', 'tract_optic_radiation'],
    funFact:
      'Area MT/V5 just anterior to lateral occipital cortex lets you judge the speed of an incoming tennis ball in milliseconds.',
    scaleLevel: 'macro',
  },
  {
    id: 'rostralanteriorcingulate',
    name: 'Rostral Anterior Cingulate Cortex (rACC)',
    latinName: 'Cortex cingularis anterior rostralis',
    category: 'cortical',
    lobe: 'Limbic',
    hemisphere: 'bilateral',
    brodmannAreas: ['BA 24', 'BA 32', 'BA 25'],
    color: CORTICAL_REGION_COLORS.rostralanteriorcingulate,
    summary:
      'Emotional regulation valve connecting affective pain, empathy, mood, and autonomic calm.',
    detailedFunction:
      'Curving around the genu of the corpus callosum, rACC (adjacent to subgenual BA 25) integrates limbic signals from amygdala, insula, and hypothalamus to appraise emotional salience, dampen distress, and modulate heart rate and cortisol responses.',
    clinicalSignificance:
      'Subgenual ACC (Area 25) shows characteristic metabolic hyperactivity in severe major depressive disorder and is a validated deep brain stimulation (DBS) target for refractory mood illness.',
    keyConnections: ['caudalanteriorcingulate', 'medialorbitofrontal', 'left_amygdala', 'insula', 'tract_cingulum'],
    funFact:
      'Social rejection ("being left out of a game") lights up the affective pain circuitry of the anterior cingulate alongside physical ache.',
    scaleLevel: 'macro',
  },
  {
    id: 'caudalanteriorcingulate',
    name: 'Caudal Anterior Cingulate Cortex (dACC)',
    latinName: 'Cortex cingularis anterior caudalis',
    category: 'cortical',
    lobe: 'Limbic',
    hemisphere: 'bilateral',
    brodmannAreas: ['BA 24', 'BA 32'],
    color: CORTICAL_REGION_COLORS.caudalanteriorcingulate,
    summary:
      'Detects cognitive conflict, computes error surprise, and decides whether effort is worth the payoff.',
    detailedFunction:
      'The dorsal cognitive division of the ACC acts as an alarm monitor whenever competing responses clash (as in naming the ink color of mismatched words in the Stroop test). It recruits dlPFC to tighten focus and orchestrates arousal through locus coeruleus projections.',
    clinicalSignificance:
      'Dysfunction weakens error detection and motivation (apathy). In severe refractory OCD or chronic intractable pain, stereotactic cingulotomy selectively dampens suffering while preserving sensory localization.',
    keyConnections: ['rostralanteriorcingulate', 'posteriorcingulate', 'superiorfrontal', 'insula', 'tract_cingulum'],
    funFact:
      'Within 80 milliseconds of typing a typo, dACC fires a sharp EEG spike called the Error-Related Negativity (ERN).',
    scaleLevel: 'macro',
  },
  {
    id: 'posteriorcingulate',
    name: 'Posterior Cingulate Cortex (PCC)',
    latinName: 'Cortex cingularis posterior',
    category: 'cortical',
    lobe: 'Limbic',
    hemisphere: 'bilateral',
    brodmannAreas: ['BA 23', 'BA 31'],
    color: CORTICAL_REGION_COLORS.posteriorcingulate,
    summary:
      'Master switchboard of the Default Mode Network governing internal thought, focus shifts, and memory.',
    detailedFunction:
      'One of the densest structural hubs in the human connectome, PCC couples tightly with precuneus, vmPFC, and angular gyrus. It ramps up during daydreaming, empathy, and autobiographical planning, and dynamically quiets when external tasks demand laser concentration.',
    clinicalSignificance:
      'Shows some of the earliest functional disconnection and FDG-PET hypometabolism in Alzheimer’s disease, and its integrity tracks attentional stability across aging and traumatic brain injury.',
    keyConnections: ['precuneus', 'isthmuscingulate', 'inferiorparietal', 'medialorbitofrontal', 'tract_cingulum'],
    funFact:
      'Experienced meditators voluntarily quiet posterior cingulate activity during focused-attention breath practice.',
    scaleLevel: 'macro',
  },
  {
    id: 'isthmuscingulate',
    name: 'Isthmus of the Cingulate Gyrus',
    latinName: 'Isthmus gyri cinguli',
    category: 'cortical',
    lobe: 'Limbic',
    hemisphere: 'bilateral',
    brodmannAreas: ['BA 29', 'BA 30'],
    color: CORTICAL_REGION_COLORS.isthmuscingulate,
    summary:
      'Retrosplenial bridge routing spatial navigation and episodic context between PCC and hippocampus.',
    detailedFunction:
      'Curving around the splenium of the corpus callosum, this narrow retrosplenial gateway translates body-centered (egocentric) views from parietal cortex into map-centered (allocentric) coordinates understood by parahippocampal and entorhinal circuits.',
    clinicalSignificance:
      'Damage causes retrosplenial amnesia and profound loss of heading sense—patients see familiar buildings clearly yet cannot tell which direction leads toward home.',
    keyConnections: ['posteriorcingulate', 'parahippocampal', 'precuneus', 'left_hippocampus', 'tract_cingulum'],
    funFact:
      'Retrosplenial cortex houses specialized "head-direction" compass circuits that turn alongside your body like a gyroscope.',
    scaleLevel: 'macro',
  },
  {
    id: 'insula',
    name: 'Insular Cortex (Island of Reil)',
    latinName: 'Cortex insularis',
    category: 'cortical',
    lobe: 'Insular',
    hemisphere: 'bilateral',
    brodmannAreas: ['BA 13', 'BA 14', 'BA 16'],
    color: CORTICAL_REGION_COLORS.insula,
    summary:
      'Hidden fifth lobe translating heartbeat, breath, gut, taste, and pain into conscious feelings.',
    detailedFunction:
      'Folded deeply beneath the frontal, parietal, and temporal opercula, the posterior insula maps raw physiological interoception (heartbeat, nausea, warmth, itch), while the anterior insula houses rare spindle-shaped von Economo neurons anchoring the Salience Network—switching the brain between inward daydreaming and urgent action.',
    clinicalSignificance:
      'Right anterior insular strokes can erase emotional urgency or unexpectedly abolish nicotine cravings. Dysregulated interoceptive prediction drives panic, somatic anxiety, and visceral pain syndromes.',
    keyConnections: ['caudalanteriorcingulate', 'lateralorbitofrontal', 'left_amygdala', 'transversetemporal', 'left_thalamus'],
    funFact:
      'Right anterior insula thickness correlates directly with how accurately you can count your own heartbeat without checking your pulse.',
    scaleLevel: 'macro',
  },
];

const SUBCORTICAL_STRUCTURES: AnatomicalStructure[] = [
  {
    id: 'left_thalamus',
    name: 'Left Thalamus',
    latinName: 'Thalamus sinister',
    category: 'subcortical',
    lobe: 'Subcortical',
    hemisphere: 'left',
    color: '#67e8f9',
    summary:
      'Central sensory-motor relay station gating nearly all ascending signals to the left hemisphere.',
    detailedFunction:
      'Composed of dozens of specialized nuclei (VPL/VPM touch, LGN vision, MGN hearing, VL/VA motor, pulvinar attention, MD prefrontal), the thalamus actively filters sensory noise via rhythmic inhibitory bursts from the thalamic reticular nucleus before broadcasting information to cortex.',
    clinicalSignificance:
      'Small thalamic lacunar strokes cause severe contralateral hemisensory loss or delayed central post-stroke pain (Déjerine-Roussy syndrome). Paramedian infarction impairs arousal and memory.',
    keyConnections: ['right_thalamus', 'precentral', 'postcentral', 'pericalcarine', 'tract_optic_radiation'],
    funFact:
      'Roughly 90% of synaptic inputs onto thalamic relay cells actually descend FROM the cortex—making it a two-way conversation hub.',
    scaleLevel: 'macro',
  },
  {
    id: 'right_thalamus',
    name: 'Right Thalamus',
    latinName: 'Thalamus dexter',
    category: 'subcortical',
    lobe: 'Subcortical',
    hemisphere: 'right',
    color: '#67e8f9',
    summary:
      'Master switchboard routing left-side body senses, visual-spatial attention, and arousal to right cortex.',
    detailedFunction:
      'Mirroring its left twin across the third ventricle, the right pulvinar and intralaminar nuclei sustain vigilant attention and synchronize cortical delta-wave sleep spindles across thalamocortical loops during non-REM sleep.',
    clinicalSignificance:
      'Damage may trigger contralateral sensory neglect, thalamic pain syndrome, or disruption of sleep-wake spindle rhythms. Ventral intermediate (VIM) nucleus DBS dramatically suppresses essential tremor.',
    keyConnections: ['left_thalamus', 'precentral', 'postcentral', 'pericalcarine', 'brainstem'],
    funFact:
      'During deep sleep, thalamic pacemaker bursts generate 12–14 Hz sleep spindles that physically shield you from waking noises.',
    scaleLevel: 'macro',
  },
  {
    id: 'left_hippocampus',
    name: 'Left Hippocampus',
    latinName: 'Hippocampus sinister',
    category: 'subcortical',
    lobe: 'Limbic',
    hemisphere: 'left',
    color: '#fbbf24',
    summary:
      'Binds new facts, stories, and sequential events into lasting verbal-episodic memories.',
    detailedFunction:
      'Named for its seahorse curvature tucked beneath the medial temporal lobe, the trisynaptic circuit (DG → CA3 → CA1) encodes rapid Hebbian long-term potentiation (LTP) to weave who/what/where/when into index traces, replaying them rapidly during slow-wave sleep for cortical consolidation.',
    clinicalSignificance:
      'Exquisitely vulnerable to hypoxia, herpes encephalitis, temporal lobe epilepsy, and early Alzheimer’s pathology. Left hippocampal sclerosis disproportionately affects verbal list and narrative memory.',
    keyConnections: ['right_hippocampus', 'entorhinal', 'fornix', 'left_amygdala', 'tract_fornix_mfb'],
    funFact:
      'The dentate gyrus of the hippocampus is one of the rare adult brain niches explored for lifelong neuroplasticity and spine turnover.',
    scaleLevel: 'macro',
  },
  {
    id: 'right_hippocampus',
    name: 'Right Hippocampus',
    latinName: 'Hippocampus dexter',
    category: 'subcortical',
    lobe: 'Limbic',
    hemisphere: 'right',
    color: '#fbbf24',
    summary:
      'Constructs cognitive maps of rooms, routes, and nonverbal spatial-episodic memories.',
    detailedFunction:
      'Working intimately with entorhinal grid cells, right hippocampal CA1/CA3 place cells fire whenever you occupy specific locations—letting you navigate familiar cities smoothly and mentally time-travel backward through visual scenes.',
    clinicalSignificance:
      'Right medial temporal damage impairs spatial route recall and visual-design memory. Bilateral hippocampal removal (classic patient H.M.) prevents forming any new explicit memories while leaving motor skills intact.',
    keyConnections: ['left_hippocampus', 'entorhinal', 'parahippocampal', 'fornix', 'tract_fornix_mfb'],
    funFact:
      'London taxi drivers who mastered "The Knowledge" (25,000 streets) grew measurably larger posterior hippocampi.',
    scaleLevel: 'macro',
  },
  {
    id: 'left_amygdala',
    name: 'Left Amygdala',
    latinName: 'Corpus amygdaloideum sinistrum',
    category: 'subcortical',
    lobe: 'Limbic',
    hemisphere: 'left',
    color: '#fb7185',
    summary:
      'Almond-shaped salience detector tagging emotional significance, threat, and reward intensity.',
    detailedFunction:
      'Sitting immediately anterior to the hippocampal head, its basolateral complex evaluates incoming sensory danger and emotional words while the central nucleus launches autonomic adrenaline, freezing, and alertness via brainstem and hypothalamus.',
    clinicalSignificance:
      'Hyper-reactivity contributes to generalized anxiety, panic, and PTSD hypervigilance. Rare bilateral calcification (Urbach-Wiethe disease) virtually eliminates innate fear responses.',
    keyConnections: ['right_amygdala', 'left_hippocampus', 'rostralanteriorcingulate', 'hypothalamus', 'tract_uncinate'],
    funFact:
      'The amygdala receives a lightning-fast low-resolution shortcut directly from the thalamus—letting you flinch from a coiled stick before knowing it isn’t a snake.',
    scaleLevel: 'macro',
  },
  {
    id: 'right_amygdala',
    name: 'Right Amygdala',
    latinName: 'Corpus amygdaloideum dextrum',
    category: 'subcortical',
    lobe: 'Limbic',
    hemisphere: 'right',
    color: '#fb7185',
    summary:
      'Fast-acting emotional radar biased toward rapid threat detection, facial expression, and gut arousal.',
    detailedFunction:
      'Strongly coupled to autonomic arousal and visual-spatial vigilance, the right amygdala responds automatically even to subliminal fearful faces flashed faster than conscious awareness (~33 ms), prioritizing memory consolidation via stress hormones.',
    clinicalSignificance:
      'Implicated in phobia acquisition, trauma flashbacks, and emotional memory bias; targeted indirectly by exposure therapy via vmPFC extinction circuits.',
    keyConnections: ['left_amygdala', 'right_hippocampus', 'insula', 'medialorbitofrontal', 'tract_uncinate'],
    funFact:
      'Moments tagged with strong emotion trigger noradrenaline + amygdala activity that stamps memories more vividly than neutral days.',
    scaleLevel: 'macro',
  },
  {
    id: 'left_caudate',
    name: 'Left Caudate Nucleus',
    latinName: 'Nucleus caudatus sinister',
    category: 'subcortical',
    lobe: 'Subcortical',
    hemisphere: 'left',
    color: '#34d399',
    summary:
      'C-shaped basal ganglia hub guiding goal-directed habits, cognitive flexibility, and action selection.',
    detailedFunction:
      'Sweeping around the lateral ventricle, the caudate receives rich prefrontal and associative cortical input (especially head of caudate) and learns which cognitive and motor sequences deliver desired rewards through nigrostriatal dopamine feedback.',
    clinicalSignificance:
      'Early degeneration defines Huntington’s disease (producing chorea and executive decline alongside hydrocephalus ex vacuo of frontal horns). Overactive fronto-striatal loops also drive OCD compulsions.',
    keyConnections: ['right_caudate', 'left_putamen', 'rostralmiddlefrontal', 'left_thalamus', 'tract_fornix_mfb'],
    funFact:
      'In multilingual speakers, the left caudate actively suppresses the unintended language mid-sentence so you don’t mix vocabularies.',
    scaleLevel: 'macro',
  },
  {
    id: 'right_caudate',
    name: 'Right Caudate Nucleus',
    latinName: 'Nucleus caudatus dexter',
    category: 'subcortical',
    lobe: 'Subcortical',
    hemisphere: 'right',
    color: '#34d399',
    summary:
      'Coordinates spatial reward learning, gaze switching, and smooth suppression of competing impulses.',
    detailedFunction:
      'Partnering with right prefrontal and parietal zones, the right caudate updates behavioral habits whenever feedback signals a surprising outcome and modulates saccadic eye control via the substantia nigra pars reticulata.',
    clinicalSignificance:
      'Impaired dopaminergic signaling slows cognitive switching (bradyphrenia) in Parkinson’s disease and contributes to attentional impulsivity in ADHD.',
    keyConnections: ['left_caudate', 'right_putamen', 'caudalmiddlefrontal', 'right_thalamus'],
    funFact:
      'The tail of the caudate runs so far posteriorly it almost kisses the amygdala inside the temporal horn.',
    scaleLevel: 'macro',
  },
  {
    id: 'left_putamen',
    name: 'Left Putamen',
    latinName: 'Putamen sinistrum',
    category: 'subcortical',
    lobe: 'Subcortical',
    hemisphere: 'left',
    color: '#10b981',
    summary:
      'Motor core of the dorsal striatum tuning movement vigor, timing, and well-practiced skills.',
    detailedFunction:
      'Paired with the caudate (forming the striatum), the putamen receives somatotopic motor commands from M1/S1 and premotor cortex. Through direct (Go) and indirect (No-Go) pathways balanced by dopamine, it scales movement speed and automates learned routines like typing or swimming.',
    clinicalSignificance:
      'Dopamine depletion from substantia nigra loss in Parkinson’s disease disrupts putamen output earliest, causing bradykinesia, rigidity, and shuffling gait. Focal hemorrhage can cause sudden hemiplegia.',
    keyConnections: ['left_pallidum', 'left_caudate', 'precentral', 'left_thalamus', 'tract_corticospinal'],
    funFact:
      'Once you master a song on guitar, control migrates from prefrontal-caudate planning into effortless putamen-motor loops.',
    scaleLevel: 'macro',
  },
  {
    id: 'right_putamen',
    name: 'Right Putamen',
    latinName: 'Putamen dextrum',
    category: 'subcortical',
    lobe: 'Subcortical',
    hemisphere: 'right',
    color: '#10b981',
    summary:
      'Refines left-side motor force, rhythmic timing, and automated procedural habits.',
    detailedFunction:
      'Working symmetrically with the right pallidum and thalamus, the right putamen filters unwanted background twitches while boosting smooth, rhythmic initiation of left-arm, hand, and facial movements.',
    clinicalSignificance:
      'Affected alongside the left putamen in Parkinson’s disease and atypical parkinsonian syndromes; deep hypertensive bleeds frequently target the lentiform nucleus (putamen + pallidum).',
    keyConnections: ['right_pallidum', 'right_caudate', 'precentral', 'right_thalamus'],
    funFact:
      'Putamen neurons keep internal millisecond beat timers, lighting up when you tap along silently to a steady drum rhythm.',
    scaleLevel: 'macro',
  },
  {
    id: 'left_pallidum',
    name: 'Left Globus Pallidus',
    latinName: 'Globus pallidus sinister',
    category: 'subcortical',
    lobe: 'Subcortical',
    hemisphere: 'left',
    color: '#2dd4bf',
    summary:
      'Main inhibitory gatekeeper (brake pedal) of the basal ganglia releasing intended actions via thalamus.',
    detailedFunction:
      'Tucked medial to the putamen, its internal segment (GPi) continuously fires GABA to hold the thalamus in check. When striatum activates the "Go" pathway, GPi briefly pauses—opening the thalamic gate for one chosen action while suppressing rivals.',
    clinicalSignificance:
      'GPi is a premier neurosurgical Deep Brain Stimulation (DBS) target for severe dystonia and medication-induced Parkinson’s dyskinesias. Bilateral pallidal injury occurs classically in carbon monoxide poisoning.',
    keyConnections: ['left_putamen', 'left_thalamus', 'precentral', 'brainstem'],
    funFact:
      'Named "pale globe" because dense myelinated axons coursing through it make it shine visibly paler than the outer putamen.',
    scaleLevel: 'macro',
  },
  {
    id: 'right_pallidum',
    name: 'Right Globus Pallidus',
    latinName: 'Globus pallidus dexter',
    category: 'subcortical',
    lobe: 'Subcortical',
    hemisphere: 'right',
    color: '#2dd4bf',
    summary:
      'Balances basal ganglia inhibition to sculpt clean, tremor-free left-sided voluntary motion.',
    detailedFunction:
      'Its external segment (GPe) orchestrates timing with the subthalamic nucleus, while GPi provides final GABAergic gating over right ventrolateral thalamus and brainstem locomotor centers.',
    clinicalSignificance:
      'Disrupted GPi/STN firing oscillations lock the motor system into rigid beta-band synchrony (~20 Hz), directly relieved by targeted DBS pulses.',
    keyConnections: ['right_putamen', 'right_thalamus', 'precentral', 'brainstem'],
    funFact:
      'Your brain selects actions by *releasing* a brake (disinhibition) rather than slamming an accelerator.',
    scaleLevel: 'macro',
  },
  {
    id: 'left_accumbens',
    name: 'Left Nucleus Accumbens',
    latinName: 'Nucleus accumbens sinister',
    category: 'subcortical',
    lobe: 'Subcortical',
    hemisphere: 'left',
    color: '#e879f9',
    summary:
      'Core reward-prediction engine transforming motivation, novelty, and pleasure into driven action.',
    detailedFunction:
      'Occupying the ventral striatum where caudate and putamen merge, it receives intense mesolimbic dopamine surges from the VTA whenever reality beats expectation ("reward prediction error"), energizing pursuit of goals, music, food, and social connection.',
    clinicalSignificance:
      'All major addictive substances artificially amplify dopamine release here, hijacking reinforcement learning. Reduced responsiveness is a hallmark of anhedonia in depression.',
    keyConnections: ['right_accumbens', 'medialorbitofrontal', 'left_amygdala', 'tract_fornix_mfb', 'brainstem'],
    funFact:
      'Chills running down your spine during a soaring musical crescendo trigger measurable dopamine spikes inside the nucleus accumbens.',
    scaleLevel: 'macro',
  },
  {
    id: 'right_accumbens',
    name: 'Right Nucleus Accumbens',
    latinName: 'Nucleus accumbens dexter',
    category: 'subcortical',
    lobe: 'Subcortical',
    hemisphere: 'right',
    color: '#e879f9',
    summary:
      'Encodes motivational "wanting" signals and links spatial rewards to ventral prefrontal valuation.',
    detailedFunction:
      'Integrates dopamine from VTA, glutamate from amygdala/hippocampus/vmPFC, and GABA interneurons to calibrate how much physical or mental effort a reward justifies.',
    clinicalSignificance:
      'Implicated in addiction relapse, apathy, and compulsive reward seeking; emerging DBS protocols target the ventral capsule/ventral striatum for refractory depression and OCD.',
    keyConnections: ['left_accumbens', 'medialorbitofrontal', 'right_amygdala', 'tract_fornix_mfb'],
    funFact:
      'Dopamine in the accumbens codes anticipation and *wanting* even more strongly than passive enjoyment (*liking*).',
    scaleLevel: 'macro',
  },
  {
    id: 'left_cerebellum',
    name: 'Left Cerebellar Hemisphere',
    latinName: 'Hemisphaerium cerebelli sinistrum',
    category: 'subcortical',
    lobe: 'Cerebellum',
    hemisphere: 'left',
    color: '#5eead4',
    summary:
      'High-speed predictive simulator calibrating smooth IPSILATERAL coordination, timing, and error correction.',
    detailedFunction:
      'Tightly folded into delicate transverse folia, the cerebellum packs over half of the entire brain’s neurons into 10% of its volume! It compares motor intentions against actual sensory feedback every few milliseconds—learning smooth kinematics, posture, and even cognitive rhythm.',
    clinicalSignificance:
      'Because its pathways double-cross, left cerebellar lesions produce LEFT-sided (ipsilateral) dysmetria, intention tremor, dysdiadochokinesia, and scanning speech.',
    keyConnections: ['right_cerebellum', 'brainstem', 'right_thalamus', 'precentral'],
    funFact:
      'A single cerebellar Purkinje neuron receives up to 200,000 parallel-fiber synapses—the most elaborate dendritic fan in biology.',
    scaleLevel: 'macro',
  },
  {
    id: 'right_cerebellum',
    name: 'Right Cerebellar Hemisphere',
    latinName: 'Hemisphaerium cerebelli dextrum',
    category: 'subcortical',
    lobe: 'Cerebellum',
    hemisphere: 'right',
    color: '#5eead4',
    summary:
      'Fine-tunes right-sided ballistic accuracy, balance, eye stabilization, and rapid language sequencing.',
    detailedFunction:
      'Beyond motor mastery, right lateral cerebellar lobules communicate heavily with left prefrontal and Broca’s areas, helping anticipate timing in speech, working memory, and social prediction errors.',
    clinicalSignificance:
      'Damage impairs ipsilateral coordination, causes wide-based gait ataxia, and can trigger Cerebellar Cognitive Affective Syndrome (subtle planning, language, and emotional flattening).',
    keyConnections: ['left_cerebellum', 'brainstem', 'left_thalamus', 'parsopercularis'],
    funFact:
      'Nearly 80% of all neurons in the human brain live inside the cerebellum (~69 billion out of ~86 billion).',
    scaleLevel: 'macro',
  },
  {
    id: 'brainstem',
    name: 'Brainstem (Midbrain, Pons & Medulla)',
    latinName: 'Truncus encephali',
    category: 'subcortical',
    lobe: 'Brainstem',
    hemisphere: 'midline',
    color: '#a78bfa',
    summary:
      'Vital life-support stalk sustaining breathing, heartbeat, consciousness, sleep, and all cranial nerves.',
    detailedFunction:
      'Comprising midbrain (eye movements, dopamine VTA/SNc, pain gating), pons (cerebellar bridge, REM sleep, locus coeruleus noradrenaline), and medulla (autonomic breathing, blood pressure, swallowing), it channels every ascending sensory and descending corticospinal fiber.',
    clinicalSignificance:
      'Even millimeter-sized brainstem strokes cause dramatic "crossed" cranial-nerve + contralateral body deficits. Dorsal pontine/midbrain lesions trigger coma; pontine myelinolysis causes locked-in syndrome.',
    keyConnections: ['left_thalamus', 'left_cerebellum', 'right_cerebellum', 'tract_corticospinal', 'hypothalamus'],
    funFact:
      'The medullary pre-Bötzinger complex quietly paces every single breath you take roughly 20,000 times a day.',
    scaleLevel: 'macro',
  },
  {
    id: 'ventricles',
    name: 'Ventricular System (CSF)',
    latinName: 'Systema ventriculare cerebri',
    category: 'subcortical',
    lobe: 'Ventricular',
    hemisphere: 'bilateral',
    color: '#38bdf8',
    summary:
      'Buoyant fluid-filled caverns circulating crystal-clear cerebrospinal fluid to cushion and cleanse the brain.',
    detailedFunction:
      'Comprising paired C-shaped lateral ventricles, midline third ventricle, cerebral aqueduct, and diamond-shaped fourth ventricle, choroid plexus cells filter ~500 mL of CSF daily. Beyond giving the brain 97% neutral buoyancy, CSF fuels glymphatic waste clearance of amyloid and tau during deep sleep.',
    clinicalSignificance:
      'Aqueduct obstruction or impaired absorption produces hydrocephalus—raising intracranial pressure and causing headache, papilledema, or Normal Pressure Hydrocephalus triad ("wet, wobbly, wacky").',
    keyConnections: ['corpus_callosum', 'left_thalamus', 'left_caudate', 'brainstem'],
    funFact:
      'Suspended inside CSF, your 1.4 kg brain effectively feels as weightless as a 50-gram sponge.',
    scaleLevel: 'macro',
  },
  {
    id: 'corpus_callosum',
    name: 'Corpus Callosum',
    latinName: 'Corpus callosum',
    category: 'subcortical',
    lobe: 'White Matter',
    hemisphere: 'midline',
    color: '#e2e8f0',
    summary:
      'Colossal commissural bridge uniting left and right hemispheres with ~200 million myelinated axons.',
    detailedFunction:
      'Subdivided from front to back into rostrum, genu (prefrontal), body (motor/parietal), and splenium (visual occipital), it synchronizes perceptions, motor timing, and conceptual unity across hemispheres within 10–25 milliseconds.',
    clinicalSignificance:
      'Callosotomy for intractable epilepsy revealed Roger Sperry’s classic split-brain discoveries: each hemisphere perceives, names, or grasps separately while sharing one body.',
    keyConnections: ['tract_corpus_callosum', 'superiorfrontal', 'posteriorcingulate', 'precuneus', 'ventricles'],
    funFact:
      'A single millimeter cross-section of corpus callosum packs hundreds of thousands of insulated biological fiber-optic lines.',
    scaleLevel: 'macro',
  },
  {
    id: 'fornix',
    name: 'Fornix',
    latinName: 'Fornix cerebri',
    category: 'subcortical',
    lobe: 'Limbic',
    hemisphere: 'bilateral',
    color: '#f9a8d4',
    summary:
      'Twin graceful C-shaped limbic arches carrying memory output from hippocampus to mammillary bodies.',
    detailedFunction:
      'Sweeping upward beneath the corpus callosum and curving anteriorly into the hypothalamus and septal nuclei, the fornix conducts theta-rhythmic oscillations (4–8 Hz) essential for episodic encoding, novelty detection, and spatial navigation.',
    clinicalSignificance:
      'Surgical injury (e.g. during colloid cyst resection at the foramen of Monro) causes acute anterograde amnesia. Microstructural integrity tracks memory health in aging and epilepsy.',
    keyConnections: ['left_hippocampus', 'right_hippocampus', 'hypothalamus', 'tract_fornix_mfb', 'corpus_callosum'],
    funFact:
      'The Latin word *fornix* literally means "arch" or "vault"—inspired by classical Roman vaulted ceilings.',
    scaleLevel: 'macro',
  },
  {
    id: 'hypothalamus',
    name: 'Hypothalamus',
    latinName: 'Hypothalamus',
    category: 'subcortical',
    lobe: 'Limbic',
    hemisphere: 'midline',
    color: '#fb923c',
    summary:
      'Master homeostatic thermostat orchestrating hunger, thirst, sleep-wake clocks, stress, and hormones.',
    detailedFunction:
      'Though barely the size of an almond (~4 grams), its nuclei run life’s core autopilot: the suprachiasmatic nucleus (SCN) keeps 24-hour circadian time; ventromedial/lateral hubs regulate appetite; paraventricular nucleus drives oxytocin, vasopressin, and cortisol via the pituitary stalk.',
    clinicalSignificance:
      'Lesions disrupt body temperature, sleep architecture (narcolepsy via orexin neuron loss), fluid balance (diabetes insipidus), and endocrine axes.',
    keyConnections: ['pituitary', 'pineal', 'left_amygdala', 'fornix', 'brainstem'],
    funFact:
      'Even in many completely blind individuals, retinal melanopsin cells still tell the SCN clock when morning sunlight rises.',
    scaleLevel: 'macro',
  },
  {
    id: 'pituitary',
    name: 'Pituitary Gland (Hypophysis)',
    latinName: 'Glandula pituitaria',
    category: 'subcortical',
    lobe: 'Subcortical',
    hemisphere: 'midline',
    color: '#fdba74',
    summary:
      'Master endocrine conductor suspended beneath the hypothalamus governing growth, thyroid, stress, and fertility.',
    detailedFunction:
      'Connected via the infundibular stalk, its anterior lobe releases tropic hormones (GH, ACTH, TSH, LH, FSH, Prolactin) into the bloodstream on hypothalamic command, while its posterior lobe secretes oxytocin and vasopressin directly from hypothalamic axon terminals.',
    clinicalSignificance:
      'Pituitary adenomas can compress the optic chiasm resting directly above it, classically causing bitemporal hemianopia ("tunneling out" of peripheral vision) alongside hormonal syndromes.',
    keyConnections: ['hypothalamus', 'tract_optic_radiation', 'brainstem'],
    funFact:
      'Pea-sized yet mighty, the pituitary sits nestled inside a saddle-shaped skull cradle called the *sella turcica* ("Turkish saddle").',
    scaleLevel: 'macro',
  },
  {
    id: 'pineal',
    name: 'Pineal Gland',
    latinName: 'Glandula pinealis',
    category: 'subcortical',
    lobe: 'Subcortical',
    hemisphere: 'midline',
    color: '#fde047',
    summary:
      'Tiny pinecone-shaped neuroendocrine gland releasing melatonin each night to signal biological darkness.',
    detailedFunction:
      'Tucked behind the third ventricle above the midbrain tectum, pinealocytes convert serotonin into melatonin under nocturnal sympathetic signals routed from the circadian SCN clock, lowering core body temperature and cueing sleep onset.',
    clinicalSignificance:
      'Pineal cysts are common benign findings; true pineal tumors can press on the aqueduct (causing hydrocephalus) and dorsal midbrain (Parinaud’s syndrome: upward gaze palsy).',
    keyConnections: ['hypothalamus', 'left_thalamus', 'brainstem', 'ventricles'],
    funFact:
      'René Descartes famously hypothesized the pineal gland was the "principal seat of the soul" because he thought it was the brain’s only unpaired midline organ.',
    scaleLevel: 'macro',
  },
];

const TRACT_STRUCTURES: AnatomicalStructure[] = [
  {
    id: 'tract_corpus_callosum',
    name: 'Corpus Callosum Radiations',
    latinName: 'Radiatio corporis callosi',
    category: 'tract',
    lobe: 'White Matter',
    hemisphere: 'bilateral',
    color: '#ef4444',
    summary:
      'Massive left-right commissural superhighway (DTI Red) synchronizing bilateral perception and thought.',
    detailedFunction:
      'Forceps minor arches anteriorly to unify frontal planning; central callosal sheets link motor and parietal cortices; forceps major sweeps posteriorly to stitch both visual half-worlds into one seamless panorama.',
    clinicalSignificance:
      'Demyelination in multiple sclerosis classically spawns perpendicular "Dawson’s fingers" lesions along callosal periventricular veins, slowing interhemispheric transfer.',
    keyConnections: ['corpus_callosum', 'superiorfrontal', 'precentral', 'pericalcarine'],
    funFact:
      'In DTI tractography, red always codes left-right orientation—making the corpus callosum unmistakable on any scan.',
    scaleLevel: 'macro',
  },
  {
    id: 'tract_corticospinal',
    name: 'Corticospinal Tract (Pyramidal)',
    latinName: 'Tractus corticospinalis',
    category: 'tract',
    lobe: 'White Matter',
    hemisphere: 'bilateral',
    color: '#60a5fa',
    summary:
      'High-speed vertical projection highway (DTI Blue) carrying voluntary movement from M1 to spinal cord.',
    detailedFunction:
      'Originating mainly in Layer V pyramidal cells of M1, premotor, and S1 cortex, fibers funnel down through the corona radiata, internal capsule posterior limb, and cerebral peduncles before ~85–90% decussate in the lower medulla to control contralateral limbs.',
    clinicalSignificance:
      'Classic tiny strokes in the internal capsule compress thousands of tightly packed pyramidal fibers at once, causing pure motor hemiparesis of face, arm, and leg equally.',
    keyConnections: ['precentral', 'postcentral', 'left_thalamus', 'brainstem'],
    funFact:
      'A single corticospinal axon from your motor cortex to your lower spinal cord can stretch over one meter long.',
    scaleLevel: 'macro',
  },
  {
    id: 'tract_arcuate',
    name: 'Arcuate Fasciculus',
    latinName: 'Fasciculus arcuatus',
    category: 'tract',
    lobe: 'White Matter',
    hemisphere: 'bilateral',
    color: '#22c55e',
    summary:
      'Curved linguistic bridge linking Wernicke’s comprehension zone to Broca’s speech-motor cortex.',
    detailedFunction:
      'Arching around the posterior Sylvian fissure (DTI Green A-P), this dorsal language pathway enables auditory-to-motor speech repetition, verbal working memory, and phonological monitoring as you speak.',
    clinicalSignificance:
      'Disconnection produces conduction aphasia: intact understanding and fluent speech punctuated by phonemic substitutions and marked difficulty repeating exact phrases.',
    keyConnections: ['superiortemporal', 'parsopercularis', 'parstriangularis', 'supramarginal'],
    funFact:
      'Humans show dramatically stronger left-lateralized arcuate fasciculus asymmetry than any other living primate.',
    scaleLevel: 'macro',
  },
  {
    id: 'tract_slf',
    name: 'Superior Longitudinal Fasciculus (SLF)',
    latinName: 'Fasciculus longitudinalis superior',
    category: 'tract',
    lobe: 'White Matter',
    hemisphere: 'bilateral',
    color: '#4ade80',
    summary:
      'Sweeping frontoparietal expressway powering spatial attention, working memory, and tool praxis.',
    detailedFunction:
      'Organized in three parallel dorsal bundles (SLF I–III), it links superior/inferior parietal maps directly to premotor and dorsolateral prefrontal cortices so spatial vision guides reaching and cognitive focus continuously.',
    clinicalSignificance:
      'Right SLF disconnection is the chief structural driver of persistent hemispatial neglect after stroke.',
    keyConnections: ['inferiorparietal', 'superiorparietal', 'rostralmiddlefrontal', 'caudalmiddlefrontal'],
    funFact:
      'Greater myelin maturity in the SLF during adolescence tracks directly with faster reasoning and attentional control.',
    scaleLevel: 'macro',
  },
  {
    id: 'tract_uncinate',
    name: 'Uncinate Fasciculus',
    latinName: 'Fasciculus uncinatus',
    category: 'tract',
    lobe: 'White Matter',
    hemisphere: 'bilateral',
    color: '#f59e0b',
    summary:
      'Hook-shaped limbic bridge wiring amygdala and temporal pole straight to orbitofrontal regulation.',
    detailedFunction:
      'Curving around the anterior Sylvian stem, it carries emotional valuation, social memory, and top-down prefrontal extinction cues that calm fear responses and align choices with long-term goals.',
    clinicalSignificance:
      'Weakened uncinate integrity appears across anxiety disorders, psychopathy, bipolar illness, and semantic/behavioral frontotemporal dementia.',
    keyConnections: ['left_amygdala', 'temporalpole', 'lateralorbitofrontal', 'medialorbitofrontal'],
    funFact:
      'The uncinate fasciculus is among the slowest-maturing white matter tracts—continuing to myelinate well into your late 20s.',
    scaleLevel: 'macro',
  },
  {
    id: 'tract_cingulum',
    name: 'Cingulum Bundle',
    latinName: 'Cingulum',
    category: 'tract',
    lobe: 'White Matter',
    hemisphere: 'bilateral',
    color: '#fb7185',
    summary:
      'C-shaped medial backbone of the Default Mode Network uniting ACC, PCC, precuneus, and hippocampus.',
    detailedFunction:
      'Hugging the upper curvature of the corpus callosum before sweeping around the splenium into parahippocampal cortex, it links emotion (rACC), effort monitoring (dACC), self-reflection (PCC), and episodic memory.',
    clinicalSignificance:
      'Disruption correlates with apathy, executive slowing, mood dysregulation, and early memory network decline in Alzheimer’s disease.',
    keyConnections: ['rostralanteriorcingulate', 'caudalanteriorcingulate', 'posteriorcingulate', 'parahippocampal'],
    funFact:
      'Its graceful arch encircles the corpus callosum like a glowing halo in diffusion tensor tractography.',
    scaleLevel: 'macro',
  },
  {
    id: 'tract_optic_radiation',
    name: 'Optic Radiation (Geniculocalcarine)',
    latinName: 'Radiatio optica',
    category: 'tract',
    lobe: 'White Matter',
    hemisphere: 'bilateral',
    color: '#c084fc',
    summary:
      'Fanning visual cable carrying retinal signals from thalamus (LGN) straight to V1 occipital cortex.',
    detailedFunction:
      'Its superior parietal fibers carry the lower visual field cleanly back to the cuneus, while its inferior loop ("Meyer’s loop") sweeps forward around the temporal horn before shooting posteriorly to the lingual gyrus.',
    clinicalSignificance:
      'Temporal lobectomy clipping Meyer’s loop creates a classic contralateral upper quadrantanopia ("pie in the sky" blind spot).',
    keyConnections: ['left_thalamus', 'pericalcarine', 'cuneus', 'lingual'],
    funFact:
      'Every pixel of this page takes roughly 60 milliseconds to traverse retina → optic nerve → LGN → optic radiation → V1.',
    scaleLevel: 'macro',
  },
  {
    id: 'tract_fornix_mfb',
    name: 'Fornix & Medial Forebrain Bundle',
    latinName: 'Fornix / Fasciculus medialis telencephali',
    category: 'tract',
    lobe: 'White Matter',
    hemisphere: 'bilateral',
    color: '#f472b6',
    summary:
      'Core limbic-reward conduit uniting midbrain dopamine centers, hypothalamus, accumbens, and hippocampus.',
    detailedFunction:
      'Carries both hippocampal-mammillary memory traffic (fornix) and ascending mesolimbic/mesocortical dopamine signals from VTA to nucleus accumbens and prefrontal cortex (MFB)—fusing curiosity, mood, reward, and memory encoding.',
    clinicalSignificance:
      'The superolateral MFB is under active investigation as a rapid-acting DBS target for severe treatment-resistant depression.',
    keyConnections: ['fornix', 'left_hippocampus', 'left_accumbens', 'hypothalamus', 'brainstem'],
    funFact:
      'Olds & Milner’s famous 1954 discovery of brain "pleasure centers" involved stimulating fibers right along the medial forebrain bundle.',
    scaleLevel: 'macro',
  },
];

const CORTICAL_LAYER_STRUCTURES: AnatomicalStructure[] = [
  {
    id: 'layer_1',
    name: 'Layer I — Molecular Layer',
    latinName: 'Lamina molecularis',
    category: 'layer',
    color: '#93c5fd',
    summary:
      'Sparse cell-free upper roof packed with apical dendritic tufts and top-down feedback axons.',
    detailedFunction:
      'Containing very few neuronal cell bodies, Layer I serves as the cortical "broadcast ceiling" where distant association regions and matrix thalamic nuclei modulate attention and predictive context onto the delicate terminal tufts of Layer II/III and Layer V pyramidal neurons.',
    clinicalSignificance:
      'Cortical developmental disorders affecting reelin-secreting Cajal-Retzius cells in Layer I disrupt radial neuronal migration, causing lissencephaly.',
    keyConnections: ['layer_2', 'layer_5', 'neuron_apical_dendrite'],
    funFact:
      'Top-down expectations ("what you think you are about to see") arrive heavily onto synapses floating inside Layer I.',
    scaleLevel: 'column',
  },
  {
    id: 'layer_2',
    name: 'Layer II — External Granular Layer',
    latinName: 'Lamina granularis externa',
    category: 'layer',
    color: '#60a5fa',
    summary:
      'Dense belt of small pyramidal and stellate cells weaving local cortico-cortical computations.',
    detailedFunction:
      'Richly populated with compact excitatory neurons and fast-spiking inhibitory interneurons, Layer II refines local feature selectivity and forwards processed patterns horizontally to neighboring cortical columns and up toward Layer III.',
    clinicalSignificance:
      'Shows prominent vulnerability of inhibitory interneurons and spine density shifts in psychiatric and neurodevelopmental network disorders.',
    keyConnections: ['layer_1', 'layer_3', 'layer_4'],
    funFact:
      'Layer II is markedly thicker in high-level association cortices (prefrontal/parietal) than in primary motor cortex.',
    scaleLevel: 'column',
  },
  {
    id: 'layer_3',
    name: 'Layer III — External Pyramidal Layer',
    latinName: 'Lamina pyramidalis externa',
    category: 'layer',
    color: '#38bdf8',
    summary:
      'Principal source of long-range cortico-cortical and callosal links uniting both hemispheres.',
    detailedFunction:
      'Medium-sized pyramidal neurons receive amplified sensory drive from Layer IV and fire recurrently via NMDA receptors to sustain working memory and broadcast perceptual summaries across the corpus callosum and association fasciculi.',
    clinicalSignificance:
      'Loss of dendritic spines in prefrontal Layer III pyramidal cells correlates tightly with cognitive impairment in schizophrenia and neurodegenerative dementia.',
    keyConnections: ['layer_2', 'layer_4', 'layer_5', 'tract_corpus_callosum'],
    funFact:
      'Human Layer III pyramidal neurons are remarkably larger and more branched than those of rodents, expanding cortical integration bandwidth.',
    scaleLevel: 'column',
  },
  {
    id: 'layer_4',
    name: 'Layer IV — Internal Granular Layer',
    latinName: 'Lamina granularis interna',
    category: 'layer',
    color: '#fbbf24',
    summary:
      'Main sensory "inbox" filled with spiny stellate cells receiving crisp thalamocortical afferents.',
    detailedFunction:
      'Every sensation arriving from the thalamus (touch, vision, hearing) lands first on thousands of densely packed excitatory spiny stellate neurons in Layer IV. They instantly relay vertical excitation up to Layers II/III to launch each cortical column’s computation.',
    clinicalSignificance:
      'In V1, Layer IV expands enormously into the visible stripe of Gennari; by contrast, primary motor cortex (M1) is "agranular" with a nearly absent Layer IV.',
    keyConnections: ['layer_3', 'layer_5', 'left_thalamus', 'pericalcarine'],
    funFact:
      'You can tell whether a microscopic brain slice came from visual cortex or motor cortex just by spotting the thickness of Layer IV.',
    scaleLevel: 'column',
  },
  {
    id: 'layer_5',
    name: 'Layer V — Internal Pyramidal Layer',
    latinName: 'Lamina pyramidalis interna',
    category: 'layer',
    color: '#f472b6',
    summary:
      'Powerhouse output stage housing giant pyramidal cells projecting to brainstem, basal ganglia, and spine.',
    detailedFunction:
      'Commanded by towering Layer V thick-tufted pyramidal neurons (whose apical dendrites stretch all the way to Layer I!), this layer integrates bottom-up sensory evidence with top-down context and fires action potentials downward to drive muscles, striatum, and thalamus.',
    clinicalSignificance:
      'Selective degeneration of Layer V Betz cells in M1 alongside spinal motor neurons defines amyotrophic lateral sclerosis (ALS).',
    keyConnections: ['layer_4', 'layer_6', 'neuron_soma', 'tract_corticospinal'],
    funFact:
      'A single Layer V thick-tufted neuron can perform coincidence detection—firing huge bursts only when bottom-up input and Layer I context arrive simultaneously!',
    scaleLevel: 'column',
  },
  {
    id: 'layer_6',
    name: 'Layer VI — Multiform (Fusiform) Layer',
    latinName: 'Lamina multiformis',
    category: 'layer',
    color: '#a78bfa',
    summary:
      'Deepest cortical feedback stratum tuning the thalamus like an intelligent gain-control dial.',
    detailedFunction:
      'Resting atop subcortical white matter alongside myelinating oligodendrocytes, Layer VI sends massive reciprocal corticothalamic axons back to the exact thalamic nuclei that drove Layer IV—dynamically sharpening sensory contrast and stabilizing sleep oscillations.',
    clinicalSignificance:
      'Disruptions to deep Layer VI-thalamic loops alter sensory gating, attention switching, and slow-wave/spindle generation during sleep.',
    keyConnections: ['layer_5', 'left_thalamus', 'neuron_oligodendrocyte'],
    funFact:
      'Layer VI feedback axons back to the thalamus outnumber incoming sensory thalamic axons by roughly 10 to 1.',
    scaleLevel: 'column',
  },
];

const NEURON_STRUCTURES: AnatomicalStructure[] = [
  {
    id: 'neuron_soma',
    name: 'Pyramidal Cell Body (Soma)',
    latinName: 'Perikaryon pyramidale',
    category: 'neuron',
    color: '#60a5fa',
    summary:
      'Metabolic command center integrating thousands of excitatory and inhibitory currents in real time.',
    detailedFunction:
      'Roughly 20–30 µm wide in Layer V cortical pyramids, the soma houses the nucleus, protein-synthesizing Nissl bodies (rough ER), Golgi apparatus, and ATP-generating mitochondria. Passive electrical ripples from all dendrites sum here before reaching the axon hillock.',
    clinicalSignificance:
      'Neuronal soma accumulation of misfolded tau tangles, alpha-synuclein Lewy bodies, or TDP-43 inclusions drives diverse neurodegenerative diseases.',
    keyConnections: ['neuron_nucleus', 'neuron_apical_dendrite', 'neuron_basal_dendrite', 'neuron_hillock'],
    funFact:
      'A typical human neuron synthesizes enough new membrane proteins each day to refresh its internal organelles continuously across a lifetime.',
    scaleLevel: 'neuron',
  },
  {
    id: 'neuron_nucleus',
    name: 'Nucleus & Nucleolus',
    latinName: 'Nucleus neuroni',
    category: 'neuron',
    color: '#c084fc',
    summary:
      'Protected genetic archive transcribing ion channels, receptors, and plasticity genes like c-Fos and Arc.',
    detailedFunction:
      'Surrounded by a porous nuclear envelope, its large pale euchromatin genome remains transcriptionally active—turning calcium spikes from learning events into late-phase gene transcription needed to convert fragile hours-long memories into permanent structural growth.',
    clinicalSignificance:
      'Nuclear envelope defects and impaired DNA repair accelerate premature neuronal aging; activity-regulated transcription factors (CREB) underpin memory consolidation.',
    keyConnections: ['neuron_soma', 'synapse_nmda'],
    funFact:
      'Neurons are mostly post-mitotic—meaning the DNA inside your cortical nuclei stays with you for your entire life.',
    scaleLevel: 'neuron',
  },
  {
    id: 'neuron_apical_dendrite',
    name: 'Apical Dendrite & Terminal Tuft',
    latinName: 'Dendritum apicale',
    category: 'neuron',
    color: '#38bdf8',
    summary:
      'Towering branched antenna ascending to Layer I to collect contextual, attentional, and feedback signals.',
    detailedFunction:
      'Spanned by oblique collaterals along its trunk and fanning into a delicate tuft beneath the pial surface, the apical dendrite acts as a smart nonlinear computer—capable of generating local calcium spikes that amplify coincident sensory and contextual inputs.',
    clinicalSignificance:
      'Apical dendritic retraction occurs rapidly under chronic severe stress hormones and reverses partly with restorative sleep and neuroplastic therapy.',
    keyConnections: ['neuron_soma', 'neuron_spines', 'layer_1', 'layer_5'],
    funFact:
      'Back-propagating action potentials also travel UP the apical dendrite to tell active synapses "that firing succeeded—strengthen!"',
    scaleLevel: 'neuron',
  },
  {
    id: 'neuron_basal_dendrite',
    name: 'Basal Dendrites',
    latinName: 'Dendrita basalia',
    category: 'neuron',
    color: '#7dd3fc',
    summary:
      'Spreading root-like branches around the soma harvesting intense local feed-forward excitation.',
    detailedFunction:
      'Radiating laterally from the base of the pyramid, basal dendrites sit electrically close to the soma and Axon Hillock—meaning clustered EPSPs arriving together on a single basal branch can fire rapid local NMDA spikes that strongly sway firing.',
    clinicalSignificance:
      'Marked shrinkage in basal arbor complexity is documented in intellectual disability, severe depression, and Alzheimer’s neurodegeneration.',
    keyConnections: ['neuron_soma', 'neuron_spines', 'neuron_hillock'],
    funFact:
      'Dendritic arbors behave less like dumb copper wires and more like dozens of mini-processors performing AND/OR logic.',
    scaleLevel: 'neuron',
  },
  {
    id: 'neuron_spines',
    name: 'Dendritic Spines',
    latinName: 'Spinae dendriticae',
    category: 'neuron',
    color: '#fbbf24',
    summary:
      'Tiny mushroom-shaped synaptic docks (~1 µm) that physically swell when learning strengthens a memory.',
    detailedFunction:
      'Each cortical pyramidal cell bristles with ~5,000–15,000 spines. Their narrow neck chemically isolates calcium inside the spine head so one synapse can undergo Hebbian LTP without accidentally rewiring its immediate neighbor just micrometers away.',
    clinicalSignificance:
      'Abnormal thin, elongated immature spines characterize Fragile X syndrome; rapid spine loss is the strongest structural correlate of cognitive decline in Alzheimer’s disease.',
    keyConnections: ['neuron_apical_dendrite', 'neuron_basal_dendrite', 'synapse_psd', 'synapse_ampa'],
    funFact:
      'During intense learning or sleep replay, brand-new spines can sprout and lock into functional circuits in under an hour.',
    scaleLevel: 'neuron',
  },
  {
    id: 'neuron_hillock',
    name: 'Axon Hillock & Initial Segment (AIS)',
    latinName: 'Colliculus axonis',
    category: 'neuron',
    color: '#fb923c',
    summary:
      'Trigger zone packed with dense voltage-gated Na⁺ channels where all-or-none action potentials ignite.',
    detailedFunction:
      'When summed dendritic EPSPs minus IPSPs push the AIS membrane from −70 mV past −55 mV, thousands of tightly clustered Nav1.6 channels snap open together—launching an explosive +40 mV depolarization spike down the axon and backward up the dendrites.',
    clinicalSignificance:
      'Mutations in AIS sodium channels (SCN1A/SCN2A/SCN8A) underlie severe genetic epilepsies such as Dravet syndrome.',
    keyConnections: ['neuron_soma', 'neuron_ranvier', 'neuron_myelin'],
    funFact:
      'Sodium channel density at the AIS reaches ~50× higher than on the neighboring cell body membrane.',
    scaleLevel: 'neuron',
  },
  {
    id: 'neuron_myelin',
    name: 'Myelin Sheath (Internodes)',
    latinName: 'Vagina myelini',
    category: 'neuron',
    color: '#a5f3fc',
    summary:
      'Multi-layered lipid insulation wrapping the axon to accelerate neural spikes up to ~80–120 m/s.',
    detailedFunction:
      'Formed by spirally wound membranes from oligodendrocytes, myelin drastically reduces membrane capacitance and stops ionic current leakage—forcing action potentials to leap silently and rapidly from one Node of Ranvier to the next (saltatory conduction).',
    clinicalSignificance:
      'Autoimmune attack on myelin in Multiple Sclerosis slows conduction from ~80 m/s down to ~4 m/s or blocks it completely, causing vision loss, weakness, or numbness.',
    keyConnections: ['neuron_oligodendrocyte', 'neuron_ranvier', 'neuron_hillock'],
    funFact:
      'Without myelin, your fastest reflex axons would have to be as thick as garden hoses just to match current brain speed!',
    scaleLevel: 'neuron',
  },
  {
    id: 'neuron_ranvier',
    name: 'Nodes of Ranvier',
    latinName: 'Nodi Ranvieri',
    category: 'neuron',
    color: '#fde047',
    summary:
      'Exposed ~1 µm axonal gaps bursting with voltage-gated Na⁺ channels that recharge the leaping spike.',
    detailedFunction:
      'Because passive electrical flow decays across millimeters of insulated axon, each node acts like a high-power biological repeater station—firing fresh Na⁺ influx to regenerate full +40 mV amplitude before kicking the wave to the next internode.',
    clinicalSignificance:
      'Autoantibodies targeting nodal proteins (Caspr1, NF155) cause acute demyelinating neuropathies and severe conduction failure.',
    keyConnections: ['neuron_myelin', 'neuron_hillock'],
    funFact:
      'Restricting ion pumping exclusively to tiny Nodes of Ranvier saves the human brain immense metabolic ATP energy.',
    scaleLevel: 'neuron',
  },
  {
    id: 'neuron_oligodendrocyte',
    name: 'Oligodendrocyte',
    latinName: 'Oligodendrocytus',
    category: 'neuron',
    color: '#67e8f9',
    summary:
      'Glial architect extending up to 40 arms to wrap neighboring CNS axons in insulating myelin.',
    detailedFunction:
      'Beyond electrical insulation, oligodendrocytes actively shuttle lactate energy directly into underlying axons and dynamically fine-tune myelin thickness ("adaptive myelination") in response to neural firing patterns to synchronize arrival timing.',
    clinicalSignificance:
      'Central cellular casualty in Multiple Sclerosis and leukodystrophies; remyelinating therapies aim to awaken oligodendrocyte precursor cells (OPCs).',
    keyConnections: ['neuron_myelin', 'layer_6'],
    funFact:
      'Unlike peripheral Schwann cells (one cell per segment), a single CNS oligodendrocyte can insulate dozens of different axons at once.',
    scaleLevel: 'neuron',
  },
  {
    id: 'neuron_astrocyte',
    name: 'Astrocyte',
    latinName: 'Astrocytus protoplasmaticus',
    category: 'neuron',
    color: '#34d399',
    summary:
      'Star-shaped metabolic caretaker forming the blood-brain barrier, clearing potassium, and nurturing synapses.',
    detailedFunction:
      'Each astrocyte blankets over 100,000 synapses with delicate perisynaptic leaflets while hugging brain capillaries with vascular endfeet. It regulates local blood flow to match firing demand (neurovascular coupling driving fMRI BOLD!), buffers extracellular K⁺, and recycles neurotransmitters.',
    clinicalSignificance:
      'Forms protective glial scars after stroke or trauma and swells acutely during cerebral edema; astrocyte dysfunction is increasingly tied to epilepsy and neurodegeneration.',
    keyConnections: ['synapse_astrocyte_reuptake', 'neuron_soma', 'layer_4'],
    funFact:
      'Modern neuroscience estimates astrocytes act as active partners in "tripartite synapses," shaping calcium waves across whole territories.',
    scaleLevel: 'neuron',
  },
];

const SYNAPSE_STRUCTURES: AnatomicalStructure[] = [
  {
    id: 'synapse_bouton',
    name: 'Presynaptic Axon Terminal (Bouton)',
    latinName: 'Bulbus terminalis praesynapticus',
    category: 'synapse',
    color: '#60a5fa',
    summary:
      'Swollen axonal tip translating arriving electrical spikes into chemical neurotransmitter release.',
    detailedFunction:
      'Packed with mitochondria for rapid vesicle ATP recycling and actin filaments organizing the active zone, this ~500 nm chamber couples action potential depolarization directly to millisecond-fast exocytosis across the synaptic cleft.',
    clinicalSignificance:
      'Primary site of presynaptic modulation by endocannabinoids, opioids, and autoreceptors; metabolic failure halts synaptic firing within seconds.',
    keyConnections: ['synapse_vesicles', 'synapse_calcium_channel', 'synapse_snare', 'synapse_cleft'],
    funFact:
      'At high firing rates, a single bouton recycles its synaptic vesicles over and over without waiting for new ones from the soma.',
    scaleLevel: 'synapse',
  },
  {
    id: 'synapse_vesicles',
    name: 'Synaptic Vesicles',
    latinName: 'Vesiculae synapticae',
    category: 'synapse',
    color: '#fbbf24',
    summary:
      'Spherical ~40 nm lipid pods loaded with ~4,000 neurotransmitter molecules ready for quantal release.',
    detailedFunction:
      'Organized into three functional pools—docked active-zone vesicles primed for immediate release, recycling vesicles, and an actin-tethered reserve pool—each vesicle delivers one discrete chemical "quantum" into the cleft upon fusion.',
    clinicalSignificance:
      'The antiepileptic drug levetiracetam binds vesicular protein SV2A to dampen excessive release; vesicular monoamine transporters (VMAT2) load dopamine and serotonin.',
    keyConnections: ['synapse_snare', 'synapse_bouton', 'synapse_cleft'],
    funFact:
      'Because vesicles release in discrete packets, Bernard Katz won the Nobel Prize discovering tiny spontaneous "mini" pulses even at rest.',
    scaleLevel: 'synapse',
  },
  {
    id: 'synapse_calcium_channel',
    name: 'Voltage-Gated Ca²⁺ Channels',
    latinName: 'Canales calcii voltatio-dependentes',
    category: 'synapse',
    color: '#f59e0b',
    summary:
      'Spark-plug pores opening upon spike arrival to flood the active zone with Ca²⁺ trigger ions.',
    detailedFunction:
      'Positioned within nanometers of docked vesicles (P/Q- and N-type channels), depolarization snaps them open for under a millisecond. Extracellular Ca²⁺ (~10,000× higher outside!) surges inward into steep nanodomains that trip synaptotagmin sensors.',
    clinicalSignificance:
      'Autoantibodies against presynaptic P/Q-type channels cause Lambert-Eaton myasthenic syndrome; gabapentinoids bind their α2δ subunit to calm chronic pain.',
    keyConnections: ['synapse_snare', 'synapse_vesicles', 'synapse_bouton'],
    funFact:
      'Neurotransmitter release scales with roughly the FOURTH power of local Ca²⁺—making tiny concentration shifts create huge timing precision.',
    scaleLevel: 'synapse',
  },
  {
    id: 'synapse_snare',
    name: 'SNARE Fusion Complex',
    latinName: 'Complexus SNARE',
    category: 'synapse',
    color: '#fb7185',
    summary:
      'Molecular zipper (Synaptobrevin, Syntaxin, SNAP-25) that forces vesicle and membrane to fuse.',
    detailedFunction:
      'Coiled halfway together in a cocked "ready" state, SNARE helices snap shut the instant Ca²⁺ binds synaptotagmin—overcoming lipid repulsion to pop open a fusion pore in less than 200 microseconds!',
    clinicalSignificance:
      'Both tetanus and botulinum neurotoxins are razor-sharp proteases that specifically slice SNARE proteins—causing spastic or flaccid paralysis respectively.',
    keyConnections: ['synapse_vesicles', 'synapse_calcium_channel', 'synapse_cleft'],
    funFact:
      'Botox works by snipping SNAP-25 so motor boutons can no longer fuse acetylcholine vesicles to contract facial muscles.',
    scaleLevel: 'synapse',
  },
  {
    id: 'synapse_cleft',
    name: 'Synaptic Cleft (20 nm)',
    latinName: 'Fissura synaptica',
    category: 'synapse',
    color: '#7dd3fc',
    summary:
      'Microscopic 20-nanometer fluid chasm bridged by diffusion in microseconds—anchored by adhesion molecules.',
    detailedFunction:
      'Far from an empty gap, trans-synaptic adhesion proteins (neurexins/neuroligins) align presynaptic release sites dead-center above postsynaptic receptors so diffusing transmitters hit peak ~1 mM concentration in under 0.1 ms.',
    clinicalSignificance:
      'Rare mutations disrupting cleft adhesion proteins (neurexin, neuroligin, SHANK) strongly affect synaptic wiring balance in autism spectrum conditions.',
    keyConnections: ['synapse_vesicles', 'synapse_ampa', 'synapse_nmda', 'synapse_astrocyte_reuptake'],
    funFact:
      'Twenty nanometers is roughly 4,000 times thinner than a single sheet of printer paper.',
    scaleLevel: 'synapse',
  },
  {
    id: 'synapse_ampa',
    name: 'AMPA Glutamate Receptor',
    latinName: 'Receptor AMPA',
    category: 'synapse',
    color: '#34d399',
    summary:
      'Rapid excitatory workhorse opening Na⁺ pores within a millisecond—and multiplying during LTP learning.',
    detailedFunction:
      'When two glutamate molecules bind this tetrameric rosette, Na⁺ pours inward producing a fast EPSP. During Hebbian Long-Term Potentiation (LTP), intracellular reserve AMPA vesicles physically rise and insert into the PSD, amplifying future signals!',
    clinicalSignificance:
      'Rapid AMPA trafficking underpins every new declarative memory; AMPA antagonists (perampanel) treat epilepsy by curbing runaway excitation.',
    keyConnections: ['synapse_nmda', 'synapse_psd', 'synapse_cleft', 'neuron_spines'],
    funFact:
      'So-called "silent synapses" carry NMDA receptors with zero AMPA receptors—until a burst of learning plugs AMPA in and turns them on!',
    scaleLevel: 'synapse',
  },
  {
    id: 'synapse_nmda',
    name: 'NMDA Coincidence Receptor',
    latinName: 'Receptor NMDA',
    category: 'synapse',
    color: '#e879f9',
    summary:
      'Molecular "AND gate" plugged by Mg²⁺ that unlocks Ca²⁺ signaling for memory plasticity (LTP).',
    detailedFunction:
      'Opening requires BOTH presynaptic glutamate binding AND strong postsynaptic depolarization to pop out its voltage-sensitive Mg²⁺ cork! Once cleared, Ca²⁺ floods the spine to activate CaMKII—driving AMPA insertion and long-term synaptic strengthening.',
    clinicalSignificance:
      'Memantine gently buffers excess toxic NMDA Ca²⁺ in Alzheimer’s disease; ketamine triggers rapid antidepressant plasticity via transient NMDA modulation.',
    keyConnections: ['synapse_ampa', 'synapse_psd', 'neuron_nucleus'],
    funFact:
      'Donald Hebb’s 1949 rule ("neurons that fire together, wire together") turned out to be physically embodied inside the NMDA Mg²⁺ plug.',
    scaleLevel: 'synapse',
  },
  {
    id: 'synapse_gaba',
    name: 'GABA_A Inhibitory Receptor',
    latinName: 'Receptor GABA-A',
    category: 'synapse',
    color: '#22d3ee',
    summary:
      'Fast pentameric chloride (Cl⁻) channel clamping neural firing to sculpt rhythm and prevent seizures.',
    detailedFunction:
      'The brain’s chief brake pedal: binding inhibitory GABA opens a Cl⁻ pore that hyperpolarizes or shunts the postsynaptic membrane (IPSP), pacing sharp gamma oscillations and preventing excitatory runaway feedback.',
    clinicalSignificance:
      'Distinct allosteric pockets on GABA_A bind benzodiazepines (increasing opening frequency), barbiturates, anesthetics (propofol), and alcohol.',
    keyConnections: ['synapse_cleft', 'synapse_psd', 'synapse_astrocyte_reuptake'],
    funFact:
      'In very early fetal development, high intracellular chloride actually makes GABA briefly *excitatory* until KCC2 pumps mature!',
    scaleLevel: 'synapse',
  },
  {
    id: 'synapse_psd',
    name: 'Postsynaptic Density (PSD)',
    latinName: 'Densitas postsynaptica',
    category: 'synapse',
    color: '#c084fc',
    summary:
      'Dense protein scaffold (~30–50 nm thick) anchoring AMPA/NMDA receptors and CaMKII memory enzymes.',
    detailedFunction:
      'Comprising hundreds of tightly interlaced proteins (PSD-95, Shank, Homer, CaMKII), the PSD keeps ion channels aligned straight beneath active-zone vesicle release sites and converts fleeting Ca²⁺ puffs into persistent structural spine enlargement.',
    clinicalSignificance:
      'PSD-95 and Shank mutations disrupt excitatory-inhibitory balance and spine maturation in neurodevelopmental syndromes and early dementia.',
    keyConnections: ['synapse_ampa', 'synapse_nmda', 'neuron_spines'],
    funFact:
      'Appearing as a dramatic dark electron-dense band under EM, a single PSD packs over 1,000 distinct signaling protein species.',
    scaleLevel: 'synapse',
  },
  {
    id: 'synapse_astrocyte_reuptake',
    name: 'Astrocyte Reuptake Endfoot',
    latinName: 'Transporter astrocyticus (EAAT2)',
    category: 'synapse',
    color: '#10b981',
    summary:
      'Vacuum-like leaflet wrapping the cleft to rapidly clear glutamate and prevent excitotoxic spillover.',
    detailedFunction:
      'Packed with high-affinity EAAT2 (GLT-1) transporters, perisynaptic astrocyte processes capture stray glutamate within milliseconds, convert it safely to glutamine, and ship it back to the presynaptic neuron for fresh vesicle refilling.',
    clinicalSignificance:
      'Impaired EAAT2 clearance leaves toxic glutamate lingering in the cleft, killing vulnerable motor neurons in ALS and exacerbating stroke injury.',
    keyConnections: ['neuron_astrocyte', 'synapse_cleft', 'synapse_vesicles'],
    funFact:
      'This single astrocyte transporter clears roughly 90% of all excitatory glutamate spilled across the entire mammalian forebrain.',
    scaleLevel: 'synapse',
  },
];

export const ALL_STRUCTURES: AnatomicalStructure[] = [
  ...CORTICAL_STRUCTURES,
  ...SUBCORTICAL_STRUCTURES,
  ...TRACT_STRUCTURES,
  ...CORTICAL_LAYER_STRUCTURES,
  ...NEURON_STRUCTURES,
  ...SYNAPSE_STRUCTURES,
];

export const STRUCTURES_BY_ID: Record<string, AnatomicalStructure> = Object.fromEntries(
  ALL_STRUCTURES.map((s) => [s.id, s]),
);

const ALIAS_MAP: Record<string, string> = {
  corpuscallosum: 'corpus_callosum',
  cc: 'corpus_callosum',
};

export function getStructureById(id: string | null | undefined): AnatomicalStructure | undefined {
  if (!id) return undefined;
  return STRUCTURES_BY_ID[id] ?? STRUCTURES_BY_ID[ALIAS_MAP[id] ?? ''];
}
