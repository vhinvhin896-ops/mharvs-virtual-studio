export const ROLES = {
  editor: {label:'Editor', actions:[{id:'analyze',label:'Analyze video'},{id:'fillers',label:'Remove fillers'}]},
  transitions: {label:'Transitions', actions:[{id:'autoTransitions',label:'Auto transitions'}]},
  audio: {label:'Audio', actions:[{id:'autoMix',label:'Auto mix'}]},
  text: {label:'Text', actions:[{id:'autoTitles',label:'Auto titles'}]},
  animation: {label:'Animation', actions:[{id:'zoomin',label:'Zoom in'},{id:'zoomout',label:'Zoom out'},{id:'pan',label:'Pan sweep'},{id:'kenburns',label:'Ken Burns'}]},
  generator: {label:'Generator', actions:[{id:'generate',label:'Generate from prompt'}]},
  renderer: {label:'Renderer', actions:[{id:'render',label:'Render MP4'},{id:'renderCaptions',label:'Render + captions'}]},
  poster: {label:'Poster', actions:[{id:'prepare',label:'Queue last render'},{id:'post',label:'Post now'}]},
};

export const PLATFORMS = {
  facebook: {label:'Facebook Page', fields:[['page_id','Page ID',true],['access_token','Page access token',true]]},
  youtube: {label:'YouTube', fields:[['access_token','OAuth access token',true],['refresh_token','Refresh token (optional)',false],['client_id','Client ID (optional)',false],['client_secret','Client secret (optional)',false]]},
  tiktok: {label:'TikTok', fields:[['access_token','Access token',true]]},
  instagram: {label:'Instagram Reels', fields:[['ig_user_id','IG business user ID',true],['access_token','Page access token',true],['public_base_url','Public base URL of outputs',true]]},
};

const KEY='dropcut.bots';
const DEFAULTS=[
  {id:'bot-editor',name:'Editor Bot',role:'editor'},
  {id:'bot-trans',name:'Transitions Bot',role:'transitions'},
  {id:'bot-audio',name:'Audio Bot',role:'audio'},
  {id:'bot-text',name:'Text Bot',role:'text'},
  {id:'bot-anim',name:'Animation Bot',role:'animation'},
  {id:'bot-gen',name:'Generator Bot',role:'generator'},
  {id:'bot-render',name:'Render Bot',role:'renderer'},
  {id:'bot-post',name:'Post Bot',role:'poster'},
];
export function loadBots(){
  let stored=[];
  try{
    const raw=localStorage.getItem(KEY);
    if(raw){const parsed=JSON.parse(raw); if(Array.isArray(parsed)) stored=parsed;}
  }catch{}
  const bots=stored.map(b=>({...b,status:'idle',task:''}));
  for(const d of DEFAULTS){
    if(!bots.some(b=>b.role===d.role)) bots.push({...d,status:'idle',task:'',log:[]});
  }
  return bots;
}
export function saveBots(bots){
  try{localStorage.setItem(KEY, JSON.stringify(bots.map(b=>({...b,log:(b.log||[]).slice(-25)}))));}catch{}
}
export function loadPref(key, fallback){
  try{const v=localStorage.getItem(key); return v===null?fallback:v==='1';}catch{return fallback;}
}
export function savePref(key, value){
  try{localStorage.setItem(key, value?'1':'0');}catch{}
}
