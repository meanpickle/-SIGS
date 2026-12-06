import useCloudVoice from './useCloudVoice'
import useVoice from './useVoice'

export default function usePreferredVoice(enabled, onText, onStatus, showText) {
  const browser = useVoice(onText, onStatus, showText)
  const cloud = useCloudVoice(enabled, onText, onStatus, showText)
  if (cloud.listening || (cloud.available && !browser.listening)) return {...cloud, cloud: true}
  return browser
}
