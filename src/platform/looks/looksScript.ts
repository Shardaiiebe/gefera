import { DEFAULT_LOOKS, LOOK_ATTRIBUTES, LOOK_CHOICES, SYSTEM_THEME } from '@/looks/looks';

export const LOOKS_KEY = 'gefera.looks';

// Runs in <head> before the first paint, so it is plain ES5 and repeats parseLooks and applyLooks.
export const LOOKS_SCRIPT = `(function(){try{var d=${JSON.stringify(DEFAULT_LOOKS)},c=${JSON.stringify(LOOK_CHOICES)},a=${JSON.stringify(LOOK_ATTRIBUTES)},s=null,r=document.documentElement,k,v;try{s=JSON.parse(localStorage.getItem(${JSON.stringify(LOOKS_KEY)}))}catch(e){}if(typeof s!=="object"||s===null||Object.prototype.toString.call(s)==="[object Array]"){s={}}for(k in d){v=s[k];if(c[k].indexOf(v)<0){v=d[k]}if(k==="theme"&&v===${JSON.stringify(SYSTEM_THEME)}){r.removeAttribute(a[k])}else{r.setAttribute(a[k],v)}}}catch(e){}})()`;
