/**
 * Words and sample data for the home page. Nothing here calls the API: the conversation, document, memory and mode samples are
 * made up. Model names, plans and allowances are NOT here; they come from billing's API.
 */

export interface DemoTurn {
  /** the branch title shown in the tree */
  title: string
  parent: string | null
  question: string
  answer: string[]
}

export const DEMO: Record<string, DemoTurn> = {
  root: { title: 'Planning a herb garden', parent: null, question: 'How do I start a small herb garden on a balcony?', answer: ['Begin with three herbs you cook with, such as basil, mint and coriander.', 'Give each one its own pot with drainage holes, and put them where they get a few hours of sun.'] },
  soil: { title: 'Which soil mix?', parent: 'root', question: 'What soil should go in the pots?', answer: ['Use a light mix that drains well: potting soil with a little sand or coco peat.', 'Soil dug from a garden packs down in a pot and stays wet for too long.'] },
  drain: { title: 'What if a pot has no holes?', parent: 'soil', question: 'My nicest pot has no holes. Can I still use it?', answer: ['Keep the herb in a plain pot with holes and stand that inside the nice one.', 'Empty the outer pot after watering so the roots never sit in water.'] },
  water: { title: 'A watering schedule', parent: 'root', question: 'How often should I water them?', answer: ['Check with a finger rather than by the calendar. Water when the top of the soil is dry.'] },
  winter: { title: 'Which survive winter?', parent: 'root', question: 'Which of these will last through a cold month?', answer: ['Mint copes with cooler weather. Basil does not, so bring it indoors.'] },
}

export const HERO_LABELS = [
  { id: '', text: 'Planning a herb garden' },
  { id: '0', text: 'Which soil mix?' },
  { id: '1', text: 'A watering schedule' },
  { id: '00', text: 'What if a pot has no holes?' },
  { id: '11', text: 'Which survive winter?' },
]

export const MEMORY_SAMPLE = ['Prefers short answers with an example', 'Is growing herbs on a north-facing balcony', 'Writes code in Python', 'Likes explanations in Hinglish']

/** The modes the app offers in every chat. Names and descriptions are the ones llm-service sends to the mode menu. */
export const MODES = [
  { id: 'auto', name: 'Auto', description: 'Let GranthanAI choose how to answer.' },
  { id: 'tutor', name: 'Tutor', description: 'Explains step by step and checks understanding.' },
  { id: 'code', name: 'Code', description: 'Focused on writing, explaining and debugging code.' },
  { id: 'web_search', name: 'Web search', description: 'Always searches the web first, then answers with sources.' },
  { id: 'smart', name: 'Smart', description: 'Reasons in several passes and uses tools when they help.' },
]

export const CUSTOM_SAMPLE = { name: 'Patient mentor', instructions: 'Explain in short steps, give one example each time, and ask me a question before moving on.', style: 'Standard' }

export const MORE_FEATURES = [
  { title: 'Diagrams where they help', text: 'Ask for a diagram and the answer can draw one. Open it again from the artifacts of that chat.' },
  { title: 'Notes beside the chat', text: 'Keep your own notes next to a conversation while you read the answers.' },
  { title: 'Edit and try again', text: 'Change a question you already sent. It opens a new branch, so the first answer stays.' },
  { title: 'Listen to answers', text: 'Have an English answer read aloud, where your browser supports it.' },
  { title: 'Share and export', text: 'Send a read-only link to one chat or a whole tree, or export it as PDF, Markdown or ZIP.' },
  { title: 'Temporary chats', text: 'For things you do not want kept: not listed, not remembered and deleted later.' },
]

/**
 * The sample in the hero and on the sign-in pages: one question answered by three modes a user wrote.
 * The point of custom modes is that the same question comes back the way its owner asked for it.
 */
export const LIVE_QUESTION = 'Why is the sky blue?'
export const LIVE_MODES = [
  {
    name: 'Explain like I\u2019m 12',
    instructions: 'Use everyday words and one picture from daily life.',
    answer: ['Sunlight is a mix of many colours. The air is full of tiny bits that bounce blue light around far more than red.', 'So blue reaches your eyes from every part of the sky, like glitter thrown in all directions.'],
  },
  {
    name: 'Exam revision',
    instructions: 'Short points I can memorise. Name the key term.',
    answer: ['Key term: Rayleigh scattering.', 'Air molecules are much smaller than the wavelength of light. Scattering grows as 1 / wavelength\u2074, so blue scatters much more than red.'],
  },
  {
    name: 'Patient mentor',
    instructions: 'One step at a time, then ask me a question.',
    answer: ['First step: white sunlight holds every colour, and the air scatters the short, blue ones the most.', 'Your turn: at sunset the light travels through much more air. What do you think happens to the blue?'],
  },
]

/** The sample in the hero and on the sign-in pages: a main question and two branches of it. */
export const LIVE_THREAD = [
  { node: 'How vaccines work', question: 'How does a vaccine protect me?', answer: ['It shows your immune system a harmless piece or copy of a germ.', 'Your body makes antibodies and keeps memory cells, so it can respond quickly next time.'], note: 'Main conversation' },
  { node: 'Why boosters?', question: 'Then why do some vaccines need a booster?', answer: ['Protection from some vaccines fades as antibody levels fall.', 'A booster reminds the memory cells and raises the levels again.'], note: 'Branched from: How vaccines work' },
  { node: 'mRNA vs older', question: 'How is an mRNA vaccine different?', answer: ['Older vaccines deliver the germ, or part of it.', 'An mRNA vaccine delivers instructions, and your own cells make that part for a short time.'], note: 'Branched from: How vaccines work' },
]
