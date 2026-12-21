// Fixed, spoiler-safe test scenarios. IDs are permanent anchors for discussion.
const tour='2026-07-24',roubaix='2026-04-12',glasgow='2026-12-13'
for(const date of days)for(const r of data[date]){
 if(!r.rest_day && (r.stage||r.id===3||r.id===4||date===glasgow))r.result=fictional(date,r)
}
const sections=[], cases=[]
function section(key,title,question){
 sections.push({key,title,question,items:[]})
}
function add(key,title,rule,config={},extra={}){
 const group=sections.at(-1),id=group.key+'-'+key
 const c={id,title,rule,config,group:group.key,code:String(cases.length+1).padStart(2,'0'),...extra}
 cases.push(c)
 group.items.push(c)
}
const shown={mode:'live'},finish={phase:1},published={...shown,...finish}
const seen18=['2026-07-23/1'],seen19=[tour+'/1']
const pair={date:roubaix,follow:[3,4]},cross={date:glasgow,follow:[5,6,12,13]},four={date:glasgow,follow:[5,6,7,8]}
const locked={...finish,seen:seen18}
const after={...locked,seen:[...seen18,...seen19]}
const timed={mode:'timed',hours:3}
const next={date:'2026-07-25'}
const pinnedPair={...pair,pin:4}
const classic={date:roubaix,follow:[3]}
const worldCup={date:glasgow,follow:[6,13]}
const mixed={...pair,phase:1,seen:[roubaix+'/3']}
section('day','Race day','What should a fan see before the start, after the finish and after a scan?')
add('morning','Before the start','Yesterday’s results are unlocked. Show the course, start time and GC through stage 18.',{seen:seen18})
add('protected','Finished, still hidden','A result arrived. Keep the route and dated GC. Replace the start time with FINISHED and add Show results.',locked)
add('revealed','After the scan','Opening the link reveals stage 19 on the phone and display. Show the podium, GC and jersey leaders.',after)
section('spoilers','Spoiler protection','Which information can appear while someone is catching up?')
add('unseen','Yesterday still unwatched','Keep the course. Offer one catch-up code for the most recent stage. The names stay hidden.')
add('older','Two stages behind','Stage 18 is locked. Its code replaces stage 17’s standings, even if stage 17 was opened.',{seen:['2026-07-22/1']})
add('hidden','No scan today','No prior results are allowed. Keep the course and provide a single QR once the result exists.',finish)
add('live','Show all','Publish the result at the first refresh with a confirmed snapshot. No QR appears.',published)
add('waiting','Delay running','The three-hour timer starts at first publication. Keep the course and an early reveal QR.',{...timed,...finish})
add('elapsed','Delay elapsed','At the first refresh at or after the deadline, replace the course with standings and remove the QR.',{...timed,phase:2})
add('early','Scan during delay','A scan overrides the timer for this result immediately. Future stages retain the delay.',{...timed,...after})
add('midnight','Midnight without a scan','Switch to stage 20 with a catch-up code for stage 19. Changing the date never grants permission.',next)
add('carry','Midnight after a scan','Keep the newly permitted GC through stage 19. The next result starts protected.',{...next,seen:seen19})
add('overnight','Timer crosses midnight','Stage 19 stays protected until the deadline or a scan. The same code works across midnight.',{...next,mode:'timed',hours:24})
add('next','Next finish after a reveal','The previous scan permits stage 19 GC. Stage 20 needs its own scan.',{...next,seen:seen19,...finish})
add('dayafter','Expired delay on a new day','Show the new course and now-eligible GC. Do not replay yesterday’s full results page.',{...next,...timed})
add('skipped','Scan after missing a stage','Opening stage 19 accepts its cumulative standings, including changes from stage 18.',{...finish,seen:seen19})
add('switch','From Show all to protected','Apply the new preference at the next refresh. Viewing Show all never records a scan.',finish)
section('road','Stage races','How should different courses and alternate layouts use the same space?')
add('open','Opening team time trial','No earlier stage exists. Use stage information in place of GC.',{date:'2026-07-04',...shown})
add('hills','Women’s stage race','Use the same hierarchy for the Tour Femmes. Show only the last allowed GC.',{date:'2026-08-03',follow:[2],...shown})
add('itt','Individual time trial','Use the race start for the women’s time trial. Individual rider start times are unavailable.',{date:'2026-08-04',follow:[2],...shown})
add('flat','Flat stage','Label elevation samples when village annotations are unavailable.',{date:days.find(d=>data[d].some(r=>r.id===1&&r.terrain==='flat'))||'2026-07-05',...shown})
add('summit','Final climb','Use the summit view for gradients estimated from the last climb. Swap in the route if it is missing.',{idx:1})
add('agenda','Next stages on a rest day','Reserve the stage list for a rest day. Keep a single catch-up code for the last completed stage.',{date:'2026-07-13'})
add('rest','Rest day','Lead with Rest day and omit the clock. Show the last permitted GC, jersey standings and next stage.',{date:'2026-07-13',...shown})
add('final','Last stage','Show the final stage podium and GC. There is no next stage to advertise.',{date:'2026-07-26',...published})
add('partial','Partial classifications','If only the stage podium and GC are available, omit jersey leaders and show tomorrow’s route.',published,{omit:'jerseys'})
add('podium','Stage podium only','A stage podium alone does not establish a final classification.',published,{omit:'gc'})
section('classic','One-day races','What replaces stage numbers and standings when the race lasts one day?')
add('men','Paris–Roubaix · Men','Use the race name, cobbled sectors and distance. A single category needs no badge.',classic)
add('women','Paris–Roubaix · Women','Use the women’s course, timetable and sector list independently of the men’s race.',{date:roubaix,follow:[4]})
add('hidden','One-day finish protected','Keep the sector map. Put the QR at the bottom right and never show a winner.',{...classic,...finish})
add('final','Final podium','With no cumulative classification, use the whole result area for the top three.',{...classic,...published})
add('no-route','One day without GPX','State that the profile is unavailable. Retain the verified event information.',{date:'2026-03-15',follow:[11]})
add('short','Fallback from final climb','Selecting the climb view on a course without a summit returns to the available profile.',{...classic,idx:1})
section('cx','Cyclocross','How do round results and season standings work for separate categories?')
add('venue','One venue, two starts','List the men’s and women’s events separately, each with its own start.',cross)
add('one','First race finished','One category has a result. Show its own QR while the later race keeps its clock.',{...cross,phases:{6:1}})
add('revealed','One round unlocked','Reveal only this category. Keep both halves focused on today, with the other start still in place.',{...cross,phases:{6:1},seen:[glasgow+'/6']})
add('season','World Cup standings','Keep the podium and World Cup top three. The footer shows the next followed women’s round in Antwerpen, with its date and start.',{...worldCup,...published})
add('regional','Standalone CX race','No later race is followed in this category. Give the podium the full width and omit the next-race strip.',{date:glasgow,follow:[8],...published})
add('next','Before the World Cup','Show the venue and the position in this season’s published calendar. Preview the next followed round without revealing standings.',worldCup)
add('both','Both finishes protected','Keep each QR tied to its own category.',{...cross,...finish,...timed})
add('priority','Priority and timed reveal','Both codes must remain readable.',{...cross,...finish,...timed,pin:6})
add('dual','Both results','Use separate podium and Cup tables.',{...cross,...published})
add('countdown','Upcoming shared round','Share the venue above two start times.',{...cross,date:'2026-12-10'})
section('split','Shared screens','Can either race finish or unlock without changing its neighbour?')
add('equal','Equal split','Both Roubaix events have equal priority. The earlier confirmed start comes first. Results never affect the order.',pair)
add('first','Only one result in','Show the first podium in Show all. Keep the second course visible until its own result arrives.',{...pair,...shown,phases:{3:1}})
add('both','Both finishes hidden','Each finished race gets its own QR and fixed mask. Keep course facts in both headers.',{...pair,...finish})
add('mixed','One scan, one hidden','Uncover just the race that was opened. Leave the other result protected.',mixed)
add('two','Both results visible','Give each podium equal space after both results are permitted.',{...pair,...published})
add('timer','Independent deadlines','The first timer is over. Keep the second QR until its own publication window ends.',{...pair,...timed,phases:{3:2,4:1}})
add('solo','Temporary full screen','Inspect one event at full size without changing the followed list.',{...pair,solo:true,id:4})
add('stages','Two concurrent stages','Retain the stage number, start information and any available course fields for each event.',{date:'2026-03-15',follow:[9,10]})
add('stage-result','Shared stage standings','Fit the stage podium and GC within the finished race’s half. The second stage stays on its course.',{date:'2026-03-15',follow:[9,10],...shown,phases:{9:1}})
add('combined','Stage race and one-day race','A stage and a classic can share a page. An available result gets a QR even when the route profile is missing.',{date:'2026-03-15',follow:[9,11],phases:{9:1}})
section('priority','Priority & rotation','What stays in place and what changes when more races are followed?')
add('pin','Women’s race prioritized','Preview override. Both Roubaix races normally share the display. This example explicitly gives the women’s race the larger panel.',pinnedPair)
add('protected','Two protected finishes','Retain two distinct reveal controls even when the lower race has less space.',{...pinnedPair,...finish})
add('secondary','Secondary result visible','Show only the permitted winner in the strip. Keep the featured result locked.',{...mixed,pin:4})
add('primary','Priority result visible','The featured race switches to standings. The other race still owns its QR.',{...pinnedPair,...finish,seen:[roubaix+'/4']})
add('odd1','Three races · Page 1','Without a pin, the first two scheduled races share page one.',{date:'2026-03-15',follow:[9,10,11]})
add('odd2','Three races · Page 2','The last unpaired event fills the display on the second page.',{date:'2026-03-15',follow:[9,10,11],page:1})
add('four','Four races · Page 2','The World Cup races share page one. Bari has two starts an hour apart. Each scheduled refresh can advance one page.',{...four,page:1})
add('keep','Automatic priority · Page 1','One World Cup race and two regional races are followed. Glasgow stays large while the earlier Bari race appears below.',{date:glasgow,follow:[6,7,8,13]})
add('rotate','Automatic priority · Page 2','The other Bari race rotates in. Glasgow stays featured even after its results appear. Its next round is shown below the tables.',{date:glasgow,follow:[6,7,8,13],page:1,...shown,phases:{6:1}})
add('gc','Priority stage standings','Give the featured stage both tables and the secondary race its stage winner and GC leader.',{date:'2026-03-15',follow:[9,10],pin:9,...published})
add('absent','Priority race absent','If the priority race is not on today’s calendar, use the usual split for the other two.',{...pair,follow:[1,3,4],pin:1})
section('phone','QR & phone','Which action is consent to reveal a result on both devices?')
add('preview','Link preview','A preview request without a visible page leaves the result locked. The QR stays available.',locked)
add('load','Visible phone page','The phone opens the result automatically. There is no sign-in or confirmation step.',locked,{phone:'loading'})
add('success','Phone results','A successful open records the stage and requests a display refresh. This is a static sample of the mobile page.',after,{phone:'success'})
add('fallback','Waiting for device refresh','The phone shows results immediately. A missed refresh leaves the display unchanged until its next poll.',locked)
add('repeat','Repeated or older scan','Opening an older valid link again never rolls back the most recently unlocked GC.',{...next,seen:[...seen18,...seen19]})
add('expired','Expired or invalid link','An old code cannot unlock anything after 28 days. A failed connection instead offers a retry.',finish,{phone:'error'})
section('gaps','Missing data','What should remain useful when a source is late or unavailable?')
add('none','No followed races','Count down to the next followed day. Show up to two starts from the same day.',{follow:[5,6]})
add('start','Unknown start time','Say Time unknown. A predicted finish cannot establish a start time.',{date:'2026-03-15',follow:[9]})
add('late','Expected finish passed','With an estimate but no result, show Awaiting results. Only a published snapshot confirms the finish.',{seen:seen18,phase:1},{omit:'result'})
add('map','Route file missing','Keep the race information and permitted GC. Explain the missing profile in the main panel.',{seen:seen18},{omit:'profile'})
add('leader','Missing GC snapshot','If the latest permitted result has no GC, mark it unavailable and omit the older standings.',shown,{omit:'previous'})
add('noResult','No finish estimate','Keep the published start when both the result and the finish estimate are missing.',{date:'2026-12-19',follow:[12],phase:1})
section('time','Start times','Which clock and date are being shown?')
add('venue','Race local','Use the published venue time without converting it.',{zone:'venue'})
add('away','Device in New York','Convert the published UTC instant using the device’s time zone and the race date.',{zone:'America/New_York'})
add('tomorrow','Next calendar day','Include a day offset when the local start falls on tomorrow’s date in Tokyo.',{date:'2026-07-26',zone:'Asia/Tokyo'})
add('fallback','Unknown venue zone','Keep the original local start and label it as local if the source zone is unverified.',{},{omit:'zone'})
add('london','Device in London','The same start displays in British summer time using the race date.',{zone:'Europe/London'})
add('finished','Clock after publication','The finish status replaces the start slot across time zones.',{...finish,zone:'Australia/Sydney'})
section('devices','Display comparison','Are the same features readable on every panel?')
for(const [panel,p] of Object.entries(panels)){
 add(panel,p.label,'Compare the course, previous GC and QR at '+p.size+'. Check contrast, spacing and label size.',locked,{panel})
}
section('settings','Settings & defaults','Viewer choices come first. The remaining cards document automatic rules and studio tools.')
function setting(key,title,rule,options,scope,example){
 add(key,title,rule,{},{options:options.split('|'),scope,example})
}
setting('spoiler','Results visibility','New pairings use Show all. Existing pairings retain their protection. A scan unlocks only the selected race through the chosen stage.','Show all|Spoiler-free|Timed reveal','Viewer','spoilers-waiting')
setting('delay','Reveal delay','New pairings default to three hours after first import. The simulator estimates the deadline from the timetable.','1 hour|3 hours|6 hours|12 hours|24 hours','Viewer','spoilers-elapsed')
setting('follow','Follow races','Choose races by name and category. Select several together and add a whole series if desired.','Tour de France|Tour de France Femmes|Paris-Roubaix · Women|CX World Cup','Viewer','split-equal')
setting('series','Series shortcuts','Combine selections in Follow races. An event selected twice appears once.','WorldTour|CX World Cup|All road|All cyclocross','Studio','priority-odd1')
setting('count','Busy test dates','A development filter for finding dates to simulate. Viewers do not choose a race count.','All race dates|2+ races|3+ races','Studio only','priority-odd2')
setting('filter','Calendar data','Use the full follow list. Omit a category or discipline shared by all selections, even on a rotating page.','Men|Women|Unlisted|Road|Cyclocross','Feed','cx-venue')
setting('layout','Automatic priority','A sole major event stays large. Ties share the display, ordered by start. Individual overrides are for testing.','Featured race|Equal split','Automatic','priority-keep')
setting('pages','Rotation','Advance once per observed quarter-hour slot. A slower device still sees each page. The dash identifies the visible secondary race.','15-minute refresh|Slower refresh|Scan refresh','Automatic','priority-rotate')
setting('device','Panel','The prototype defaults to color. The X layout uses a taller 4∶3 frame. QR legibility needs a hardware check.','Color|TRMNL X · 16 grays|TRMNL OG · 4 grays|TRMNL OG · B&W','Studio','devices-x')
setting('zone','Start time zone','Convert verified starts to device time. Label unverified times as race local. City overrides are simulator tools.','Device|Race local fallback','Automatic','time-away')
setting('midnight','Date rollover','Use the paired account zone when supplied to the feed. Otherwise use the configured Worker zone, defaulting to UTC.','Device midnight|Worker fallback','Automatic','spoilers-midnight')
setting('concept','Roadbook','The display uses one roadbook. Alternate designs remain studio experiments.','Roadbook|Summit experiment','Studio only','road-summit')
setting('header','Header block','When women and men share a screen, lead with their categories. Otherwise emphasize stage, prologue, rest day or round. Keep the clock in the same position.','Race masthead|Stage number|Date strip','Studio','day-morning')
setting('body','Main block','Missing profiles have a dedicated fallback. The schedule belongs on rest days.','Road profile|Final climb|Rest day','Studio','road-agenda')
setting('footer','Footer block','Dated GC and protected results take precedence over the chosen footer when available.','Standings|Last climb|Up next','Studio','day-protected')
setting('phase','Simulator controls','Run separate phases per race. Changing the date returns to morning. Clear reveals erases simulated scan history.','Scenario|Date|Start of day|After the finish|Delay elapsed|Clear reveals','Studio','split-timer')
setting('phone','Reveal behaviour','Opening the page is the reveal action. A scan is scoped to the paired display, race and result.','Visible page|Preview|Repeated scan|Expired link|Refresh fallback','Feed','phone-success')
setting('sync','Account and app','The current pairing is personal. Native app preferences, optional sign-in and shared accounts are undecided.','Pairing|App preferences|Sign-in|Shared display','Open decision','phone-preview')
const byId=new Map(cases.map(c=>[c.id,c]))
const isScreen=c=>!c.options&&!c.phone
const modeName=c=>({hidden:'Spoiler-free',timed:'Timed · '+(c.config.hours||3)+'h',live:'Show all'}[c.config.mode||'hidden'])
function stateFor(c,panel){
 const v={date:tour,follow:[1],id:null,mode:'hidden',phase:0,phases:{},pin:null,solo:false,page:0,hours:3,idx:0,zone:'Europe/Paris',layouts:base,...c.config,panel}
 v.seen=Object.fromEntries((v.seen||[]).map(k=>[k,true]))
 return v
}
const sourceData=data
function draw(c,panel){
 if(c.phone)return phoneView(c.phone)
 s=stateFor(c,panel)
 data=sourceData
 if(c.omit){
  const day=c.omit==='previous'?'2026-07-23':s.date
  const rows=sourceData[day].map(r=>({...r}))
  const row=rows.find(r=>r.id===s.follow[0])
  if(c.omit==='result')delete row.result
  if(c.omit==='zone')delete row.start_utc
  if(c.omit==='profile')delete row.elevation_m
  if(c.omit==='jerseys')row.result=row.result.split('\nPoints')[0]
  if(c.omit==='gc'||c.omit==='previous')row.result=row.result.split('\nGC')[0]
  data={...sourceData,[day]:rows}
 }
 try{return screen(s.idx)}finally{data=sourceData}
}
function phoneView(step){
 const result={name:'Tour de France · Men',day:'Stage 19 · 24 July 2026',tables:groups(data[tour][0].result)}
 return '<div class="screen mobile"><div class="fr-phone">'+phoneBody(step,brandLogo(),result)+'</div></div>'
}
