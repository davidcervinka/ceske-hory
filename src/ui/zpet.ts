/** Telefon: tlačítko Zpět (i tažení od okraje) nejdřív zavře, co je vysunuté, a teprve potom opustí stránku. */
import { $, narrow } from './dom.ts';
import { S, on, select, setFold, setPanel } from './store.ts';

const dialogs = () => [...document.querySelectorAll<HTMLDialogElement>('dialog[open]')];
const isOpen = () => dialogs().length > 0 || !!S.panel || !S.fold || !$('peek').hidden;
/** `after` srovná adresu: starší záznam v historii si pamatuje tu, která platila před otevřením */
export function initBack(after: () => void) {
  // záznam navíc zůstává i po zavření křížkem; další otevření ho použije znovu a Zpět ho přeskočí
  let extra = history.state?.navic === true;
  const arm = () => { if (narrow.matches && !extra && isOpen()) { extra = true; history.pushState({ navic: true }, ''); } };
  on(['panel', 'fold', 'select'], arm); new MutationObserver(arm).observe(document.body, { childList: true });
  addEventListener('popstate', () => {
    if (!extra) return; extra = false;
    if (!isOpen()) return history.back();
    const d = dialogs().at(-1);
    if (d) d.close(); else if (S.panel) setPanel(null); else if (!S.fold) setFold(true); else select(null);
    arm(); after();
  });
}
