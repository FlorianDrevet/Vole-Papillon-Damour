import {Injectable} from '@angular/core';
import {HalloweenFx} from '../halloween/halloween-fx';

/** Mêmes moments qu'Halloween ; seuls les temps d'un numéro et du départ en feu d'artifice changent. */
@Injectable()
export class NewYearFx extends HalloweenFx {
  protected override readonly timings = {numeroMs: 2150, partieFreezeMs: 2300};
}
