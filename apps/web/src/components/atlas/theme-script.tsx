/** Runs before the first paint, so a stored theme never flashes the other one. */
export function ThemeScript() {
  return <script dangerouslySetInnerHTML={{ __html: "try{var t=localStorage.getItem('atlas-theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}" }} />;
}
