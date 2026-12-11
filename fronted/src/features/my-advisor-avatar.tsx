import { useId } from 'react'

/** A lightweight, code-native companion for the frontend advising prototype. */
export function MyAdvisorAvatar() {
  const id = useId().replace(/:/g, '')
  return <svg className="my-advisor-avatar" viewBox="0 0 240 300" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id={`${id}-hair`} x1="74" y1="43" x2="183" y2="219" gradientUnits="userSpaceOnUse"><stop stopColor="#3f5068" /><stop offset="1" stopColor="#252f3e" /></linearGradient>
      <linearGradient id={`${id}-skin`} x1="96" y1="70" x2="153" y2="179" gradientUnits="userSpaceOnUse"><stop stopColor="#ffe3cf" /><stop offset="1" stopColor="#edb8a0" /></linearGradient>
      <linearGradient id={`${id}-jacket`} x1="66" y1="183" x2="180" y2="282" gradientUnits="userSpaceOnUse"><stop stopColor="#fff" /><stop offset="1" stopColor="#d8e4f4" /></linearGradient>
      <linearGradient id={`${id}-shirt`} x1="105" y1="188" x2="132" y2="276" gradientUnits="userSpaceOnUse"><stop stopColor="#83a5d5" /><stop offset="1" stopColor="#5275a6" /></linearGradient>
      <radialGradient id={`${id}-cheek`}><stop stopColor="#ec9e9d" stopOpacity=".6" /><stop offset="1" stopColor="#ec9e9d" stopOpacity="0" /></radialGradient>
    </defs>
    <path d="M64 99c-1-42 23-68 57-68 40 0 61 28 59 72l8 96c2 18-11 29-31 30H82c-24 0-34-14-29-35l11-95Z" fill={`url(#${id}-hair)`} />
    <path d="M69 111c-3 31 2 66-4 87M172 102c5 36-3 62 4 96" stroke="#606d80" strokeOpacity=".5" strokeWidth="3" strokeLinecap="round" />
    <path d="M47 284l10-60c3-23 17-37 42-41h43c29 4 42 19 46 42l8 59H47Z" fill={`url(#${id}-jacket)`} stroke="#c0cee2" strokeWidth="1.5" />
    <path d="M104 158h32v36c0 14-32 14-32 0v-36Z" fill={`url(#${id}-skin)`} />
    <path d="M104 165c9 8 22 8 32 0v9c-10 8-22 8-32 0v-9Z" fill="#d99788" fillOpacity=".35" />
    <path d="M98 188c13 15 31 15 44 0l9 95H89l9-95Z" fill={`url(#${id}-shirt)`} />
    <path d="m99 181-19 8-9 30 17 4-10 12 22 48 10-79-11-23ZM142 181l19 9 8 29-17 4 10 12-22 48-10-79 12-23Z" fill="#f5f9ff" stroke="#d3deee" strokeWidth="1.3" strokeLinejoin="round" />
    <path d="m69 234-7 49m111-49 8 49" stroke="#bfccdf" strokeWidth="1.5" strokeLinecap="round" />
    <ellipse cx="76" cy="117" rx="8" ry="13" fill="#efbca7" />
    <ellipse cx="164" cy="117" rx="8" ry="13" fill="#efbca7" />
    <path d="M77 97c0-31 18-49 44-49 27 0 43 21 43 50v29c0 28-21 47-44 47-24 0-43-21-43-47V97Z" fill={`url(#${id}-skin)`} />
    <path d="M73 106c-5-28 4-57 28-63 32-18 71 9 65 53-23-5-39-20-45-32-8 20-27 28-48 42Z" fill={`url(#${id}-hair)`} />
    <path d="M83 82c16-5 29-16 35-29M137 54c10 11 17 17 25 21" stroke="#718096" strokeOpacity=".65" strokeWidth="2.5" strokeLinecap="round" />
    <path d="M89 105c5-3 11-3 16-1m30 0c5-2 11-2 16 1" stroke="#505965" strokeWidth="2.7" strokeLinecap="round" />
    <g className="my-advisor-avatar-eyes">
      <ellipse cx="99" cy="117" rx="4.3" ry="5.2" fill="#353e4b" /><ellipse cx="142" cy="117" rx="4.3" ry="5.2" fill="#353e4b" />
      <circle cx="100.5" cy="115.5" r="1.4" fill="white" /><circle cx="143.5" cy="115.5" r="1.4" fill="white" />
    </g>
    <ellipse cx="91" cy="133" rx="14" ry="8" fill={`url(#${id}-cheek)`} /><ellipse cx="150" cy="133" rx="14" ry="8" fill={`url(#${id}-cheek)`} />
    <path d="m120 120-3 12h6" stroke="#cd927f" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <path className="my-advisor-avatar-smile" d="M110 144c6 7 15 7 21 0" stroke="#b86d78" strokeWidth="2.5" strokeLinecap="round" />
    <ellipse className="my-advisor-avatar-mouth" cx="120" cy="147" rx="7" ry="4" fill="#a85f71" />
    <circle cx="77" cy="132" r="3" fill="#e7d0a0" /><circle cx="164" cy="132" r="3" fill="#e7d0a0" />
    <path d="M111 194c6 4 12 4 18 0" stroke="#e7d5ad" strokeWidth="2" strokeLinecap="round" />
    <circle cx="120" cy="200" r="3" fill="#f5e8c5" />
    <rect x="149" y="227" width="15" height="19" rx="3" fill="#e0e9f5" stroke="#b7c8df" /><path d="m153 236 3 3 5-6" stroke="#6687b6" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
}
