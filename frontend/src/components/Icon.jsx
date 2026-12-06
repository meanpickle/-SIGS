import React from 'react'
const shapes={
 mic:<><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8"/></>,
 heart:<path d="M20.8 4.8a5 5 0 0 0-7.2 0L12 6.4l-1.6-1.6a5.1 5.1 0 0 0-7.2 7.3L12 21l8.8-8.9a5.2 5.2 0 0 0 0-7.3Z"/>,
 music:<><path d="M9 17V6l12-3v12M9 9l12-3"/><ellipse cx="6" cy="18" rx="3" ry="2"/><ellipse cx="18" cy="16" rx="3" ry="2"/></>,
 book:<><path d="M3 4q5-2 9 1 4-3 9-1v14q-5-2-9 1-4-3-9-1Zm9 1v14"/></>,
 tv:<><rect x="2" y="6" width="20" height="15" rx="3"/><path d="m7 2 5 4 5-4m-7 9 4 2-4 2z"/></>,
 keyboard:<><rect x="2" y="5" width="20" height="14" rx="3"/><path d="M5 9h1m2 0h1m2 0h1m2 0h1m2 0h1M5 12h1m2 0h1m2 0h1m2 0h1m2 0h1M8 16h8"/></>,
 bell:<><path d="M18 9a6 6 0 0 0-12 0c0 5-2 7-3 8h18c-1-1-3-3-3-8ZM10 20q2 2 4 0"/></>,
 down:<path d="m6 9 6 6 6-6"/>,arr:<path d="m9 5 7 7-7 7"/>, download:<><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></>,
 sliders:<><path d="M3 6h9m5 0h4M3 12h3m5 0h10M3 18h12m5 0h1"/><circle cx="14" cy="6" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="17" cy="18" r="2"/></>,
 family:<><circle cx="9" cy="8" r="3"/><path d="M3 19v-2a6 6 0 0 1 12 0v2m0-15a3 3 0 0 1 0 6m2 3a5 5 0 0 1 4 5"/></>, tea:<><path d="M4 10h13v4a6 6 0 0 1-6 6H9a5 5 0 0 1-5-5Zm13 1h2a2.5 2.5 0 0 1 0 5h-2M6 5q-1-2 1-3m4 5q-1-2 1-4"/></>,
 speaker:<><path d="M3 9h4l5-4v14l-5-4H3Zm13-1q5 4 0 8m3-11q8 7 0 14"/></>,
 moon:<path d="M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12Z"/>,pause:<><path d="M8 4v16m8-16v16"/></>,play:<path d="m6 3 14 9-14 9Z"/>, next:<><path d="m4 4 12 8-12 8Zm16 0v16"/></>, check:<path d="m4 12 5 5L20 6"/>, SOS:<><path d="M5 17v-5a7 7 0 0 1 14 0v5M3 21h18M3 4l2 2m16-2-2 2M12 1v2"/></>,sun:<><circle cx="12" cy="12" r="4"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/></>, fox:<><path d="m3 5 7 3q2-1 4 0l7-3-2 12-7 5-7-5Z"/><path d="m5 13 5 3m9-3-5 3m-3 1h2"/></>}
export default function Icon({name,size=22}){return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">{shapes[name]}</svg>}

