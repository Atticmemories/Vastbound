/* Vastbound Discovery Dossier: a public pre-save record, separate from private library state.
 * Never transmit ratings, status, favorites, queues or personal lists to providers.
 */
import {catalogEntry,normalizeCatalogSource} from './catalog.mjs';
import {normalizeDossier,mergeDossier,safeArtworkUrl,fetchDossierMetadata} from './media_details.mjs';
import {normalizeQueues} from './living_dossier.mjs';
export const PREVIEW_TABS=Object.freeze(['story','credits','artwork','tracking']);
const str=(x,max)=>String(x??'').trim().slice(0,max);
export function discoveryPreview(candidate){
 if(!candidate||!normalizeCatalogSource(candidate))throw new Error('This catalog result has no supported source identity.');
 const entry=catalogEntry(candidate);
 return {candidate,details:normalizeDossier(entry.dossier),selectedPoster:entry.dossier.coverUrl||'',selectedBackdrop:entry.dossier.bannerUrl||'',enriched:false};
}
export function previewArtwork(preview){
 const d=preview.details;
 return [...new Set([d.coverUrl,d.bannerUrl,...d.gallery].map(u=>safeArtworkUrl(u)).filter(Boolean))].slice(0,24);
}
export function applyPreviewEnrichment(preview,details){
 const merged=mergeDossier(preview.details,details);
 return {...preview,details:merged,selectedPoster:preview.selectedPoster||merged.coverUrl,selectedBackdrop:preview.selectedBackdrop||merged.bannerUrl,enriched:true};
}
export async function loadPreviewMetadata(preview,{fetchImpl=fetch,signal}={}){
 const source=normalizeCatalogSource(preview.candidate);
 if(!source)throw new Error('Invalid catalog identity');
 const details=await fetchDossierMetadata({type:preview.candidate.type,source},{fetchImpl,signal});
 return applyPreviewEnrichment(preview,details);
}
export function selectPreviewArtwork(preview,kind,url){
 if(!['poster','backdrop'].includes(kind))throw new Error('Invalid artwork choice.');
 const safe=safeArtworkUrl(url);
 if(!safe||!previewArtwork(preview).includes(safe))throw new Error('Artwork is not supplied by the selected provider.');
 return {...preview,[kind==='poster'?'selectedPoster':'selectedBackdrop']:safe};
}
export function previewEntry(preview,personal={}){
 const candidate=preview.candidate;
 const base=catalogEntry(candidate);
 const rating=personal.rating===''||personal.rating==null?'':Number(personal.rating);
 if(rating!==''&&(!Number.isFinite(rating)||rating<0||rating>10))throw new Error('Your rating must be between 0 and 10.');
 const status=personal.status||'Planning';
 if(!['Planning','In progress','Completed','Paused','Dropped'].includes(status))throw new Error('Choose a valid tracking status.');
 const d=preview.details;
 return {...base,status,rating,favorite:Boolean(personal.favorite),queues:normalizeQueues(personal.queues),shelves:str(personal.shelves,160),
   dossier:normalizeDossier({...d,coverUrl:preview.selectedPoster||d.coverUrl,bannerUrl:preview.selectedBackdrop||d.bannerUrl,
    gallery:[...new Set([...(d.gallery||[]),preview.selectedPoster,preview.selectedBackdrop].filter(Boolean))].slice(0,24)})};
}
