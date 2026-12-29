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
  { title: 'Speak and listen', text: 'Dictate a message or have an answer read aloud, where your browser supports it.' },
  { title: 'Share and export', text: 'Send a read-only link to one chat or a whole tree, or export it as PDF, Markdown or ZIP.' },
  { title: 'Temporary chats', text: 'For things you do not want kept: not listed, not remembered and deleted later.' },
]
