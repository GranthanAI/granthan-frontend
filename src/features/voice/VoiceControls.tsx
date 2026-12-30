import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { Square, Volume2 } from 'lucide-react'
import { Button } from '@/components/ui/primitives'
import { VOICE_COPY } from '@/content/quickwins'
import { isEnglish, READ_LANG, speechSupported, useSpeech } from './readAloud'

/** Stops any reading when the route changes (mounted once in the app shell). */
export function useStopSpeechOnRoute() {
  const { pathname } = useLocation()
  useEffect(() => () => useSpeech.getState().stop(), [pathname])
}

/** Speaker button on a sent answer: Play / Stop. Only on English answers, and only where the browser can speak. */
export function SpeakButton(props: { messageKey: string; content: string }) {
  return speechSupported() && isEnglish(props.content) ? <Speak_ {...props} /> : null
}

function Speak_({ messageKey, content }: { messageKey: string; content: string }) {
  const speaking = useSpeech((s) => s.speaking === messageKey)
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={() => void useSpeech.getState().speak(messageKey, content, READ_LANG)}
      aria-label={speaking ? VOICE_COPY.stopSpeak : VOICE_COPY.speak}
      aria-pressed={speaking}
    >
      {speaking ? <Square className="size-3.5" /> : <Volume2 className="size-3.5" />}
    </Button>
  )
}
