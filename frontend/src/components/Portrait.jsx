import React from 'react'
// Original vector scene. The fox, scarf and teacup are drawn for this prototype.
export default function Portrait({mood='idle',tea=false}){
 return <svg className={'portrait '+mood} viewBox="0 0 750 290" preserveAspectRatio="xMidYMax slice" aria-label="山间的白狐看山" role="img">
 <defs><linearGradient id="sky" x2="1" y2="1"><stop stopColor="#d9e7d8"/><stop offset=".62" stopColor="#dbe8d1"/><stop offset="1" stopColor="#f4eacb"/></linearGradient><linearGradient id="fur" x2=".2" y2="1"><stop stopColor="#fffdf1"/><stop offset="1" stopColor="#e2e7d9"/></linearGradient>
 <pattern id="weave" width="7" height="7" patternUnits="userSpaceOnUse"><path d="M0 6l6-6m-3 9 6-6" stroke="#fff3d4" opacity=".24" strokeWidth="1.6"/></pattern></defs>
 <path fill="url(#sky)" d="M0 0h750v290H0z"/><circle cx="572" cy="66" r="33" fill="#eed59c"/>
 <g fill="none" stroke="#fff9e7" strokeWidth="2" opacity=".7"><path d="M73 42q19-12 34 0h45m147-10h37q13-10 25 0h28M608 64h32q15-9 27 0h39"/></g>
 <path fill="#b6cbb6" d="m0 139 61-34 31 10 60-37 42 20 75-54 49 36 23-6 62 38 44-30 70 29 72-54 58 34 39-17 64 32v184H0Z"/>
 <path fill="#97b39d" d="M0 155q57-20 103-16l75-32 54 24 70-42 78 47 88-37 73 37 68-25 54 12 87-39v201H0Z"/>
 <path fill="#789c88" d="M0 160q62-12 115-12t101 9q53-25 114-20 80 9 142 18 59 10 116-5 81-22 162-19v159H0Z"/>
 <path fill="#bdcfc1" d="M0 173q161-13 294-10l32 7q-116 4-143 13-30 10 43 15t140 18q46 13 49 28H0Z"/>
 <g fill="none" stroke="#e4e5c9" opacity=".72"><path d="M2 186q65-7 111-4m91 32q56 0 98 6m238-57h84m-601 33h73m522-26 55-2"/></g>
 <path fill="#496d5e" d="M0 238q78-38 156-27 71 10 129 23 111 27 213-11 98-37 252-43v110H0Z"/>
 <path fill="#315a4c" d="M0 259q122-32 217-13 122 29 256 3t277-35v76H0Z"/>
 {[20,48,82,103,640,666,704,737].map((x,i)=><g transform={'translate('+x+' '+(i<4?180:168)+') scale('+(i%3+3)/6+')'} fill="#547968" key={x}><path d="m0-55-11 23h6l-15 22h10l-18 19H8L-1-7h13L1-26h8Z"/></g>)}
 <g transform="translate(374 171)" className="fox-group"><ellipse cx="6" cy="101" rx="86" ry="11" fill="#264c41" opacity=".4"/>
 <path d="M22 77q33 0 42-23 10-24 40-25 0 37-17 56-21 23-57 11" fill="#e5e8d7" stroke="#61796a" strokeWidth="3"/><path d="M82 61q11-21 22-32 0 16-4 29l-8-3-2 10Z" fill="#fff9e8"/>
 <path d="M-39 42q-15 18-18 43-3 15 11 15H35q13-2 7-18-5-26-21-42" fill="url(#fur)" stroke="#647e70" strokeWidth="3"/>
 <path d="m-45-18-4-62q13-8 40 26 14-4 31 0 20-31 36-30l-2 59q13 15 12 30 0 12-8 19l6 1q-12 13-22 15-17 13-42 13-26-1-41-12-14-4-19-13l8-1q-10-19 5-45Z" fill="url(#fur)" stroke="#5a7768" strokeWidth="3.4"/>
 <path d="m-41-63 4 34 16-16Zm87-6-16 23 15 12Z" fill="#dabba4"/>
 <g fill="none" stroke="#314e43" strokeWidth="3.3" strokeLinecap="round">{mood==='happy'||mood==='music'?<><path d="M-28 2q6-7 12 0m30 0q6-7 12 0"/></>:<><path d="M-25-1v4m48-4v4"/></>}</g>
 <g fill="#e8bca4"><ellipse cx="-29" cy="10" rx="8" ry="4"/><ellipse cx="29" cy="10" rx="8" ry="4"/></g>
 <path d="M-4 10q4-3 8 0-4 7-8 0Z" fill="#2e4f43"/><path d="M0 14q-5 7-9 2m9-2q5 7 9 2" fill="none" stroke="#39584d" strokeWidth="2" strokeLinecap="round"/>
 <path d="m-40 38q34 13 73-2l3 14-14 7 8 25-17 5L1 58q-22 1-39-6Z" fill="#b96e43" stroke="#8c563a" strokeWidth="2"/><path d="m-40 38q34 13 73-2l3 14-14 7 8 25-17 5L1 58q-22 1-39-6Z" fill="url(#weave)"/>
 <path d="M-37 78v13m63-12v12" stroke="#849085" strokeWidth="2.5" strokeLinecap="round"/>
 {(tea||mood==='happy')&&<g transform="translate(-35 67)"><path d="M-13 0H9v8q-3 10-11 9-9 0-11-9Z" fill="#d2b481" stroke="#735e3f" strokeWidth="2"/><path d="M9 2q13-3 6 7l-6 2" fill="none" stroke="#735e3f" strokeWidth="2"/><path className="steam" d="M-6-4q-5-5 0-10m6 10q-4-5 0-10" fill="none" stroke="#fff9e5" strokeWidth="2"/></g>}
 {mood==='music'&&<g fill="none" stroke="#3d6154" strokeWidth="8"><path d="M-50 1v-12a51 51 0 0 1 102 0v12"/><path d="M-51-4v22m102-22v22" strokeWidth="15" strokeLinecap="round"/></g>}
 </g>{mood==='music'&&<text x="455" y="128" fill="#376e58" fontSize="32">♫</text>}
 {mood==='listening'&&<g className="steam" stroke="#426b57" fill="none" strokeWidth="3"><path d="M451 153q9 10 0 20m8-26q15 15 0 32"/></g>}
 <g fill="#adc19d" opacity=".75">{[18,33,55,141,218,593,621,676,699,726].map((x,i)=><path key={x} transform={'translate('+x+' '+(266+8*Math.sin(i))+')'} d="M0 4q-6-11-14-12 1 9 14 12-2-12 3-16 4 10-3 16 8-9 15-7-4 7-15 7Z"/>)}</g></svg>}

