// Final-kilometre pennant. The paths keep the lettering independent of fonts
// and preserve white ink on dark backgrounds and transparent icon uploads.
export function brandLogo(field = '#df161d', lettering = '#ffffff') {
 return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512" role="img" aria-label="Flamme Rouge">
<title>Flamme Rouge · 1 km</title>
<path fill="${field}" d="M82 16H430L256 496Z"/>
<g fill="${lettering}">
 <path d="M202 105L244 72H282V220H236V126L202 149Z"/>
 <path d="M195 230H212V264L223 246H242L227 267L242 295H223L215 278L212 282V295H195Z"/>
 <path d="M246 246H263V251Q267 245 276 245Q284 245 288 252Q293 245 302 245Q317 245 317 262V295H300V265Q300 259 295 259Q290 259 290 265V295H273V265Q273 259 268 259Q263 259 263 265V295H246Z"/>
</g></svg>`
}
