/** Runs before first paint so a stored choice never flashes the other theme. */
export const themeInitScript = "try{var t=localStorage.getItem('grid-atlas-theme');if(t==='light'||t==='dark')document.documentElement.setAttribute('data-theme',t)}catch(e){}";
