export const API = `${window.location.protocol}//${window.location.hostname}:8000`;

export const TRANSITIONS = [
  {id:'cut',label:'Cut'},
  {id:'fade',label:'Crossfade'},
  {id:'fadeblack',label:'Dip to Black'},
  {id:'wipeleft',label:'Wipe Left'},
  {id:'slideleft',label:'Slide Left'},
  {id:'dissolve',label:'Dissolve'},
  {id:'circleopen',label:'Circle Open'},
];

export const FONTS = ['DM Sans','DM Mono','Inter','Georgia','Impact','Courier New'];

export const POSITIONS = {
  'bottom': {label:'Bottom center', x:'(W-w)/2', y:'H-h-40'},
  'top': {label:'Top center', x:'(W-w)/2', y:'40'},
  'center': {label:'Center', x:'(W-w)/2', y:'(H-h)/2'},
  'lower-left': {label:'Lower left', x:'40', y:'H-h-40'},
  'lower-right': {label:'Lower right', x:'W-w-40', y:'H-h-40'},
};
